// Exempelförening för demo, design och test: Brf Linden.
// 42 lägenheter, byggd 1962, fem ledamöter och två suppleanter.
// Alla namn, nummer och belopp är påhittade.

export const IDAG = new Date(2026, 11, 8) // 8 december 2026, demons "idag"

export const forening = {
  namn: 'Brf Linden',
  monogram: 'BL',
  orgnr: '769600-1962',
  typ: 'Bostadsrättsförening',
  adress: 'Lindvägen 4–8, Västerås',
  byggar: 1962,
  lagenheter: 42,
  rakenskapsar: 'Kalenderår',
  firmateckning: 'Två ledamöter i förening',
}

export type Roll = 'Ordförande' | 'Sekreterare' | 'Kassör' | 'Ledamot' | 'Suppleant'
export type Person = { id: string; namn: string; fornamn: string; roll: Roll; firmatecknare: boolean; mandatTill: string }

export const styrelse: Person[] = [
  { id: 'p1', namn: 'Birgitta Holm', fornamn: 'Birgitta', roll: 'Ordförande', firmatecknare: true, mandatTill: 'Stämman 2027' },
  { id: 'p2', namn: 'Erik Sandberg', fornamn: 'Erik', roll: 'Sekreterare', firmatecknare: true, mandatTill: 'Stämman 2028' },
  { id: 'p3', namn: 'Anna Ek', fornamn: 'Anna', roll: 'Kassör', firmatecknare: true, mandatTill: 'Stämman 2027' },
  { id: 'p4', namn: 'Johan Nilsson', fornamn: 'Johan', roll: 'Ledamot', firmatecknare: false, mandatTill: 'Stämman 2028' },
  { id: 'p5', namn: 'Leila Haddad', fornamn: 'Leila', roll: 'Ledamot', firmatecknare: false, mandatTill: 'Stämman 2027' },
  { id: 'p6', namn: 'Per Åström', fornamn: 'Per', roll: 'Suppleant', firmatecknare: false, mandatTill: 'Stämman 2027' },
  { id: 'p7', namn: 'Maria Lund', fornamn: 'Maria', roll: 'Suppleant', firmatecknare: false, mandatTill: 'Stämman 2027' },
]
export const anvandare = styrelse[0]

export type Att = { id: string; rubrik: string; text: string; fran: string; knapp: string; mal: string; ton?: 'varning' }
export const attGora: Att[] = [
  {
    id: 'a1',
    rubrik: 'Justera protokollet från 17 november',
    text: 'Erik och Anna har signerat. Du är sist, sedan är protokollet klart.',
    fran: 'Mötesrummet',
    knapp: 'Läs och justera',
    mal: 'justering',
  },
  {
    id: 'a2',
    rubrik: 'Kontrollera nytt bankgiro',
    text: 'Lyftkraft Hiss AB har ett annat bankgiro på sin senaste faktura än tidigare. Ring dem på numret i avtalet innan fakturan attesteras.',
    fran: 'Bedrägerivakten',
    knapp: 'Se vad som ändrats',
    mal: 'ekonomi',
    ton: 'varning',
  },
  {
    id: 'a3',
    rubrik: 'Ta ställning till städavtalet',
    text: 'Avtalet med Lindgrens Fastighetsservice förlängs med ett år om det inte sägs upp senast 31 december.',
    fran: 'Avtalskollen',
    knapp: 'Läs avtalet',
    mal: 'minne',
  },
]

export const nastaMote = {
  rubrik: 'Styrelsemöte',
  datum: new Date(2026, 11, 15, 18, 30),
  plats: 'Föreningslokalen, Lindvägen 6',
  svar: { kommer: 5, ledamoter: 5, kravs: 3 },
  dagordning: [
    'Mötets öppnande',
    'Val av justerare',
    'Beslutsförhet',
    'Föregående protokoll',
    'Ekonomi: utfall januari–november',
    'Budget och årsavgift 2027',
    'Stambyte: offert från Mälarrör AB',
    'Övriga frågor',
    'Mötets avslutande',
  ],
  jav: { punkt: 7, person: 'Johan Nilsson', skal: 'Johans svåger är delägare i Mälarrör AB.' },
}

export const senasteBeslut = {
  paragraf: '§ 6',
  datum: '17 november',
  text: 'Belysningen i trapphusen byts till LED med närvarostyrning.',
  ansvarig: 'Johan Nilsson',
  uppfoljning: '17 februari 2027',
}

