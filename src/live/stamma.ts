// Fristerna kring föreningsstämman, räknade från stämmans dag. Fristerna i lagen gäller alla
// bostadsrättsföreningar. Kallelsetiden och sista dag för motioner står i föreningens stadgar.
// Allt räknas på hela dagar i svensk tid. Inget skickas: listan blir uppgifter i Årets uppgifter.

export type Frist = {
  id: string
  text: string
  datum: string            // YYYY-MM-DD
  typ: 'mote' | 'ekonomi' | 'lag'
  grund: string            // var fristen kommer ifrån, kort
}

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

export function stammansFrister(stamma: string, kallelseVeckor: number, motionSistaDag: string | null): Frist[] {
  const f: Frist[] = []
  if (motionSistaDag) f.push({ id: 'motioner', text: 'Sista dag för motioner till stämman', datum: motionSistaDag, typ: 'mote', grund: 'Enligt stadgarna' })
  f.push({ id: 'till-revisorn', text: 'Årsredovisningen till revisorn', datum: plusDagar(stamma, -42), typ: 'ekonomi', grund: 'Senast sex veckor före stämman' })
  f.push({ id: 'kallelse-tidigast', text: 'Från den här dagen får kallelsen skickas', datum: plusDagar(stamma, -42), typ: 'mote', grund: 'Tidigast sex veckor före stämman' })
  f.push({ id: 'revisionsberattelse', text: 'Revisionsberättelsen från revisorn', datum: plusDagar(stamma, -21), typ: 'ekonomi', grund: 'Senast tre veckor före stämman' })
  f.push({ id: 'kallelse', text: 'Skicka kallelsen till stämman', datum: plusDagar(stamma, -7 * kallelseVeckor), typ: 'mote', grund: `Senast ${kallelseVeckor === 1 ? 'en vecka' : `${['', 'en', 'två', 'tre', 'fyra', 'fem', 'sex'][kallelseVeckor]} veckor`} före, enligt stadgarna` })
  f.push({ id: 'handlingar', text: 'Årsredovisning och revisionsberättelse tillgängliga för medlemmarna', datum: plusDagar(stamma, -14), typ: 'lag', grund: 'Senast två veckor före stämman' })
  f.push({ id: 'stamma', text: 'Föreningsstämma', datum: stamma, typ: 'mote', grund: '' })
  f.push({ id: 'styrelse-bolagsverket', text: 'Anmäl ändringar i styrelsen till Bolagsverket', datum: plusDagar(stamma, 14), typ: 'lag', grund: 'Snarast efter stämman' })
  f.push({ id: 'protokoll', text: 'Justerat stämmoprotokoll tillgängligt för medlemmarna', datum: plusDagar(stamma, 21), typ: 'lag', grund: 'Senast tre veckor efter stämman' })
  f.push({ id: 'ar-bolagsverket', text: 'Skicka årsredovisningen till Bolagsverket', datum: plusManad(stamma), typ: 'lag', grund: 'Inom en månad efter stämman' })
  return f.sort((a, b) => a.datum.localeCompare(b.datum) || (a.id === 'kallelse-tidigast' ? 1 : 0))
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
