/* Jämför offerter. Alla priser räknas om till samma sak, med moms, eftersom en förening betalar momsen själv.
   Styrsam pekar på det som skiljer och det som bör kontrolleras. Styrelsen väljer. */

export type Offert = {
  id: string; firma: string; orgnr: string | null; pris: number | null; moms: 'inkl' | 'exkl'; prisform: 'fast' | 'tak' | 'lopande'
  ingar: string | null; ingarInte: string | null; giltigTill: string | null; kanBorja: string | null; garanti: string | null
  fskatt: boolean; forsakring: boolean; referenser: boolean; dokumentId: string | null; inkom: string
}
export type NyOffert = Omit<Offert, 'id' | 'inkom'>
export type Arbete = {
  id: string; rubrik: string; underlag: string | null; svarSenast: string | null; prisPer: 'totalt' | 'ar'; underhallId: string | null
  valdId: string | null; valdNar: string | null; valdAv: string | null; motivering: string | null; skapad: string; offerter: Offert[]
}
export type NyttArbete = Pick<Arbete, 'rubrik' | 'underlag' | 'svarSenast' | 'prisPer' | 'underhallId'>

export const PRISFORM: Record<Offert['prisform'], string> = { fast: 'Fast pris', tak: 'Löpande räkning med takpris', lopande: 'Löpande räkning' }
const kr = (n: number) => `${Math.round(n).toLocaleString('sv-SE')}\u00a0kr`.replace(/\u202f/g, '\u00a0')
export const medMoms = (o: Pick<Offert, 'pris' | 'moms'>) => (o.pris == null ? null : o.moms === 'exkl' ? Math.round(o.pris * 1.25) : o.pris)
export const prisText = (o: Pick<Offert, 'pris' | 'moms'>, a: Pick<Arbete, 'prisPer'>) => { const p = medMoms(o); return p == null ? 'Inget pris än' : `${kr(p)}${a.prisPer === 'ar' ? ' om året' : ''}` }

export type Jamford = { offert: Offert; pris: number | null; lagst: boolean; mer: number; andel: number }
// Lägst pris först. Offerter utan pris står sist.
export function jamfor(l: Offert[]): Jamford[] {
  const priser = l.map(medMoms).filter((p): p is number => p != null)
  const min = Math.min(...priser), max = Math.max(...priser)
  return l.map((offert) => { const pris = medMoms(offert); return { offert, pris, lagst: pris != null && priser.length > 1 && pris === min, mer: pris == null ? 0 : pris - min, andel: pris == null || max <= 0 ? 0 : pris / max } })
    .sort((a, b) => (a.pris ?? Infinity) - (b.pris ?? Infinity) || a.offert.firma.localeCompare(b.offert.firma, 'sv'))
}

const samma = (t: string) => t.toLowerCase().replace(/\b(ab|hb|kb)\b/g, '').replace(/[^a-z0-9åäöé]/g, '')
const siffror = (t: string | null | undefined) => (t ?? '').replace(/\D/g, '')
// Leverantören i Styrsam som är samma firma, på organisationsnumret eller namnet.
export function kandFirma<T extends { namn: string; orgnr: string | null }>(o: Pick<Offert, 'firma' | 'orgnr'>, firmor: T[]): T | null {
  return firmor.find((f) => siffror(o.orgnr).length === 10 && siffror(f.orgnr) === siffror(o.orgnr)) ?? firmor.find((f) => samma(f.namn) !== '' && samma(f.namn) === samma(o.firma)) ?? null
}

export type Kanner = { id: string; namn: string; orgnr: string | null; blockerad: string | null }
export type Koppling = { leverantorId: string; namn: string; beskrivning: string }
export type Anmarkning = { slag: 'stopp' | 'varning' | 'info'; text: string }
// Det som är värt att veta innan man väljer, allvarligast först.
export function anmarkningar(o: Offert, alla: Offert[], d: { idag: string; firmor: Kanner[]; jav: Koppling[]; antalFakturor: (leverantorId: string) => number }): Anmarkning[] {
  const ut: Anmarkning[] = []
  const f = kandFirma(o, d.firmor)
  if (f?.blockerad) ut.push({ slag: 'stopp', text: 'Styrelsen har spärrat firman som misstänkt bedrägeri.' })
  if (f) for (const j of d.jav.filter((x) => x.leverantorId === f.id)) ut.push({ slag: 'stopp', text: `${j.namn} har uppgett en koppling till firman och ska inte vara med och välja.` })
  if (o.giltigTill && o.giltigTill < d.idag) ut.push({ slag: 'varning', text: 'Offerten har gått ut. Fråga firman om priset fortfarande gäller.' })
  const pris = medMoms(o), andra = alla.filter((x) => x.id !== o.id).map(medMoms).filter((p): p is number => p != null)
  if (pris != null && andra.length > 0) {
    const nast = Math.min(...andra)
    if (pris < nast * 0.7) ut.push({ slag: 'varning', text: `Priset är ${Math.round((1 - pris / nast) * 100)} procent lägre än nästa. Kontrollera att samma arbete ingår.` })
  }
  if (o.prisform === 'lopande') ut.push({ slag: 'varning', text: 'Priset är inte fast. Fråga efter ett fast pris eller ett takpris.' })
  if (o.ingarInte) ut.push({ slag: 'info', text: `Ingår inte: ${o.ingarInte.trim().replace(/\.$/, '')}.` })
  if (f && !f.blockerad) { const n = d.antalFakturor(f.id); if (n > 0) ut.push({ slag: 'info', text: `Ni har anlitat firman förut: ${n === 1 ? 'en faktura' : `${n} fakturor`} i Styrsam de senaste femton månaderna.` }) }
  return ut
}
export const kontrollerat = (o: Offert) => [
  { id: 'fskatt', namn: 'F-skatt', klar: o.fskatt }, { id: 'forsakring', namn: 'Ansvarsförsäkring', klar: o.forsakring }, { id: 'referenser', namn: 'Referenser', klar: o.referenser },
] as const

