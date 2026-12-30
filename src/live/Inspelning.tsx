import { useEffect, useRef, useState, useSyncExternalStore, type ReactNode } from 'react'
import { Knapp, Mer, useApp } from '../ui'
import { arVisning } from './klient'
import {
  Fel, LJUD_MAX, LJUDTYPER, anvandProtokollforslag, avslutaInspelning, hamtaDokument, hamtaInspelningar, inspelningLever, kastaDokument, laddaUppInspelningsdel, skapaProtokollforslag,
  skrivUtDel, sparaMotesdokument, startaInspelning, taBortInspelning, utskriftPa, type Inspelning,
} from './data'
import { DEL_SEKUNDER, Inspelare, UPPLADD_DEL, delaLjudfil, kanSpelaIn, langd, pahittatLjud, type NyDel } from './inspelare'
import { oppnaFil } from './hjalp'
import { textPdf, type Stycke } from './textpdf'
import { datumMedAr, felText } from './text'

// Styrelsemötet spelas in i Styrsam, eller så laddas en inspelning upp efteråt. Varje del skrivs ut av en svensk
// taltjänst, och när mötet är slut gör en AI ett förslag till protokoll. Utskriften och förslaget sparas som pdf
// under Dokument. Ljudet tas bort när det är utskrivet. Inget i förslaget hamnar i protokollet förrän någon väljer det.

export type Motet = { id: string; datum: string; foreningId: string; foreningNamn: string }

/* ---------------------------------------------------------------- det som pågår, också när man byter sida */

type Live = {
  id: string; mote: Motet; inspelare: Inspelare; stang?: () => void
  ko: NyDel[]; skickade: number; vantarNat: boolean; gavUpp: boolean; avslutar: boolean
  // Mötet är slut, men delar av ljudet har inte kommit fram.
  kvar: boolean; puls?: number
}
// Per möte: vad Styrsam gör just nu, eller vad som gick fel, eller att det är klart.
type Arbete = { text: string; fel: string; klart: boolean; mote: Motet; inspelning?: string }

let live: Live | null = null
const arbeten = new Map<string, Arbete>()
const synliga = new Map<string, number>()
let version = 0
const lyssnare = new Set<() => void>()
const andrat = () => { version += 1; lyssnare.forEach((f) => f()) }
const prenumerera = (f: () => void) => { lyssnare.add(f); return () => { lyssnare.delete(f) } }
const useLaget = () => useSyncExternalStore(prenumerera, () => version)
const vanta = (ms: number) => new Promise((r) => setTimeout(r, ms))
const satt = (mote: Motet, a: Partial<Arbete>) => { arbeten.set(mote.id, { text: '', fel: '', klart: false, mote, ...a }); andrat() }
const arbetar = () => [...arbeten.values()].some((a) => !a.fel && !a.klart)

// Skärmen får inte släckas medan mötet spelas in, för då kan webbläsaren sluta spela in.
type Las = { release: () => Promise<void> }
let skarmlas: Las | null = null
const hallVaken = async () => {
  const n = navigator as Navigator & { wakeLock?: { request: (t: 'screen') => Promise<Las> } }
  try { skarmlas = (await n.wakeLock?.request('screen')) ?? null } catch { skarmlas = null }
}
if (typeof window !== 'undefined') {
  document.addEventListener('visibilitychange', () => { if (live && document.visibilityState === 'visible') void hallVaken() })
  window.addEventListener('beforeunload', (e) => { if (live || arbetar()) { e.preventDefault(); e.returnValue = '' } })
  window.addEventListener('online', () => { if (live?.ko.length && !live.kvar) { live.gavUpp = false; void skicka(live) } })
}

// Delarna skrivs ut medan mötet pågår, en i taget, så att det går fort när mötet är slut.
let bakgrund: Promise<void> = Promise.resolve()
const skrivIBakgrunden = (id: string, nr: number) => { bakgrund = bakgrund.then(() => skrivUtDel(id, nr).then(() => {}, () => {})) }

// Delarna skickas i tur och ordning. Är nätet borta väntar de här och skickas när det är tillbaka.
let skickar: Promise<void> | null = null
function skicka(l: Live): Promise<void> {
  if (skickar) return skickar
  skickar = (async () => {
    let forsok = 0
    while (l.ko.length && !l.gavUpp) {
      const d = l.ko[0]
      try {
        await laddaUppInspelningsdel(l.mote.foreningId, l.id, d.nr, d.ljud, d.startSekund, d.sekunder)
        l.ko.shift(); l.skickade += 1; l.vantarNat = false; forsok = 0; andrat()
        skrivIBakgrunden(l.id, d.nr)
      } catch {
        forsok += 1; l.vantarNat = true; andrat()
        // Efter en halvtimme utan att komma fram slutar Styrsam försöka tills nätet är tillbaka eller mötet är slut.
        // När mötet är slut räcker ett par minuter. Sedan får den som spelar in välja.
        if (forsok >= (l.avslutar ? 8 : 60)) { l.gavUpp = true; andrat(); break }
        await vanta(Math.min(30000, 3000 * forsok))
      }
    }
  })().finally(() => { skickar = null })
  return skickar
}
async function skickaAllt(l: Live) { while (l.ko.length && !l.gavUpp) await skicka(l) }

