// Gissar vad ett dokument är av filnamnet, när en ny förening lägger in sina papper på en gång.
// Bara ett förslag: styrelsen ser varje rad och rättar den innan något sparas.

import { monster } from './monster.ts'

export type Gissning = { typ: string; titel: string; datum: string }

const ORD: [RegExp, string][] = [
  [/kallelse|dagordning/, 'ovrigt'],
  [/protokoll/, 'protokoll'],
  [/ansökan|ansokan|andrahand|medlemskap|överlåtelse|overlatelse/, 'ansokan'],
  [/årsredovisning|arsredovisning|bokslut|årsbokslut/, 'arsredovisning'],
  [/stadgar|stadgeändring/, 'stadgar'],
  [/energidekl/, 'energideklaration'],
  [/försäkring|forsakring/, 'forsakring'],
  [/avtal|kontrakt|överenskommelse/, 'avtal'],
  [/ritning|besiktning|ombyggnad|bygglov|\bovk\b|relationshandling/, 'ritning'],
]
const MANADER = ['januari', 'februari', 'mars', 'april', 'maj', 'juni', 'juli', 'augusti', 'september', 'oktober', 'november', 'december']

const giltigt = (ar: number, m: number, d: number): string => {
  const x = new Date(Date.UTC(ar, m - 1, d))
  return ar >= 1900 && x.getUTCMonth() === m - 1 && x.getUTCDate() === d ? x.toISOString().slice(0, 10) : ''
}

// Datumet i namnet: 2024-03-15, 20240315, 240315 eller 15 mars 2024. Bara ett årtal räcker inte, och ett datum i framtiden är något annat.
function datumI(namn: string, idag: string): { datum: string; ta: string } {
  const prov: [RegExp, (m: RegExpMatchArray) => string][] = [
    [monster(String.raw`(?<!\d)((?:19|20)\d\d)[-_. ]?(\d\d)[-_. ]?(\d\d)(?!\d)`), (m) => giltigt(+m[1], +m[2], +m[3])],
    [monster(String.raw`(?<!\d)(\d\d)(\d\d)(\d\d)(?!\d)`), (m) => giltigt(2000 + +m[1], +m[2], +m[3])],
    [monster(`(?<!\\d)(\\d{1,2})[ _-]+(${MANADER.join('|')})[ _-]+((?:19|20)\\d\\d)(?!\\d)`, 'i'), (m) => giltigt(+m[3], MANADER.indexOf(m[2].toLowerCase()) + 1, +m[1])],
  ]
  for (const [re, gor] of prov) {
    const m = namn.match(re), datum = m ? gor(m) : ''
    if (m && datum && datum <= idag) return { datum, ta: m[0] }
  }
  return { datum: '', ta: '' }
}

export function gissaDokument(filnamn: string, idag: string): Gissning {
  // Datorer från Apple delar upp å, ä och ö i två tecken. NFC sätter ihop dem igen.
  const namn = filnamn.normalize('NFC').replace(/\.[a-z0-9]{2,5}$/i, '')
  const { datum, ta } = datumI(namn, idag)
  let titel = (ta ? namn.replace(ta, ' ') : namn).replace(/[_]+/g, ' ').replace(/\s*-\s*/g, (s) => (s === '-' ? '-' : ' ')).replace(/\s+/g, ' ').replace(/^[\s.,-]+|[\s.,-]+$/g, '').trim()
  // Namn som kameran eller skrivaren har hittat på säger inget om innehållet.
  if (/^(img|dsc|dscn|pxl|scan|scanned|skanna|skannad|inskannat|dokument|document|bild|image|foto|photo|namnlös|untitled|kopia|adobe scan|camscanner)?[\s\d()-]*$/i.test(titel)) titel = ''
  const litet = titel.toLowerCase()
  const typ = ORD.find(([re]) => re.test(litet))?.[1] ?? 'ovrigt'
  if (titel) {
    titel = titel.charAt(0).toUpperCase() + titel.slice(1)
    if (datum) titel = `${titel} ${Number(datum.slice(8, 10))} ${MANADER[Number(datum.slice(5, 7)) - 1]} ${datum.slice(0, 4)}`
  }
  return { typ, titel: titel.slice(0, 200), datum }
}
