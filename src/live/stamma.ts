// Fristerna kring föreningsstämman, räknade från stämmans dag, och dagordningarna att börja med.
// En bostadsrättsförening följer lagen om ekonomiska föreningar: kallelsen till en ordinarie stämma ska ut tidigast sex och
// senast fyra veckor före, om stadgarna inte tillåter kortare tid (minst två veckor). Till en extra stämma räcker två veckor,
// utom när stadgarna ska ändras eller föreningen ska upphöra eller gå ihop med en annan. En samfällighetsförening följer
// sina stadgar. Allt räknas på hela dagar i svensk tid. Inget skickas: listan blir uppgifter i Årets uppgifter.

import { lankrad, platsText } from './motesplats.ts'

export type Frist = {
  id: string
  text: string
  datum: string            // YYYY-MM-DD
  typ: 'mote' | 'ekonomi' | 'lag'
  grund: string            // var fristen kommer ifrån, kort
}
export type Slag = { extra?: boolean; samfallighet?: boolean; dagordning?: string[] }

const plusDagar = (iso: string, n: number) => {
  const d = new Date(iso + 'T12:00:00Z')
  d.setUTCDate(d.getUTCDate() + n)
  return d.toISOString().slice(0, 10)
}
const plusManad = (iso: string) => {
  const [a, m, d] = iso.split('-').map(Number)
  // En månad efter den 31 januari är den sista februari.
  const sista = new Date(Date.UTC(a, m + 1, 0)).getUTCDate()
  return `${m === 12 ? a + 1 : a}-${String(m === 12 ? 1 : m + 1).padStart(2, '0')}-${String(Math.min(d, sista)).padStart(2, '0')}`
}
const VECKOR = ['', 'en vecka', 'två veckor', 'tre veckor', 'fyra veckor', 'fem veckor', 'sex veckor']
export const veckorText = (n: number) => VECKOR[n] ?? `${n} veckor`

// Ska stämman ändra stadgarna? ”Blivit utlyst enligt stadgarna” är inte en ändring.
export const andrarStadgar = (dagordning: string[]) =>
  dagordning.some((p) => /stadgeändr|(ändr|nya|ny lydelse|anta)[^.]*\bstadg|\bstadg[^.]*ändr/i.test(p))
const upphor = (dagordning: string[]) => dagordning.some((p) => /likvidation|fusion|förenklad avveckling|upplös/i.test(p))

// Så många veckor före stämman kallelsen ska ut, om stadgarna inte säger något annat.
export const vanligaVeckor = (s: Slag) =>
  s.samfallighet ? 2 : !s.extra || andrarStadgar(s.dagordning ?? []) || upphor(s.dagordning ?? []) ? 4 : 2
export const kravsFyra = (s: Slag) => !s.samfallighet && !!s.extra && vanligaVeckor(s) === 4