/* ---------------------------------------------------------------- texterna */
const MANADER = ['januari', 'februari', 'mars', 'april', 'maj', 'juni', 'juli', 'augusti', 'september', 'oktober', 'november', 'december']
const langDag = (iso: string) => `${Number(iso.slice(8, 10))} ${MANADER[Number(iso.slice(5, 7)) - 1]} ${iso.slice(0, 4)}`
const gemen = (t: string) => (/^\p{Lu}[\p{Lu}\d]/u.test(t) ? t : t.charAt(0).toLowerCase() + t.slice(1))

export function forfraganText(a: Pick<Arbete, 'rubrik' | 'underlag' | 'svarSenast' | 'prisPer'>, forening: string, avsandare: string): string {
  return [
    'Hej,', `${forening} vill ha en offert på det här arbetet:`, [a.rubrik.trim(), a.underlag?.trim()].filter(Boolean).join('\n'),
    `Skriv gärna i offerten:\n${[
      a.prisPer === 'ar' ? 'Pris per år, med moms' : 'Fast pris, med moms. Om ni inte kan lämna fast pris: ett takpris',
      'Vad som ingår, och vad som inte ingår', a.prisPer === 'ar' ? 'Avtalstid och uppsägningstid' : 'När ni kan börja och när det är klart',
      a.prisPer === 'ar' ? null : 'Garantitid', 'Hur länge offerten gäller', 'Organisationsnummer, F-skatt och ansvarsförsäkring', 'Två kunder som vi kan ringa',
    ].filter(Boolean).map((x) => `- ${x}`).join('\n')}`,
    a.svarSenast ? `Vi behöver ert svar senast ${langDag(a.svarSenast)}.` : null,
    'Hör av er om ni vill titta på plats först.', `Med vänlig hälsning\n${avsandare}\n${forening}`,
  ].filter(Boolean).join('\n\n')
}
export const nejTackText = (a: Pick<Arbete, 'rubrik'>, forening: string, avsandare: string) =>
  `Hej,\n\nTack för er offert på ”${a.rubrik.trim()}”. Styrelsen har valt en annan firma den här gången.\n\nVi sparar era uppgifter och hör gärna av oss när det är dags för något nytt.\n\nMed vänlig hälsning\n${avsandare}\n${forening}`

// Rubriken när arbetet kommer från underhållsplanen. Delen av huset skrivs bara ut om texten inte redan säger den:
// Lägga om taket, men Trapphus: byta belysningen.
export const rubrikFranPlan = (del: string, atgard: string) =>
  (atgard.toLowerCase().includes(del.toLowerCase().slice(0, 4)) ? atgard.charAt(0).toUpperCase() + atgard.slice(1) : `${del}: ${gemen(atgard)}`).slice(0, 200)

// Meningen styrelsen beslutar om, och jämförelsen som bakgrund. Går att skriva om innan frågan ställs.
export const beslutstext = (a: Pick<Arbete, 'rubrik' | 'prisPer'>, o: Offert) => {
  const p = medMoms(o)
  return `Anta offerten från ${o.firma.trim()}: ${gemen(a.rubrik)}${p == null ? '' : `, ${kr(p).replace(/\u00a0/g, ' ')}${a.prisPer === 'ar' ? ' om året' : ''} med moms`}`.slice(0, 500)
}
export function bakgrund(a: Arbete, vald: Offert | null): string {
  const rader = jamfor(a.offerter).map((j) => `${j.offert.firma}: ${prisText(j.offert, a).replace(/\u00a0/g, ' ')} med moms, ${gemen(PRISFORM[j.offert.prisform])}${j.offert.kanBorja ? `, kan börja ${gemen(j.offert.kanBorja)}` : ''}.`.replace('Inget pris än med moms, ', 'inget pris än, '))
  return [`Styrelsen har fått ${a.offerter.length === 1 ? 'en offert' : `${a.offerter.length} offerter`}:`, ...rader, ...(vald && a.motivering ? [`Skäl: ${a.motivering.trim()}`] : [])].join('\n').slice(0, 2000)
}
