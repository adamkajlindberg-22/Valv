import { filslag, lasWebbtabell, lasXlsx } from './kalkyl.ts'

// Läser bankens kontoutdrag: en textfil med kommatecken, semikolon eller tabb mellan kolumnerna, eller en Excel-fil.
// Allt sker i webbläsaren. Bara utbetalningarna skickas vidare till Styrsam: datum, belopp och bankens text.
// Insättningar och saldon lämnar aldrig datorn. Kontonummer och personnummer som går att känna igen tas bort ur texten.

export type Utbetalning = { datum: string; belopp: number; text: string }
export type Kolumnval = { datum: number; belopp: number; ut?: number; text: number[] }
export type Lasning = {
  rader: Utbetalning[]
  // Rader i filen som är insättningar, och rader som inte gick att läsa (till exempel en summarad).
  insattningar: number
  hoppade: number
  fran: string
  till: string
  summa: number
}
export type Tabell = { rubriker: string[]; rader: string[][]; val: Kolumnval | null }

export const MAX_RADER = 3000
export const MAX_DAGAR = 400

// Bankernas filer är oftast UTF-8, ibland Windows-1252. Går texten inte att läsa som UTF-8 provas den andra.
export function avkoda(bytes: Uint8Array): string {
  try {
    return new TextDecoder('utf-8', { fatal: true }).decode(bytes).replace(/^\uFEFF/, '')
  } catch {
    return new TextDecoder('windows-1252').decode(bytes)
  }
}

// Det tecken som delar flest rader i lika många kolumner.
export function hittaSkilje(text: string): string {
  const rader = text.split(/\r?\n/).filter((r) => r.trim()).slice(0, 30)
  let bast = ';', poang = -1
  for (const s of [';', '\t', ',']) {
    const antal = rader.map((r) => delaRad(r, s).length)
    const vanligast = [...new Set(antal)].map((n) => ({ n, c: antal.filter((x) => x === n).length })).sort((a, b) => b.c - a.c)[0]
    const p = vanligast && vanligast.n >= 3 ? vanligast.c * 10 + vanligast.n : 0
    if (p > poang) { poang = p; bast = s }
  }
  return bast
}

// En rad delas vid skiljetecknet. Text inom citattecken hålls ihop, och två citattecken i rad betyder ett.
export function delaRad(rad: string, skilje: string): string[] {
  const ut: string[] = []
  let cell = '', citat = false
  for (let i = 0; i < rad.length; i++) {
    const c = rad[i]
    if (citat) {
      if (c === '"' && rad[i + 1] === '"') { cell += '"'; i++ }
      else if (c === '"') citat = false
      else cell += c
    } else if (c === '"' && cell.trim() === '') { citat = true; cell = '' }
    else if (c === skilje) { ut.push(cell.trim()); cell = '' }
    else cell += c
  }
  ut.push(cell.trim())
  return ut
}

const giltigDag = (a: number, m: number, d: number) => {
  if (a < 2000 || a > 2100 || m < 1 || m > 12 || d < 1 || d > 31) return null
  const t = new Date(Date.UTC(a, m - 1, d))
  if (t.getUTCMonth() !== m - 1 || t.getUTCDate() !== d) return null
  return `${a}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`
}

// Datum som ÅÅÅÅ-MM-DD, ÅÅÅÅ/MM/DD, ÅÅÅÅMMDD, DD.MM.ÅÅÅÅ, DD/MM/ÅÅÅÅ eller DD-MM-ÅÅÅÅ. Ett klockslag efter datumet tas bort.
export function tolkaDatum(s: string): string | null {
  const t = s.trim().replace(/[T ]\d{1,2}[:.]\d{2}.*$/, '')
  let m = /^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})$/.exec(t)
  if (m) return giltigDag(+m[1], +m[2], +m[3])
  m = /^(\d{4})(\d{2})(\d{2})$/.exec(t)
  if (m) return giltigDag(+m[1], +m[2], +m[3])
  m = /^(\d{1,2})[-/.](\d{1,2})[-/.](\d{4})$/.exec(t)
  if (m) return giltigDag(+m[3], +m[2], +m[1])
  return null
}