// Protokollutkastet som "skrivs" efter inspelningen av mötet 15 december.
export const protokollUtkast = [
  { p: '§ 1', rubrik: 'Mötets öppnande', text: 'Ordföranden Birgitta Holm öppnade mötet klockan 18.32.' },
  { p: '§ 2', rubrik: 'Val av justerare', text: 'Anna Ek valdes att jämte ordföranden justera protokollet.' },
  { p: '§ 3', rubrik: 'Beslutsförhet', text: 'Fem av fem ledamöter var närvarande. Styrelsen konstaterades vara beslutsför.' },
  { p: '§ 4', rubrik: 'Föregående protokoll', text: 'Protokollet från 17 november lades till handlingarna.' },
  { p: '§ 5', rubrik: 'Ekonomi', text: 'Kassören redogjorde för utfallet januari–november. Kostnaderna för el och reparationer ligger över budget. Övriga poster följer budget.' },
  { p: '§ 6', rubrik: 'Budget och årsavgift 2027', text: 'Styrelsen beslutade att anta budgeten för 2027 och att höja årsavgiften med 4 procent från 1 april 2027.' },
  { p: '§ 7', rubrik: 'Stambyte', text: 'Johan Nilsson anmälde jäv och deltog inte i ärendet. Styrelsen beslutade att begära ytterligare två offerter innan beslut fattas.' },
  { p: '§ 8', rubrik: 'Mötets avslutande', text: 'Ordföranden tackade för visat intresse och avslutade mötet klockan 19.48.' },
]

export const justering = {
  mote: 'Styrelsemöte 17 november 2026',
  paragrafer: 9,
  beslut: [
    'Ny trappbelysning med LED och närvarostyrning, högst 85 000 kronor.',
    'Uppdrag till kassören att ta in två offerter på snöröjning.',
    'Andrahandsuthyrning av lägenhet 1104 godkänns till 31 december 2027.',
  ],
  signerare: [
    { namn: 'Erik Sandberg', roll: 'Protokollförare', klar: '18 november' },
    { namn: 'Anna Ek', roll: 'Justerare', klar: '19 november' },
    { namn: 'Birgitta Holm', roll: 'Ordförande', klar: null as string | null },
  ],
}

export type Dok = { typ: string; namn: string; ar: number }
export const dokument: Dok[] = [
  { typ: 'Protokoll', namn: 'Styrelsemöte 17 november', ar: 2026 },
  { typ: 'Protokoll', namn: 'Styrelsemöte 13 oktober', ar: 2026 },
  { typ: 'Protokoll', namn: 'Föreningsstämma 21 maj', ar: 2026 },
  { typ: 'Avtal', namn: 'Städning, Lindgrens Fastighetsservice', ar: 2024 },
  { typ: 'Avtal', namn: 'Hisservice, Lyftkraft Hiss AB', ar: 2020 },
  { typ: 'Avtal', namn: 'Fastighetsförsäkring', ar: 2026 },
  { typ: 'Stadgar', namn: 'Stadgar, registrerade 2019', ar: 2019 },
  { typ: 'Årsredovisning', namn: 'Årsredovisning 2025', ar: 2025 },
  { typ: 'Årsredovisning', namn: 'Årsredovisning 2024', ar: 2024 },
  { typ: 'Underhållsplan', namn: 'Underhållsplan 2024–2073', ar: 2024 },
  { typ: 'Besiktning', namn: 'OVK, ventilationskontroll', ar: 2021 },
  { typ: 'Besiktning', namn: 'Energideklaration', ar: 2019 },
]
export const dokTyper = ['Protokoll', 'Avtal', 'Stadgar', 'Årsredovisning', 'Underhållsplan', 'Besiktning']

