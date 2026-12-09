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
    knapp: 'Se avtalet och jämförelsen',
    mal: 'avtal',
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

export type Kalla = { namn: string; utdrag?: string }
export type Svar = { fragor: string[]; svar: string; kallor: Kalla[] }
// Fråga Styrsam svarar bara med det som står i föreningens dokument, alltid med källa.
export const kunskap: Svar[] = [
  {
    fragor: ['städ', 'städavtal', 'uppsägning', 'lindgren'],
    svar: 'Städavtalet med Lindgrens Fastighetsservice gäller till 31 mars 2027 och har tre månaders uppsägningstid. Vill ni avsluta det måste uppsägningen nå dem senast 31 december 2026. Annars förlängs det med ett år.',
    kallor: [{ namn: 'Avtal: Städning, Lindgrens Fastighetsservice, punkt 4', utdrag: 'Avtalet gäller till och med 31 mars 2027. Om avtalet inte sägs upp skriftligen senast tre månader före avtalstidens utgång förlängs det med ett år i taget.' }, { namn: 'Avtalskollen' }],
  },
  {
    fragor: ['andra hand', 'andrahand', 'uthyrning', 'hyra ut'],
    svar: 'Uthyrning i andra hand kräver styrelsens samtycke. Styrelsen har bestämt att samtycke ges för högst ett år i taget, och att skälet ska framgå av ansökan.',
    kallor: [{ namn: 'Stadgar, registrerade 2019, § 38', utdrag: 'En bostadsrättshavare får upplåta hela sin lägenhet i andra hand till någon annan för självständigt brukande endast om styrelsen ger sitt samtycke.' }, { namn: 'Protokoll styrelsemöte 14 mars 2025, § 8', utdrag: 'Styrelsen beslutade att samtycke till andrahandsupplåtelse ges för högst ett år i taget och att skälet ska framgå av ansökan.' }],
  },
  {
    fragor: ['stam', 'stambyte', 'rör', 'avlopp'],
    svar: 'Stammarna är original från 1962. Underhållsplanen har stambytet år 2029, beräknat till 14,2 miljoner kronor. Styrelsen har ännu inte fattat något beslut.',
    kallor: [{ namn: 'Underhållsplan 2024–2073, komponent 3.1', utdrag: 'Tappvatten- och avloppsstammar, original 1962. Teknisk livslängd uppnådd. Åtgärd: stambyte inklusive badrum och kök. Planerat år 2029. Bedömd kostnad 14 200 000 kr.' }, { namn: 'Protokoll styrelsemöte 13 oktober 2026, § 7', utdrag: 'Styrelsen diskuterade stambytet. Beslut fattas när offerter har inkommit.' }],
  },
  {
    fragor: ['beslutsför', 'beslutsföra', 'närvarande', 'quorum'],
    svar: 'Styrelsen är beslutsför när fler än hälften av ledamöterna är närvarande, alltså minst tre av fem. En suppleant som träder in för en ledamot räknas med.',
    kallor: [{ namn: 'Stadgar, registrerade 2019, § 27', utdrag: 'Styrelsen är beslutsför när antalet närvarande ledamöter vid sammanträdet överstiger hälften av samtliga styrelseledamöter.' }],
  },
  {
    fragor: ['firmatecknare', 'firmateckning', 'teckna', 'skriva under'],
    svar: 'Föreningen tecknas av två ledamöter i förening. Just nu är det Birgitta Holm, Erik Sandberg och Anna Ek som är registrerade, och två av dem skriver under tillsammans.',
    kallor: [{ namn: 'Bolagsverket, hämtat 1 december 2026', utdrag: 'Firman tecknas av två i förening av ledamöterna Birgitta Holm, Erik Sandberg och Anna Ek.' }],
  },
  {
    fragor: ['avgift', 'årsavgift', 'höja'],
    svar: 'Årsavgiften höjdes senast med 3 procent från 1 april 2026. Budgeten för 2027 behandlas på mötet 15 december.',
    kallor: [{ namn: 'Protokoll styrelsemöte 14 november 2025, § 5', utdrag: 'Styrelsen beslutade att höja årsavgiften med 3 procent från och med 1 april 2026.' }, { namn: 'Kallelse styrelsemöte 15 december 2026', utdrag: 'Punkt 6: Budget och årsavgift 2027.' }],
  },
]
export const forslagFragor = ['När måste vi säga upp städavtalet?', 'Får man hyra ut i andra hand?', 'När ska stammarna bytas?']