export function stammansFrister(stamma: string, kallelseVeckor: number, motionSistaDag: string | null, slag: Slag = {}): Frist[] {
  const f: Frist[] = []
  const { extra = false, samfallighet = false, dagordning = [] } = slag
  const kallelsedag = plusDagar(stamma, -7 * kallelseVeckor)
  if (motionSistaDag) f.push({ id: 'motioner', text: 'Sista dag för motioner till stämman', datum: motionSistaDag, typ: 'mote', grund: 'Enligt stadgarna' })
  if (!extra) f.push(samfallighet
    ? { id: 'till-revisorn', text: 'Räkenskaperna och förvaltningsberättelsen till revisorerna', datum: plusDagar(stamma, -42), typ: 'ekonomi', grund: 'Så att revisorerna hinner. Jämför med era stadgar' }
    : { id: 'till-revisorn', text: 'Årsredovisningen till revisorn', datum: plusDagar(stamma, -42), typ: 'ekonomi', grund: 'Senast sex veckor före stämman' })
  if (!samfallighet) f.push({ id: 'kallelse-tidigast', text: 'Från den här dagen får kallelsen skickas', datum: plusDagar(stamma, -42), typ: 'mote', grund: 'Tidigast sex veckor före stämman' })
  f.push({ id: 'kallelse', text: 'Skicka kallelsen till stämman', datum: kallelsedag, typ: 'mote',
    grund: `Senast ${veckorText(kallelseVeckor)} före${samfallighet || kallelseVeckor !== vanligaVeckor(slag) ? ', enligt stadgarna' : ', om stadgarna inte säger något annat'}` })
  if (extra) f.push({ id: 'handlingar', text: 'Förslagen som stämman ska besluta om tillgängliga för medlemmarna', datum: kallelsedag, typ: 'lag', grund: 'Samma dag som kallelsen går ut' })
  else {
    f.push({ id: 'revisionsberattelse', text: samfallighet ? 'Revisionsberättelsen från revisorerna' : 'Revisionsberättelsen från revisorn', datum: plusDagar(stamma, -21), typ: 'ekonomi', grund: `Senast tre veckor före stämman${samfallighet ? ', enligt de flesta stadgar' : ''}` })
    f.push(samfallighet
      ? { id: 'handlingar', text: 'Förvaltningsberättelse, revisionsberättelse och utgifts- och inkomststat tillgängliga för medlemmarna', datum: kallelsedag, typ: 'lag', grund: 'Från kallelsen till stämman' }
      : { id: 'handlingar', text: 'Årsredovisning och revisionsberättelse tillgängliga för medlemmarna', datum: plusDagar(stamma, -14), typ: 'lag', grund: 'Senast två veckor före stämman' })
  }
  f.push({ id: 'stamma', text: extra ? 'Extra föreningsstämma' : 'Föreningsstämma', datum: stamma, typ: 'mote', grund: '' })
  if (andrarStadgar(dagordning)) f.push({ id: 'stadgar', text: samfallighet ? 'Anmäl de ändrade stadgarna till Lantmäteriet' : 'Anmäl de ändrade stadgarna till Bolagsverket', datum: plusDagar(stamma, 14), typ: 'lag', grund: 'De börjar gälla när de är registrerade' })
  if (!extra) f.push({ id: 'styrelse-anmalan', text: samfallighet ? 'Anmäl ändringar i styrelsen till Lantmäteriet' : 'Anmäl ändringar i styrelsen till Bolagsverket', datum: plusDagar(stamma, 14), typ: 'lag', grund: 'Snarast efter stämman' })
  f.push(samfallighet
    ? { id: 'protokoll', text: 'Justerat stämmoprotokoll tillgängligt för medlemmarna', datum: plusDagar(stamma, 14), typ: 'lag', grund: 'Senast två veckor efter stämman' }
    : { id: 'protokoll', text: 'Justerat stämmoprotokoll tillgängligt för medlemmarna', datum: plusDagar(stamma, 21), typ: 'lag', grund: 'Senast tre veckor efter stämman' })
  if (!samfallighet && !extra) f.push({ id: 'ar-bolagsverket', text: 'Skicka årsredovisningen till Bolagsverket', datum: plusManad(stamma), typ: 'lag', grund: 'Inom en månad efter stämman' })
  const ordning = (x: Frist) => (x.id === 'kallelse-tidigast' ? 1 : 0)
  return f.sort((a, b) => a.datum.localeCompare(b.datum) || ordning(a) - ordning(b))
}

