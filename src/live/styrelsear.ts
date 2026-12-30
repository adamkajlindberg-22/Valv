import type { Protokoll, Uttag } from './data'
import { arsnamn } from './budget.ts'
import { raknaKontroll, type Period } from './kontroll.ts'

/* Styrelsens år: det som styrelsen har fått gjort, räknat ur det som är sparat i Styrsam. Sidan är till för
   styrelsen själv, för stämman och för de boende. Den säger aldrig mer än det som finns, och pekar inte ut någon. */

export type Rad = { id: string; antal: number; text: string; mer?: string }
export type Styrelsear = { period: Period; rader: Rad[]; huset: string[]; nyhet: { rubrik: string; text: string } | null }

const str = (v: unknown) => (v == null ? '' : String(v))
const dagAv = (v: unknown) => { const s = str(v); return s.length > 10 ? new Date(s).toLocaleDateString('sv-SE', { timeZone: 'Europe/Stockholm' }) : s }
const kr = (n: number) => `${Math.round(n).toLocaleString('sv-SE').replace(/\s/g, '\u00a0')}\u00a0kr`
const ORD = ['noll', 'en', 'två', 'tre', 'fyra', 'fem', 'sex', 'sju', 'åtta', 'nio', 'tio', 'elva', 'tolv']
const tal = (n: number, ett = false) => (n === 1 && ett ? 'ett' : ORD[n] ?? String(n))
const stor = (t: string) => t.charAt(0).toUpperCase() + t.slice(1)
const lista = (l: string[]) => (l.length < 2 ? l.join('') : `${l.slice(0, -1).join(', ')} och ${l[l.length - 1]}`)

