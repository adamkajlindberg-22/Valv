// Hittar fakturans uppgifter i dess text. Texten kommer ur en pdf eller ur ett foto som har lästs av i
// webbläsaren. Allt här är ett förslag som ledamoten kontrollerar mot fakturan: hellre ett tomt fält än ett
// felaktigt. Bankgiro, OCR-nummer och organisationsnummer tas därför bara med när kontrollsiffran stämmer.

import { monster } from '../monster.ts'

export type Avlast = {
  leverantor?: string; orgnr?: string; fakturanummer?: string; belopp?: string
  bankgiro?: string; ocr?: string; forfaller?: string
  // Ord som tyder på ett erbjudande eller en registrering och inte en riktig skuld. Visas som varning, fyller inget fält.
  varningsord?: string[]
}

// Bluffakturor är ofta erbjudanden förklädda till fakturor, med det viktiga i det finstilta.
const VARNINGSORD: [RegExp, string][] = [
  [/inte (?:en|nagon) faktura|ej (?:en )?faktura/, 'det står att det inte är en faktura'],
  [/erbjudande/, 'det står att det är ett erbjudande'],
  [/genom att betala|vid betalning (?:godkanner|accepterar)|betalningen innebar/, 'det står att den som betalar godkänner villkor'],
  [/\bregistrering(?!s)|\bregistret\b|katalog|\bannons|uppslagsverk/, 'det handlar om en registrering, en katalog eller en annons'],
]

// Kontrollsiffran i bankgiron, OCR-nummer och organisationsnummer räknas på samma sätt (Luhn, modulo 10).
export const kontrollsiffraStammer = (siffror: string) => {
  if (!/^\d{2,}$/.test(siffror)) return false
  let summa = 0
  let dubbla = false
  for (let i = siffror.length - 1; i >= 0; i--) {
    let n = siffror.charCodeAt(i) - 48
    if (dubbla) { n *= 2; if (n > 9) n -= 9 }
    summa += n
    dubbla = !dubbla
  }
  return summa % 10 === 0
}

// Små bokstäver utan prickar, lika lång som originalet, så att ett ställe i den ena också gäller i den andra.
const platt = (s: string) => s.toLowerCase().replace(/[åä]/g, 'a').replace(/ö/g, 'o').replace(/é/g, 'e')

const MANADER = ['jan', 'feb', 'mar', 'apr', 'maj', 'jun', 'jul', 'aug', 'sep', 'okt', 'nov', 'dec']
const iso = (ar: number, manad: number, dag: number) => {
  if (ar < 100) ar += 2000
  if (ar < 2000 || ar > 2100 || manad < 1 || manad > 12 || dag < 1) return ''
  if (dag > new Date(Date.UTC(ar, manad, 0)).getUTCDate()) return ''
  return `${ar}-${String(manad).padStart(2, '0')}-${String(dag).padStart(2, '0')}`
}
// Datum så som de står på svenska fakturor: 2026-12-30, 30.12.2026, 30/12 2026, 30 december 2026, 20261230 och 261230.
const DATUM = monster(String.raw`(\d{4})[-./](\d{1,2})[-./](\d{1,2})(?!\d)|(\d{1,2})[-./](\d{1,2})[-./ ]\s?(\d{4}|\d{2})(?!\d)|(\d{1,2})[ .]{1,2}(jan|feb|mar|apr|maj|jun|jul|aug|sep|okt|nov|dec)[a-z]*\.?\s+(\d{4})|(?<!\d)(20\d{2})(\d{2})(\d{2})(?!\d)|(?<!\d)(\d{2})(\d{2})(\d{2})(?!\d)`)
const tolkaDatum = (m: RegExpMatchArray) => {
  if (m[1]) return iso(+m[1], +m[2], +m[3])
  if (m[4]) return iso(+m[6], +m[5], +m[4])
  if (m[7]) return iso(+m[9], MANADER.indexOf(m[8]) + 1, +m[7])
  if (m[10]) return iso(+m[10], +m[11], +m[12])
  return iso(+m[13], +m[14], +m[15])
}

// Belopp: 12 480,00  12.480,00  12480.00  1 250:-  980 kr. Tusental får skiljas med mellanslag eller punkt.
const BELOPP = monster(String.raw`(?<![\p{L}\d,.\-/])(\d{1,3}(?:[ .]\d{3})+|\d+)(?:[,.](\d{2})(?!\d)|\s?(:-))?(?![\d\-/]|\s?%)`, 'u')
// Ett belopp som står under sin rubrik, och inte efter den, tas bara med när det har ören eller ":-".
// Annars kan en annan siffra på raden under tas för beloppet.
const tolkaBelopp = (m: RegExpMatchArray, under = false) => {
  if (under && m[2] === undefined && !m[3]) return ''
  const kronor = Number(m[1].replace(/[ .]/g, ''))
  if (!(kronor > 0) && !(Number(m[2]) > 0)) return ''
  if (kronor > 99999999) return ''
  return `${kronor.toLocaleString('sv-SE').replace(/[  ]/g, ' ')},${m[2] ?? '00'}`
}