export type Handelse = { datum: Date; namn: string; typ: 'lag' | 'mote' | 'avtal' | 'hus' }
export const arshjul: Handelse[] = [
  { datum: new Date(2026, 11, 15), namn: 'Styrelsemöte: budget och avgift', typ: 'mote' },
  { datum: new Date(2026, 11, 31), namn: 'Sista dag att säga upp städavtalet', typ: 'avtal' },
  { datum: new Date(2027, 0, 15), namn: 'Besked till mäklaren om köparna i lägenhet 1206', typ: 'lag' },
  { datum: new Date(2027, 0, 20), namn: 'Genomgång av behörigheter i banken', typ: 'lag' },
  { datum: new Date(2027, 0, 31), namn: 'Sista dag för motioner till stämman', typ: 'lag' },
  { datum: new Date(2027, 1, 1), namn: 'Begär ränteofferter inför lån 2', typ: 'avtal' },
  { datum: new Date(2027, 1, 12), namn: 'Hissbesiktning', typ: 'hus' },
  { datum: new Date(2027, 2, 15), namn: 'Bokslut klart till revisorn, första året med K3', typ: 'lag' },
  { datum: new Date(2027, 3, 1), namn: 'Bostadsrättsregistret: ägaruppgifterna klara', typ: 'lag' },
  { datum: new Date(2027, 3, 29), namn: 'Kallelse till stämman skickas', typ: 'lag' },
  { datum: new Date(2027, 4, 20), namn: 'Föreningsstämma', typ: 'mote' },
  { datum: new Date(2027, 4, 27), namn: 'Konstituerande styrelsemöte', typ: 'mote' },
  { datum: new Date(2027, 5, 10), namn: 'OVK, ventilationskontroll', typ: 'hus' },
  { datum: new Date(2027, 5, 3), namn: 'Överlämningen till nya styrelsen klar', typ: 'lag' },
  { datum: new Date(2027, 6, 1), namn: 'Påminnelse: försäkringen förnyas 1 oktober', typ: 'avtal' },
  { datum: new Date(2027, 7, 2), namn: 'Sista dag för årsredovisningen hos Bolagsverket, på papper. Sen inlämning ger en förseningsavgift', typ: 'lag' },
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

export type Faktura = {
  id: string; leverantor: string; belopp: number; forfaller: string; larm?: boolean
  kontroll: string            // vad Styrsam har jämfört fakturan med
  attesterat?: string         // den som redan har attesterat, när två krävs
}
// Upp till gränsen räcker en attest. Över den, och första gången till ett nytt bankgiro, krävs två.
export const attestgrans = 25000
export const fakturor: Faktura[] = [
  { id: 'f1', leverantor: 'Lindgrens Fastighetsservice', belopp: 18750, forfaller: '12 december',
    kontroll: 'Städning i december enligt avtalet, 9 835 kr, och fastighetsskötsel enligt timlistan, 8 915 kr.' },
  { id: 'f2', leverantor: 'Norrström Energi', belopp: 16220, forfaller: '18 december',
    kontroll: 'Fjärrvärme för november. Förbrukningen är 4 procent lägre än november förra året.' },
  { id: 'f3', leverantor: 'Lyftkraft Hiss AB', belopp: 9400, forfaller: '20 december', larm: true,
    kontroll: 'Service för fjärde kvartalet enligt avtalet. Beloppet stämmer, bankgirot gör det inte.' },
  { id: 'f4', leverantor: 'Lumen Elinstallation AB', belopp: 46250, forfaller: '22 december', attesterat: 'Anna',
    kontroll: 'LED i trapphusen enligt beslut § 6 den 17 november. Samma belopp som offerten styrelsen godkände.' },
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
export const dagarTill = (d: Date) => Math.ceil((+d - +IDAG) / (24 * 60 * 60 * 1000))
export const tid = (d: Date) => d.toLocaleTimeString('sv-SE', { hour: '2-digit', minute: '2-digit' })

/* ---------- Lån och nyckeltal ---------- */
// Boarea upplåten med bostadsrätt. Nyckeltalen är de som årsredovisningen ska visa.
export const boarea = 2940
export const arsavgifter = 2380000 // kronor per år
export type Lan = { id: string; namn: string; belopp: number; ranta: number; villkor: string; omforhandlas?: Date }
export const lan: Lan[] = [
  { id: 'l1', namn: 'Lån 1', belopp: 6200000, ranta: 2.85, villkor: 'Rörlig ränta, ändras var tredje månad' },
  { id: 'l2', namn: 'Lån 2', belopp: 7400000, ranta: 1.95, villkor: 'Bunden till 15 mars 2027', omforhandlas: new Date(2027, 2, 15) },
  { id: 'l3', namn: 'Lån 3', belopp: 5000000, ranta: 2.1, villkor: 'Bunden till 30 september 2028', omforhandlas: new Date(2028, 8, 30) },
]
export const skuld = lan.reduce((s, l) => s + l.belopp, 0)
export const snittranta = lan.reduce((s, l) => s + l.belopp * l.ranta, 0) / skuld
export const typLagenhet = 70 // kvadratmeter, används i exemplen för en vanlig lägenhet

export const nyckeltal = [
  { namn: 'Årsavgift per kvadratmeter', varde: Math.round(arsavgifter / boarea), enhet: 'kr', forklaring: 'Vad medlemmarna betalar per år och kvadratmeter.' },
  { namn: 'Skuld per kvadratmeter', varde: Math.round(skuld / boarea), enhet: 'kr', forklaring: 'Föreningens lån delat på boytan.' },
  { namn: 'Sparande per kvadratmeter', varde: 214, enhet: 'kr', forklaring: 'Det som blir över till framtida underhåll.' },
  { namn: 'Räntekänslighet', varde: Math.round((skuld * 0.01 / arsavgifter) * 1000) / 10, enhet: '%', forklaring: 'Så mycket måste avgiften höjas om räntan stiger en procentenhet.' },
  { namn: 'Energikostnad per kvadratmeter', varde: Math.round((640000 + 180000 + 160000) / boarea), enhet: 'kr', forklaring: 'Värme, el och vatten.' },
]

/* ---------- Ärenden från medlemmarna ---------- */
export type Arende = {
  id: string
  typ: 'Andrahand' | 'Felanmälan' | 'Renovering' | 'Fråga'
  fran: string
  lgh: string
  kanal: 'E-post' | 'SMS' | 'Brev' | 'Formulär'
  mottaget: string
  meddelande: string
  bedomning: string
  kallor: Kalla[]
  atgard: { knapp: string; klart: string; sedan: string } | null
  hanterat?: string
}
export const arenden: Arende[] = [
  {
    id: 'r1', typ: 'Andrahand', fran: 'Karin Andersson', lgh: '1203', kanal: 'Formulär', mottaget: '7 december',
    meddelande: 'Jag ska arbeta i Umeå i ett år och vill hyra ut lägenheten i andra hand från 1 februari 2027 till 31 januari 2028. Hyresgästen är min kusin. Kontraktet är bifogat.',
    bedomning: 'Ansökan har det som behövs: skäl, tid och vem som ska bo där. Arbete på annan ort brukar räknas som skäl. Styrelsen ger samtycke för högst ett år i taget, och det här är ett år.',
    kallor: [
      { namn: 'Stadgar, registrerade 2019, § 38', utdrag: 'En bostadsrättshavare får upplåta hela sin lägenhet i andra hand till någon annan för självständigt brukande endast om styrelsen ger sitt samtycke.' },
      { namn: 'Bostadsrättslagen 7 kap. 11 §', utdrag: 'Bostadsrättshavaren ska få samtycke om han eller hon har skäl för upplåtelsen och föreningen inte har befogad anledning att vägra.' },
      { namn: 'Protokoll styrelsemöte 14 mars 2025, § 8', utdrag: 'Samtycke ges för högst ett år i taget och skälet ska framgå av ansökan.' },
    ],
    atgard: { knapp: 'Lägg på dagordningen 15 december', klart: 'Ansökan ligger på dagordningen 15 december som punkt 8. Karin får beskedet dagen efter mötet.', sedan: 'På dagordningen' },
  },
  {
    id: 'r2', typ: 'Renovering', fran: 'Eva Carlsson', lgh: '1305', kanal: 'E-post', mottaget: '6 december',
    meddelande: 'Vi vill byta golv och kakel i badrummet i mars. Behöver vi fråga er om det?',
    bedomning: 'Ja. Ingrepp i våtrum kräver styrelsens tillstånd. Styrsam har skrivit ett svar med föreningens villkor: behörig våtrumsfirma, plan för arbetet innan start och intyg när det är klart.',
    kallor: [
      { namn: 'Bostadsrättslagen 7 kap. 7 §', utdrag: 'Bostadsrättshavaren får inte utan styrelsens tillstånd utföra åtgärder i lägenheten som innefattar ingrepp i en bärande konstruktion, ändring av befintliga ledningar för avlopp, värme, gas eller vatten, eller annan väsentlig förändring av lägenheten.' },
      { namn: 'Stadgar, registrerade 2019, § 34', utdrag: 'Arbeten i våtrum ska utföras fackmässigt enligt gällande branschregler.' },
    ],
    atgard: { knapp: 'Skicka svaret till Eva', klart: 'Svaret är skickat till Eva med e-post. Styrsam påminner om intyget när arbetet ska vara klart i april.', sedan: 'Besvarat' },
  },
  {
    id: 'r3', typ: 'Fråga', fran: 'Margareta Dahl', lgh: '1402', kanal: 'Brev', mottaget: '5 december',
    meddelande: 'När ska stammarna bytas, och vad kommer det att kosta mig?',
    bedomning: 'Styrsam har skrivit ett svar utifrån underhållsplanen. Det säger att stambytet är planerat till 2029, att styrelsen inte har beslutat än och att alla bjuds in till ett informationsmöte före beslut. Svaret lovar inget belopp.',
    kallor: [{ namn: 'Underhållsplan 2024–2073, komponent 3.1', utdrag: 'Stambyte inklusive badrum och kök. Planerat år 2029. Bedömd kostnad 14 200 000 kr.' }],
    atgard: { knapp: 'Skicka svaret som brev', klart: 'Svaret skrivs ut och skickas som brev till Margareta i morgon. En kopia sparas i föreningens minne.', sedan: 'Besvarat' },
  },
  {
    id: 'r4', typ: 'Felanmälan', fran: 'Lars Berg', lgh: '1101', kanal: 'SMS', mottaget: '8 december',
    meddelande: 'Kranen i tvättstugan droppar hela tiden.',
    bedomning: 'Det ingår i fastighetsskötseln. Styrsam skickade felanmälan till Lindgrens Fastighetsservice och svarade Lars att de kommer inom tre arbetsdagar.',
    kallor: [{ namn: 'Avtal: Städning och fastighetsskötsel, Lindgrens, bilaga 2', utdrag: 'Enklare reparationer i gemensamma utrymmen åtgärdas inom tre arbetsdagar från felanmälan.' }],
    atgard: null,
    hanterat: 'Skötts av Styrsam kl. 07.12',
  },
]

/* ---------- Föreningsprofilen: det mäklare, banker och köpare frågar om ---------- */
export const profil = {
  verifierad: '1 december 2026',
  verifieradAv: 'Birgitta Holm och Anna Ek',
  kalla: 'årsredovisningen 2025, underhållsplanen 2024–2073 och styrelsens beslut',
  fakta: [
    { fraga: 'Äkta förening', svar: 'Ja, enligt bokslutet 2025' },
    { fraga: 'Marken', svar: 'Föreningen äger marken' },
    { fraga: 'Avgiftsändring beslutad', svar: 'Beslut tas 15 december 2026' },
    { fraga: 'Större renoveringar planerade', svar: 'Fönster 2027, tak 2028, stambyte 2029 (inte beslutat)' },
    { fraga: 'Andrahandsuthyrning', svar: 'Med styrelsens samtycke, högst ett år i taget' },
    { fraga: 'Överlåtelse- och pantsättningsavgift', svar: 'Tas ut enligt stadgarna § 9' },
    { fraga: 'Bostadsrättstillägg', svar: 'Ingår inte i föreningens försäkring' },
    { fraga: 'Pågående tvister', svar: 'Inga' },
  ],
}

/* ---------- Bostadsrättsregistret 2027 (lag 2026:484) ---------- */
export type Registerkontroll = { id: string; namn: string; klara: number; av: number; avvikelse: string; atgard: string }
export const registerkontroller: Registerkontroll[] = [
  { id: 'k1', namn: 'Lägenhetsnummer stämmer med kommunens lägenhetsregister', klara: 40, av: 42,
    avvikelse: 'Lägenhet 1306 och 1405 har andra nummer hos kommunen.', atgard: 'Styrsam har skrivit ett mejl till kommunen som ber dem rätta numren.' },
  { id: 'k2', namn: 'Ägarandelarna blir tillsammans en hel lägenhet', klara: 41, av: 42,
    avvikelse: 'Lägenhet 1203 har ägarna 1/2 och 1/3. En sjättedel saknas.', atgard: 'Styrsam har skrivit ett brev till ägarna som ber dem visa köpehandlingarna.' },
  { id: 'k3', namn: 'Pantnoteringarna är aktuella', klara: 14, av: 17,
    avvikelse: 'Tre panter gäller lån som bankerna har bekräftat är betalda.', atgard: 'Styrsam har förberett avregistreringen. Kassören godkänner med BankID.' },
  { id: 'k4', namn: 'Ägarna är identifierade', klara: 39, av: 42,
    avvikelse: 'Tre ägare har aldrig loggat in med BankID, så personnumret är inte kontrollerat.', atgard: 'De får en inbjudan att bekräfta sina uppgifter, med brev till den som vill.' },
]

/* ---------- Bedrägerivakten: vad Styrsam har kontrollerat ---------- */
export const bankgiroKontroller = [
  { kalla: 'Bankgirots sökning', resultat: 'avviker' as const, text: 'Bankgiro 5512-0937 tillhör ett annat företag, inte Lyftkraft Hiss AB.' },
  { kalla: 'Bolagsverket', resultat: 'stammer' as const, text: 'Lyftkraft Hiss AB är aktivt. Ingen ny styrelse eller adress det senaste året.' },
  { kalla: 'F-skatt', resultat: 'stammer' as const, text: 'Lyftkraft Hiss AB har F-skatt.' },
]

/* ---------- Kopplingar till andra system ---------- */
export type Koppling = { id: string; namn: string; ger: string; status: 'pa' | 'kan' | 'snart'; detalj: string }
export const kopplingar: Koppling[] = [
  { id: 'bolagsverket', namn: 'Bolagsverket', ger: 'Styrelse och firmatecknare fylls i själva. Styrsam larmar om någon registrerar en ändring ni inte känner till.', status: 'pa', detalj: 'Hämtat 1 december. Bevakas varje natt.' },
  { id: 'bankid', namn: 'BankID', ger: 'Inloggning, justering av protokoll och underskrifter.', status: 'pa', detalj: 'Via en svensk signeringstjänst.' },
  { id: 'forvaltare', namn: 'Förvaltarens rapporter', ger: 'Budget mot utfall och fakturor att attestera.', status: 'pa', detalj: 'Månadsrapporten läses in som fil. Senast 30 november.' },
  { id: 'kontroll', namn: 'Kontroll av leverantörer', ger: 'Bedrägerivakten kontrollerar F-skatt, bolagets status och vem ett bankgiro tillhör.', status: 'pa', detalj: 'Varje gång ett nytt bankgiro dyker upp.' },
  { id: 'boverket', namn: 'Boverket', ger: 'Energideklarationen: energiklass och när den måste förnyas.', status: 'pa', detalj: 'Energiklass D. Ny deklaration behövs 2029.' },
  { id: 'kivra', namn: 'Digital brevlåda', ger: 'Brev till medlemmar kommer i deras digitala brevlåda i stället för på papper.', status: 'kan', detalj: 'Fem hushåll får brev i dag. Kallelser kan nå dem digitalt.' },
  { id: 'lantmateriet', namn: 'Lantmäteriets bostadsrättsregister', ger: 'Styrsam lämnar föreningens uppgifter åt er, som ombud.', status: 'snart', detalj: 'Öppnar under 2027. Ni kan förbereda redan nu.' },
  { id: 'bokforing', namn: 'Fortnox eller Spiris', ger: 'För föreningar som bokför själva: fakturor och utfall direkt från bokföringen.', status: 'kan', detalj: 'Inte aktuellt för er, förvaltaren bokför.' },
]

// ---------------------------------------------------------------- stämman 2027

export type Steg = { datum: Date; namn: string; text: string; klart?: boolean }

export const stamma = {
  datum: new Date(2027, 4, 20, 18, 30),
  plats: 'Föreningslokalen, Lindvägen 6, och digitalt med BankID',
  form: 'Hybrid',
  formText: 'Medlemmarna väljer själva om de kommer till lokalen eller är med hemifrån. Hybridstämma kräver ingen ändring av stadgarna. En helt digital stämma gör det.',
  steg: [
    { datum: new Date(2026, 11, 8), namn: 'Tidsplanen för stämman', text: 'Styrsam har räknat fram datumen ur stadgarna. Styrelsen godkänner dem en gång.' },
    { datum: new Date(2027, 0, 10), namn: 'Påminnelse om motioner', text: 'Alla hushåll får veta hur de lämnar en motion och att sista dagen är 31 januari.' },
    { datum: new Date(2027, 0, 31), namn: 'Sista dag för motioner', text: 'Enligt stadgarna § 15.' },
    { datum: new Date(2027, 2, 15), namn: 'Styrelsens svar på motionerna', text: 'Styrsam skriver förslag till svar. Styrelsen bestämmer på mötet i mars.' },
    { datum: new Date(2027, 3, 29), namn: 'Kallelse till alla medlemmar', text: 'Tidigast sex och senast två veckor före stämman, enligt stadgarna § 17. Styrsam skickar med e-post, sms eller brev, som var och en vill.' },
    { datum: new Date(2027, 4, 6), namn: 'Årsredovisningen finns för medlemmarna', text: 'Minst två veckor före stämman, tillsammans med revisionsberättelsen.' },
    { datum: new Date(2027, 4, 20), namn: 'Stämman', text: 'Röstlängd, fullmakter och omröstningar sköts i Styrsam. Protokollet skrivs från inspelningen.' },
    { datum: new Date(2027, 5, 10), namn: 'Protokollet finns för medlemmarna', text: 'Senast tre veckor efter stämman.' },
  ] as Steg[],
  motioner: [
    {
      id: 'mo1',
      rubrik: 'Laddplatser för elbil på gården',
      fran: 'Lars Berg, lägenhet 1101',
      inkom: '2 december',
      text: 'Jag föreslår att föreningen sätter upp fyra laddplatser för elbil på parkeringen mot gården.',
      forslag: 'Styrelsen föreslår att stämman bifaller motionen i den delen att styrelsen utreder kostnad och bidrag under 2027, och avslår den i övrigt. Laddplatser kräver ny elcentral, och den ingår i stambytet 2029.',
      kallor: [
        { namn: 'Underhållsplanen 2024–2073, avsnitt El', utdrag: 'Elcentralen byts i samband med stambytet. Kapaciteten räcker inte för ny last före bytet.' },
        { namn: 'Stadgarna § 15', utdrag: 'Medlem som önskar visst ärende behandlat på ordinarie föreningsstämma ska skriftligen anmäla detta till styrelsen senast den 31 januari.' },
      ],
    },
    {
      id: 'mo2',
      rubrik: 'Cykelrum i källaren',
      fran: 'Margareta Dahl, lägenhet 1402',
      inkom: '5 december',
      text: 'Förrådet bredvid tvättstugan står tomt. Kan det bli ett låst cykelrum?',
      forslag: 'Styrelsen föreslår att stämman bifaller motionen. Förrådet används inte och kostnaden för lås och ställ är cirka 18 000 kronor, inom budgeten för gemensamma utrymmen.',
      kallor: [
        { namn: 'Protokoll 13 oktober 2026, § 9', utdrag: 'Förrådet bredvid tvättstugan är tömt efter utrensningen och står tillgängligt.' },
        { namn: 'Budget 2027, gemensamma utrymmen', utdrag: 'Mindre förbättringar i gemensamma utrymmen: 40 000 kronor.' },
      ],
    },
  ],
  rostlangd: { medlemmar: 42, anmalda: 0, fullmakter: 0 },
}

// ---------------------------------------------------------------- årsredovisningen 2026

export const arsredovisning = {
  sistaDag: new Date(2027, 7, 2),   // sju månader efter räkenskapsårets slut, 31 juli är en lördag
  steg: [
    { datum: new Date(2026, 11, 8), namn: 'Huset uppdelat i komponenter för K3', text: 'Styrsam har delat upp byggnaden ur underhållsplanen. Förvaltaren och revisorn bekräftar.', klart: true },
    { datum: new Date(2026, 11, 8), namn: 'Nyckeltalen räknas löpande', text: 'De fem nyckeltal som lagen kräver hämtas ur bokföringen.', klart: true },
    { datum: new Date(2027, 1, 15), namn: 'Bokslut per 31 december', text: 'Förvaltaren gör bokslutet.' },
    { datum: new Date(2027, 2, 1), namn: 'Förvaltningsberättelsen', text: 'Styrsam skriver ett utkast ur årets protokoll och beslut. Styrelsen granskar.' },
    { datum: new Date(2027, 2, 15), namn: 'Till revisorn', text: 'Bokslut och förvaltningsberättelse skickas till revisorn.' },
    { datum: new Date(2027, 3, 15), namn: 'Styrelsen skriver under', text: 'Styrsam skriver ut årsredovisningen med en rad för varje underskrift, så att den kan skickas runt.' },
    { datum: new Date(2027, 4, 6), namn: 'Till medlemmarna', text: 'Två veckor före stämman.' },
    { datum: new Date(2027, 4, 20), namn: 'Stämman fastställer', text: 'Resultat- och balansräkningen.' },
    { datum: new Date(2027, 4, 21), namn: 'Till Bolagsverket', text: 'På papper till Bolagsverket i Sundsvall, med revisionsberättelsen och fastställelseintyget. Ekonomiska föreningar kan ännu inte lämna in digitalt. Styrsam skriver ut och påminner tills det är gjort.' },
  ] as Steg[],
  komponenter: [
    { namn: 'Stomme och grund', ar: 1962, varde: 14200000, period: 100 },
    { namn: 'Stammar och avlopp', ar: 1962, varde: 3100000, period: 50 },
    { namn: 'Tak', ar: 1994, varde: 1600000, period: 40 },
    { namn: 'Fönster', ar: 1988, varde: 1400000, period: 40 },
    { namn: 'Fasad', ar: 1998, varde: 1900000, period: 40 },
    { namn: 'Hiss', ar: 2019, varde: 1100000, period: 25 },
    { namn: 'Balkonger', ar: 2021, varde: 2600000, period: 40 },
  ],
}

// ---------------------------------------------------------------- avtalskollen

// Jämförelsen kommer från föreningar som delar sina priser anonymt. Kronor per kvadratmeter boarea och år.
export type Jamforelse = { foreningar: number; kvartil1: number; median: number; kvartil3: number }
export type Avtal = {
  id: string
  namn: string
  motpart: string
  kostnad: number | null
  villkor: string
  sagUppSenast?: Date
  jamforelse?: Jamforelse
}

export const avtalLista: Avtal[] = [
  { id: 'av1', namn: 'Städning', motpart: 'Lindgrens Fastighetsservice', kostnad: 118000, villkor: 'Förlängs ett år i taget. Tre månaders uppsägning.', sagUppSenast: new Date(2026, 11, 31),
    jamforelse: { foreningar: 23, kvartil1: 26, median: 31, kvartil3: 36 } },
  { id: 'av2', namn: 'Hisservice', motpart: 'Lyftkraft Hiss AB', kostnad: 46000, villkor: 'Löpande. Tre månaders uppsägning.',
    jamforelse: { foreningar: 19, kvartil1: 12, median: 15, kvartil3: 19 } },
  { id: 'av3', namn: 'Fastighetsförsäkring', motpart: 'Mälardalens Försäkring', kostnad: 92000, villkor: 'Förnyas 1 oktober varje år.', sagUppSenast: new Date(2027, 8, 1),
    jamforelse: { foreningar: 27, kvartil1: 25, median: 29, kvartil3: 34 } },
  { id: 'av4', namn: 'Bredband och tv', motpart: 'Stadsnätet', kostnad: 151200, villkor: 'Gruppavtal till 30 juni 2029.' },
  { id: 'av5', namn: 'Sophämtning', motpart: 'Kommunen', kostnad: 64000, villkor: 'Kommunal taxa. Kan inte sägas upp.' },
  { id: 'av6', namn: 'Snöröjning', motpart: 'Ingen ännu', kostnad: null, villkor: 'Tre offerter kom in. Förslag till beslut på mötet 15 december.' },
]

export const uppsagningsbrev = {
  till: 'Lindgrens Fastighetsservice AB',
  rubrik: 'Uppsägning av avtal om städning',
  text: [
    'Brf Linden, org.nr 769600-1962, säger härmed upp avtalet om trappstädning och städning av gemensamma utrymmen på Lindvägen 4–8, Västerås.',
    'Avtalet upphör att gälla 31 mars 2027, i enlighet med avtalets tre månaders uppsägningstid.',
    'Vi ber er bekräfta att ni har tagit emot uppsägningen.',
  ],
  undertecknas: 'Birgitta Holm och Anna Ek, firmatecknare',
}

/* ---------- Köp och försäljning: medlemsprövning, pant och avgifter ---------- */
export const prisbasbelopp = 59600 // 2027
export const overlatelseavgift = Math.round(prisbasbelopp * 0.025) // högst 2,5 procent enligt stadgarna § 9
export const pantsattningsavgift = Math.round(prisbasbelopp * 0.01) // högst 1 procent enligt stadgarna § 9

export type Kontroll = { text: string; ok: boolean; kalla: string }
export const forsaljning = {
  lgh: '1206',
  saljare: medlemmar.find((m) => m.lgh === '1206')!.namn,
  kopare: ['Johanna Lund', 'Viktor Lund'],
  maklare: 'Sofia Ek, Mäklarfirman Hörnet',
  pris: 2450000,
  kontrakt: new Date(2026, 11, 4),
  ansokanInkom: new Date(2026, 11, 7),
  tilltrade: new Date(2027, 1, 1),
  beskedSenast: new Date(2027, 0, 15),
  kontroller: [
    { text: 'Köpekontraktet är skriftligt, undertecknat av säljare och köpare och anger lägenhet och pris.', ok: true, kalla: '6 kap. 4 §' },
    { text: 'Båda köparna har sökt medlemskap och äger hälften var. Ingen köper bara en andel.', ok: true, kalla: '2 kap. 6 §' },
    { text: 'Köparna är privatpersoner, inte ett bolag.', ok: true, kalla: '2 kap. 4 §' },
    { text: 'Ansökan är skriftlig och underskriven, så som stadgarna kräver.', ok: true, kalla: 'Stadgar § 5' },
    { text: 'Köparna har visat lånelöfte och inkomst som räcker till årsavgiften.', ok: true, kalla: '2 kap. 3 §' },
    { text: 'Säljaren har inga obetalda avgifter och ingen pågående andrahandsuthyrning.', ok: true, kalla: 'Ekonomin' },
  ] as Kontroll[],
  bedomning: 'Allt som stadgarna och lagen kräver finns med, och inget i underlaget talar emot att föreningen godtar köparna. Förslaget är att bevilja medlemskap från tillträdesdagen.',
  kallor: [
    { namn: 'Bostadsrättslagen 2 kap. 3 §', utdrag: 'Den som en bostadsrätt har övergått till får inte vägras inträde i föreningen, om de villkor för medlemskap som föreskrivs i stadgarna är uppfyllda och föreningen skäligen bör godta honom eller henne som bostadsrättshavare.' },
    { namn: 'Bostadsrättslagen 6 kap. 4 §', utdrag: 'Ett avtal om överlåtelse av en bostadsrätt genom köp ska upprättas skriftligen och skrivas under av säljaren och köparen. Köpehandlingen ska innehålla uppgifter om den lägenhet som överlåtelsen avser och om ett pris.' },
    { namn: 'Stadgar, registrerade 2019, § 5', utdrag: 'Ansökan om medlemskap görs skriftligen till styrelsen. Styrelsen prövar ansökan utan dröjsmål.' },
  ],
}

export type Pant = { lgh: string; panthavare: string; underrattad: Date; antecknad: Date; ny?: boolean }
export const pantsattningar: Pant[] = [
  { lgh: '1402', panthavare: 'Mälarbanken', underrattad: new Date(2026, 11, 8), antecknad: new Date(2026, 11, 8), ny: true },
  { lgh: '1103', panthavare: 'Kustbanken', underrattad: new Date(2026, 11, 2), antecknad: new Date(2026, 11, 2) },
  { lgh: '1305', panthavare: 'Mälarbanken', underrattad: new Date(2026, 10, 14), antecknad: new Date(2026, 10, 14) },
]
export const pantsattaLagenheter = 31

// ---------------------------------------------------------------- offerter

// Styrsam skickar samma underlag till flera leverantörer. Offerterna öppnas samtidigt efter sista svarsdagen,
// så att ingen i styrelsen kan se eller berätta om priserna i förtid.
export const offertforfragan = {
  rubrik: 'Snöröjning och halkbekämpning',
  period: 'vintern 2026–2027',
  beslut: 'beslut 17 november',
  skickad: new Date(2026, 10, 20),
  sistaSvarsdag: new Date(2026, 11, 4),
  oppnad: new Date(2026, 11, 5),
  tillfragade: 4,
  underlag: [
    'Snöröjning av gångvägar, entréer och 14 parkeringsplatser',
    'Sandning vid halka',
    'Takskottning vid behov, med avspärrning av trottoaren',
    'Jour alla dagar från 15 november till 15 april',
  ],
  normalVinter: 12, // timmar takskottning en normal vinter, enligt de tre senaste vintrarna
}

export type Offert = {
  id: string
  firma: string
  pris: number                 // fast pris för säsongen, kronor
  takskottning: number | 'ingår' | 'ingen'
  jour: string
  forsakring: string
  forsakringRacker: boolean
  fskatt: boolean
  anmarkning?: string
}
export const offerter: Offert[] = [
  { id: 'o1', firma: 'Vinterservice Mälardalen AB', pris: 38500, takskottning: 850, jour: 'Alla dagar', forsakring: '10 miljoner kronor', forsakringRacker: true, fskatt: true },
  { id: 'o2', firma: 'Snöab i Västerås', pris: 41000, takskottning: 'ingår', jour: 'Alla dagar', forsakring: '10 miljoner kronor', forsakringRacker: true, fskatt: true },
  { id: 'o3', firma: 'Grönt & Vitt Trädgård', pris: 29900, takskottning: 'ingen', jour: 'Vardagar', forsakring: '2 miljoner kronor', forsakringRacker: false, fskatt: true,
    anmarkning: 'Skottar inte tak och har ingen jour på helger.' },
]
export const offertKostnad = (o: Offert) =>
  o.pris + (typeof o.takskottning === 'number' ? o.takskottning * offertforfragan.normalVinter : 0)

export const offertBedomning = 'Snöab blir billigast en normal vinter, eftersom takskottningen ingår. Vinterservice är billigare på pappret men kostar mer när taket behöver skottas. Grönt & Vitt är billigast men skottar inte tak och har ingen jour på helger, och deras försäkring räcker inte för arbete på tak.'
export const offertKallor = [
  { namn: 'Offert från Snöab i Västerås, 2 december', utdrag: 'Fast pris för säsongen 41 000 kr. I priset ingår snöröjning, sandning och takskottning vid behov, med avspärrning. Jour dygnet runt alla dagar.' },
  { namn: 'Offert från Vinterservice Mälardalen AB, 3 december', utdrag: 'Säsongspris 38 500 kr. Takskottning debiteras per timme, 850 kr, inklusive avspärrning.' },
  { namn: 'Offert från Grönt & Vitt Trädgård, 4 december', utdrag: 'Säsongspris 29 900 kr. Utryckning vardagar 06–18. Takskottning utförs ej. Ansvarsförsäkring 2 000 000 kr.' },
  { namn: 'Fastighetsskötarens timlistor, vintrarna 2023–2026', utdrag: 'Takskottning: 10 timmar 2023–2024, 15 timmar 2024–2025, 11 timmar 2025–2026.' },
]