async function mikrofon(): Promise<{ strom: MediaStream; stang?: () => void }> {
  if (arVisning) return pahittatLjud()
  try { return { strom: await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true } }) } }
  catch { throw new Fel('Styrsam fick inte använda mikrofonen. Tillåt mikrofonen för sidan i webbläsarens inställningar och försök igen.') }
}
// Mikrofonen försvann under mötet. Inspelningen fortsätter med den som finns nu.
async function nyMikrofon() {
  const l = live
  if (!l) return
  const m = await mikrofon()
  l.stang?.(); l.stang = m.stang
  await l.inspelare.nyMikrofon(m.strom)
}

export async function spelaIn(mote: Motet) {
  if (live) throw new Fel('En annan inspelning pågår redan. Avsluta den först.')
  const { strom, stang } = await mikrofon()
  let id: string
  try { id = await startaInspelning(mote.id, 'inspelning') }
  catch (e) { strom.getTracks().forEach((t) => t.stop()); stang?.(); throw e }
  // I Prova utan konto blir det en del var femtonde sekund, så att det syns hur delarna skickas.
  const l: Live = { id, mote, stang, inspelare: null as unknown as Inspelare, ko: [], skickade: 0, vantarNat: false, gavUpp: false, avslutar: false, kvar: false }
  l.inspelare = new Inspelare({ strom, delSekunder: arVisning ? 15 : DEL_SEKUNDER, ny: (d) => { l.ko.push(d); andrat(); void skicka(l) }, andrat })
  // Så länge enheten hörs av kan ingen annan i styrelsen avsluta inspelningen, inte heller under en paus.
  l.puls = window.setInterval(() => { inspelningLever(id).catch(() => {}) }, 240e3)
  arbeten.delete(mote.id)
  live = l
  l.inspelare.start()
  void hallVaken()
  andrat()
}
export async function pausa() { if (!live || live.avslutar) return; await live.inspelare.paus(); andrat() }
export function fortsatt() { if (!live || live.avslutar) return; live.inspelare.fortsatt(); andrat() }

// Med hoppaOver skrivs bara det ut som har kommit fram. Annars väntar delarna kvar här tills de går att skicka.
export async function avsluta(hoppaOver = false) {
  const l = live
  if (!l || l.avslutar) return
  l.avslutar = true; l.kvar = false; andrat()
  await l.inspelare.stopp()
  l.stang?.()
  if (hoppaOver) l.ko = []
  // Ett försök kan redan vara i gång från mötet. Det får bli klart, och sedan försöks resten.
  l.gavUpp = false
  await skickaAllt(l)
  if (l.ko.length) { l.avslutar = false; l.kvar = true; andrat(); return }
  if (l.puls) window.clearInterval(l.puls)
  try { await skarmlas?.release() } catch { /* redan släppt */ }
  skarmlas = null
  live = null
  if (l.skickade === 0) { satt(l.mote, { fel: 'Inget ljud kom fram. Ta bort inspelningen och börja om.', inspelning: l.id }); return }
  satt(l.mote, { text: 'Inspelningen avslutas.', inspelning: l.id })
  try { await avslutaInspelning(l.id, l.skickade) }
  catch (e) { satt(l.mote, { fel: felText(e), inspelning: l.id }); return }
  await bearbeta(l.mote, l.id)
}

// En inspelning från en annan app: en kort fil skickas som den är, en lång delas i bitar om tio minuter.
export async function laddaUpp(mote: Motet, fil: File) {
  if (live?.mote.id === mote.id || (arbeten.get(mote.id) && arbetar())) return
  satt(mote, { text: 'Styrsam läser in ljudfilen.' })
  let id = ''
  try {
    const typ = (fil.type || '').split(';')[0]
    const sek = await langd(fil)
    let delar: { ljud: Blob; startSekund: number; sekunder: number }[]
    if (sek && sek <= UPPLADD_DEL && fil.size <= LJUD_MAX && LJUDTYPER.includes(typ)) delar = [{ ljud: fil, startSekund: 0, sekunder: Math.max(1, Math.round(sek)) }]
    else {
      try { delar = await delaLjudfil(fil) }
      catch { throw new Fel('Ljudfilen kunde inte läsas. Spara den som mp3, m4a eller wav och försök igen.') }
    }
    if (!delar.length) throw new Fel('Ljudfilen är tom.')
    if (delar.length > 200) throw new Fel('Inspelningen är för lång.')
    id = await startaInspelning(mote.id, 'uppladdad')
    for (const [k, d] of delar.entries()) {
      satt(mote, { text: delar.length === 1 ? 'Ljudet skickas.' : `Ljudet skickas, del ${k + 1} av ${delar.length}.`, inspelning: id })
      for (let f = 1; ; f++) {
        try { await laddaUppInspelningsdel(mote.foreningId, id, k + 1, d.ljud, d.startSekund, d.sekunder); break }
        catch (e) { if (f >= 4) throw e; await vanta(2000 * f) }
      }
    }
    await avslutaInspelning(id, delar.length)
  } catch (e) { satt(mote, { fel: felText(e), inspelning: id || undefined }); return }
  await bearbeta(mote, id)
}