export function raknaStyrelsear(u: Uttag, protokoll: Protokoll[], period: Period): Styrelsear {
  const inom = (v: unknown) => { const d = dagAv(v); return d !== '' && d >= period.fran && d <= period.till }
  // Börjar året i en annan månad än januari heter det 2026/2027.
  const start = Number(u.forening?.rakenskapsar_startmanad ?? 1) || 1
  const ar = arsnamn(Number(period.fran.slice(0, 4)), start)
  const rader: Rad[] = []

  const k = raknaKontroll(u, period)
  if (k.attesterade.antal > 0) rader.push({
    id: 'fakturor', antal: k.attesterade.antal,
    text: k.attesterade.antal === 1 ? 'faktura är kontrollerad och attesterad' : 'fakturor är kontrollerade och attesterade',
    mer: `Tillsammans ${kr(k.attesterade.summa)}.`,
  })
  const ringda = k.sparrar.filter((s) => s.lage === 'bekraftat').length
  const falska = k.misstankta.length
  if (ringda + falska > 0) rader.push({
    id: 'skydd', antal: ringda + falska,
    text: ringda + falska === 1 ? 'faktura stoppades tills någon hade undersökt den' : 'fakturor stoppades tills någon hade undersökt dem',
    mer: [
      ringda > 0 ? `${stor(tal(ringda))} gick vidare när någon hade kontrollerat bankgirot med leverantören.` : '',
      falska > 0 ? `${stor(tal(falska))} avvisades som misstänkt ${falska === 1 ? 'falsk' : 'falska'}, på ${kr(k.misstankta.reduce((s, m) => s + m.belopp, 0))}.` : '',
    ].filter(Boolean).join(' '),
  })

  const svar = u.arenden.filter((a) => inom(a.besvarad))
  const inomVecka = svar.filter((a) => new Date(str(a.besvarad)).getTime() - new Date(str(a.skapad)).getTime() <= 7 * 24 * 3600 * 1000).length
  if (svar.length > 0) rader.push({
    id: 'svar', antal: svar.length, text: svar.length === 1 ? 'ärende från medlemmarna har fått svar' : 'ärenden från medlemmarna har fått svar',
    // Bara när det är något att vara stolt över. Annars står antalet för sig självt.
    mer: inomVecka * 2 > svar.length ? (inomVecka === svar.length ? (svar.length === 1 ? 'Svaret kom inom en vecka.' : 'Alla fick det inom en vecka.') : `${stor(tal(inomVecka, true))} av dem inom en vecka.`) : undefined,
  })

  const provade = u.ansokningar.filter((a) => (a.status === 'beviljad' || a.status === 'nekad') && inom(a.beslut_datum)).length
  if (provade > 0) rader.push({ id: 'ansokningar', antal: provade, text: provade === 1 ? 'ansökan från en medlem är prövad' : 'ansökningar från medlemmarna är prövade' })

  const moten = protokoll.filter((p) => p.status !== 'utkast' && inom(p.datum))
  if (moten.length > 0) rader.push({ id: 'moten', antal: moten.length, text: moten.length === 1 ? 'styrelsemöte har ett färdigt protokoll' : 'styrelsemöten har färdiga protokoll' })
  const beslut = moten.reduce((n, p) => n + p.innehall.punkter.reduce((m, q) => m + q.beslut.filter((b) => b.text?.trim()).length, 0), 0)
    + u.forslag.filter((f) => f.status === 'beslutat' && inom(f.avgjort)).length
  if (beslut > 0) rader.push({ id: 'beslut', antal: beslut, text: beslut === 1 ? 'beslut är fattat och nedskrivet' : 'beslut är fattade och nedskrivna' })
  if (u.nyheter.filter((n) => inom(n.publicerad)).length > 0) {
    const n = u.nyheter.filter((x) => inom(x.publicerad)).length
    rader.push({ id: 'nyheter', antal: n, text: n === 1 ? 'nyhet har gått ut till de boende' : 'nyheter har gått ut till de boende' })
  }

  const gjort = u.underhall.filter((r) => r.genomfort === true && (start === 1 ? str(r.genomfort_ar) === ar : ar.split('/').includes(str(r.genomfort_ar)) && inom(r.andrad)))
  const bes = u.besiktningar.filter((b) => inom(b.utford))
  const atgardade = u.anmarkningar.filter((a) => inom(a.atgardad)).length
  const huset = [
    ...gjort.map((r) => `${str(r.komponent)}: ${str(r.atgard).replace(/\.$/, '')}`),
    ...bes.map((b) => `Besiktat: ${str(b.namn)}`),
    ...(atgardade > 0 ? [atgardade === 1 ? 'En anmärkning från besiktningarna är åtgärdad' : `${stor(tal(atgardade))} anmärkningar från besiktningarna är åtgärdade`] : []),
  ]

  /* Nyheten till de boende: antal och arbeten i huset. Stoppade fakturor, belopp och besiktningarnas anmärkningar
     lämnas utanför, eftersom alla med länken kan läsa. */
  const gjorde: string[] = []
  if (moten.length > 0) gjorde.push(`haft ${moten.length === 1 ? 'ett möte' : `${tal(moten.length)} möten`}`)
  if (beslut > 0) gjorde.push(`fattat ${tal(beslut, true)} beslut`)
  if (svar.length > 0) gjorde.push(`svarat på ${svar.length === 1 ? 'ett ärende' : `${tal(svar.length)} ärenden`} från er som bor här`)
  if (provade > 0) gjorde.push(`prövat ${provade === 1 ? 'en ansökan' : `${tal(provade)} ansökningar`}`)
  if (k.attesterade.antal > 0) gjorde.push(`kontrollerat ${k.attesterade.antal === 1 ? 'en faktura' : `${tal(k.attesterade.antal)} fakturor`}`)
  const arbeten = gjort.map((r) => `– ${str(r.komponent)}: ${str(r.atgard).replace(/\.$/, '')}.`)
  const nyhet = gjorde.length === 0 && arbeten.length === 0 ? null : {
    rubrik: `Det här har styrelsen gjort under ${ar}`,
    text: [
      gjorde.length > 0 ? `Under ${ar} har styrelsen ${lista(gjorde)}.` : '',
      arbeten.length > 0 ? `Det här är gjort i huset:\n${arbeten.join('\n')}` : '',
      'Har du en fråga eller något att föreslå? Skriv till oss på den här sidan.',
    ].filter(Boolean).join('\n\n'),
  }
  return { period, rader, huset, nyhet }
}
