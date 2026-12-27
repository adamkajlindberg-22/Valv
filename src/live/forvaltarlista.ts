/* Listan till förvaltaren: vad styrelsen har attesterat, till vilket bankgiro och av vem. Styrsam skickar den inte och
   flyttar inga pengar. Styrelsen skriver ut den eller delar den själv. */
import { pappersark, skydda } from './papper.ts'

export type Attesterad = {
  id: string; leverantor: string; fakturanummer: string; belopp: number; bankgiro: string; ocr: string | null
  forfaller: string; attesterare: string[]; attesterad: string | null
}
export type Urval = 'vecka' | 'manad' | 'alla'
export const URVAL: { id: Urval; namn: string; dagar: number | null }[] = [
  { id: 'vecka', namn: 'Attesterade de senaste sju dagarna', dagar: 7 },
  { id: 'manad', namn: 'Attesterade de senaste 30 dagarna', dagar: 30 },
  { id: 'alla', namn: 'Alla attesterade i listan', dagar: null },
]

const sv = { timeZone: 'Europe/Stockholm' } as const
const svDag = (iso: string) => (iso.length > 10 ? new Date(iso).toLocaleDateString('sv-SE', sv) : iso)
const datum = (iso: string) => new Date(svDag(iso) + 'T12:00:00Z').toLocaleDateString('sv-SE', { ...sv, day: 'numeric', month: 'long', year: 'numeric' })
const tal = (n: number) => n.toLocaleString('sv-SE', { minimumFractionDigits: 2, maximumFractionDigits: 2 }).replace(/\u202f/g, '\u00a0')
const och = (l: string[]) => (l.length < 2 ? l[0] ?? '' : `${l.slice(0, -1).join(', ')} och ${l[l.length - 1]}`)

// Dagen räknas i Sverige: de senaste sju dagarna är i dag och de sex före.
export function valj<T extends Attesterad>(l: T[], urval: Urval, idag: string): T[] {
  const dagar = URVAL.find((u) => u.id === urval)!.dagar
  const fran = dagar == null ? '' : new Date(new Date(idag + 'T12:00:00Z').getTime() - (dagar - 1) * 864e5).toISOString().slice(0, 10)
  return l.filter((f) => dagar == null || (f.attesterad != null && svDag(f.attesterad) >= fran))
    .sort((a, b) => a.forfaller.localeCompare(b.forfaller) || a.leverantor.localeCompare(b.leverantor, 'sv') || a.id.localeCompare(b.id))
}
// Det kortaste urvalet som har något att visa.
export const forsta = (l: Attesterad[], idag: string): Urval => URVAL.find((u) => valj(l, u.id, idag).length > 0)?.id ?? 'alla'
// Räknas i ören, så att summan blir rätt på öret.
export const summa = (l: Attesterad[]) => l.reduce((s, f) => s + Math.round(f.belopp * 100), 0) / 100

const antal = (n: number) => (n === 1 ? 'En faktura' : `${n} fakturor`)
const av = (f: Attesterad, namn: Record<string, string>) => {
  const vem = och(f.attesterare.map((p) => namn[p] ?? 'en tidigare ledamot'))
  return `Attesterad${vem ? ` av ${vem}` : ''}${f.attesterad ? ` ${datum(f.attesterad)}` : ''}`
}
const RAD = 'Stämmer ett bankgiro här inte med det på fakturan, ring någon i styrelsen innan ni betalar.'

export function listtext(l: Attesterad[], namn: Record<string, string>, forening: string, idag: string): string {
  return [`Attesterade fakturor, ${forening}, ${datum(idag)}`,
    ...l.map((f) => [`${f.leverantor}, faktura ${f.fakturanummer}`, `${tal(f.belopp)} kr, förfaller ${datum(f.forfaller)}`,
      `Bankgiro ${f.bankgiro}${f.ocr ? `, OCR eller meddelande ${f.ocr}` : ''}`, `${av(f, namn)}`].join('\n')),
    `${antal(l.length)}, ${tal(summa(l))} kr tillsammans.`, RAD].join('\n\n')
}

const STIL = 'table{width:100%;border-collapse:collapse;margin:0 0 5mm;font-size:10.5pt}th{font-weight:400;color:#444;font-size:10pt;text-align:left}td,th{padding:1.4mm 4mm 1.4mm 0;border-bottom:.5pt solid #DDDCD5;vertical-align:baseline}td:last-child,th:last-child{text-align:right;padding-right:0}td{font-variant-numeric:tabular-nums}thead{display:table-header-group}tr{break-inside:avoid}td small{display:block;color:#444;font-size:9.5pt}.nr{white-space:nowrap}.sum td{font-weight:620;border-bottom:1pt solid #161B24}'
export function listpapper(l: Attesterad[], namn: Record<string, string>, forening: string, idag: string): string {
  const rad = (f: Attesterad) => `<tr><td>${skydda(f.leverantor)}<small>Faktura ${skydda(f.fakturanummer)}. ${skydda(av(f, namn))}.</small></td>`
    + `<td><span class="nr">${skydda(f.bankgiro)}</span>${f.ocr ? `<small>${skydda(f.ocr)}</small>` : ''}</td><td class="nr">${svDag(f.forfaller)}</td><td class="nr">${tal(f.belopp)}</td></tr>`
  return pappersark({ titel: `Attesterade fakturor, ${forening}`, forening, hoger: datum(idag), extra: STIL,
    kropp: `<h1>Attesterade fakturor</h1><p>Styrelsen har attesterat fakturorna i listan. De får betalas till bankgirot som står här.</p>
<table><thead><tr><th>Leverantör</th><th>Bankgiro och OCR</th><th>Förfaller</th><th>Kronor</th></tr></thead><tbody>${l.map(rad).join('')}
<tr class="sum"><td colspan="3">Summa för ${l.length === 1 ? 'en faktura' : `${l.length} fakturor`}</td><td class="nr">${tal(summa(l))}</td></tr></tbody></table>
<p>${RAD}</p>` })
}