const hamta = async (mote: Motet, id: string) => {
  const i = (await hamtaInspelningar(mote.foreningId)).find((x) => x.id === id)
  if (!i) throw new Fel('Inspelningen finns inte längre.')
  return i
}

// Utskriften och förslaget som pdf. Båda säger tydligt vad de är och att protokollet är det som gäller.
const minuter = (sek: number) => { const m = Math.max(1, Math.round(sek / 60)); return `${m} ${m === 1 ? 'minut' : 'minuter'}` }
function utskriftPdf(mote: Motet, i: Inspelning) {
  const sek = i.delar.reduce((s, d) => s + d.sekunder, 0)
  const stycken: Stycke[] = [
    { ram: true, text: 'Skrivet av AI från inspelningen av mötet. Granska innan ni använder utskriften. Den kan innehålla fel, och den är inget protokoll. Det är protokollet som gäller.' },
    ...i.delar.map((d) => ({ text: (d.text ?? '').trim() || `[Inget tal hördes i del ${d.nr}, ${minuter(d.sekunder)}]` })),
  ]
  return textPdf({
    titel: `Utskrift av styrelsemötet ${datumMedAr(mote.datum)}`,
    underrubrik: `${mote.foreningNamn}. ${i.satt === 'inspelning' ? 'Inspelat i Styrsam' : 'Från en uppladdad inspelning'}, ${minuter(sek)}. Nedskriven av AI hos Berget AI i Stockholm.`,
    stycken, fot: `${mote.foreningNamn}. Utskrift av styrelsemötet ${datumMedAr(mote.datum)}.`,
  })
}
function forslagPdf(mote: Motet, i: Inspelning) {
  const f = i.forslag ?? { punkter: [], oklart: [] }
  const stycken: Stycke[] = [
    { ram: true, text: 'Skrivet av AI från inspelningen av mötet. Granska varje punkt innan protokollet blir klart. Förslaget är inget protokoll.' },
    ...f.punkter.map((p, n) => ({
      rubrik: `§ ${n + 1} ${p.rubrik}`,
      text: [p.text.trim(), ...p.beslut.map((b) => `Beslut: ${b.text}`)].filter(Boolean).join('\n') || 'Inget sades om punkten i inspelningen.',
    })),
    ...(f.oklart.length ? [{ rubrik: 'Att kontrollera', text: f.oklart.map((o) => `– ${o}`).join('\n') }] : []),
  ]
  return textPdf({
    titel: `Förslag till protokoll, styrelsemötet ${datumMedAr(mote.datum)}`,
    underrubrik: mote.foreningNamn,
    stycken, fot: `${mote.foreningNamn}. Förslag till protokoll, skrivet av AI.`,
  })
}

const pagaende = new Set<string>()
export async function bearbeta(mote: Motet, id: string) {
  if (pagaende.has(id)) return
  pagaende.add(id)
  try {
    satt(mote, { text: 'Styrsam skriver ner det som sades.', inspelning: id })
    await bakgrund
    let i = await hamta(mote, id)
    for (const d of i.delar.filter((x) => x.status !== 'klar')) {
      satt(mote, { text: i.delar.length === 1 ? 'Styrsam skriver ner det som sades.' : `Styrsam skriver ner det som sades, del ${d.nr} av ${i.delar.length}.`, inspelning: id })
      try { await skrivUtDel(id, d.nr) } catch { await vanta(3000); await skrivUtDel(id, d.nr) }
    }
    // Utskriften sparas först. Blir förslaget inte klart finns det som sades ändå under Dokument.
    if (!i.utskriftDokument) {
      satt(mote, { text: 'Utskriften sparas under Dokument.', inspelning: id })
      i = await hamta(mote, id)
      await sparaMotesdokument(mote.foreningId, id, 'utskrift', await utskriftPdf(mote, i), `Utskrift av styrelsemötet ${datumMedAr(mote.datum)}`)
    }
    if (!i.forslag) {
      satt(mote, { text: 'Styrsam gör ett förslag till protokoll av det som sades.', inspelning: id })
      await skapaProtokollforslag(id)
    }
    i = await hamta(mote, id)
    if (!i.forslagDokument) {
      satt(mote, { text: 'Förslaget sparas under Dokument.', inspelning: id })
      await sparaMotesdokument(mote.foreningId, id, 'forslag', await forslagPdf(mote, i), `Förslag till protokoll, styrelsemötet ${datumMedAr(mote.datum)}`)
    }
    satt(mote, { klart: true, inspelning: id })
  } catch (e) {
    satt(mote, { fel: felText(e), inspelning: id })
  } finally { pagaende.delete(id) }
}

