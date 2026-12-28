// Beställ hjälp: från en felanmälan till ett färdigt mejl till den som ska laga. Styrelsen skickar det själv,
// och skriver sedan in att det är gjort. Här finns bara räkningen och texterna, prövade för sig.
import type { Handelseuppgift, Leverantor } from './data'

export type Mottagare = { id: string; namn: string; telefon: string | null; text: string }
type Typ = Handelseuppgift['typ']

// Vad felet handlar om, så att hissfirman står först när det gäller hissen.
const ORD: [Typ, RegExp][] = [
  ['hiss', /\bhiss/i], ['skadedjur', /rått|\bmöss|\bmyr|skadedjur|kackerlack|vägglus|vägglöss/i], ['las', /\blås|kodlås|\bnyckel|nycklar|porttelefon|\bdörr|\bport(en)?\b/i],
  ['vatten', /vatten|läck|\bkran|avlopp|\bstopp|toalett|dropp|\brör\b/i], ['varme', /värme|element|radiator|\bkallt\b/i], ['el', /lamp|\blyse|belysning|\bström|\bel\b|säkring|propp/i],
]
export const gissaTyp = (text: string): Typ | null => ORD.find(([, r]) => r.test(text))?.[0] ?? null

const telefonUr = (t: string) => /(\+?\d[\d\s-]{6,}\d)/.exec(t)?.[1].trim() ?? null

// De styrelsen kan ringa eller skriva till: den som passar felet först, sedan förvaltaren, de andra numren och leverantörerna.
export function mottagare(text: string, d: { uppgifter: Handelseuppgift[]; leverantorer: Pick<Leverantor, 'id' | 'namn' | 'telefon' | 'blockerad'>[]; forvaltare: string }): Mottagare[] {
  const typ = gissaTyp(text), ut: Mottagare[] = []
  const lagg = (m: Mottagare) => { const lika = (a: string) => a.toLowerCase().replace(/,.*$/, '').trim(); if (m.namn && !ut.some((x) => lika(x.namn) === lika(m.namn))) ut.push(m) }
  const ring = d.uppgifter.filter((u) => u.slag === 'ring' && u.typ !== 'forsakring')
  const rad = (u: Handelseuppgift): Mottagare => ({ id: 'n' + u.id, namn: u.rubrik, telefon: u.telefon, text: u.text ?? '' })
  if (typ) ring.filter((u) => u.typ === typ).map(rad).forEach(lagg)
  if (d.forvaltare.trim()) lagg({ id: 'forvaltare', namn: d.forvaltare.split(',')[0].trim(), telefon: telefonUr(d.forvaltare), text: 'Förvaltaren' })
  ring.map(rad).forEach(lagg)
  d.leverantorer.filter((l) => !l.blockerad).forEach((l) => lagg({ id: 'l' + l.id, namn: l.namn, telefon: l.telefon, text: '' }))
  return ut
}

export type Bestallning = { nr: string; rubrik: string; meddelande: string | null; kontakt: string | null; tak: number | null; forening: string; vem: string }
const kronor = (n: number) => `${n.toLocaleString('sv-SE').replace(/\s/g, '\u00a0')}\u00a0kronor`

export function bestallningstext(b: Bestallning): string {
  const vad = b.meddelande?.trim() || b.rubrik
  return ['Hej', '', `Vi behöver hjälp i ${b.forening}.`, '', vad, '',
    ...(b.kontakt ? [`Kontakt på plats: ${b.kontakt}`] : []),
    `Anmält som: ${b.rubrik}`, '',
    'Svara gärna med när ni kan komma.',
    ...(b.tak ? [`Blir det dyrare än ${kronor(b.tak)} ringer ni oss innan ni börjar.`] : []),
    `Skriv ärende ${b.nr} på fakturan, så vet vi vad den gäller.`, '',
    'Hälsningar', b.vem, `Styrelsen i ${b.forening}`].join('\n')
}

// Raden i händelseloggen. Första raden bär namnet, så att ärendet kan visa vem som har fått jobbet.
const BORJAN = 'Beställde hjälp av '
export const loggrad = (firma: string, tak: number | null) => `${BORJAN}${firma.trim()}${tak ? `\nVi har bett firman ringa om det blir dyrare än ${kronor(tak)}.` : ''}`
export function bestallt(handelser: { datum: string; text: string }[]): { firma: string; datum: string } | null {
  const h = handelser.filter((x) => x.text.startsWith(BORJAN)).sort((a, b) => a.datum.localeCompare(b.datum)).at(-1)
  return h ? { firma: h.text.slice(BORJAN.length).split('\n')[0], datum: h.datum } : null
}
export const tillMedlemmen = (d: { fornamn?: string; firma: string; lamnat: boolean; forening: string }) =>
  `Hej${d.fornamn ? ` ${d.fornamn}` : ''}\n\nVi har bett ${d.firma.trim()} om hjälp med det du skrev om.${d.lamnat ? ' Firman har fått ditt namn och hur de når dig.' : ''} Skriv här om det inte blir löst.\n\nHälsningar\nStyrelsen i ${d.forening}`