// Dagordningen efter normalstadgarna. Föreningen jämför med sina egna stadgar.
export const DAGORDNING = [
  'Stämmans öppnande',
  'Val av ordförande vid stämman',
  'Anmälan av stämmoordförandens val av protokollförare',
  'Godkännande av röstlängd',
  'Fastställande av dagordningen',
  'Val av två personer att justera protokollet och räkna röster',
  'Fråga om stämman blivit utlyst enligt stadgarna',
  'Genomgång av styrelsens årsredovisning',
  'Genomgång av revisorns berättelse',
  'Beslut om fastställande av resultaträkningen och balansräkningen',
  'Beslut om föreningens vinst eller förlust enligt den fastställda balansräkningen',
  'Beslut om ansvarsfrihet för styrelsens ledamöter',
  'Arvoden till styrelsen och revisorerna för nästa verksamhetsår',
  'Val av styrelseledamöter och suppleanter',
  'Val av revisorer och revisorssuppleant',
  'Val av valberedning',
  'Frågor som styrelsen hänskjutit till stämman och motioner från medlemmarna',
  'Stämmans avslutande',
]
export const DAGORDNING_SAMFALLIGHET = [
  'Stämmans öppnande',
  'Val av ordförande för stämman',
  'Val av sekreterare för stämman',
  'Val av två justerare',
  'Fråga om stämman blivit utlyst enligt stadgarna',
  'Styrelsens och revisorernas berättelser',
  'Ansvarsfrihet för styrelsen',
  'Framställningar från styrelsen och motioner från medlemmarna',
  'Ersättning till styrelsen och revisorerna',
  'Styrelsens förslag till utgifts- och inkomststat samt debiteringslängd',
  'Val av styrelse, styrelseordförande och suppleanter',
  'Val av revisorer och suppleanter',
  'Fråga om val av valberedning',
  'Övriga frågor',
  'Meddelande om var stämmoprotokollet hålls tillgängligt',
  'Stämmans avslutande',
]
// På en extra stämma beslutas bara det som står i kallelsen. Den tomma raden fyller styrelsen i.
const EXTRA_FORE = ['Stämmans öppnande', 'Val av ordförande vid stämman', 'Val av protokollförare', 'Godkännande av röstlängd', 'Fastställande av dagordningen', 'Val av två personer att justera protokollet och räkna röster', 'Fråga om stämman blivit utlyst enligt stadgarna']
export const dagordningFor = (s: Slag) => (s.extra ? [...EXTRA_FORE, '', 'Stämmans avslutande'] : s.samfallighet ? DAGORDNING_SAMFALLIGHET : DAGORDNING)
export const harEgenPunkt = (punkter: string[]) => punkter.some((p) => p.trim() && !EXTRA_FORE.includes(p.trim()) && !/^stämmans avslutande/i.test(p.trim()))

export const stammansNamn = (s: Slag) => (s.extra ? 'extra föreningsstämma' : 'ordinarie föreningsstämma')
// Var medlemmarna hittar det som stämman handlar om. Står i kallelsen.
export const handlingarnaText = (s: Slag, senast: string) => (s.extra
  ? 'Stämman beslutar bara om det som står i dagordningen. Förslagen finns hos styrelsen.'
  : s.samfallighet ? 'Förvaltningsberättelsen, revisionsberättelsen och förslaget till utgifts- och inkomststat finns hos styrelsen fram till stämman.'
    : `Årsredovisningen och revisionsberättelsen finns hos styrelsen senast ${senast}.`)

// Kallelsen som text, att dela eller klistra in i ett mejl.
export function kallelseText(d: { forening: string; nar: string; plats: string | null; dagordning: string[]; motioner: { rubrik: string; inlamnadAv: string | null }[]; handlingar: string } & Slag): string {
  const motionsPunkt = d.dagordning.findIndex((p) => /motion/i.test(p))
  const punkter = d.dagordning.flatMap((p, i) => [`${i + 1}. ${p}`, ...(i === motionsPunkt ? d.motioner.map((m) => `   Motion: ${m.rubrik}${m.inlamnadAv ? `, från ${m.inlamnadAv}` : ''}`) : [])])
  return [`Kallelse till ${stammansNamn(d)}`, '', `Medlemmarna i ${d.forening} kallas till föreningsstämma ${d.nar}${d.plats ? `, ${platsText(d.plats)}` : ''}.`, ...(lankrad(d.plats) ? [lankrad(d.plats)] : []), '', 'Dagordning', ...punkter, '', d.handlingar, '', `Styrelsen i ${d.forening}`].join('\n')
}