// Ett nytt förslag från samma utskrift. Det gamla förslaget under Dokument läggs i papperskorgen.
async function nyttForslag(mote: Motet, i: Inspelning) {
  satt(mote, { text: 'Styrsam gör ett nytt förslag till protokoll av det som sades.', inspelning: i.id })
  try {
    await skapaProtokollforslag(i.id)
    if (i.forslagDokument) await kastaDokument(i.forslagDokument).catch(() => {})
  } catch (e) { satt(mote, { fel: `Det nya förslaget blev inte klart. Det förra finns kvar. ${felText(e)}`, inspelning: i.id }); return }
  await bearbeta(mote, i.id)
}

let pa: Promise<boolean> | null = null
const arPa = () => (pa ??= utskriftPa())

const klocka = (sek: number) => {
  const t = Math.floor(sek / 3600), m = Math.floor((sek % 3600) / 60), s = sek % 60
  return `${t ? `${t}.${String(m).padStart(2, '0')}` : m}.${String(s).padStart(2, '0')}`
}
const langdText = (sek: number) => {
  const m = Math.floor(sek / 60)
  return m < 1 ? 'under en minut' : m === 1 ? 'en minut' : `${m} minuter`
}

/* ---------------------------------------------------------------- inspelningen på mötet */

function Pagar({ l, kompakt }: { l: Live; kompakt?: boolean }) {
  const [, setTick] = useState(0)
  useEffect(() => { const t = window.setInterval(() => setTick((x) => x + 1), 1000); return () => window.clearInterval(t) }, [])
  const { meddelaFel } = useApp()
  const { pausad, bruten, tyst } = l.inspelare
  const sek = l.inspelare.sekunder
  if (l.kvar) return (
    <div data-test="inspelning-kvar">
      <p className="font-bold" role="alert">{l.ko.length === 1 ? 'En del av ljudet har inte kommit fram' : `${l.ko.length} delar av ljudet har inte kommit fram`}</p>
      <p className="mt-2 max-w-prose">Ljudet finns kvar här så länge sidan är öppen. Kontrollera internet och skicka igen.</p>
      <div className="mt-4 flex flex-wrap items-center gap-x-5 gap-y-3">
        <Knapp variant="primar" onClick={() => void avsluta()}>Skicka igen</Knapp>
        <Knapp variant="lank" onClick={() => { if (window.confirm(`Ljudet som inte har kommit fram försvinner. ${l.skickade > 0 ? 'Vill du skriva ut det som kom fram?' : 'Vill du avsluta ändå?'}`)) void avsluta(true) }}>{l.skickade > 0 ? 'Skriv ut det som kom fram' : 'Avsluta utan ljudet'}</Knapp>
      </div>
    </div>
  )
  return (
    <div data-test="inspelning-pagar">
      <p className="flex items-center gap-3 font-bold">
        <span aria-hidden="true" className={`inline-block size-3 shrink-0 rounded-full ${pausad || bruten || tyst ? 'bg-muted' : 'bg-err motion-safe:animate-pulse'}`} />
        <span>{l.avslutar ? 'Inspelningen avslutas' : bruten ? 'Mikrofonen är borta, så inget spelas in' : pausad ? 'Inspelningen är pausad' : tyst ? 'Mikrofonen ger inget ljud' : 'Mötet spelas in'}</span>
        <span className="font-serif tabular-nums" aria-hidden="true">{klocka(sek)}</span>
      </p>
      {(bruten || (tyst && !pausad)) && !l.avslutar && (
        <div className="mt-3 max-w-prose" role="alert" data-test="inspelning-mikrofon">
          <p>{bruten ? 'Den kan vara urdragen eller tagen av ett annat program. Det som redan är inspelat finns kvar.' : 'Ett telefonsamtal eller ett annat program kan ha tagit den. Hörs inget ljud igen när samtalet är slut: starta mikrofonen här.'}</p>
          <div className="mt-3"><Knapp onClick={() => { nyMikrofon().catch((e) => meddelaFel(felText(e))) }}>Starta mikrofonen igen</Knapp></div>
        </div>
      )}
      {!kompakt && !bruten && (
        <div className="mt-2 max-w-prose space-y-2 text-help text-muted">
          <p>{l.skickade === 0 ? 'Ljudet skickas i delar om fem minuter medan mötet pågår.' : l.skickade === 1 ? 'En del av ljudet har skickats.' : `${l.skickade} delar av ljudet har skickats.`} Låt sidan vara öppen tills mötet är slut. Du kan gå till andra sidor i Styrsam.</p>
          {arVisning && <p>I Prova utan konto spelas inget riktigt ljud in. Det blir en del var femtonde sekund.</p>}
        </div>
      )}
      {l.vantarNat && !l.gavUpp && !l.avslutar && <p className="mt-2 max-w-prose text-help" role="status">Ljudet väntar på internet. Det sparas här och skickas när nätet är tillbaka.</p>}
      {l.gavUpp && <p className="mt-2 max-w-prose text-help text-err" role="alert">Ljudet har inte kommit fram på en halvtimme. Det finns kvar här. Låt sidan vara öppen och kontrollera internet.</p>}
      {!l.avslutar && (
        <div className="mt-4 flex flex-wrap items-center gap-x-5 gap-y-3">
          <Knapp variant="primar" onClick={() => void avsluta()}>Avsluta inspelningen</Knapp>
          {!bruten && (pausad ? <Knapp onClick={fortsatt}>Fortsätt spela in</Knapp> : <Knapp onClick={() => void pausa()}>Pausa</Knapp>)}
        </div>
      )}
    </div>
  )
}

