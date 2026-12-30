import type { Ansokan } from './ansokan'
import { lgh } from './lgh.ts'
import { platsnamn, type Allt as Platser } from './platser.ts'
import type { Arbete } from './offert'
import type { Arsuppgift, Besiktning, Forslag, Lan, LiveAvtal, LiveBeslut, LiveFaktura, Mote, Stamma } from './data'

// Allt i Styrsam som har ett datum, samlat i en lista. Inget nytt sparas: varje rad kommer från sin egen sida,
// och ändras den där ändras den här. Kalenderfilen följer RFC 5545 och öppnas i telefonens eller datorns kalender.
export type Kallor = { f: LiveFaktura[]; b: LiveBeslut[]; av: LiveAvtal[]; ar: Arsuppgift[]; mo: Mote[]; st: Stamma[]; bes: Besiktning[]; fs: Forslag[]; lan: Lan[]; of: Arbete[]; ans?: Ansokan[]; pl?: Platser | null
  // Betalar styrelsen själv? Null betyder att ingen har svarat.
  sjalv?: boolean | null }
export type Slag = 'faktura' | 'beslut' | 'avtal' | 'aret' | 'mote' | 'stamma' | 'besiktning' | 'forslag' | 'lan' | 'offert' | 'ansokan' | 'plats'
export type Handelse = {
  id: string; slag: Slag; sida: string; datum: string
  tid?: string; plats?: string; oppna?: string
  titel: string; text: string
  ansvarigId?: string | null
}

const kronor = (n: number) => `${n.toLocaleString('sv-SE', Number.isInteger(n) ? {} : { minimumFractionDigits: 2, maximumFractionDigits: 2 })}\u00a0kr`

