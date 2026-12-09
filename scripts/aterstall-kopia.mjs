// Hämtar tillbaka Styrsams säkerhetskopia till en mapp på datorn, som den såg ut en viss dag.
//
//   node scripts/aterstall-kopia.mjs <mapp> [åååå-mm-dd]
//
// Utan datum hämtas det senaste. Med datum hämtas varje fil som den var vid slutet av den dagen,
// även filer som har raderats i Styrsam efteråt, och databaskopian från den dagen eller närmast före.
// Läser KOPIA_ENDPOINT, KOPIA_REGION, KOPIA_BUCKET, KOPIA_KEY_ID och KOPIA_SECRET ur miljön.
// Hur filerna och databasen läggs tillbaka i Supabase står i docs/drift/sakerhetskopia.md.

import { GetObjectCommand, ListObjectVersionsCommand } from '@aws-sdk/client-s3'
import { mkdir, writeFile } from 'node:fs/promises'
import { dirname, join, resolve, sep } from 'node:path'
import { klient } from './sakerhetskopia.mjs'

function krav(namn) {
  const v = process.env[namn]
  if (!v) throw new Error(`${namn} saknas i miljön`)
  return v
}

// Vilken version av varje fil som gällde vid en viss tid. En borttagen-markering betyder att filen
// inte fanns då. Databaskopiorna har ett namn per dag, och den senaste fram till tiden väljs.
export function valjVersioner(versioner, till) {
  const perNamn = new Map()
  for (const v of versioner) {
    if (new Date(v.LastModified) > till) continue
    const forra = perNamn.get(v.Key)
    if (!forra || new Date(v.LastModified) > new Date(forra.LastModified) || (+new Date(v.LastModified) === +new Date(forra.LastModified) && v.IsLatest)) perNamn.set(v.Key, v)
  }
  const filer = [...perNamn.values()].filter((v) => !v.markor && v.Key.startsWith('filer/'))
  const dumpar = [...perNamn.values()].filter((v) => !v.markor && v.Key.startsWith('databas/')).sort((a, b) => a.Key.localeCompare(b.Key))
  return { filer, databas: dumpar.at(-1) ?? null }
}

async function main() {
  const [mapp, datum] = process.argv.slice(2)
  if (!mapp) throw new Error('Ange en mapp: node scripts/aterstall-kopia.mjs <mapp> [åååå-mm-dd]')
  if (datum && !/^\d{4}-\d\d-\d\d$/.test(datum)) throw new Error('Datum skrivs åååå-mm-dd')
  const till = datum ? new Date(`${datum}T23:59:59Z`) : new Date()
  const s3 = klient({ endpoint: krav('KOPIA_ENDPOINT'), region: process.env.KOPIA_REGION ?? 'us-east-1', id: krav('KOPIA_KEY_ID'), hemlig: krav('KOPIA_SECRET') })
  const Bucket = krav('KOPIA_BUCKET')

  const versioner = []
  let KeyMarker, VersionIdMarker
  do {
    const r = await s3.send(new ListObjectVersionsCommand({ Bucket, KeyMarker, VersionIdMarker }))
    for (const v of r.Versions ?? []) versioner.push({ ...v, markor: false })
    for (const m of r.DeleteMarkers ?? []) versioner.push({ ...m, markor: true })
    KeyMarker = r.IsTruncated ? r.NextKeyMarker : undefined
    VersionIdMarker = r.IsTruncated ? r.NextVersionIdMarker : undefined
  } while (KeyMarker)

  const { filer, databas } = valjVersioner(versioner, till)
  const rot = resolve(mapp)
  let byte = 0
  for (const v of [...filer, ...(databas ? [databas] : [])]) {
    const mal = resolve(join(rot, v.Key))
    if (!mal.startsWith(rot + sep)) continue // ett namn som pekar utanför mappen hämtas inte
    const r = await s3.send(new GetObjectCommand({ Bucket, Key: v.Key, VersionId: v.VersionId }))
    const data = Buffer.from(await r.Body.transformToByteArray())
    await mkdir(dirname(mal), { recursive: true })
    await writeFile(mal, data, { mode: 0o600 })
    byte += data.length
  }
  console.log(`Hämtade ${filer.length === 1 ? 'en fil' : `${filer.length} filer`}${databas ? ` och databasen från ${databas.Key.slice(8, 18)}` : ', men ingen databaskopia'} till ${rot} (${Math.ceil(byte / 1024)} kB).`)
}

if (import.meta.url === `file://${process.argv[1]}`) {
  main().catch((e) => { console.error(`Det gick inte att hämta kopian. ${e.message}`); process.exit(1) })
}
