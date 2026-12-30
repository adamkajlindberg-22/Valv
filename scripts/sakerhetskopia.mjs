// Styrsams säkerhetskopia. Körs varje natt av .github/workflows/sakerhetskopia.yml.
//
// 1. Kopierar nya och ändrade filer från Supabase Storage till en lagringsplats hos en annan
//    leverantör (S3-kompatibel, till exempel Hetzner i Helsingfors), under filer/<lagringsplats>/.
// 2. Sparar kopian av databasen, om den finns, under databas/<datum>.dump.
// 3. En fil som har raderats i Styrsam markeras som borttagen i kopian. Den gamla versionen låses
//    i SPARA_DAGAR dagar från raderingen, så att den går att få tillbaka om raderingen var ett misstag.
// 4. Versioner och databaskopior som är äldre än SPARA_DAGAR dagar tas bort för gott, så att
//    personuppgifter inte sparas längre än så.
//
// Lagringsplatsen måste vara skapad med låsning (Object Lock) påslagen. Har den ingen standardtid
// för låsningen sätter skriptet COMPLIANCE i SPARA_DAGAR dagar: då kan ingen, inte ens vi, radera
// en kopia innan tiden har gått.
//
// Nycklarna läses från miljön och skrivs aldrig ut. Inga filnamn eller innehåll skrivs i loggen,
// bara antal.

import {
  DeleteObjectCommand, GetObjectCommand, GetObjectLockConfigurationCommand, ListObjectsV2Command,
  ListObjectVersionsCommand, PutObjectCommand, PutObjectLockConfigurationCommand, PutObjectRetentionCommand, S3Client,
} from '@aws-sdk/client-s3'
import { createHash } from 'node:crypto'
import { appendFile, readFile } from 'node:fs/promises'

const DAG = 24 * 60 * 60 * 1000

export function md5(data) {
  return createHash('md5').update(data).digest('base64')
}

function krav(namn) {
  const v = process.env[namn]
  if (!v) throw new Error(`${namn} saknas i miljön`)
  return v
}

// Leverantörer som bygger på Ceph vill ha Content-MD5 på allt som ändrar låsningen.
// Nyare versioner av AWS SDK skickar bara CRC32, så MD5 läggs till här, innan begäran signeras.
export function klient({ endpoint, region, id, hemlig }) {
  const k = new S3Client({
    endpoint, region, forcePathStyle: true,
    credentials: { accessKeyId: id, secretAccessKey: hemlig },
    requestChecksumCalculation: 'WHEN_REQUIRED',
    responseChecksumValidation: 'WHEN_REQUIRED',
  })
  k.middlewareStack.add((next) => async (args) => {
    const r = args.request
    if (r && r.headers && !r.headers['content-md5'] && (typeof r.body === 'string' || r.body instanceof Uint8Array) && r.body.length) {
      r.headers['content-md5'] = md5(r.body)
    }
    return next(args)
  }, { step: 'build', name: 'valvContentMd5' })
  return k
}

async function allaObjekt(s3, Bucket, Prefix) {
  const ut = []
  let ContinuationToken
  do {
    const r = await s3.send(new ListObjectsV2Command({ Bucket, Prefix, ContinuationToken }))
    for (const o of r.Contents ?? []) if (!o.Key.endsWith('/')) ut.push(o)
    ContinuationToken = r.IsTruncated ? r.NextContinuationToken : undefined
  } while (ContinuationToken)
  return ut
}

async function allaVersioner(s3, Bucket, Prefix) {
  const ut = []
  let KeyMarker, VersionIdMarker
  do {
    const r = await s3.send(new ListObjectVersionsCommand({ Bucket, Prefix, KeyMarker, VersionIdMarker }))
    for (const v of r.Versions ?? []) ut.push({ ...v, markor: false })
    for (const m of r.DeleteMarkers ?? []) ut.push({ ...m, markor: true })
    KeyMarker = r.IsTruncated ? r.NextKeyMarker : undefined
    VersionIdMarker = r.IsTruncated ? r.NextVersionIdMarker : undefined
  } while (KeyMarker)
  return ut
}