export function MotetsInspelning({ mote, jag, namn, kanSpelaInNu, protokollKlart, fore, anvant, forst, aviserad }: {
  mote: Motet
  jag: string
  namn: (id: string | null) => string
  // Står överst i ett eget kort, utan linjen ovanför.
  forst?: boolean
  // Spela in går bara på mötesdagen. En inspelning från en annan app kan laddas upp efteråt.
  kanSpelaInNu: boolean
  protokollKlart: boolean
  // Körs innan förslaget används, till exempel för att spara det som är skrivet i protokollet.
  fore?: () => Promise<boolean>
  anvant: (protokollId: string) => void
  // Kallelsen sa att mötet spelas in.
  aviserad?: boolean
}) {
  const { meddela, meddelaFel } = useApp()
  useLaget()
  const [lista, setLista] = useState<Inspelning[] | null>(null)
  const [filvagar, setFilvagar] = useState<Record<string, string>>({})
  const [aktiv, setAktiv] = useState<boolean | null>(null)
  const [samtycke, setSamtycke] = useState(false)
  const [igen, setIgen] = useState(false)
  const [upptagen, setUpptagen] = useState(false)
  const [tarBort, setTarBort] = useState(false)
  const [medDokument, setMedDokument] = useState(true)
  const [puls, setPuls] = useState(0)
  const fil = useRef<HTMLInputElement>(null)

  const minLive = live?.mote.id === mote.id ? live : null
  const arbete = arbeten.get(mote.id)
  const signatur = `${minLive ? 'live' : ''}|${arbete?.text ?? ''}|${arbete?.fel ?? ''}|${arbete?.klart ?? ''}`

  useEffect(() => {
    synliga.set(mote.id, (synliga.get(mote.id) ?? 0) + 1); andrat()
    return () => { synliga.set(mote.id, (synliga.get(mote.id) ?? 1) - 1); andrat() }
  }, [mote.id])
  useEffect(() => { let borta = false; arPa().then((p) => { if (!borta) setAktiv(p) }); return () => { borta = true } }, [])
  useEffect(() => {
    let borta = false
    Promise.all([hamtaInspelningar(mote.foreningId), hamtaDokument(mote.foreningId).catch(() => [])]).then(([l, d]) => {
      if (borta) return
      setLista(l.filter((x) => x.moteId === mote.id))
      setFilvagar(Object.fromEntries(d.filter((x) => !x.borttagen).map((x) => [x.id, x.filvag])))
    }, () => { if (!borta) setLista([]) })
    return () => { borta = true }
  }, [mote.foreningId, mote.id, signatur, puls])

  const senaste = lista?.[0] ?? null
  const oppna = (dok: string | null) => { const v = dok ? filvagar[dok] : undefined; if (v) void oppnaFil(v, meddelaFel); else meddelaFel('Dokumentet finns inte längre under Dokument.') }
  const klar = !!senaste?.avslutad && !!senaste.forslag && !!senaste.utskriftDokument && !!senaste.forslagDokument
  // Spelar någon annan enhet in mötet tittar sidan efter var trettionde sekund om det är slut.
  const annanEnhet = !minLive && !arbete && !!senaste?.pagar
  useEffect(() => {
    if (!annanEnhet) return
    const t = window.setInterval(() => setPuls((x) => x + 1), 30e3)
    return () => window.clearInterval(t)
  }, [annanEnhet])
  const startaFel = (e: unknown) => meddelaFel(felText(e))

  const anvand = async (id: string) => {
    setUpptagen(true)
    try {
      if (fore && !(await fore())) { setUpptagen(false); return }
      let svar = await anvandProtokollforslag(id, false)
      if ('egenText' in svar) {
        if (!window.confirm('Protokollet har redan text. Vill du byta punkterna mot förslaget? Närvaro, ordförande och justerare står kvar.')) { setUpptagen(false); return }
        svar = await anvandProtokollforslag(id, true)
      }
      if ('protokoll' in svar) { meddela('Förslaget står nu i protokollet. Granska varje punkt innan protokollet blir klart.'); anvant(svar.protokoll) }
    } catch (e) { meddelaFel(`Förslaget kom inte in i protokollet. ${felText(e)}`) }
    setUpptagen(false)
  }
  const taBort = async (i: Inspelning) => {
    setUpptagen(true)
    try { await taBortInspelning(i.id, medDokument && !!(i.utskriftDokument || i.forslagDokument)); arbeten.delete(mote.id); setTarBort(false); andrat(); setPuls((x) => x + 1); meddela('Inspelningen är borttagen.') }
    catch (e) { meddelaFel(`Den togs inte bort. ${felText(e)}`) }
    setUpptagen(false)
  }
  const fragaBort = (i: Inspelning) => {
    const dokument = [i.utskriftDokument, i.forslagDokument].filter((d) => d && filvagar[d]).length
    return (
      <div className="mt-5 max-w-prose border-t border-line pt-5" role="alert" data-test="inspelning-bort">
        <p className="font-bold">{i.forslag ? 'Ta bort det som sades på mötet?' : 'Ta bort inspelningen?'}</p>
        <p className="mt-1">{i.forslag || i.delar.some((d) => d.text) ? 'Texten och förslaget tas bort ur Styrsam och går inte att få tillbaka. Det som står i protokollet påverkas inte.' : 'Ljudet tas bort och går inte att få tillbaka.'}</p>
        {dokument > 0 && (
          <label className="mt-3 flex min-h-12 items-start gap-3">
            <input type="checkbox" className="mt-1 size-5 shrink-0 accent-[var(--c-ink)]" checked={medDokument} onChange={(e) => setMedDokument(e.target.checked)} />
            <span>Lägg också utskriften och förslaget under Dokument i papperskorgen</span>
          </label>
        )}
        <div className="mt-4 flex flex-wrap items-center gap-x-6 gap-y-3">
          <Knapp disabled={upptagen} onClick={() => void taBort(i)}>Ja, ta bort</Knapp>
          <Knapp variant="lank" onClick={() => setTarBort(false)}>Avbryt</Knapp>
        </div>
      </div>
    )
  }
  const bortKnapp = <Knapp variant="lank" disabled={upptagen} onClick={() => setTarBort(true)}>Ta bort inspelningen</Knapp>

  const rubrik = <h3 className="font-serif text-h3">Inspelning av mötet</h3>
  const ram = forst ? '' : 'mt-6 border-t border-line pt-5'
  if (lista === null || aktiv === null) return <div className={ram}>{rubrik}<p className="mt-2 text-muted">Läser in.</p></div>

  let innehall: ReactNode
  if (minLive) innehall = <div className="mt-3"><Pagar l={minLive} /></div>
  else if (arbete && !arbete.fel && !arbete.klart) {
    innehall = (
      <div className="mt-3 max-w-prose" data-test="inspelning-arbetar">
        <p role="status" className="font-bold">{arbete.text}</p>
        <p className="mt-2 text-help text-muted">Det tar några minuter för ett långt möte. Låt sidan vara öppen. Du kan gå till andra sidor i Styrsam.</p>
      </div>
    )
  } else if (arbete?.fel) {
    const id = arbete.inspelning
    innehall = (
      <div className="mt-3 max-w-prose" data-test="inspelning-fel">
        <p role="alert" className="font-bold">{arbete.fel}</p>
        <div className="mt-4 flex flex-wrap items-center gap-x-5 gap-y-3">
          {id && senaste?.id === id && senaste.avslutad && <Knapp variant="primar" disabled={upptagen} onClick={() => void bearbeta(mote, id)}>Försök igen</Knapp>}
          {id && senaste?.id === id && senaste.utskriftDokument && filvagar[senaste.utskriftDokument] && <Knapp variant="lank" onClick={() => oppna(senaste.utskriftDokument)}>Öppna utskriften</Knapp>}
          {id && senaste?.id === id && bortKnapp}
          {(!id || senaste?.id !== id) && <Knapp variant="lank" onClick={() => { arbeten.delete(mote.id); andrat() }}>Börja om</Knapp>}
        </div>
      </div>
    )
  } else if (senaste?.pagar && senaste.startadAv !== jag) {
    innehall = (
      <div className="mt-3 max-w-prose" data-test="inspelning-annan">
        <p className="flex items-center gap-3 font-bold" role="status"><span aria-hidden="true" className="inline-block size-3 shrink-0 rounded-full bg-err motion-safe:animate-pulse" />Mötet spelas in just nu av {namn(senaste.startadAv)}</p>
        <p className="mt-2 text-muted">När inspelningen är avslutad skriver Styrsam ner det som sades, och utskriften och förslaget till protokoll visas här.</p>
      </div>
    )
  } else if (senaste && !senaste.avslutad && !igen) {
    const sek = senaste.delar.reduce((s, d) => s + d.sekunder, 0)
    innehall = (
      <div className="mt-3 max-w-prose" data-test="inspelning-avbruten">
        <p className="font-bold">{senaste.pagar ? 'Du har en inspelning av mötet som inte är avslutad' : 'Inspelningen avbröts innan den avslutades'}</p>
        {senaste.pagar && <p className="mt-2">Spelar du in i en annan flik eller på en annan enhet? Avsluta den där, så kommer allt med.</p>}
        <p className="mt-2">{senaste.delar.length === 0 ? 'Inget ljud kom fram.' : `Ljud från ${langdText(sek)} kom fram.`} Det kan hända om sidan stängdes eller telefonen gick i viloläge.</p>
        <div className="mt-4 flex flex-wrap items-center gap-x-5 gap-y-3">
          {senaste.delar.length > 0 && <Knapp variant="primar" disabled={upptagen} onClick={async () => {
            setUpptagen(true)
            try { await avslutaInspelning(senaste.id, senaste.delar.length); setUpptagen(false); await bearbeta(mote, senaste.id) }
            catch (e) { setUpptagen(false); meddelaFel(felText(e)) }
          }}>Skriv ut det som kom fram</Knapp>}
          {bortKnapp}
        </div>
      </div>
    )
  } else if (senaste && senaste.avslutad && !klar && !igen) {
    innehall = (
      <div className="mt-3 max-w-prose">
        <p>Styrsam har inte skrivit ner hela inspelningen än.</p>
        <div className="mt-4 flex flex-wrap items-center gap-x-5 gap-y-3">
          <Knapp variant="primar" onClick={() => void bearbeta(mote, senaste.id)}>Skriv ut mötet</Knapp>
          {bortKnapp}
        </div>
      </div>
    )
  } else if (senaste && klar && !igen) {
    const f = senaste.forslag!
    const beslut = f.punkter.reduce((n, p) => n + p.beslut.length, 0)
    innehall = (
      <div className="mt-3" data-test="inspelning-klar">
        <p className="font-bold">Det som sades är nedskrivet</p>
        <p className="mt-1 max-w-prose">Utskriften och förslaget till protokoll ligger under Dokument. Ljudet är borttaget.</p>
        <div className="mt-3 flex flex-wrap items-center gap-x-6 gap-y-2">
          <Knapp variant="lank" onClick={() => oppna(senaste.utskriftDokument)}>Öppna utskriften</Knapp>
          <Knapp variant="lank" onClick={() => oppna(senaste.forslagDokument)}>Öppna förslaget till protokoll</Knapp>
        </div>
        <div data-ai-genererat="" className="mt-5 max-w-prose rounded-card border border-dashed border-kontroll px-4 py-3">
          <p className="text-help font-bold">Skrivet av AI. Granska innan protokollet blir klart.</p>
          <p className="mt-1">Förslaget har {f.punkter.length === 1 ? 'en punkt' : `${f.punkter.length} punkter`} och {beslut === 0 ? 'inga beslut' : beslut === 1 ? 'ett beslut' : `${beslut} beslut`}.</p>
          {f.oklart.length > 0 && (
            <>
              <p className="mt-3 font-bold">Att kontrollera</p>
              <ul className="mt-1 list-disc pl-6">{f.oklart.map((o, k) => <li key={k}>{o}</li>)}</ul>
            </>
          )}
        </div>
        <div className="mt-5 flex flex-wrap items-center gap-x-6 gap-y-3">
          {!protokollKlart && <Knapp variant="primar" disabled={upptagen} onClick={() => void anvand(senaste.id)}>Använd förslaget i protokollet</Knapp>}
          {!protokollKlart && <Knapp variant="lank" onClick={() => setIgen(true)}>Spela in eller ladda upp igen</Knapp>}
        </div>
        <div className="mt-2"><Mer om="inspelningen av mötet">
          {!protokollKlart && aktiv && <Knapp variant="lank" disabled={upptagen} onClick={() => { if (window.confirm('Vill du göra ett nytt förslag från utskriften? Det gamla förslaget läggs i papperskorgen under Dokument.')) void nyttForslag(mote, senaste) }}>Gör förslaget på nytt</Knapp>}
          {bortKnapp}
        </Mer></div>
      </div>
    )
  } else if (!aktiv) {
    innehall = <p className="mt-2 max-w-prose">Utskriften av inspelade möten är inte påslagen för Styrsam än. När den är det kan ni spela in mötet här.</p>
  } else {
    const mik = kanSpelaInNu && kanSpelaIn() && !live
    innehall = (
      <div className="mt-2 max-w-prose" data-test="inspelning-start">
        <p>Styrsam skriver ner det som sägs och gör ett förslag till protokoll när mötet är slut. Utskriften och förslaget sparas under Dokument, och bara styrelsen kan läsa dem. Ljudet tas bort när det som sades är nedskrivet.</p>
        {aviserad && <p className="mt-2 text-muted">Kallelsen sa att mötet spelas in. Fråga ändå alla i rummet innan du börjar.</p>}
        <label className="mt-4 flex min-h-12 items-start gap-3">
          <input type="checkbox" className="mt-1 size-5 shrink-0 accent-[var(--c-ink)]" checked={samtycke} onChange={(e) => setSamtycke(e.target.checked)} />
          <span>Alla som är med på mötet vet att det spelas in</span>
        </label>
        <div className="mt-4 flex flex-wrap items-center gap-x-5 gap-y-3">
          {mik && <Knapp variant="primar" ikon="mic" disabled={!samtycke} onClick={() => { setIgen(false); spelaIn(mote).catch(startaFel) }}>Spela in mötet</Knapp>}
          <label className="flex flex-wrap items-center gap-x-4 gap-y-2">
            <input ref={fil} type="file" accept="audio/*,.m4a,.mp3,.wav,.webm,.ogg,.aac" disabled={!samtycke} className="peer sr-only"
              onChange={(e) => { const x = e.target.files?.[0]; e.target.value = ''; if (x) { setIgen(false); void laddaUpp(mote, x) } }} />
            <span aria-disabled={!samtycke} className={`inline-flex min-h-12 items-center rounded-knapp border border-kontroll bg-card px-5 font-bold peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-ink ${samtycke ? 'cursor-pointer' : 'opacity-50'}`}>
              Ladda upp en inspelning
            </span>
          </label>
        </div>
        {!samtycke && <p className="mt-3 text-help text-muted">Kryssa i rutan först. Säg till i början av mötet att det spelas in.</p>}
        {!mik && kanSpelaInNu && !live && <p className="mt-3 text-help text-muted">Den här webbläsaren kan inte spela in. Spela in med telefonens röstmemo och ladda upp filen efteråt.</p>}
        {live && !minLive && <p className="mt-3 text-help text-muted">En annan inspelning pågår.</p>}
        {igen && <div className="mt-4"><Knapp variant="lank" onClick={() => setIgen(false)}>Tillbaka till den förra inspelningen</Knapp></div>}
      </div>
    )
  }
  // Protokollet är klart och inget finns kvar från inspelningen.
  if (protokollKlart && !senaste) return null
  return <div className={ram} data-test="inspelning">{rubrik}{innehall}{tarBort && senaste && fragaBort(senaste)}</div>
}