const bankgiroSkrivet = (siffror: string) => `${siffror.slice(0, -4)}-${siffror.slice(-4)}`

type Rad = { text: string; platt: string }

// Ord som lästes osäkert ur ett foto är utbytta mot frågetecken. Ett värde som står intill ett sådant kan vara
// en del av något längre, till exempel början av ett belopp, och tas inte med.
const intillOsakert = (rad: string, start: number, langd: number) =>
  rad.slice(Math.max(0, start - 2), start).includes('?') || rad.slice(start + langd, start + langd + 2).includes('?')

// Letar efter ett värde efter ett nyckelord: först på samma rad, sedan under nyckelordet på de två följande
// raderna, som i en tabell där rubrikerna står över värdena.
function efter<T>(rader: Rad[], nyckel: RegExp, varde: RegExp, tolka: (m: RegExpMatchArray, under?: boolean) => T | '' | undefined): T | undefined {
  const n = new RegExp(nyckel.source, 'g')
  const v = new RegExp(varde.source, varde.flags.replace('g', '') + 'g')
  for (let i = 0; i < rader.length; i++) {
    for (const traff of rader[i].platt.matchAll(n)) {
      const start = traff.index + traff[0].length
      const rest = rader[i].platt.slice(start)
      // Samma rad: värdet ska komma direkt, inte efter ett annat ord längre bort.
      const direkt = rest.match(new RegExp('^[\\s.:#=]*(?:(?:sek|kr|den|nr|nummer|senast)\\b[\\s.:]*)*(?:' + varde.source + ')', varde.flags.replace('g', '')))
      if (direkt) {
        const inre = direkt[0].match(varde)
        const svar = inre && !intillOsakert(rest, inre.index!, inre[0].length) ? tolka(inre) : undefined
        if (svar) return svar
      }
      // Raderna under: det värde som står under nyckelordet, som i en tabell. Ett belopp står ofta högerställt
      // och börjar då inte där rubriken börjar, så det räknas som under om det överlappar rubriken eller står nära.
      const fran = traff.index, till = traff.index + traff[0].length
      for (let j = i + 1; j <= i + 2 && j < rader.length; j++) {
        if (!rader[j].platt.trim()) continue
        let bast: { glapp: number; skillnad: number; svar: T } | undefined
        for (const m of rader[j].platt.matchAll(v)) {
          if (intillOsakert(rader[j].platt, m.index, m[0].length)) continue
          const svar = tolka(m, true)
          if (!svar) continue
          const glapp = Math.max(0, Math.max(m.index, fran) - Math.min(m.index + m[0].length, till))
          const skillnad = Math.abs(m.index - fran)
          if (!bast || glapp < bast.glapp || (glapp === bast.glapp && skillnad < bast.skillnad)) bast = { glapp, skillnad, svar }
        }
        if (bast && bast.glapp <= 6) return bast.svar
      }
    }
  }
  return undefined
}

const BOLAG = /\b(ab|aktiebolag|hb|kb|handelsbolag|ek\.? ?for\.?|ekonomisk forening|kommun|ab \(publ\))(?![a-z])/
const INTE_LEVERANTOR = /\bbrf\b|bostadsrattsforening|samfallighet|\bstyrelsen\b/