export function kommande(k: Kallor, idag: string): Handelse[] {
  const ut: Handelse[] = []
  for (const x of k.f) {
    if (x.betald || x.status === 'avvisad' || (x.status === 'attesterad' && x.blockerad)) continue
    // Betalar förvaltaren markeras fakturan aldrig som betald här. Då vet Styrsam inte om den är sen, och säger det inte.
    if (x.status === 'attesterad' && k.sjalv !== true && x.forfaller < idag) continue
    ut.push({ id: x.id, slag: 'faktura', sida: 'ekonomi', datum: x.forfaller, titel: `${x.leverantor}, ${kronor(x.belopp)}`,
      text: x.status === 'attesterad' ? (k.sjalv === false ? 'Fakturan är attesterad. Förvaltaren betalar den.' : 'Fakturan är attesterad och ska vara betald.') : x.status === 'sparrad' ? 'Fakturan förfaller men är spärrad.' : 'Fakturan förfaller och väntar på attest.' })
  }
  for (const x of k.b) if (x.uppfoljning) ut.push({ id: x.id, slag: 'beslut', sida: 'beslut', datum: x.uppfoljning, titel: x.text, text: 'Beslutet ska följas upp.', ansvarigId: x.ansvarigId })
  // En dag för uppsägning som har passerat går inte att göra något åt längre, så den visas inte som försenad.
  for (const x of k.av) {
    const datum = x.uppsagd ? null : x.forlangs ? x.sagUppSenast : x.loperTill
    if (datum && datum >= idag) ut.push({ id: x.id, slag: 'avtal', sida: 'dokument', datum, titel: `Avtalet med ${x.motpart}`, text: x.forlangs ? 'Sista dagen att säga upp avtalet.' : 'Avtalet löper ut.' })
  }
  for (const x of k.ar) {
    // Stämman har en egen rad med klockslag och plats.
    if (/stämma/i.test(x.text) && k.st.some((s) => s.datum === x.datum)) continue
    ut.push({ id: x.id, slag: 'aret', sida: 'aret', datum: x.datum, titel: x.text, text: 'Ska vara klart.', ansvarigId: x.ansvarigId })
  }
  for (const x of k.mo) if (x.planerat && x.datum >= idag) ut.push({ id: x.id, slag: 'mote', sida: 'moten', datum: x.datum, tid: x.tid, plats: x.plats || undefined, titel: 'Styrelsemöte', text: x.kallelseSkickad ? 'Kallelsen är skickad.' : 'Kallelsen är inte skickad än.' })
  for (const x of k.st) if (x.datum >= idag) ut.push({ id: x.id, slag: 'stamma', sida: 'stamma', datum: x.datum, tid: x.tid, plats: x.plats ?? undefined, titel: x.extra ? 'Extra föreningsstämma' : 'Föreningsstämma', text: x.kallelseSkickad ? 'Kallelsen är skickad.' : 'Kallelsen är inte skickad än.' })
  for (const x of k.bes) if (x.nasta) ut.push({ id: x.id, slag: 'besiktning', sida: 'besiktningar', datum: x.nasta, titel: x.namn, text: 'Nästa besiktning senast den här dagen.' })
  for (const x of k.fs) if (x.status === 'oppet') ut.push({ id: x.id, slag: 'forslag', sida: 'forslag', datum: x.svaraSenast, titel: x.text, text: 'Sista dagen att svara på frågan.' })
  for (const x of k.lan) if (x.bundenTill) ut.push({ id: x.id, slag: 'lan', sida: 'lan', datum: x.bundenTill, titel: `${x.namn}, ${kronor(x.belopp)}`, text: 'Räntan är bunden till den här dagen.' })
  // Så länge styrelsen inte har valt: sista svarsdagen, och dagen då en offert slutar gälla.
  for (const x of k.of) if (!x.valdId) {
    if (x.svarSenast && x.svarSenast >= idag) ut.push({ id: x.id, slag: 'offert', sida: 'offerter', datum: x.svarSenast, titel: x.rubrik, text: 'Sista dagen för firmorna att lämna offert.' })
    for (const o of x.offerter) if (o.giltigTill && o.giltigTill >= idag) ut.push({ id: o.id, slag: 'offert', sida: 'offerter', datum: o.giltigTill, titel: `Offerten från ${o.firma}`, text: `${x.rubrik}. Offerten gäller till den här dagen.` })
  }
  // Ansökningar: sista dagen att svara, dagen en uthyrning tar slut och dagen ett bygge ska vara klart. Kalendern delas ibland, så inga namn.
  for (const x of k.ans ?? []) {
    const rad = { id: x.id, slag: 'ansokan' as const, sida: 'ansokningar', oppna: x.id }
    if ((x.status === 'ny' || x.status === 'kompletteras') && x.svarSenast) ut.push({ ...rad, datum: x.svarSenast, titel: `Svara på ansökan från ${lgh(x.lagenhet)}`, text: 'Sista dagen att svara på ansökan.' })
    if (x.status === 'beviljad' && !x.avslutad && x.till && x.slag === 'andrahand') ut.push({ ...rad, datum: x.till, titel: `Uthyrningen av ${lgh(x.lagenhet)} tar slut`, text: 'Tillståndet gäller till och med den här dagen.' })
    if (x.status === 'beviljad' && !x.avslutad && x.till && x.slag === 'ombyggnad') ut.push({ ...rad, datum: x.till, titel: `Ombyggnaden i ${lgh(x.lagenhet)} ska vara klar`, text: 'Be om intygen när arbetet är färdigt.' })
  }
  // Platser: sista dagen att svara på ett erbjudande, och dagen en plats lämnas.
  for (const x of k.pl?.ko ?? []) { const p = x.status === 'erbjuden' ? k.pl!.platser.find((y) => y.id === x.platsId) : null; if (p && x.svaraSenast) ut.push({ id: x.id, slag: 'plats', sida: 'platser', oppna: p.id, datum: x.svaraSenast, titel: platsnamn(p), text: 'Sista dagen att svara på erbjudandet om platsen.' }) }
  for (const x of k.pl?.innehav ?? []) { const p = k.pl!.platser.find((y) => y.id === x.platsId); if (p && x.till && x.till >= idag) ut.push({ id: x.id, slag: 'plats', sida: 'platser', oppna: p.id, datum: x.till, titel: platsnamn(p), text: 'Sista dagen för den som har platsen nu.' }) }
  return ut.sort((a, b) => a.datum.localeCompare(b.datum) || (a.tid ?? '').localeCompare(b.tid ?? '') || a.titel.localeCompare(b.titel, 'sv'))
}