/* ---------------------------------------------------------------- raden överst när man är på en annan sida */

export function InspelningsRad() {
  const { ga } = useApp()
  useLaget()
  const dold = (moteId: string) => (synliga.get(moteId) ?? 0) > 0
  if (live && !dold(live.mote.id)) {
    return <div className="utskrift-dold border-b border-line bg-card px-5 py-3 md:px-10"><div className="mx-auto max-w-[calc(var(--innehall,48rem)-5rem)]"><Pagar l={live} kompakt /></div></div>
  }
  const a = [...arbeten.values()].find((x) => !dold(x.mote.id))
  if (!a) return null
  const stang = () => { arbeten.delete(a.mote.id); andrat() }
  return (
    <div className="utskrift-dold border-b border-line bg-card px-5 py-3 md:px-10" data-test="inspelning-rad">
      <div className="mx-auto flex max-w-[calc(var(--innehall,48rem)-5rem)] flex-wrap items-center gap-x-5 gap-y-2">
        {a.klart ? <p className="font-bold" role="status">Det som sades är nedskrivet. Utskriften och förslaget till protokoll finns under Dokument.</p>
          : a.fel ? <p className="font-bold" role="alert">Det som sades kunde inte skrivas ner. {a.fel} Öppna mötet under Styrelsemöten och tryck på Försök igen.</p>
            : <p className="font-bold" role="status">{a.text}</p>}
        {a.klart && <Knapp variant="lank" onClick={() => { stang(); ga('dokument') }}>Till Dokument</Knapp>}
        {(a.klart || a.fel) && <Knapp variant="lank" onClick={stang}>Stäng</Knapp>}
      </div>
    </div>
  )
}