async function lasHelt(kropp) {
  const delar = []
  for await (const d of kropp) delar.push(d)
  return Buffer.concat(delar)
}

// Vad som ska kopieras och vad som har försvunnit ur Styrsam. Filerna i Styrsam byts aldrig ut
// (de får nya namn), men en fil med samma namn och annan storlek eller nyare tid kopieras igen.
export function jamfor(kalla, kopia, prefix) {
  const finns = new Map(kopia.map((o) => [o.Key.slice(prefix.length), o]))
  const nya = [], andrade = []
  const kvar = new Set()
  for (const o of kalla) {
    kvar.add(o.Key)
    const k = finns.get(o.Key)
    if (!k) nya.push(o)
    else if (k.Size !== o.Size || new Date(o.LastModified) > new Date(k.LastModified)) andrade.push(o)
  }
  const borta = kopia.filter((o) => !kvar.has(o.Key.slice(prefix.length)))
  return { nya, andrade, borta }
}

// Om nästan allt verkar ha försvunnit är det troligare att något är fel inställt än att föreningarna
// har raderat allt. Då markeras inget som borttaget, och körningen slutar med fel.
export function forMangaBorta(borta, iKopian) {
  return borta > 10 && borta > iKopian * 0.2
}

// Filer från en förening som driften har raderat för gott ska försvinna. De räknas inte när vi letar efter ett fel.
// Filen ligger i föreningens mapp: filer/dokument/<föreningens id>/...
export function utanRaderade(borta, prefix, raderade) {
  return borta.filter((o) => !raderade.has(o.Key.slice(prefix.length).split('/')[0]))
}

// Vilka versioner som får tas bort för gott. En version räknas som gammal från när den slutade gälla,
// alltså när en nyare version eller en borttagen-markering kom, inte från när den laddades upp.
// Databaskopiorna har ett eget namn per dag och räknas från när de sparades.
export function attRensa(versioner, nu, dagar) {
  const grans = nu.getTime() - dagar * DAG
  const perNamn = new Map()
  for (const v of versioner) {
    if (!perNamn.has(v.Key)) perNamn.set(v.Key, [])
    perNamn.get(v.Key).push(v)
  }
  const ut = { versioner: [], markorer: [] }
  for (const [nyckel, lista] of perNamn) {
    // Nyast först. Tiden anges ofta bara på sekunden, så den som gäller nu kommer först vid lika tid.
    lista.sort((a, b) => (new Date(b.LastModified) - new Date(a.LastModified)) || (Number(!!b.IsLatest) - Number(!!a.IsLatest)))
    const databas = nyckel.startsWith('databas/')
    const bort = []
    for (let i = 0; i < lista.length; i++) {
      const v = lista[i]
      if (v.markor) continue
      if (v.IsLatest && !databas) continue
      const gammalSedan = databas || i === 0 ? new Date(v.LastModified) : new Date(lista[i - 1].LastModified)
      if (gammalSedan.getTime() < grans) bort.push(v)
    }
    ut.versioner.push(...bort)
    // En borttagen-markering behövs inte längre när alla versioner under den är borta.
    // Den tas bara bort om versionerna verkligen gick att ta bort, se kopiera().
    const versionerAvNamnet = lista.filter((v) => !v.markor).length
    if (bort.length === versionerAvNamnet) {
      for (const m of lista) if (m.markor && new Date(m.LastModified).getTime() < grans) ut.markorer.push(m)
    }
  }
  return ut
}