export function tolkaFaktura(text: string, eget: { orgnr?: string | null } = {}): Avlast {
  // En pdf kan skriva Å som A följt av en ring. Då blir ord som Åkerman två delar, så allt sätts ihop först.
  const rader: Rad[] = text.normalize('NFC').replace(/\r/g, '').split('\n').map((r) => {
    const t = r.replace(/[\t  ]/g, ' ').trimEnd()
    return { text: t, platt: platt(t) }
  })
  const allt = rader.map((r) => r.platt).join('\n')
  const ut: Avlast = {}

  // Kodraden längst ner på en inbetalningsavi: # OCR # kronor öre kontrollsiffra > bankgiro#41#
  const avi = allt.match(/#\s*(\d[\d ]{0,28}\d)\s*#\s*(\d{1,8})\s+(\d{2})\s+\d\s*>\s*(\d{7,8})\s*#\s*4[12]\s*#/)
  if (avi) {
    const ocr = avi[1].replace(/ /g, '')
    if (kontrollsiffraStammer(ocr)) ut.ocr = ocr
    if (kontrollsiffraStammer(avi[4])) ut.bankgiro = bankgiroSkrivet(avi[4])
    const belopp = tolkaBelopp([avi[0], avi[2], avi[3]] as unknown as RegExpMatchArray)
    if (belopp) ut.belopp = belopp
  }

  const bg = (m: RegExpMatchArray) => {
    const s = m[0].replace(/\D/g, '')
    return (s.length === 7 || s.length === 8) && kontrollsiffraStammer(s) ? bankgiroSkrivet(s) : ''
  }
  ut.bankgiro ??= efter(rader, /\b(?:bankgiro(?:nr|nummer)?|bankgironr|bg)(?![a-z])/, monster(String.raw`(?<!\d)\d{3,4}\s?-\s?\d{4}(?!\d)|(?<!\d)\d{7,8}(?!\d)`), bg)
  if (!ut.bankgiro) {
    // Utan rubrik: ett enda nummer i bankgirots form med rätt kontrollsiffra, och inte ett plusgiro eller telefonnummer.
    const alla = new Set<string>()
    for (const r of rader) {
      for (const m of r.platt.matchAll(monster(String.raw`(?<![\d-])\d{3,4}-\d{4}(?![\d-])`, 'g'))) {
        if (/plusgiro|\bpg\b|tel|fax|mobil|vxl/.test(r.platt.slice(Math.max(0, m.index - 24), m.index))) continue
        const b = bg(m)
        if (b) alla.add(b)
      }
    }
    if (alla.size === 1) ut.bankgiro = [...alla][0]
  }

  ut.ocr ??= efter(rader, /\b(?:ocr(?:[- /]?(?:nr|nummer|referens))?|betalningsreferens|referensnummer|ange referens)(?![a-z])/, /\d+(?: \d+)*/, (m) => {
    const s = m[0].replace(/ /g, '')
    return s.length >= 2 && s.length <= 25 && kontrollsiffraStammer(s) ? s : ''
  })

  ut.belopp ??= efter(rader, /(?:summa|belopp|totalt?)? ?att betala|att erlagga/, BELOPP, tolkaBelopp)
    ?? efter(rader, /fakturabelopp|totalbelopp|belopp inkl\.? moms|summa inkl\.? moms|totalt inkl\.? moms/, BELOPP, tolkaBelopp)

  ut.forfaller = efter(rader, /forfallodatum|forfallodag|forfaller|betalas senast|oss tillhanda|sista betalningsda(?:g|tum)|due date/, DATUM, tolkaDatum)

  ut.fakturanummer = efter(rader, /\bfaktura ?-?(?:nr|nummer)\b\.?|\binvoice (?:no|number)\b\.?/, /[a-z0-9][a-z0-9\-/]{1,24}/, (m) => {
    // Hämtas ur originalraden, så att stora bokstäver står kvar.
    const ord = m[0]
    if (!/\d/.test(ord) || /^(?:datum|sida)/.test(ord)) return ''
    const rad = rader.find((r) => r.platt === m.input)
    return rad && m.index !== undefined ? rad.text.slice(m.index, m.index + ord.length) : ord.toUpperCase()
  })

  const egetOrgnr = (eget.orgnr ?? '').replace(/\D/g, '')
  const orgnr = (m: RegExpMatchArray) => {
    const s = m[0].replace(/\D/g, '').slice(-10)
    return s.length === 10 && Number(s[2]) >= 2 && kontrollsiffraStammer(s) && s !== egetOrgnr ? `${s.slice(0, 6)}-${s.slice(6)}` : ''
  }
  ut.orgnr = efter(rader, /\borg(?:anisations)?\.? ?(?:nr|nummer)\b\.?/, monster(String.raw`(?<!\d)\d{6}\s?-?\s?\d{4}(?!\d)`), orgnr)
  if (!ut.orgnr) {
    // Momsregistreringsnumret är organisationsnumret med SE före och 01 efter.
    const moms = allt.match(/\bse ?(\d{6}) ?-?(\d{4}) ?01\b/)
    if (moms) ut.orgnr = orgnr([moms[1] + moms[2]] as unknown as RegExpMatchArray) || undefined
  }

  // Leverantören: första bolagsnamnet som inte är föreningen själv. Osäkert, så hellre tomt.
  leta: for (const r of rader) {
    for (const m of r.platt.matchAll(new RegExp(BOLAG.source, 'g'))) {
      // Namnet är cellen kring bolagsformen: från två mellanslag före till själva bolagsformen.
      const fore = r.text.slice(0, m.index + m[0].length)
      const start = Math.max(fore.lastIndexOf('  '), fore.lastIndexOf(','), fore.lastIndexOf(':'), fore.lastIndexOf('|'))
      const namn = fore.slice(start < 0 ? 0 : start + 1).trim()
      if (INTE_LEVERANTOR.test(platt(namn))) continue
      if (namn.length >= 4 && namn.length <= 60 && /[A-Za-zÅÄÖåäö]{2}/.test(namn.replace(/\b(?:AB|HB|KB)\b/g, ''))) { ut.leverantor = namn[0].toUpperCase() + namn.slice(1); break leta }
    }
  }

  const ord = VARNINGSORD.filter(([re]) => re.test(allt)).map(([, text]) => text)
  if (ord.length > 0) ut.varningsord = ord
  for (const k of Object.keys(ut) as (keyof Avlast)[]) if (!ut[k]) delete ut[k]
  return ut
}