// Belopp som -1 234,50 eller -1234.50 eller 1 234,50-. Sista kommat eller punkten före en eller två siffror är decimaltecknet.
export function tolkaBelopp(s: string): number | null {
  let t = s.trim().replace(/[\s\u00a0\u202f]/g, '').replace(/kr$|sek$/i, '').replace(/[\u2212\u2013]/g, '-')
  if (!t) return null
  let minus = false
  if (t.endsWith('-')) { minus = true; t = t.slice(0, -1) }
  if (t.startsWith('-')) { minus = !minus; t = t.slice(1) } else if (t.startsWith('+')) t = t.slice(1)
  if (!/^\d[\d.,]*$/.test(t)) return null
  const d = /[.,](\d{1,2})$/.exec(t)
  const hel = (d ? t.slice(0, d.index) : t).replace(/[.,]/g, '')
  if (!/^\d+$/.test(hel)) return null
  const n = Number(hel + (d ? '.' + d[1] : ''))
  if (!Number.isFinite(n)) return null
  return minus ? -n : n
}

const R = {
  datum: /^(bokf|transaktionsda|reskontra|datum|date|valutada)/i,
  basta: /^(bokf|reskontra|datum$|date$)/i,
  belopp: /^(belopp|summa|amount)/i,
  ut: /^(uttag|debet|utbetal|ut$)/i,
  saldo: /saldo|balance/i,
  text: /text|beskrivning|meddelande|referens|mottagare|rubrik|namn|specifikation|transaktionstyp/i,
  konto: /mottagare|konto/i,
}

// Hittar raden med rubriker och vilka kolumner som är datum, belopp och text.
export function lasTabell(text: string): Tabell | null {
  const skilje = hittaSkilje(text)
  return tabellAv(text.split(/\r?\n/).filter((r) => r.trim()).map((r) => delaRad(r, skilje)))
}

function tabellAv(alla: string[][]): Tabell | null {
  if (alla.length < 2) return null
  let start = -1
  for (let i = 0; i < Math.min(alla.length, 15); i++) {
    const r = alla[i]
    if (r.some((c) => R.datum.test(c)) && r.some((c) => R.belopp.test(c) || R.ut.test(c))) { start = i; break }
  }
  if (start >= 0) {
    const rubriker = alla[start]
    const d = rubriker.findIndex((c) => R.basta.test(c))
    const datum = d >= 0 ? d : rubriker.findIndex((c) => R.datum.test(c))
    const belopp = rubriker.findIndex((c) => R.belopp.test(c) && !R.saldo.test(c))
    const ut = rubriker.findIndex((c) => R.ut.test(c) && !R.saldo.test(c))
    const textkol = rubriker.map((c, i) => (R.text.test(c) && !R.saldo.test(c) && !R.datum.test(c) && !R.belopp.test(c) && i !== datum ? i : -1)).filter((i) => i >= 0)
    const val = datum >= 0 && (belopp >= 0 || ut >= 0) ? { datum, belopp: belopp >= 0 ? belopp : ut, ...(belopp < 0 ? { ut } : {}), text: textkol } : null
    return { rubriker, rader: alla.slice(start + 1), val }
  }
  // Inga rubriker: gissa efter innehållet. Första kolumnen med datum, sista kolumnen med både minus och belopp som inte är saldo.
  const bredd = Math.max(...alla.map((r) => r.length))
  const andel = (k: number, f: (c: string) => boolean) => alla.filter((r) => f(r[k] ?? '')).length / alla.length
  const datum = [...Array(bredd).keys()].find((k) => andel(k, (c) => tolkaDatum(c) != null) > 0.8) ?? -1
  const belopp = [...Array(bredd).keys()].find((k) => k !== datum && andel(k, (c) => tolkaBelopp(c) != null) > 0.8 && alla.some((r) => (tolkaBelopp(r[k] ?? '') ?? 0) < 0)) ?? -1
  const textkol = [...Array(bredd).keys()].filter((k) => k !== datum && k !== belopp && andel(k, (c) => /[a-zåäö]{3}/i.test(c)) > 0.5)
  return {
    rubriker: [...Array(bredd).keys()].map((k) => `Kolumn ${k + 1}`), rader: alla,
    val: datum >= 0 && belopp >= 0 ? { datum, belopp, text: textkol } : null,
  }
}