export async function kopiera({ kalla, kopia, bucket, lagringsplatser, dumpFil, dagar, nu = new Date(), tillatMangaBorta = false, raderade = new Set(), logg = () => {} }) {
  const s = { nya: 0, andrade: 0, borta: 0, byte: 0, databas: 0, rensade: 0, lasta: 0 }

  // Låsningen måste finnas. Den går inte att slå på i efterhand hos de flesta leverantörer.
  let las
  try { las = (await kopia.send(new GetObjectLockConfigurationCommand({ Bucket: bucket }))).ObjectLockConfiguration }
  catch (e) { if (e.name !== 'ObjectLockConfigurationNotFoundError') throw e }
  if (las?.ObjectLockEnabled !== 'Enabled') {
    throw new Error('Lagringsplatsen för kopian har inte låsning (Object Lock) påslagen. Skapa en ny lagringsplats med låsning påslagen.')
  }
  if (!las.Rule?.DefaultRetention) {
    await kopia.send(new PutObjectLockConfigurationCommand({
      Bucket: bucket,
      ObjectLockConfiguration: { ObjectLockEnabled: 'Enabled', Rule: { DefaultRetention: { Mode: 'COMPLIANCE', Days: dagar } } },
    }))
    logg(`Låsningen är nu satt till ${dagar} dagar.`)
  }
  const lasTill = new Date(nu.getTime() + dagar * DAG)

  for (const plats of lagringsplatser) {
    const prefix = `filer/${plats}/`
    const [iValv, iKopian] = await Promise.all([allaObjekt(kalla, plats), allaObjekt(kopia, bucket, prefix)])
    const { nya, andrade, borta } = jamfor(iValv, iKopian, prefix)
    for (const o of [...nya, ...andrade]) {
      const data = await lasHelt((await kalla.send(new GetObjectCommand({ Bucket: plats, Key: o.Key }))).Body)
      await kopia.send(new PutObjectCommand({
        Bucket: bucket, Key: prefix + o.Key, Body: data, ContentMD5: md5(data), ContentLength: data.length,
        ContentType: 'application/octet-stream',
      }))
      s.byte += data.length
    }
    s.nya += nya.length
    s.andrade += andrade.length

    const oforklarade = utanRaderade(borta, prefix, raderade)
    if (forMangaBorta(oforklarade.length, iKopian.length - (borta.length - oforklarade.length)) && !tillatMangaBorta) {
      throw new Error(`${oforklarade.length} av ${iKopian.length} filer i ${plats} verkar ha försvunnit ur Styrsam. Inget har markerats som borttaget. Kontrollera inställningarna innan nästa körning.`)
    }
    for (const o of borta) {
      // Lås den sista versionen i SPARA_DAGAR dagar från i dag, innan den slutar gälla.
      const versioner = (await allaVersioner(kopia, bucket, o.Key)).filter((v) => v.Key === o.Key && !v.markor)
      const senaste = versioner.find((v) => v.IsLatest)
      if (senaste?.VersionId) {
        try {
          await kopia.send(new PutObjectRetentionCommand({ Bucket: bucket, Key: o.Key, VersionId: senaste.VersionId, Retention: { Mode: 'COMPLIANCE', RetainUntilDate: lasTill } }))
        } catch (e) {
          // En kortare tid än den som redan gäller går inte att sätta. Då är den redan låst längre.
          if (e.$metadata?.httpStatusCode !== 403 && e.name !== 'AccessDenied' && e.name !== 'InvalidRequest') throw e
        }
      }
      await kopia.send(new DeleteObjectCommand({ Bucket: bucket, Key: o.Key }))
    }
    s.borta += borta.length
  }

  if (dumpFil) {
    const data = await readFile(dumpFil)
    const datum = nu.toISOString().slice(0, 10)
    await kopia.send(new PutObjectCommand({
      Bucket: bucket, Key: `databas/${datum}.dump`, Body: data, ContentMD5: md5(data), ContentLength: data.length,
      ContentType: 'application/octet-stream',
    }))
    s.databas = data.length
  }

  const rensa = attRensa(await allaVersioner(kopia, bucket, ''), nu, dagar)
  const kvarLast = new Set()
  for (const v of rensa.versioner) {
    try {
      await kopia.send(new DeleteObjectCommand({ Bucket: bucket, Key: v.Key, VersionId: v.VersionId }))
      s.rensade++
    } catch (e) {
      // Fortfarande låst. Den tas bort en senare natt.
      if (e.$metadata?.httpStatusCode === 403 || e.name === 'AccessDenied') { s.lasta++; kvarLast.add(v.Key) }
      else throw e
    }
  }
  for (const m of rensa.markorer) {
    if (kvarLast.has(m.Key)) continue
    await kopia.send(new DeleteObjectCommand({ Bucket: bucket, Key: m.Key, VersionId: m.VersionId }))
  }
  return s
}