export type Svar = { fragor: string[]; svar: string; kallor: string[] }
// Fråga Valv svarar bara med det som står i föreningens dokument, alltid med källa.
export const kunskap: Svar[] = [
  {
    fragor: ['städ', 'städavtal', 'uppsägning', 'lindgren'],
    svar: 'Städavtalet med Lindgrens Fastighetsservice gäller till 31 mars 2027 och har tre månaders uppsägningstid. Vill ni avsluta det måste uppsägningen nå dem senast 31 december 2026. Annars förlängs det med ett år.',
    kallor: ['Avtal: Städning, Lindgrens Fastighetsservice, punkt 4', 'Avtalskollen'],
  },
  {
    fragor: ['andra hand', 'andrahand', 'uthyrning', 'hyra ut'],
    svar: 'Uthyrning i andra hand kräver styrelsens samtycke. Styrelsen har bestämt att samtycke ges för högst ett år i taget, och att skälet ska framgå av ansökan.',
    kallor: ['Stadgar, registrerade 2019, § 38', 'Protokoll styrelsemöte 14 mars 2025, § 8'],
  },
  {
    fragor: ['stam', 'stambyte', 'rör', 'avlopp'],
    svar: 'Stammarna är original från 1962. Underhållsplanen har stambytet år 2029, beräknat till 14,2 miljoner kronor. Styrelsen har ännu inte fattat något beslut.',
    kallor: ['Underhållsplan 2024–2073, komponent 3.1', 'Protokoll styrelsemöte 13 oktober 2026, § 7'],
  },
  {
    fragor: ['beslutsför', 'beslutsföra', 'närvarande', 'quorum'],
    svar: 'Styrelsen är beslutsför när fler än hälften av ledamöterna är närvarande, alltså minst tre av fem. En suppleant som träder in för en ledamot räknas med.',
    kallor: ['Stadgar, registrerade 2019, § 27'],
  },
  {
    fragor: ['firmatecknare', 'firmateckning', 'teckna', 'skriva under'],
    svar: 'Föreningen tecknas av två ledamöter i förening. Just nu är det Birgitta Holm, Erik Sandberg och Anna Ek som är registrerade, och två av dem skriver under tillsammans.',
    kallor: ['Bolagsverket, hämtat 1 december 2026'],
  },
  {
    fragor: ['avgift', 'årsavgift', 'höja'],
    svar: 'Årsavgiften höjdes senast med 3 procent från 1 april 2026. Budgeten för 2027 behandlas på mötet 15 december.',
    kallor: ['Protokoll styrelsemöte 14 november 2025, § 5', 'Kallelse styrelsemöte 15 december 2026'],
  },
]
export const forslagFragor = ['När måste vi säga upp städavtalet?', 'Får man hyra ut i andra hand?', 'När ska stammarna bytas?']

export type Handelse = { datum: Date; namn: string; typ: 'lag' | 'mote' | 'avtal' | 'hus' }
export const arshjul: Handelse[] = [
  { datum: new Date(2026, 11, 15), namn: 'Styrelsemöte: budget och avgift', typ: 'mote' },
  { datum: new Date(2026, 11, 31), namn: 'Sista dag att säga upp städavtalet', typ: 'avtal' },
  { datum: new Date(2027, 0, 20), namn: 'Genomgång av behörigheter i banken', typ: 'lag' },
  { datum: new Date(2027, 1, 12), namn: 'Hissbesiktning', typ: 'hus' },
  { datum: new Date(2027, 2, 15), namn: 'Bokslut klart till revisorn', typ: 'lag' },
  { datum: new Date(2027, 3, 29), namn: 'Kallelse till stämman skickas', typ: 'lag' },
  { datum: new Date(2027, 4, 20), namn: 'Föreningsstämma', typ: 'mote' },
  { datum: new Date(2027, 4, 27), namn: 'Konstituerande styrelsemöte', typ: 'mote' },
  { datum: new Date(2027, 5, 10), namn: 'OVK, ventilationskontroll', typ: 'hus' },
  { datum: new Date(2027, 6, 31), namn: 'Årsredovisningen registrerad hos Bolagsverket', typ: 'lag' },
  { datum: new Date(2027, 6, 1), namn: 'Påminnelse: försäkringen förnyas 1 oktober', typ: 'avtal' },
  { datum: new Date(2027, 9, 12), namn: 'Budgetarbete börjar', typ: 'mote' },
]

export type Underhall = { ar: number; namn: string; kostnad: number; klart?: boolean }
export const underhall: Underhall[] = [
  { ar: 2019, namn: 'Ny hisskorg och styrsystem', kostnad: 1.1, klart: true },
  { ar: 2021, namn: 'Balkongrenovering', kostnad: 2.6, klart: true },
  { ar: 2024, namn: 'Ny underhållsplan upprättad', kostnad: 0.1, klart: true },
  { ar: 2027, namn: 'Fönster mot gården renoveras', kostnad: 1.8 },
  { ar: 2028, namn: 'Takomläggning', kostnad: 2.4 },
  { ar: 2029, namn: 'Stambyte, badrum och kök', kostnad: 14.2 },
  { ar: 2031, namn: 'Fasad, ny puts', kostnad: 3.1 },
  { ar: 2033, namn: 'Hiss, modernisering', kostnad: 1.2 },
  { ar: 2035, namn: 'Ventilation, nya fläktar', kostnad: 0.9 },
]