// Läser filen som den är: text, Excel eller en webbsida som banken har döpt till .xls.
export async function lasFil(bytes: Uint8Array): Promise<Tabell | { fel: string }> {
  const slag = filslag(bytes)
  if (slag === 'pdf') return { fel: 'En pdf går inte att läsa av. Ta ut kontohändelserna som CSV, text eller Excel i internetbanken.' }
  if (slag === 'gammal') return { fel: 'Filen är sparad i ett äldre Excel-format. Öppna den i kalkylprogrammet, välj Spara som och CSV eller xlsx, och välj den nya filen här.' }
  try {
    if (slag === 'text') return lasTabell(avkoda(bytes)) ?? { fel: 'Styrsam kan inte läsa filen. Kontrollera att det är kontoutdraget från banken, sparat som CSV, text eller Excel.' }
    const tabeller = (slag === 'xlsx' ? await lasXlsx(bytes) : lasWebbtabell(avkoda(bytes))).map(tabellAv).filter((t): t is Tabell => !!t)
    return tabeller.find((t) => t.val) ?? tabeller[0] ?? { fel: 'Det finns ingen tabell i filen. Kontrollera att det är kontoutdraget från banken.' }
  } catch {
    return { fel: 'Excel-filen gick inte att öppna. Ta ut kontoutdraget som CSV eller text i internetbanken i stället.' }
  }
}

// Mottagarens kontonummer behövs inte för jämförelsen, och ett personkonto är någons personnummer. Bankgiron får stå kvar.
export function rentext(rubrik: string, cell: string): string {
  const t = cell.replace(/\s+/g, ' ').trim()
  if (R.konto.test(rubrik) && /^[\d\s,.-]+$/.test(t) && t.replace(/\D/g, '').length >= 9) return ''
  return t.replace(/(^|\D)(?:19|20)?\d{2}(?:0[1-9]|1[0-2])(?:0[1-9]|[12]\d|3[01])[-+]\d{4}(?!\d)/g, '$1personnummer')
}

const dagar = (a: string, b: string) => Math.round((Date.parse(b + 'T12:00:00Z') - Date.parse(a + 'T12:00:00Z')) / 864e5)

// Plockar ut utbetalningarna. idag är dagens datum, så att en fil med framtida datum stoppas.
export function lasUtbetalningar(t: Tabell, val: Kolumnval, idag: string): Lasning | { fel: string } {
  const rader: Utbetalning[] = []
  let insattningar = 0, hoppade = 0, fran = '', till = ''
  for (const r of t.rader) {
    const datum = tolkaDatum(r[val.datum] ?? '')
    const b = val.ut != null ? tolkaBelopp(r[val.ut] ?? '') : tolkaBelopp(r[val.belopp] ?? '')
    if (!datum || (b == null && val.ut == null)) { hoppade++; continue }
    if (!fran || datum < fran) fran = datum
    if (!till || datum > till) till = datum
    // Med en egen kolumn för uttag är varje belopp där en utbetalning. Annars är utbetalningar de med minus.
    const ut = val.ut != null ? (b != null && b !== 0 ? Math.abs(b) : 0) : (b! < 0 ? -b! : 0)
    if (ut <= 0) { insattningar++; continue }
    const text = [...new Set(val.text.map((k) => rentext(t.rubriker[k] ?? '', r[k] ?? '')).filter(Boolean))].join(' ').slice(0, 140)
    rader.push({ datum, belopp: Math.round(ut * 100) / 100, text })
  }
  if (!fran) return { fel: 'Styrsam hittar inga rader med datum i filen. Kontrollera att det är kontoutdraget från banken.' }
  if (till > idag) return { fel: 'Filen har rader med datum som inte har varit än. Ta ut kontoutdraget till och med i dag.' }
  if (dagar(fran, till) > MAX_DAGAR) return { fel: 'Kontoutdraget täcker mer än tretton månader. Ta ut en kortare period från banken.' }
  if (rader.length === 0) return { fel: 'Filen har inga utbetalningar. Styrsam läser bara rader med belopp som har lämnat kontot.' }
  if (rader.length > MAX_RADER) return { fel: `Filen har ${rader.length} utbetalningar. Styrsam läser högst ${MAX_RADER} åt gången. Ta ut en kortare period.` }
  rader.sort((a, b) => a.datum.localeCompare(b.datum))
  return { rader, insattningar, hoppade, fran, till, summa: Math.round(rader.reduce((s, r) => s + r.belopp, 0) * 100) / 100 }
}