function mb(byte) {
  if (byte < 1024 * 1024) return Math.ceil(byte / 1024).toLocaleString('sv-SE') + ' kB'
  return (byte / 1024 / 1024).toLocaleString('sv-SE', { maximumFractionDigits: 1 }) + ' MB'
}

// De vanligaste felen, sagda så att den som läser loggen vet vad som ska rättas.
export function felText(e) {
  const namn = e?.name ?? e?.Code ?? ''
  if (namn === 'NoSuchBucket') return 'Lagringsplatsen finns inte. Kontrollera KOPIA_BUCKET och KALLA_BUCKETS.'
  if (namn === 'InvalidAccessKeyId' || namn === 'SignatureDoesNotMatch') return 'En nyckel stämmer inte. Kontrollera nycklarna till Supabase och till kopian.'
  if (namn === 'AccessDenied' || e?.$metadata?.httpStatusCode === 403) return 'Nyckeln saknar behörighet. Kontrollera att nycklarna får läsa och skriva.'
  if (e?.code === 'ENOTFOUND' || e?.code === 'ECONNREFUSED') return 'Adressen till lagringsplatsen svarar inte. Kontrollera KOPIA_ENDPOINT.'
  return e?.message ?? String(e)
}

export function sammanfattning(s) {
  return [
    `Nya filer kopierade: ${s.nya}. Ändrade filer kopierade igen: ${s.andrade}. Sammanlagt ${mb(s.byte)}.`,
    `Filer som har raderats i Styrsam och markerats som borttagna i kopian: ${s.borta}.`,
    s.databas ? `Databasen är sparad (${mb(s.databas)}).` : 'Ingen kopia av databasen den här gången.',
    `Gamla versioner som har tagits bort för gott: ${s.rensade}.${s.lasta ? ` ${s.lasta} är fortfarande låsta och tas bort en senare natt.` : ''}`,
  ].join('\n')
}

async function main() {
  const dagar = Number(process.env.SPARA_DAGAR ?? 90)
  if (!Number.isInteger(dagar) || dagar < 1) throw new Error('SPARA_DAGAR måste vara ett heltal, minst 1')
  const kalla = klient({ endpoint: krav('KALLA_ENDPOINT'), region: process.env.KALLA_REGION ?? 'eu-north-1', id: krav('KALLA_KEY_ID'), hemlig: krav('KALLA_SECRET') })
  const kopia = klient({ endpoint: krav('KOPIA_ENDPOINT'), region: process.env.KOPIA_REGION ?? 'us-east-1', id: krav('KOPIA_KEY_ID'), hemlig: krav('KOPIA_SECRET') })
  const s = await kopiera({
    kalla, kopia, dagar,
    bucket: krav('KOPIA_BUCKET'),
    lagringsplatser: (process.env.KALLA_BUCKETS ?? 'dokument').split(',').map((x) => x.trim()).filter(Boolean),
    dumpFil: process.env.DUMP_FIL || null,
    nu: process.env.TEST_NU ? new Date(process.env.TEST_NU) : new Date(),
    tillatMangaBorta: process.env.TILLAT_MANGA_BORTA === '1',
    raderade: new Set((process.env.RADERADE_FORENINGAR ?? '').split(',').map((x) => x.trim()).filter(Boolean)),
    logg: (t) => console.log(t),
  })
  const text = sammanfattning(s)
  console.log(text)
  if (process.env.GITHUB_STEP_SUMMARY) await appendFile(process.env.GITHUB_STEP_SUMMARY, `## Säkerhetskopian\n\n${text.split('\n').join('\n\n')}\n`)
}

if (import.meta.url === `file://${process.argv[1]}`) {
  main().catch((e) => {
    // Bara meddelandet, aldrig hela felet: det kan innehålla adresser med nycklar.
    console.error(`Säkerhetskopian misslyckades. ${felText(e)}`)
    process.exit(1)
  })
}