export const plusDagar = (iso: string, n: number) => { const d = new Date(iso + 'T12:00:00Z'); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10) }
const MANADER = ['januari', 'februari', 'mars', 'april', 'maj', 'juni', 'juli', 'augusti', 'september', 'oktober', 'november', 'december']
export const manadsnamn = (iso: string) => MANADER[Number(iso.slice(5, 7)) - 1]

// Grupperna på sidan: det som har passerat, de närmaste sju dagarna och sedan månad för månad.
export function grupper(l: Handelse[], idag: string): { namn: string; sen: boolean; rader: Handelse[] }[] {
  const ut: { namn: string; sen: boolean; rader: Handelse[] }[] = []
  const vecka = plusDagar(idag, 7)
  for (const h of l) {
    const sen = h.datum < idag
    const manad = manadsnamn(h.datum)
    const namn = sen ? 'Dagen har passerat' : h.datum <= vecka ? 'De närmaste sju dagarna'
      : `${h.datum.slice(0, 7) === idag.slice(0, 7) || h.datum.slice(0, 7) === vecka.slice(0, 7) ? 'Senare i ' : ''}${manad}${h.datum.slice(0, 4) !== idag.slice(0, 4) ? ` ${h.datum.slice(0, 4)}` : ''}`
    const visat = namn.charAt(0).toUpperCase() + namn.slice(1)
    const sista = ut[ut.length - 1]
    if (sista?.namn === visat) sista.rader.push(h)
    else ut.push({ namn: visat, sen, rader: [h] })
  }
  return ut
}

/* ---------------------------------------------------------------- kalenderfilen */
const fly = (t: string) => t.replace(/\\/g, '\\\\').replace(/;/g, '\\;').replace(/,/g, '\\,').replace(/\r?\n/g, '\\n')
// En rad får vara högst 75 byte. Längre rader viks, och å, ä och ö får aldrig delas mitt itu.
function vik(rad: string): string {
  const kod = new TextEncoder()
  let ut = '', langd = 0
  for (const c of rad) {
    const n = kod.encode(c).length
    if (langd + n > 74) { ut += '\r\n '; langd = 1 }
    ut += c; langd += n
  }
  return ut
}
const utanStreck = (iso: string) => iso.replace(/-/g, '')
// Tiderna står i svensk tid. Kalendern får dem i världstid, så att de blir rätt också när sommartiden byts.
function varldstid(datum: string, tid: string): string {
  const gissning = new Date(`${datum}T${tid}:00Z`)
  const visad = new Date(gissning.toLocaleString('en-US', { timeZone: 'Europe/Stockholm' }))
  const utc = new Date(gissning.toLocaleString('en-US', { timeZone: 'UTC' }))
  return new Date(gissning.getTime() - (visad.getTime() - utc.getTime())).toISOString().replace(/[-:]|\.\d{3}/g, '')
}
export function kalenderfil(l: Handelse[], forening: string, nu: Date): string {
  const stampel = nu.toISOString().replace(/[-:]|\.\d{3}/g, '')
  const rader = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Styrsam//Kommande//SV', 'CALSCALE:GREGORIAN', 'METHOD:PUBLISH']
  for (const h of l) {
    rader.push('BEGIN:VEVENT', `UID:${h.slag}-${h.id}@styrsam`, `DTSTAMP:${stampel}`)
    if (h.tid) {
      const start = varldstid(h.datum, h.tid)
      rader.push(`DTSTART:${start}`, 'DURATION:PT2H')
    } else rader.push(`DTSTART;VALUE=DATE:${utanStreck(h.datum)}`, `DTEND;VALUE=DATE:${utanStreck(plusDagar(h.datum, 1))}`, 'TRANSP:TRANSPARENT')
    rader.push(`SUMMARY:${fly(h.titel)}`, `DESCRIPTION:${fly(`${h.text}\n${forening}, från Styrsam`)}`)
    if (h.plats) rader.push(`LOCATION:${fly(h.plats)}`)
    rader.push('END:VEVENT')
  }
  rader.push('END:VCALENDAR')
  return rader.map(vik).join('\r\n') + '\r\n'
}