// Vad utbetalningen gäller när den inte hör till en attesterad faktura.
export type Forklaringstyp = 'bankavgift' | 'lan' | 'skatt' | 'arvode' | 'autogiro' | 'faktura_utanfor' | 'annat'
export const FORKLARING: Record<Forklaringstyp, string> = {
  bankavgift: 'Avgift till banken',
  lan: 'Ränta och amortering på föreningens lån',
  skatt: 'Skatt och avgifter till Skatteverket',
  arvode: 'Arvode eller lön',
  autogiro: 'Autogiro enligt avtal, till exempel el, vatten eller försäkring',
  faktura_utanfor: 'En faktura som inte finns i Styrsam',
  annat: 'Något annat',
}

// Gissar vad en utbetalning gäller efter bankens text. Det är bara ett förslag som styrelsen väljer själv.
export function gissaForklaring(text: string): Forklaringstyp | null {
  const t = text.toLowerCase()
  if (/skatteverket|skattekonto|\bskatt\b|arbetsgivaravg/.test(t)) return 'skatt'
  if (/r[äa]nta|amort|\bl[åa]n\b|bol[åa]n|hypotek|sbab|stadshypotek/.test(t)) return 'lan'
  if (/avgift|bankgiro ?inbet|pris bankpaket|kortavgift|\bbankkostnad/.test(t)) return 'bankavgift'
  if (/arvode|\bl[öo]n\b/.test(t)) return 'arvode'
  if (/autogiro|\bag\b/.test(t)) return 'autogiro'
  return null
}

// Utbetalningar som förklaras tillsammans: samma mottagare varje gång, även om datum och referensnummer skiljer sig.
// Säger texten inte vem som fick pengarna, som Överföring 1234, hör bara helt lika texter ihop.
const ALLMANT = /^(bg|bankgiro|bankgirot|bankgirobetalning|pg|plusgiro|överföring|overforing|girering|betalning|betalningar|internetbetalning|insättning|swish|autogiro|kortköp|kortkop|kort|internet|internetbanken|via|till|från|fran|ocr|ref|referens|faktura|fakt|nr|uttag|utbetalning|stående|egen|konto|mån|och|för|the|januari|februari|mars|april|maj|juni|juli|augusti|september|oktober|november|december|jan|feb|mar|apr|jun|jul|aug|sep|sept|okt|nov|dec|kvartal)$/
export function gruppnyckel(text: string): string {
  const hel = text.toLowerCase().replace(/\s+/g, ' ').trim()
  const bg = /(?:bg|bankgiro)[ :.]*(\d{3,4}-?\d{4})(?!\d)/.exec(hel)?.[1].replace('-', '')
  const ord = hel.replace(/[^a-zåäöéü]+/g, ' ').trim().split(' ').filter((o) => o.length >= 2 && !ALLMANT.test(o))
  if (ord.join('').length < 3) return bg ? `bg ${bg}` : hel || 'utan text'
  return [...ord, ...(bg ? [bg] : [])].join(' ')
}