export type Post = { namn: string; budget: number; utfall: number; arsvis?: boolean }
// Budget helår 2026 mot utfall januari–november, kronor.
export const budget: Post[] = [
  { namn: 'Uppvärmning', budget: 640000, utfall: 571000 },
  { namn: 'Räntor', budget: 420000, utfall: 378000 },
  { namn: 'Fastighetsskötsel och städ', budget: 310000, utfall: 284000 },
  { namn: 'Reparationer', budget: 250000, utfall: 302000 },
  { namn: 'El', budget: 180000, utfall: 191000 },
  { namn: 'Vatten', budget: 160000, utfall: 139000 },
  { namn: 'Förvaltning', budget: 140000, utfall: 128000 },
  { namn: 'Försäkring', budget: 95000, utfall: 95000, arsvis: true },
]
export const andelAvAret = 11 / 12

export type Faktura = { id: string; leverantor: string; belopp: number; forfaller: string; larm?: boolean }
export const fakturor: Faktura[] = [
  { id: 'f1', leverantor: 'Lindgrens Fastighetsservice', belopp: 18750, forfaller: '12 december' },
  { id: 'f2', leverantor: 'Norrström Energi', belopp: 16220, forfaller: '18 december' },
  { id: 'f3', leverantor: 'Lyftkraft Hiss AB', belopp: 9400, forfaller: '20 december', larm: true },
]
export const bankgiroLarm = {
  leverantor: 'Lyftkraft Hiss AB',
  nytt: '5512-0937',
  gammalt: '274-8810',
  sedan: 'Använt sedan 2020 på 31 fakturor',
}

export type Medlem = { lgh: string; namn: string; kanal: 'E-post' | 'SMS' | 'Brev' }
const fornamn = ['Karin', 'Lars', 'Eva', 'Mohammed', 'Ingrid', 'Sven', 'Sara', 'Ali', 'Margareta', 'Anders', 'Elin', 'Nils', 'Fatima', 'Gunnar', 'Lena', 'Oskar', 'Aino', 'Björn', 'Helena', 'Yusuf', 'Kerstin']
const efternamn = ['Andersson', 'Berg', 'Carlsson', 'Dahl', 'Ekström', 'Forsberg', 'Gustafsson', 'Hedlund', 'Isaksson', 'Jansson', 'Karlsson', 'Lindberg', 'Mattsson', 'Nyström', 'Olsson', 'Persson', 'Rahimi', 'Sjöberg', 'Törnqvist', 'Virtanen', 'Wallin']
export const medlemmar: Medlem[] = Array.from({ length: 42 }, (_, i) => {
  const vaning = Math.floor(i / 6) + 1
  const lgh = `1${String(vaning).padStart(1, '0')}0${(i % 6) + 1}`
  const kanal: Medlem['kanal'] = i % 7 === 3 ? 'SMS' : i % 9 === 5 ? 'Brev' : 'E-post'
  return { lgh, namn: `${fornamn[i % fornamn.length]} ${efternamn[(i * 5) % efternamn.length]}`, kanal }
})

export const mallar = [
  { id: 'vatten', namn: 'Vattenavstängning', text: 'Hej,\n\nTisdag 12 januari mellan 9 och 12 stängs vattnet av i hela huset för byte av ventiler i källaren. Tappa gärna upp vatten i förväg.\n\nFrågor går bra att ställa till styrelsen.\n\nVänliga hälsningar\nStyrelsen i Brf Linden' },
  { id: 'info', namn: 'Allmän information', text: 'Hej,\n\n\n\nVänliga hälsningar\nStyrelsen i Brf Linden' },
  { id: 'arbete', namn: 'Arbeten i huset', text: 'Hej,\n\nFrån måndag 1 februari renoveras fönstren mot gården. Hantverkarna arbetar vardagar 7–16 och knackar på i god tid innan de behöver komma in.\n\nVänliga hälsningar\nStyrelsen i Brf Linden' },
]

export const kr = (n: number) => n.toLocaleString('sv-SE') + ' kr'
export const datumText = (d: Date) => d.toLocaleDateString('sv-SE', { day: 'numeric', month: 'long' })
export const veckodag = (d: Date) => d.toLocaleDateString('sv-SE', { weekday: 'long' })
export const tid = (d: Date) => d.toLocaleTimeString('sv-SE', { hour: '2-digit', minute: '2-digit' })
