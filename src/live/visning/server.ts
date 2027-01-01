import { prisniva } from '../../pris'
import { DELAR, SKAL, type Formularsansokan } from '../ansokan'
import { avtalsperiod } from '../avtal'
import { bankgiroIText, paraBetalningar } from './avstamning'
import { lgh } from '../lgh'
import { platsAndra, platsexempel, platsfunktion, PLATSFUNKTIONER, platsInfoga, PLATSTABELLER, platsTaBort, type Miljo } from './platser'
// Visningsläget: en påhittad databas som bara finns i webbläsaren. Den riktiga appen pratar med den
// precis som med Supabase, så det som syns är samma sidor, knappar och regler. Inget lämnar webbläsaren,
// och allt börjar om när sidan laddas om. Reglerna här följer databasens egna funktioner i supabase/migrations.

type Rad = Record<string, unknown>
type Svar = { status: number; kropp?: unknown; typ?: string }

export type Abonnemangslage = 'prov' | 'aktiv' | 'respit' | 'last'
export const FORENING = 'f0000000-0000-4000-8000-000000000001'
export const FORMULAR_NYCKEL = 'b7c2e91a4d6f48a3a0e5c1d29f8b7a64'
// Margaretas egen länk till sitt ärende, så att visningsläget kan visa sidan som medlemmen ser.
export const ARENDE_NYCKEL = 'a3f0c1d2e3f4a5b6c7d8e9f0a1b2c3d4e5f6a7b8c9d0e1f2a3b4c5d6e7f8a9b0'
const TAKET_SVAR = `Hej Margareta\n\nTaket läggs om ${new Date().getFullYear() + 3} enligt underhållsplanen och beräknas kosta 1 850 000 kronor. Vi tar in offerter nu och berättar på stämman hur det ska betalas.\n\nHälsningar\nStyrelsen i Brf Linden`
export const INBJUDAN_NYCKEL = '5d1e8a2c7b9f4e60a3d2c1b0e9f8a7b6c5d4e3f2a1b0c9d8e7f6a5b4c3d2e1f0'
export const NY_LEDAMOT_EPOST = 'sara.lindqvist@exempel.se'

const dagStr = (d: Date) => d.toLocaleDateString('sv-SE', { timeZone: 'Europe/Stockholm' })
const dag = (n: number) => dagStr(new Date(Date.now() + n * 864e5))
// Exempeldokumenten följer året, så att försäkringen som gäller aldrig bär fjolårets siffra.
const AR = Number(dag(0).slice(0, 4))
const BOKSLUT = dag(0) > `${AR}-03-15` ? AR - 1 : AR - 2
const dagOchManad = (n: number) => new Date(Date.now() + n * 864e5).toLocaleDateString('sv-SE', { timeZone: 'Europe/Stockholm', day: 'numeric', month: 'long' })
// Dagen i ord, till exempel 26 november, så att en titel stämmer med datumet.
const dagOrd = (n: number) => new Date(Date.now() + n * 864e5).toLocaleDateString('sv-SE', { timeZone: 'Europe/Stockholm', day: 'numeric', month: 'long' })
// Klockslaget på dagen i Sverige, oavsett vilken tidszon webbläsaren har. Så stämmer dagarna med dag() även kring midnatt.
const tid = (n: number, timme = 9) => {
  const utc = Date.parse(`${dag(n)}T${String(timme).padStart(2, '0')}:12:00Z`)
  const sv = new Date(utc).toLocaleString('sv-SE', { timeZone: 'Europe/Stockholm' }).replace(' ', 'T')
  return new Date(utc - (Date.parse(sv + 'Z') - utc)).toISOString()
}
const idag = () => dag(0)
const nu = () => new Date().toISOString()
const nyttId = () => crypto.randomUUID()
const plusManader = (d: string, m: number) => { const x = new Date(d + 'T12:00:00'); x.setMonth(x.getMonth() + m); return dagStr(x) }

// Karins uthyrning: ett år från den första i en månad som ligger minst fyra veckor bort.
const ANDRAHAND = (() => { const f = `${plusManader(dag(28), 1).slice(0, 7)}-01`; return [f, dagStr(new Date(Date.parse(`${plusManader(f, 12)}T12:00:00Z`) - 864e5))] })()
const gemen = (s: string) => (/^\p{Lu}[\p{Lu}\d]/u.test(s) ? s : s.charAt(0).toLowerCase() + s.slice(1))
const dagOrdAr = (iso: string) => new Date(`${iso}T12:00:00Z`).toLocaleDateString('sv-SE', { day: 'numeric', month: 'long', year: 'numeric' })

const STYRELSE = ['ordforande', 'sekreterare', 'kassor', 'ledamot', 'suppleant']
// Dokument som bara styrelsen läser: utskriften av ett inspelat möte och förslaget till protokoll.
const BARA_STYRELSEN = ['motesutskrift', 'protokollforslag']

let lage: Abonnemangslage = 'aktiv'
const db: Record<string, Rad[]> = {}
// En tid på dagen i svensk tid som tidpunkt med rätt tidszon, som när appen sparar stämman.
const svenskKlocka = (datum: string, klocka: string) => {
  const g = new Date(`${datum}T${klocka}:00Z`)
  const visad = new Date(g.toLocaleString('en-US', { timeZone: 'Europe/Stockholm' })), utc = new Date(g.toLocaleString('en-US', { timeZone: 'UTC' }))
  return new Date(g.getTime() - (visad.getTime() - utc.getTime())).toISOString()
}
const filer = new Map<string, Blob>()
const paminnelser: Record<string, boolean> = {}

/* ---------------------------------------------------------------- en påhittad pdf per dokument */

// En enkel sida med rubrik och några rader. Tecknen skrivs som Latin-1, så att å, ä och ö kommer med.
function pdf(rubrik: string, rader: string[]): Blob {
  const esc = (s: string) => s.replace(/[\\()]/g, (c) => '\\' + c)
  const text = [`BT /F1 20 Tf 60 760 Td (${esc(rubrik)}) Tj ET`,
    ...rader.map((r, i) => `BT /F1 12 Tf 60 ${720 - i * 20} Td (${esc(r)}) Tj ET`),
    'BT /F1 10 Tf 60 60 Td (Visningsläge i Styrsam. Påhittat dokument, inget riktigt underlag.) Tj ET'].join('\n')
  const obj = [
    '<< /Type /Catalog /Pages 2 0 R >>',
    '<< /Type /Pages /Kids [3 0 R] /Count 1 >>',
    '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources << /Font << /F1 4 0 R >> >> /Contents 5 0 R >>',
    '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>',
    `<< /Length ${text.length} >>\nstream\n${text}\nendstream`,
  ]
  let ut = '%PDF-1.4\n'
  const pos: number[] = []
  obj.forEach((o, i) => { pos.push(ut.length); ut += `${i + 1} 0 obj\n${o}\nendobj\n` })
  const xref = ut.length
  ut += `xref\n0 ${obj.length + 1}\n0000000000 65535 f \n` + pos.map((p) => String(p).padStart(10, '0') + ' 00000 n \n').join('')
  ut += `trailer\n<< /Size ${obj.length + 1} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`
  const bytes = new Uint8Array(ut.length)
  for (let i = 0; i < ut.length; i++) { const c = ut.charCodeAt(i); bytes[i] = c < 256 ? c : 63 }
  return new Blob([bytes], { type: 'application/pdf' })
}

/* ---------------------------------------------------------------- föreningen som visas */

export const PERSONER = [
  { id: 'p1', namn: 'Birgitta Holm', roll: 'ordforande', firmatecknare: true, epost: 'birgitta.holm@exempel.se', telefon: '070-174 06 05' },
  { id: 'p2', namn: 'Erik Sandberg', roll: 'sekreterare', firmatecknare: true, epost: 'erik.sandberg@exempel.se', telefon: '070-174 06 18' },
  { id: 'p3', namn: 'Anna Ek', roll: 'kassor', firmatecknare: true, epost: 'anna.ek@exempel.se', telefon: '070-174 06 23' },
  { id: 'p4', namn: 'Johan Nilsson', roll: 'ledamot', firmatecknare: false, epost: 'johan.nilsson@exempel.se', telefon: '070-174 06 38' },
  { id: 'p5', namn: 'Leila Haddad', roll: 'ledamot', firmatecknare: false, epost: 'leila.haddad@exempel.se', telefon: '070-174 06 41' },
  { id: 'p6', namn: 'Per Åström', roll: 'suppleant', firmatecknare: false, epost: 'per.astrom@exempel.se' },
  { id: 'p7', namn: 'Maria Lund', roll: 'suppleant', firmatecknare: false, epost: 'maria.lund@exempel.se' },
  { id: 'p8', namn: 'Gunnar Berglund', roll: 'revisor', firmatecknare: false, epost: 'gunnar.berglund@exempel.se', telefon: '070-174 06 57' },
]

function fil(vag: string, rubrik: string, rader: string[]) { filer.set(vag, pdf(rubrik, rader)); return vag }

const platsmiljo = (): Miljo => ({ db, forening: FORENING, idag, nu, nyttId, ok, fel, logga, farSkriva: (p) => farSkriva(p) })

export function borjaOm() {
  for (const k of Object.keys(db)) delete db[k]
  filer.clear()
  const F = FORENING
  db.foreningar = [{ id: F, namn: 'Brf Linden', orgnr: '769612-3456', typ: 'brf', formular_nyckel: FORMULAR_NYCKEL, jour_telefon: '08-465 004 10', forvaltare: 'Exempelförvaltning AB, teknisk förvaltning, 08-465 004 20', betalar_sjalv: true, boarea: 2940, verifierad: tid(-300) }]
  db.personer = PERSONER.map((p) => ({ id: p.id, namn: p.namn, auth_user_id: 'u-' + p.id, epost: p.epost, telefon: p.telefon ?? null }))
  db.roller = PERSONER.map((p, i) => ({ id: 'r' + (i + 1), forening_id: F, person_id: p.id, roll: p.roll, firmatecknare: p.firmatecknare, mandat_fran: dag(p.id === 'p6' ? -12 : -200), mandat_till: null }))
  // Per Åström valdes in för tolv dagar sedan, så att genomgången för den som är ny syns på hans Idag.
  db.attestordning = [{ forening_id: F, grans: 25000, suppleanter_attesterar: false, beslutad: dag(-200), beslut: `Styrelsemöte ${dagOrd(-200)}, § 7`, foreslagen_grans: null, foreslaget_suppleanter: null, foreslaget_beslut: null, foreslaget_av: null, foreslaget_nar: null, historik: [] }]
  db.leverantorer = [
    { id: 'l1', forening_id: F, namn: 'Lindgrens Fastighetsservice', orgnr: '556600-0101', bankgiro: '5050-1234', bankgiro_historik: [] },
    { id: 'l2', forening_id: F, namn: 'Norrström Energi', orgnr: '556600-0202', bankgiro: '820-4471', bankgiro_historik: [] },
    { id: 'l3', forening_id: F, namn: 'Lyftkraft Hiss AB', orgnr: '556600-0303', bankgiro: '5512-0937', bankgiro_historik: [] },
    { id: 'l4', forening_id: F, namn: 'Lumen Elinstallation AB', orgnr: '556600-0404', bankgiro: '377-2210', bankgiro_historik: [] },
    { id: 'l5', forening_id: F, namn: 'Björkens Trädgård och Snöröjning', orgnr: null, bankgiro: null, bankgiro_historik: [], foreslaget_bankgiro: '733-1182', foreslaget_av: 'p3', foreslaget_nar: tid(-1) },
    { id: 'l6', forening_id: F, namn: 'Exempelregistret AB', orgnr: null, bankgiro: null, bankgiro_historik: [] },
  ].map((l) => ({ foreslaget_bankgiro: null, foreslaget_av: null, foreslaget_nar: null, blockerad: null, blockerad_av: null, blockerad_skal: null, telefon: null, telefon_av: null, telefon_nar: null, kostnadsslag: null, ...l }))
  // Numren från avtalen. Påhittade, som allt annat i visningsläget.
  for (const [id, nr] of [['l1', '08-465 004 31'], ['l2', '08-465 004 32'], ['l3', '08-465 004 33']] as const)
    Object.assign(db.leverantorer.find((l) => l.id === id)!, { telefon: nr, telefon_av: 'p3', telefon_nar: tid(-60) })
  const faktura = (id: string, lev: string, nr: string, belopp: number, bg: string, om: number, status: string, inlagd: string | null, sparr: string | null = null) => ({
    id, forening_id: F, leverantor_id: lev, fakturanummer: nr, belopp, bankgiro: bg, forfaller: dag(om), inkom: tid(-4), status,
    sparr_skal: sparr, sparr_typ: (sparr ? 'nytt_bankgiro' : null) as string | null, misstankt: false,
    grund: 'avtal' as string | null, grund_avtal: null as string | null, grund_beslut: null as string | null, bestalld_av: null as string | null,
    bankgiro_bekraftat_av: null, inlagd_av: inlagd, ocr: null as string | null, betald: null as string | null, betald_av: null as string | null, betald_markerad: null as string | null,
    underlag: fil(`${F}/fakturor/${id}.pdf`, `Faktura ${nr}`, [`Belopp att betala: ${belopp.toLocaleString('sv-SE')} kr`, `Bankgiro: ${bg}`, `Förfaller: ${dag(om)}`]),
  })
  db.fakturor = [
    faktura('fa1', 'l1', '24-1187', 18750, '5050-1234', 3, 'att_attestera', 'p3'),
    faktura('fa2', 'l2', '9930417', 16220, '820-4471', 9, 'att_attestera', null),
    faktura('fa3', 'l3', 'LH-5521', 9400, '274-8819', 20, 'sparrad', 'p3', 'Bankgirot 274-8819 skiljer sig från det kända 5512-0937. Ring numret i avtalet, inte numret på fakturan.'),
    faktura('fa4', 'l4', '2026-118', 46250, '377-2210', 13, 'att_attestera', null),
    { ...faktura('fa5', 'l2', '9930388', 12480, '820-4471', 5, 'attesterad', null), ocr: '99303880071' },
    { ...faktura('fa6', 'l1', '24-1142', 18750, '5050-1234', -9, 'attesterad', 'p3'), inkom: tid(-16), ocr: '241142', betald: dag(-12), betald_av: 'p3', betald_markerad: tid(-12) },
  ]
  // En faktura från ett register som ingen i styrelsen har beställt, till ett bankgiro som en annan förening har stoppat.
  db.fakturor.push({ ...faktura('fa7', 'l6', 'NFR-20931', 4900, '5891-2210', 6, 'sparrad', 'p3',
    'Bankgirot 5891-2210 har stoppats som misstänkt bedrägeri i en annan förening i Styrsam. Ring leverantören på numret i avtalet, inte numret på fakturan.'),
    sparr_typ: 'varnat_bankgiro', grund: 'okand', inkom: tid(-1) })
  // Vad varje faktura gäller: städning och hiss enligt avtal, el enligt beslut, och resten beställda av någon i styrelsen.
  const grunder: Record<string, Rad> = {
    fa1: { grund_avtal: 'av1' }, fa3: { grund_avtal: 'av2' }, fa6: { grund_avtal: 'av1' },
    fa2: { grund: 'bestallning', bestalld_av: 'p3' }, fa5: { grund: 'bestallning', bestalld_av: 'p3' },
    fa4: { grund: 'beslut', grund_beslut: 'b1' },
  }
  for (const f of db.fakturor) Object.assign(f, grunder[f.id as string] ?? {})
  db.fakturor.find((f) => f.id === 'fa1')!.ocr = '241187'
  db.fakturor.find((f) => f.id === 'fa2')!.ocr = '99304170068'
  db.attester = [
    { id: 'at1', forening_id: F, faktura_id: 'fa4', person_id: 'p1', attesterad: tid(-1) },
    { id: 'at2', forening_id: F, faktura_id: 'fa5', person_id: 'p1', attesterad: tid(-2) },
    { id: 'at3', forening_id: F, faktura_id: 'fa6', person_id: 'p4', attesterad: tid(-14) },
  ]
  db.leverantorskontroller = []
  db.bedrageri_rapporter = []
  // En ledamot som lämnade styrelsen för tre veckor sedan och fortfarande kan betala från kontot och har nycklarna.
  db.personer.push({ id: 'p9', namn: 'Karin Wiklund', auth_user_id: 'u-p9', epost: 'karin.wiklund@exempel.se' })
  db.roller.push({ id: 'r9', forening_id: F, person_id: 'p9', roll: 'kassor', firmatecknare: true, mandat_fran: dag(-900), mandat_till: dag(-21) })
  const beh = (id: string, person: string, typ: string, dagar: number, beskrivning: string | null = null) =>
    ({ id, forening_id: F, person_id: person, typ, beskrivning, tillagd: tid(-dagar), tillagd_av: 'p1', borttagen: null, borttagen_av: null })
  db.behorigheter = [
    beh('bh1', 'p1', 'bank_betala', 190, 'Internetbanken'), beh('bh2', 'p1', 'firmatecknare', 190),
    beh('bh3', 'p3', 'bank_betala', 190, 'Internetbanken'), beh('bh4', 'p3', 'kort', 190, 'Föreningens kort för småinköp'), beh('bh5', 'p3', 'forvaltare', 190),
    beh('bh6', 'p9', 'bank_betala', 600, 'Internetbanken'), beh('bh7', 'p9', 'nycklar', 600, 'Huvudnyckel och tagg till förrådet'),
  ]
  // Erik har jäv mot elfirman och attesterar inte deras fakturor. Johan har inte lämnat sin deklaration i år.
  db.jav = [{ id: 'j1', forening_id: F, person_id: 'p2', leverantor_id: 'l4', beskrivning: 'Min bror äger firman', anmald: tid(-30), upphort: null }]
  const ar = Number(idag().slice(0, 4))
  db.javsdeklarationer = ['p1', 'p2', 'p3', 'p5'].map((p, i) => ({ id: 'jd' + i, forening_id: F, person_id: p, ar, lamnad: tid(-30 + i) }))
  db.rutin_lasningar = ['p1', 'p3', 'p5'].map((p, i) => ({ id: 'rl' + i, forening_id: F, person_id: p, version: 'g25000-s0-v1', last: tid(-28 + i) }))
  // Bankgiron som andra föreningar i Styrsam har stoppat. Bara numret, inget om vem som larmade.
  db.varnade_bankgiron = [{ bankgiro: '5891-2210', forst_varnad: dag(-20), senast_varnad: dag(-6), antal_foreningar: 2 }]
  // Äldre fakturor, så att kontrollrapporten har ett år att visa. De är betalda för mer än tre månader sedan
  // och syns därför inte under Fakturor, bara i rapporten och i det föreningen laddar ner.
  const aldre = (id: string, lev: string, nr: string, belopp: number, bg: string, dagar: number, attester: string[], extra: Rad = {}) => {
    db.fakturor.push({ ...faktura(id, lev, nr, belopp, bg, -dagar + 30, 'attesterad', 'p3'), inkom: tid(-dagar), betald: dag(-dagar + 8), betald_av: 'p3', betald_markerad: tid(-dagar + 8), ...extra })
    attester.forEach((person, i) => db.attester.push({ id: `${id}-a${i}`, forening_id: F, faktura_id: id, person_id: person, attesterad: tid(-dagar + 2 + i) }))
  }
  aldre('fh1', 'l3', 'LH-5377', 9400, '5512-0937', 240, ['p1', 'p4'], { bankgiro_bekraftat_av: 'p5' })
  aldre('fh2', 'l4', '2026-071', 38400, '377-2210', 205, ['p1', 'p5'])
  aldre('fh3', 'l2', '9928114', 15890, '820-4471', 170, ['p1'])
  aldre('fh4', 'l1', '24-0931', 18750, '5050-1234', 150, ['p4'])
  aldre('fh5', 'l1', '24-1010', 18750, '5050-1234', 120, ['p4'])
  aldre('fh6', 'l2', '9929260', 14310, '820-4471', 108, ['p5'])
  db.leverantorskontroller.push({ id: 'k1', forening_id: F, leverantor_id: 'l3', typ: 'ringd_pa_avtalets_nummer', resultat: 'stammer',
    detalj: 'Bankgiro 5512-0937 bekräftat i telefon. Ringde numret i serviceavtalet och talade med Karin Sjöberg.', kalla: 'Styrelsen', kontrollerad: tid(-239) })
  const arende = (id: string, kat: string, rubrik: string, text: string, namn: string, kontakt: string | null, dagar: number, extra: Rad = {}) => ({
    id, forening_id: F, rubrik, kategori: kat, kanal: 'formular', meddelande: text, avsandare_namn: namn, avsandare_kontakt: kontakt,
    skapad: tid(-dagar), status: 'nytt', svar: null, svar_via: null, besvarad: null, besvarad_av: null, kalla: 'formulär',
    vantar_pa_svar: true, har_lank: true, avisera_epost: kontakt?.includes('@') ? kontakt : null, ...extra,
  })
  db.arenden = [
    arende('a1', 'andrahand', 'Ansökan om andrahand från lägenhet 1203', `Skäl: arbete på annan ort.\nTid: ${dagOrdAr(ANDRAHAND[0])} till ${dagOrdAr(ANDRAHAND[1])}.\nSka hyra: Nils Ek.\n\nJag har fått ett projekt i Umeå på ett år och flyttar hem igen efteråt. Nils är en kollega.`, 'Karin Andersson', 'karin.andersson@exempel.se', 6),
    arende('a2', 'renovering', 'Ombyggnad från lägenhet 1305', 'Vi vill byta golv och kakel i badrummet under mars. Behöver vi ansöka?', 'Eva Carlsson', 'eva.carlsson@exempel.se', 4),
    arende('a3', 'fraga', 'Fråga från lägenhet 1402', 'När ska taket läggas om, och vad kommer det att kosta oss?', 'Margareta Dahl', '070-174 06 12', 2,
      { status: 'pagar', svar: TAKET_SVAR, svar_via: 'styrsam', besvarad: tid(-1, 18), besvarad_av: 'p1' }),
    arende('a4', 'felanmalan', 'Felanmälan från lägenhet 1101', 'Kranen i tvättstugan droppar hela tiden.', 'Lars Berg', '070-174 06 13', 3,
      { status: 'pagar', svar: 'Fastighetsskötaren byter packningen i morgon.', svar_via: 'telefon', besvarad: tid(-2), besvarad_av: 'p4', vantar_pa_svar: false }),
    arende('a6', 'storning', 'Störning från lägenhet 1306', 'Det spelas hög musik från lägenheten ovanför efter midnatt, tre kvällar den här veckan.', 'Sofia Lind', 'sofia.lind@exempel.se', 1),
    arende('a5', 'fraga', 'Fråga från lägenhet 1204', 'Får man sätta upp en markis på balkongen?', 'Ali Olsson', 'ali.olsson@exempel.se', 30,
      { status: 'klart', svar: 'Ja, i den färg som stämman beslutade 2024. Skicka en ansökan med bild först.', svar_via: 'epost', besvarad: tid(-28), besvarad_av: 'p1', vantar_pa_svar: false, har_lank: false }),
  ]
  // Margareta har fått svar i Styrsam och skrivit tillbaka. Därför väntar ärendet på styrelsen igen.
  db.arende_meddelanden = [
    { id: 'm1', forening_id: F, arende_id: 'a3', fran: 'styrelsen', person_id: 'p1', text: TAKET_SVAR, skapad: tid(-1, 18) },
    { id: 'm2', forening_id: F, arende_id: 'a3', fran: 'medlem', person_id: null, text: 'Tack för svaret. Kommer det att stå byggställningar framför balkongerna?', skapad: tid(0, 8) },
  ]
  db.arende_lankar = [{ nyckel: ARENDE_NYCKEL, arende_id: 'a3' }]
  const dok = (id: string, typ: string, titel: string, datum: string | null, dagar: number, av: string, rader: string[], extra: Rad = {}) => ({
    id, forening_id: F, typ, titel, datum, filvag: fil(`${F}/dokument/${id}.pdf`, titel, rader), uppladdad: tid(-dagar), uppladdad_av: av,
    borttagen: null, borttagen_av: null, radering_begard: null, radering_begard_av: null, ...extra,
  })
  db.dokument = [
    dok('d1', 'protokoll', `Styrelsemöte ${dagOrd(-22)}`, dag(-22), 20, 'p2', ['§ 6 Belysningen i trapphusen byts till LED med närvarostyrning.', '§ 7 Offert på takomläggning begärs in.']),
    dok('d2', 'avtal', 'Städning och fastighetsskötsel, Lindgrens', '2024-04-01', 90, 'p1', ['Avtalet löper i två år och förlängs ett år i taget.', 'Uppsägningstid tre månader.']),
    dok('d3', 'avtal', 'Hisservice, Lyftkraft Hiss AB', '2025-01-01', 120, 'p3', ['Service fyra gånger per år.', 'Uppsägningstid sex månader.']),
    dok('d4', 'stadgar', 'Stadgar, registrerade 2019', '2019-06-12', 200, 'p1', ['Föreningens stadgar enligt bostadsrättslagen.'], { for_boende: true }),
    dok('d5', 'arsredovisning', `Årsredovisning ${BOKSLUT}`, `${BOKSLUT + 1}-03-15`, 180, 'p3', ['Resultaträkning, balansräkning och förvaltningsberättelse.'], { for_boende: true }),
    dok('d6', 'forsakring', `Fastighetsförsäkring ${AR}`, `${AR}-01-01`, 150, 'p3', ['Fullvärde, inklusive kollektivt bostadsrättstillägg.']),
    dok('d7', 'energideklaration', 'Energideklaration', '2019-10-01', 200, 'p1', ['Gäller till 2029.']),
    dok('d8', 'ovrigt', 'Gammal offert på cykelställ', '2023-05-10', 60, 'p4', ['Offerten gäller inte längre.'],
      { borttagen: tid(-5), borttagen_av: 'p4', radering_begard: tid(-5), radering_begard_av: 'p4' }),
  ]
  // Från styrelsen: två nyheter till de boende, och tre boende som har bekräftat att de vill ha mejl.
  db.nyheter = [
    { id: 'n1', forening_id: F, rubrik: 'Vattnet stängs av på tisdag', text: 'På tisdag mellan klockan 9 och 12 är vattnet avstängt i hela huset, eftersom stamventilerna i källaren byts.\n\nTappa gärna upp vatten kvällen innan.',
      publicerad: tid(-2, 17), andrad: null, visas_till: dag(5), av: 'p1', mejlad: tid(-2, 17), mejlade: 3 },
    { id: 'n2', forening_id: F, rubrik: 'Städdag i gården', text: 'Välkommen på städdag i gården på lördag klockan 10. Styrelsen bjuder på kaffe och korv. Containern står vid soprummet hela helgen.',
      publicerad: tid(-9, 19), andrad: null, visas_till: null, av: 'p2', mejlad: null, mejlade: null },
  ]
  db.nyhetsmejl = [1, 2, 3].map((i) => ({ id: `nm${i}`, forening_id: F, epost: `boende${i}@exempel.se`, bekraftad: tid(-30) }))
  db.avtal = [
    { id: 'av1', forening_id: F, motpart: 'Lindgrens Fastighetsservice', dokument_id: 'd2', start: '2024-04-01', slut: plusManader(dag(19), 3), uppsagningstid_manader: 3, forlangs_automatiskt: true, forlangning_manader: 12, kategori: 'stadning', kostnad_per_ar: 225000, uppsagd: null },
    { id: 'av2', forening_id: F, motpart: 'Lyftkraft Hiss AB', dokument_id: 'd3', start: '2025-01-01', slut: dag(420), uppsagningstid_manader: 6, forlangs_automatiskt: true, forlangning_manader: 24, kategori: 'hiss', kostnad_per_ar: 37600, uppsagd: null },
  ]
  db.beslut = [
    { id: 'b1', forening_id: F, mote_id: 'm0', dokument_id: 'd1', paragraf: '§ 6', beslutstext: 'Byta belysningen i trapphusen till LED med närvarostyrning', ansvarig_person_id: 'p4', uppfoljning: dag(10), status: 'beslutat' },
    { id: 'b2', forening_id: F, mote_id: 'm0', dokument_id: 'd1', paragraf: '§ 7', beslutstext: 'Begära in offert på takomläggning från tre firmor', ansvarig_person_id: 'p1', uppfoljning: dag(5), status: 'beslutat' },
    { id: 'b3', forening_id: F, mote_id: null, dokument_id: null, paragraf: null, beslutstext: 'Jämföra städavtalet med två andra firmor före uppsägningen', ansvarig_person_id: 'p3', uppfoljning: dag(14), status: 'pagar' },
    { id: 'b5', forening_id: F, mote_id: null, dokument_id: null, paragraf: null, beslutstext: 'Sätta upp brandvarnare och brandsläckare i alla trapphus', ansvarig_person_id: 'p4', uppfoljning: dag(-41), status: 'genomfort' },
    { id: 'b6', forening_id: F, mote_id: null, dokument_id: null, paragraf: null, beslutstext: 'Teckna om försäkringen med bostadsrättstillägg för alla medlemmar', ansvarig_person_id: 'p1', uppfoljning: dag(-96), status: 'genomfort' },
  ]
  // Årets uppgifter: nästa gång varje sak ska göras. Datumen räknas från i dag, så att något alltid är nära.
  const ars = (id: string, handelse: string, om: number, upprepning: string, typ: string, ansvarig: string | null) => ({
    id, forening_id: F, handelse, datum: dag(om), upprepning, typ, ansvarig_person_id: ansvarig, senast_klar: null, klar_av: null, avslutad: false,
  })
  db.arshjul = [
    ars('ar1', 'Budget och årsavgifter för nästa år', 12, 'arligen', 'ekonomi', 'p3'),
    ars('ar2', 'Gå igenom föreningens försäkring', 24, 'arligen', 'avtal', 'p1'),
    ars('ar3', 'Kontrolluppgifter om överlåtelser till Skatteverket', 52, 'arligen', 'lag', 'p3'),
    ars('ar4', 'Årsredovisningen klar för revisorn', 110, 'arligen', 'ekonomi', 'p3'),
    ars('ar5', 'Föreningsstämma', 170, 'arligen', 'mote', 'p1'),
    ars('ar6', 'Ventilationskontroll (OVK)', 400, 'vart_sjatte_ar', 'hus', null),
  ]
  // Nästa stämma, samma dag som i Årets uppgifter, med en motion som väntar på styrelsens yttrande.
  db.moten = [{ id: 'm1', forening_id: F, typ: 'stamma', datum: svenskKlocka(dag(170), '18:30'), plats: 'Föreningslokalen, Lindvägen 4', kallelse: null, dagordning: [], narvaro: [] },
    { id: 'm0', forening_id: F, typ: 'styrelsemote', datum: svenskKlocka(dag(-22), '18:00'), plats: 'Föreningslokalen, Lindvägen 4', kallelse: null, dagordning: [], narvaro: [] },
    { id: 'm2', forening_id: F, typ: 'styrelsemote', datum: svenskKlocka(dag(-2), '18:00'), plats: 'Föreningslokalen, Lindvägen 4', kallelse: null, dagordning: [], narvaro: [] },
    // Nästa styrelsemöte är bestämt med dagordning, men kallelsen har inte gått ut än.
    { id: 'm3', forening_id: F, typ: 'styrelsemote', datum: svenskKlocka(dag(12), '18:30'), plats: 'Föreningslokalen, Lindvägen 4', kallelse: null, narvaro: [],
      kallelse_skickad: null, andrad: tid(-1), planerat_av: 'p1', dagordning: ['Mötets öppnande', 'Val av justerare', 'Godkännande av dagordningen', 'Föregående protokoll', 'Ekonomi',
        'Spärrade fakturor från Exempelregistret AB och Lyftkraft Hiss AB', 'Ärenden från medlemmarna', 'Uppföljning av tidigare beslut',
        'Avtalet med Lindgrens Fastighetsservice: säga upp eller låta löpa', 'Budget och årsavgifter för nästa år', 'Övriga frågor', 'Nästa möte', 'Mötets avslutande'] }]
  // Inför mötet: tre har svarat, två handlingar ligger vid sina punkter, och ordföranden har en egen anteckning.
  db.motessvar = [
    { id: 'ms1', mote_id: 'm3', forening_id: F, person_id: 'p3', svar: 'kommer', kommentar: null, svarat: tid(-1) },
    { id: 'ms2', mote_id: 'm3', forening_id: F, person_id: 'p5', svar: 'kommer_inte', kommentar: 'Bortrest den veckan.', svarat: tid(-1) },
    { id: 'ms3', mote_id: 'm3', forening_id: F, person_id: 'p6', svar: 'kommer', kommentar: null, svarat: tid(0, 7) },
  ]
  db.moteshandlingar = [
    { id: 'mh1', forening_id: F, mote_id: 'm3', punkt: 'Budget och årsavgifter för nästa år', dokument_id: null, skapad: tid(-1), skapad_av: 'p3',
      text: 'Förslaget är att höja årsavgiften med 3 procent från april. Kassören går igenom siffrorna på mötet.' },
    { id: 'mh2', forening_id: F, mote_id: 'm3', punkt: 'Avtalet med Lindgrens Fastighetsservice: säga upp eller låta löpa', dokument_id: 'd2', skapad: tid(-1), skapad_av: 'p1', text: null },
  ]
  db.motesanteckningar = [
    { mote_id: 'm3', forening_id: F, person_id: 'p1', punkt: 'Ekonomi', text: 'Fråga Anna om elkostnaden i november.', andrad: tid(-1) },
  ]
  // Händelseloggen på felanmälan om kranen: vad som sades och gjordes, dag för dag.
  db.arendehandelser = [
    { id: 'ah1', forening_id: F, arende_id: 'a4', datum: dag(-2), typ: 'samtal', dokument_id: null, skapad: tid(-2), skapad_av: 'p4',
      text: 'Ringde Lars Berg. Lovade att fastighetsskötaren byter packningen i morgon.' },
    { id: 'ah2', forening_id: F, arende_id: 'a4', datum: dag(-1), typ: 'besok', dokument_id: null, skapad: tid(-1), skapad_av: 'p4',
      text: 'Fastighetsskötaren var på plats. Packningen måste beställas, så bytet görs nästa vecka.' },
  ]
  const iAr = Number(idag().slice(0, 4))
  db.underhall = [
    { id: 'uh1', forening_id: F, komponent: 'Trapphus', atgard: 'Byta belysningen till LED med närvarostyrning', planerat_ar: iAr + 1, kostnad: 46000, genomfort: false, genomfort_ar: null, kalla: null },
    { id: 'uh2', forening_id: F, komponent: 'Tak', atgard: 'Lägga om taket och byta plåtdetaljer', planerat_ar: iAr + 3, kostnad: 1850000, genomfort: false, genomfort_ar: null, kalla: null },
    { id: 'uh3', forening_id: F, komponent: 'Tvättstuga', atgard: 'Byta två tvättmaskiner och en torktumlare', planerat_ar: iAr + 3, kostnad: 140000, genomfort: false, genomfort_ar: null, kalla: null },
    { id: 'uh4', forening_id: F, komponent: 'Fönster', atgard: 'Måla och kitta om fönstren mot gården', planerat_ar: iAr + 5, kostnad: 420000, genomfort: false, genomfort_ar: null, kalla: null },
    { id: 'uh5', forening_id: F, komponent: 'Stammar', atgard: 'Filma avloppsstammarna och bestämma om de ska få nya rör inuti de gamla', planerat_ar: iAr + 8, kostnad: null, genomfort: false, genomfort_ar: null, kalla: null },
    { id: 'uh6', forening_id: F, komponent: 'Hiss', atgard: 'Byta styrsystem i hissen', planerat_ar: iAr - 2, kostnad: 310000, genomfort: true, genomfort_ar: iAr - 2, kalla: null },
  ]
  // Protokollen: det från förra mötet är underskrivet och kopplat, det från i förrgår skriver Erik på.
  const styrelsen5 = ['p1', 'p2', 'p3', 'p4', 'p5']
  db.protokoll = [
    { id: 'pr1', forening_id: F, mote_id: 'm0', status: 'for_justering', underskrivet: 'd1', skapad: tid(-22), andrad: tid(-21), skapad_av: 'p2', text: '', innehall: {
      narvarande: styrelsen5, ordforande: 'p1', sekreterare: 'p2', justerare: 'p3', punkter: [
        { rubrik: 'Mötets öppnande', text: 'Ordföranden öppnade mötet.', beslut: [] },
        { rubrik: 'Val av justerare', text: 'Anna Ek valdes att justera protokollet.', beslut: [] },
        { rubrik: 'Godkännande av dagordningen', text: 'Dagordningen godkändes.', beslut: [] },
        { rubrik: 'Föregående protokoll', text: 'Föregående protokoll lades till handlingarna.', beslut: [] },
        { rubrik: 'Ekonomi', text: 'Kassören redovisade utfallet mot budget. Kostnaderna följer budgeten.', beslut: [] },
        { rubrik: 'Belysningen i trapphusen', text: 'Flera boende har klagat på att belysningen lyser hela natten.', beslut: [{ text: 'Byta belysningen i trapphusen till LED med närvarostyrning', ansvarig: 'p4', uppfoljning: dag(10) }] },
        { rubrik: 'Taket', text: 'Besiktningen visar att taket behöver läggas om inom några år.', beslut: [{ text: 'Begära in offert på takomläggning från tre firmor', ansvarig: 'p1', uppfoljning: dag(5) }] },
        { rubrik: 'Mötets avslutande', text: 'Ordföranden avslutade mötet.', beslut: [] },
      ] } },
    { id: 'pr2', forening_id: F, mote_id: 'm2', status: 'utkast', underskrivet: null, skapad: tid(-2), andrad: tid(-2), skapad_av: 'p2', text: '', innehall: {
      narvarande: ['p1', 'p2', 'p3', 'p5'], ordforande: 'p1', sekreterare: 'p2', justerare: 'p5', punkter: [
        { rubrik: 'Mötets öppnande', text: 'Ordföranden öppnade mötet.', beslut: [] },
        { rubrik: 'Val av justerare', text: 'Leila Haddad valdes att justera protokollet.', beslut: [] },
        { rubrik: 'Ärenden från medlemmarna', text: 'Ett ärende om cykelrummet. Låset går sönder ofta.', beslut: [{ text: 'Byta lås till cykelrummet', ansvarig: 'p2', uppfoljning: dag(21) }] },
        { rubrik: 'Övriga frågor', text: '', beslut: [] },
        { rubrik: 'Mötets avslutande', text: 'Ordföranden avslutade mötet.', beslut: [] },
      ] } },
  ]
  // Inspelade möten: inga från början. Ett möte går att spela in från protokollet som Erik skriver på.
  db.motesinspelningar = []
  db.inspelningsdelar = []
  db.stammor = [{ id: 's1', forening_id: F, mote_id: 'm1', form: 'fysisk', stadgarna_tillater_digital: false, motion_sista_dag: dag(90), kallelse_skickad: null, kallelse_veckor: 4 }]
  db.motioner = [{ id: 'mo1', forening_id: F, stamma_id: 's1', medlem_id: null, rubrik: 'Laddplatser för elbil på gården', text: 'Jag föreslår att styrelsen tar in offerter på fyra laddplatser vid parkeringen på gården och redovisar dem på nästa stämma.', inlamnad_av: 'Lena Åberg, lägenhet 1102', inkom: dag(-3), ai_forslag: null, styrelsens_yttrande: null, beslut: null }]
  db.inbjudningar = [
    { id: 'i1', forening_id: F, nyckel: INBJUDAN_NYCKEL, roll: 'ledamot', epost: NY_LEDAMOT_EPOST, giltig_till: tid(6), skapad: tid(-1), anvand: null, inbjuden_av: 'p1', mandat_fran: dag(0), mandat_till: null },
    // Skickad för fem dagar sedan utan svar, så att påminnelsen på Idag och Skicka igen går att prova.
    { id: 'i2', forening_id: F, nyckel: 'b'.repeat(64), roll: 'suppleant', epost: 'mats.wall@exempel.se', giltig_till: tid(9), skapad: tid(-5), anvand: null, inbjuden_av: 'p1', mandat_fran: dag(0), mandat_till: null },
  ]
  db.abonnemang = [abonnemangsrad()]
  db.logg = [
    { forening_id: F, tid: tid(-1), tabell: 'attester', rad_id: 'at1', handling: 'insert', andrade_falt: null, person_id: 'p1' },
    { forening_id: F, tid: tid(-2), tabell: 'arenden', rad_id: 'a4', handling: 'update', andrade_falt: ['svar', 'svar_via'], person_id: 'p4' },
  ]
  db.besok = []
  for (const x of db.beslut) if (!x.reservationer) x.reservationer = []

  // En fråga mellan möten som väntar på svar, och ett beslut som alla sa ja till och som ska anmälas på nästa möte.
  db.beslut.push({ id: 'b4', forening_id: F, mote_id: null, dokument_id: null, paragraf: 'Mellan möten', beslutstext: 'Förlänga avtalet om snöröjning med Björkens Trädgård och Snöröjning en säsong till samma pris', ansvarig_person_id: 'p1', uppfoljning: dag(20), status: 'beslutat', reservationer: [] })
  db.forslag = [
    { id: 'q1', forening_id: F, text: 'Låta Lumen Elinstallation AB laga porttelefonen i trapphus B för högst 12 000 kr',
      bakgrund: 'Porttelefonen slutade fungera i fredags, så besökare och hemtjänsten kommer inte in. Nästa möte är om tolv dagar.', skapad: tid(-1), skapad_av: 'p1',
      svara_senast: dag(3), ansvarig_person_id: 'p4', uppfoljning: dag(14), status: 'oppet', avgjort: null, beslut_id: null, anmalt_i: null },
    { id: 'q2', forening_id: F, text: 'Förlänga avtalet om snöröjning med Björkens Trädgård och Snöröjning en säsong till samma pris',
      bakgrund: 'Avtalet går ut innan nästa möte och firman behöver besked för att planera vintern.', skapad: tid(-9), skapad_av: 'p3',
      svara_senast: dag(-4), ansvarig_person_id: 'p1', uppfoljning: dag(20), status: 'beslutat', avgjort: tid(-7), beslut_id: 'b4', anmalt_i: null },
  ]
  const svar = (fid: string, person: string, sv: string, dagar: number, kommentar: string | null = null) => ({ forslag_id: fid, forening_id: F, person_id: person, svar: sv, kommentar, svarat: tid(-dagar) })
  db.forslag_svar = [svar('q1', 'p1', 'ja', 1), svar('q1', 'p3', 'ja', 1, 'Bra, det brådskar.'), svar('q1', 'p5', 'ja', 1),
    svar('q2', 'p3', 'ja', 9), svar('q2', 'p1', 'ja', 9), svar('q2', 'p2', 'ja', 8), svar('q2', 'p4', 'ja', 8), svar('q2', 'p5', 'ja', 7)]

  // Husets besiktningar. Hissen ska besiktas om en månad och har en anmärkning kvar.
  const bes = (id: string, typ: string, namn: string, utford: string, resultat: string, nasta: string | null, extra: Rad = {}) =>
    ({ id, forening_id: F, typ, namn, utford, utford_av: null, resultat, nasta, dokument_id: null, anteckning: null, skapad: tid(-150), skapad_av: 'p1', andrad: tid(-150), ...extra })
  db.besiktningar = [
    bes('bs1', 'hiss', 'Hissen i trapphus A', dag(-335), 'med', dag(30), { utford_av: 'ett ackrediterat besiktningsorgan' }),
    bes('bs2', 'ovk', 'Ventilationen', dag(-1790), 'utan', dag(400), { utford_av: 'en certifierad funktionskontrollant', anteckning: 'Frånluft med återvinning. Kontrolleras vart sjätte år.' }),
    bes('bs3', 'energideklaration', 'Energideklarationen', '2019-10-01', 'utan', '2029-10-01', { dokument_id: 'd7' }),
    bes('bs4', 'brandskydd', 'Brandskyddet, styrelsens egen kontroll', dag(-320), 'med', dag(45), { utford_av: 'Johan Nilsson och Leila Haddad' }),
  ]
  // Föreningens lån. Alla dagar ligger så långt fram att påminnelsen på Idag inte har börjat än.
  db.lan = [
    { id: 'ln1', forening_id: F, namn: 'Taklånet', kreditgivare: 'Exempelbanken', belopp: 6200000, ranta: 2.85, bunden_till: dag(210), amortering: 62000, anteckning: null, skapad: tid(-280) },
    { id: 'ln2', forening_id: F, namn: 'Stamlånet', kreditgivare: 'Exempelbanken', belopp: 8400000, ranta: 3.12, bunden_till: dag(900), amortering: 84000, anteckning: null, skapad: tid(-280) },
    { id: 'ln3', forening_id: F, namn: 'Fönsterlånet', kreditgivare: 'Exempelbanken', belopp: 1900000, ranta: 3.4, bunden_till: null, amortering: 40000, anteckning: 'Rörligt, så att det kan lösas när som helst.', skapad: tid(-120) },
  ]
  // Budgeten: fjolårets är avslutad, årets är antagen med utfallet till och med det senaste hela kvartalet, och nästa års är inte påbörjad.
  // Siffrorna är valda så att nästa år saknar pengar som en höjning med 3 procent från april täcker, som i handlingen till mötet.
  const BUDGET: [string, number, number, number][] = [ // slag, budget i fjol, budget i år, i årstakt i år
    ['arsavgifter', 2520000, 2646000, 2646000], ['hyror', 94000, 96000, 96000], ['parkering', 84000, 84000, 84000], ['ovrigt_in', 12000, 12000, 12000],
    ['varme', 585000, 610000, 620000], ['el', 92000, 95000, 115000], ['vatten', 158000, 165000, 168000], ['sopor', 79000, 82000, 84000], ['skotsel', 218000, 225000, 225000],
    ['tradgard', 58000, 60000, 48000], ['hiss', 37000, 38000, 38000], ['reparationer', 130000, 130000, 130000], ['forsakring', 112000, 118000, 118000], ['bredband', 92000, 92000, 92000],
    ['forvaltning', 106000, 110000, 112000], ['revision', 27000, 28000, 28000], ['arvoden', 116000, 120000, 120000], ['fastighetsavgift', 62000, 64000, 64000],
    ['rantor', 548000, 510000, 503000], ['amortering', 186000, 186000, 186000], ['underhall', 200000, 200000, 200000],
  ]
  const budgetrader = (k: 1 | 2) => BUDGET.map((b) => ({ id: b[0], slag: b[0], belopp: b[k] }))
  const slutar = [`${AR}-03-31`, `${AR}-06-30`, `${AR}-09-30`].filter((d) => d < dag(0)).pop() ?? null
  const andel = slutar ? (Date.parse(slutar) - Date.parse(`${AR}-01-01`) + 864e5) / (Date.parse(`${AR + 1}-01-01`) - Date.parse(`${AR}-01-01`)) : 0
  // Försäkringen betalas i januari och revisionen på våren. Resten kommer jämnt över året.
  const klump = (s: string, b: number) => (s === 'forsakring' ? b : s === 'revision' ? (andel > 0.4 ? b : 0) : Math.round(b * andel / 100) * 100)
  db.budgetar = [
    { id: 'bu0', forening_id: F, ar: AR - 1, rader: budgetrader(1), hojning: 5, fran_manad: 1, utfall_till: `${AR - 1}-12-31`,
      utfall: Object.fromEntries(BUDGET.map(([s, b], i) => [s, s === 'arsavgifter' ? 2646000 : Math.round(b * (1 + ((i * 7) % 9 - 4) / 100) / 100) * 100])),
      antagen: `${AR - 2}-11-18`, antagen_av: 'p1', skapad: tid(-700), andrad: tid(-300), andrad_av: 'p3' },
    { id: 'bu1', forening_id: F, ar: AR, rader: budgetrader(2), hojning: 0, fran_manad: 1, utfall_till: slutar, utfall: slutar ? Object.fromEntries(BUDGET.map((b) => [b[0], klump(b[0], b[3])])) : {},
      antagen: `${AR - 1}-11-24`, antagen_av: 'p1', skapad: tid(-400), andrad: tid(-20), andrad_av: 'p3' },
  ]
  // Ansökningarna: Karins väntar på beslut, en lägenhet är uthyrd, ett badrum byggs om och tre är avgjorda.
  const ansokan = (id: string, slag: string, lagenhet: string, sokande: string, om: number, extra: Rad = {}) => ({
    id, forening_id: F, slag, arende_id: null, lagenhet, sokande, kontakt: null, motpart: null, skal: null, delar: [], fran: null, till: null, beskrivning: null, underlag_dokument_id: null, svar_senast: null, kollat: [],
    status: 'ny', villkor: null, avgift: null, skal_nej: null, beslut_datum: null, beslutsform: null, beslut_av: null, besked: null, besked_lamnat: null, besked_via: null, besked_av: null, avslutad: null, avslutad_av: null,
    intyg_dokument_id: null, skapad: tid(om), skapad_av: null, andrad: tid(om), ...extra,
  })
  const beslutad = (om: number, status = 'beviljad'): Rad => ({ status, beslut_datum: dag(om), beslutsform: 'mote', beslut_av: 'p1', besked_lamnat: tid(om + 1), besked_via: 'styrsam', besked_av: 'p2', besked: `Hej.\n\nStyrelsen har ${dagOrdAr(dag(om))} ${status === 'beviljad' ? 'beviljat' : 'sagt nej till'} din ansökan.\n\nHälsningar\nStyrelsen i Brf Linden` })
  db.ansokningar = [
    ansokan('an1', 'andrahand', '1203', 'Karin Andersson', -6, { arende_id: 'a1', kontakt: 'karin.andersson@exempel.se', motpart: 'Nils Ek', skal: 'arbete', fran: ANDRAHAND[0], till: ANDRAHAND[1],
      beskrivning: 'Jag har fått ett projekt i Umeå på ett år och flyttar hem igen efteråt. Nils är en kollega.' }),
    ansokan('an2', 'andrahand', '1104', 'Johan Lund', -330, { motpart: 'Mira Holm', skal: 'studier', fran: dag(-300), till: dag(64), ...beslutad(-318), avgift: 5900,
      villkor: 'Tillståndet gäller bara den här tiden och den som står i ansökan.\nVill du hyra ut längre söker du på nytt i god tid.' }),
    ansokan('an3', 'ombyggnad', '1302', 'Petra Nyman', -58, { kontakt: 'petra.nyman@exempel.se', motpart: 'Exempel Badrum AB', delar: ['vatten', 'el'], fran: dag(-16), till: dag(19), ...beslutad(-44),
      beskrivning: 'Badrummet görs om helt. Tätskikt, golvbrunn, kakel och ny el till en tvättmaskin.', villkor: 'Våtrummet görs av en firma med behörighet, och intyget lämnas till styrelsen.\nElen görs av ett registrerat elinstallationsföretag.' }),
    ansokan('an4', 'medlem', '1401', 'Sara Winter', -96, { motpart: 'Gunnar Dahl', fran: dag(-61), ...beslutad(-88) }),
    ansokan('an5', 'andrahand', '1203', 'Karin Andersson', -640, { motpart: 'Elsa Frisk', skal: 'studier', fran: dag(-620), till: dag(-440), ...beslutad(-628), avslutad: dag(-440), avslutad_av: 'p2' }),
    ansokan('an6', 'ombyggnad', '1205', 'Tomas Berglund', -210, { delar: ['barande', 'planlosning'], fran: dag(-150), beskrivning: 'Ta bort väggen mellan köket och vardagsrummet.', ...beslutad(-190, 'nekad'),
      skal_nej: 'Konstruktören bedömer att väggen bär bjälklaget, och ritningar på en avväxling saknas.' }),
  ]
  platsexempel(platsmiljo(), dag, tid)
  // Offerterna: belysningen är vald och hör ihop med beslutet och fakturan, städavtalet jämförs just nu.
  const offert = (id: string, arbete: string, firma: string, pris: number | null, om: number, extra: Rad = {}) => ({
    id, forening_id: F, forfragan_id: arbete, anbudsgivare: firma, orgnr: null, pris, moms: 'inkl', prisform: 'fast', villkor: null, ingar_inte: null, giltig_till: null, kan_borja: null, garanti: null,
    fskatt: false, forsakring: false, referenser: false, dokument_id: null, inkom: tid(om), inlagd_av: 'p3', ...extra,
  })
  db.offertforfragningar = [
    { id: 'of1', forening_id: F, rubrik: 'Städning och fastighetsskötsel', pris_per: 'ar', underhall_id: null, vald_offert: null, vald_nar: null, vald_av: null, motivering: null, skapad: tid(-12), skapad_av: 'p3', sista_svarsdag: dag(6),
      underlag: 'Fyra trapphus med fyra våningar. Trappstädning varje vecka, tvättstugan och miljörummet två gånger i månaden, gräsklippning på sommaren och byte av lampor. Avtal på ett år i taget.' },
    { id: 'of2', forening_id: F, rubrik: 'LED-belysning i trapphusen', pris_per: 'totalt', underhall_id: 'uh1', vald_offert: 'ofb1', vald_nar: tid(-24), vald_av: 'p4', skapad: tid(-60), skapad_av: 'p4', sista_svarsdag: dag(-32),
      underlag: 'Byta 38 armaturer i fyra trapphus till LED med närvarostyrning.', motivering: 'Lägst pris för samma armaturer, och båda referenserna var nöjda.' },
  ]
  db.offerter = [
    offert('ofa1', 'of1', 'Lindgrens Fastighetsservice', 231000, -7, { orgnr: '556600-0101', villkor: 'Allt i underlaget. Samma städare som i dag.', giltig_till: dag(23), kan_borja: 'Löper vidare utan uppehåll', fskatt: true, forsakring: true, referenser: true }),
    offert('ofa2', 'of1', 'Exempelstäd AB', 166400, -4, { moms: 'exkl', villkor: 'Trappstädning varje vecka, tvättstugan och miljörummet varannan vecka.', ingar_inte: 'Gräsklippning och byte av lampor', giltig_till: dag(12), kan_borja: 'En månad efter beställning', fskatt: true, forsakring: true }),
    offert('ofb1', 'of2', 'Lumen Elinstallation AB', 37000, -40, { orgnr: '556600-0404', moms: 'exkl', villkor: 'Material, montering och bortforsling av de gamla armaturerna.', giltig_till: dag(-5), kan_borja: 'Två veckor efter beställning', garanti: 'Fem år på armaturerna', fskatt: true, forsakring: true, referenser: true }),
    offert('ofb2', 'of2', 'Exempel El AB', 52400, -36, { villkor: 'Material och montering.', ingar_inte: 'Bortforsling', giltig_till: dag(-2), kan_borja: 'En månad efter beställning', garanti: 'Tre år', fskatt: true, forsakring: true }),
  ]
  db.handelseuppgifter = ([
    ['ring', 'hiss', 'Lyftkraft Hiss AB, jouren', '08-465 004 30', 'Svarar dygnet runt. Uppge trapphus A.', true],
    ['ring', 'las', 'Exempellås AB', '08-465 004 40', null, false],
    ['ring', 'forsakring', 'Försäkringsbolaget, skadeanmälan', '08-465 004 50', 'Försäkringsbrevet ligger under Dokument och avtal.', false],
    ['plats', 'vatten', 'Huvudkranen för vattnet', null, 'I källaren under trapphus A, till höger innanför den grå dörren. Röd ratt, stängs medsols.', false],
    ['plats', 'el', 'Elcentralen', null, 'I källaren under trapphus B, rummet bredvid tvättstugan.', false],
    ['plats', 'brand', 'Brandsläckarna', null, 'I tvättstugan, vid garageporten och på vinden.', true],
  ] as [string, string, string, string | null, string | null, boolean][]).map(([slag, typ, rubrik, telefon, text, for_boende], i) => ({ id: 'hu' + i, forening_id: F, slag, typ, rubrik, telefon, text, for_boende, skapad: tid(-200 + i), andrad: tid(-200 + i) }))
  db.besiktningsanmarkningar = [
    { id: 'an1', forening_id: F, besiktning_id: 'bs1', text: 'Nödbelysningen i hisskorgen fungerar inte', skapad: tid(-335), atgardad: null, atgardad_av: null, atgard: null },
    { id: 'an2', forening_id: F, besiktning_id: 'bs1', text: 'Skylten med högsta tillåtna last saknas', skapad: tid(-335), atgardad: tid(-300), atgardad_av: 'p4', atgard: 'Ny skylt uppsatt vid servicen' },
    { id: 'an3', forening_id: F, besiktning_id: 'bs4', text: 'Brandsläckaren i tvättstugan var inte kontrollerad i tid', skapad: tid(-320), atgardad: tid(-310), atgardad_av: 'p5', atgard: 'Bytt mot en ny' },
  ]

  // En avstämning mot banken som kassören gjorde i dag. En utbetalning gick till en faktura som inte var attesterad.
  // Revisorns frågor: en väntar på svar och en är besvarad. Synpunkterna till oss sparas men läses aldrig av någon i föreningen.
  db.revisorsfragor = [
    { id: 'rf1', forening_id: F, faktura_id: 'fa6', beslut_id: null, galler: 'Fakturan från Lindgrens Fastighetsservice, nummer 24-1142, 18 750,00 kr',
      text: 'Fakturan är på samma belopp som månaden innan. Är det den vanliga månadsavgiften för fastighetsskötseln, eller ett extra arbete?', stalld: tid(-2), stalld_av: 'p8', svar: null, svarad: null, svarad_av: null },
    { id: 'rf2', forening_id: F, faktura_id: null, beslut_id: 'b3', galler: 'Beslutet: Jämföra städavtalet med två andra firmor före uppsägningen',
      text: 'Är jämförelsen gjord, och finns offerterna sparade?', stalld: tid(-6), stalld_av: 'p8',
      svar: 'Två offerter har kommit in och ligger under Dokument. Den tredje firman har inte svarat än.', svarad: tid(-3), svarad_av: 'p3' },
  ]
  db.synpunkter = []
  db.avstamningar = []; db.bankrader = []
  stamAv(dag(-40), dag(-1), [
    { datum: dag(-38), belopp: 1187, text: 'AUTOGIRO BREDBAND FASTIGHETSNÄT' },
    { datum: dag(-27), belopp: 4250, text: 'RÄNTA LÅN 4471 902 118' },
    { datum: dag(-12), belopp: 18750, text: 'BG 5050-1234 LINDGRENS FASTIGHETSSERV 241142' },
    { datum: dag(-8), belopp: 1187, text: 'AUTOGIRO BREDBAND FASTIGHETSNÄT' },
    { datum: dag(-3), belopp: 18750, text: 'BG 5050-1234 LINDGRENS FASTIGHETSSERV 241187' },
  ], 'p3', new Date(Date.now() - 2 * 3600e3).toISOString())
  const ranta = db.bankrader.find((r) => String(r.text).startsWith('RÄNTA'))
  if (ranta) Object.assign(ranta, { forklaring_typ: 'lan', forklaring: 'Ränta på föreningens lån för kvartalet', forklarad_av: 'p3', forklarad: new Date(Date.now() - 3600e3).toISOString() })
  db.logg = db.logg.filter((l) => l.tabell !== 'avstamningar')

  // ?visning&ny visar appen som en förening ser den första dagen: bara den som registrerade den, och inget inlagt.
  if (new URLSearchParams(location.search).has('ny')) {
    for (const k of Object.keys(db)) if (!['foreningar', 'personer', 'roller', 'abonnemang', 'attestordning'].includes(k)) db[k] = []
    db.roller = db.roller.filter((r) => r.person_id === 'p1')
    db.personer = db.personer.filter((p) => p.id === 'p1')
    Object.assign(db.foreningar[0], { jour_telefon: null, forvaltare: null, betalar_sjalv: null, boarea: null })
    lage = 'prov'
    db.abonnemang = [abonnemangsrad()]
  }
}

// Läser in utbetalningarna som spara_avstamning i databasen. Jämförelsen med fakturorna ligger i avstamning.ts.
function stamAv(fran: string, till: string, rader: unknown, pid: string | null, skapad = nu()): Svar {
  const datumOk = (d: unknown): d is string => typeof d === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(d) && !Number.isNaN(new Date(d + 'T12:00:00Z').getTime())
  const dagar = (a: string, b: string) => Math.round((new Date(a + 'T12:00:00Z').getTime() - new Date(b + 'T12:00:00Z').getTime()) / 864e5)
  if (!datumOk(fran) || !datumOk(till) || fran > till || dagar(till, fran) > 400 || till > dag(1) || fran < '2015-01-01') return fel('Perioden i kontoutdraget kunde inte läsas', '22023')
  if (!Array.isArray(rader) || rader.length < 1 || rader.length > 3000) return fel('Kontoutdraget behöver mellan en och 3 000 utbetalningar', '22023')
  if (db.avstamningar.filter((a) => (a.skapad as string) > new Date(Date.now() - 864e5).toISOString()).length >= 20) return fel('Det har redan lästs in tjugo kontoutdrag det senaste dygnet. Försök igen i morgon.', '54000')
  const av = nyttId()
  const nya: Rad[] = []; const sedda = new Map<string, number>()
  let summa = 0
  const ordnade = (rader as Rad[]).map((r, n) => ({ r, n })).sort((a, b) => String(a.r.datum).localeCompare(String(b.r.datum)) || a.n - b.n)
  for (const { r } of ordnade) {
    const belopp = Math.round(Number(r.belopp) * 100) / 100
    const text = String(r.text ?? '').replace(/[\u0000-\u001f]+/g, ' ').trim().slice(0, 140)
    if (!datumOk(r.datum) || !Number.isFinite(belopp) || r.datum < fran || r.datum > till || belopp <= 0 || belopp > 1e9) return fel('En rad i kontoutdraget kunde inte läsas', '22023')
    const nyckel = `${r.datum}|${belopp}|${text}`
    const nr = (sedda.get(nyckel) ?? 0) + 1; sedda.set(nyckel, nr)
    summa += belopp
    if (db.bankrader.some((b) => b.datum === r.datum && Number(b.belopp) === belopp && b.text === text && b.nr === nr)) continue
    const bg = bankgiroIText(text)
    nya.push({ id: nyttId(), forening_id: FORENING, avstamning_id: av, datum: r.datum, belopp, text, nr, faktura_id: null, utfall: 'utan_faktura', parad_pa: null, annat_bankgiro: null,
      varnat: !!bg && (db.varnade_bankgiron ?? []).some((v) => v.bankgiro === bg), forklaring_typ: null, forklaring: null, forklarad_av: null, forklarad: null })
  }
  if (nya.length === 0) return fel('Alla utbetalningar i filen är redan inlästa', '23505')
  db.avstamningar.push({ id: av, forening_id: FORENING, fran, till, skapad, skapad_av: pid, antal: ordnade.length, nya: nya.length, summa })
  db.bankrader.push(...nya); logga('avstamningar', av, 'insert', pid)
  paraBetalningar(db as never)
  return ok(av)
}

// Samma besked som databasen när en kollega nyss har tagit bort det man trycker på.
const BORTA = {
  mote: 'Mötet finns inte kvar. Någon annan i styrelsen kan ha tagit bort det.', inspelning: 'Inspelningen finns inte kvar. Någon annan i styrelsen kan ha tagit bort den.',
  protokoll: 'Protokollet finns inte kvar. Någon annan i styrelsen kan ha tagit bort utkastet.', fraga: 'Frågan finns inte kvar. Någon annan i styrelsen kan ha avslutat den.',
  revisorsfraga: 'Frågan finns inte kvar. Revisorn kan ha tagit tillbaka den.', arende: 'Ärendet finns inte kvar.', besiktning: 'Besiktningen finns inte kvar. Någon annan i styrelsen kan ha tagit bort den.',
  anmarkning: 'Anmärkningen finns inte kvar. Någon annan i styrelsen kan ha tagit bort den.', stamma: 'Stämman finns inte kvar. Någon annan i styrelsen kan ha tagit bort den.',
}
const ordinarieNu = () => [...new Set(db.roller.filter((r) => ['ordforande', 'sekreterare', 'kassor', 'ledamot'].includes(r.roll as string)
  && (r.mandat_fran as string) <= idag() && (!r.mandat_till || (r.mandat_till as string) >= idag())).map((r) => r.person_id as string))]

function abonnemangsrad(): Rad {
  const bas = { forening_id: FORENING, hushall: null, fakturaadress: null, leverans: null, mottagare: null, pris_per_ar: null, bestalld: null, bestalld_av_namn: null, bestallt_enligt: null, faktura_belopp: null, faktura_forfaller: null, faktura_betald: null, betald_till: null }
  if (lage === 'prov') return { ...bas, prov_till: dag(45) }
  if (lage === 'respit') return { ...bas, prov_till: dag(-10) }
  if (lage === 'last') return { ...bas, prov_till: dag(-40) }
  return { ...bas, prov_till: dag(-120), hushall: 42, fakturaadress: 'Brf Linden, Lindvägen 4, 722 10 Västerås', leverans: 'pdf', mottagare: 'faktura@exempel.se', pris_per_ar: 4000, bestalld: tid(-130), bestalld_av_namn: 'Birgitta Holm', bestallt_enligt: `Styrelsemöte ${dagOchManad(-137)}, § 4`, faktura_belopp: 5000, faktura_forfaller: dag(-100), faktura_betald: dag(-105), betald_till: dag(235) }
}

export const formularNyckel = () => db.foreningar[0].formular_nyckel as string

// Inbjudan går att prova igen: Sara tas bort och inbjudan blir oanvänd.
export function forberedInbjudan() {
  const sara = db.personer.filter((p) => p.epost === NY_LEDAMOT_EPOST).map((p) => p.id)
  db.roller = db.roller.filter((r) => !sara.includes(r.person_id))
  db.personer = db.personer.filter((p) => !sara.includes(p.id))
  const i = db.inbjudningar.find((x) => x.id === 'i1')
  if (i) Object.assign(i, { nyckel: INBJUDAN_NYCKEL, anvand: null, giltig_till: tid(6) })
  else db.inbjudningar.push({ id: 'i1', forening_id: FORENING, nyckel: INBJUDAN_NYCKEL, roll: 'ledamot', epost: NY_LEDAMOT_EPOST, giltig_till: tid(6), skapad: tid(-1), anvand: null, inbjuden_av: 'p1', mandat_fran: dag(0), mandat_till: null })
}

export function sattLage(l: Abonnemangslage) { lage = l; db.abonnemang = [abonnemangsrad()] }

/* ---------------------------------------------------------------- vem som frågar */

function personFranToken(auth: string | null): string | null {
  const t = auth?.replace(/^Bearer\s+/i, '') ?? ''
  try {
    const sub = JSON.parse(atob(t.split('.')[1].replace(/-/g, '+').replace(/_/g, '/'))).sub as string
    return (db.personer.find((p) => p.auth_user_id === sub)?.id as string) ?? null
  } catch { return null }
}
const aktivaRoller = (pid: string | null) => db.roller.filter((r) => r.person_id === pid && (r.mandat_fran as string) <= idag() && (!r.mandat_till || (r.mandat_till as string) >= idag()))
const iStyrelsen = (pid: string | null) => aktivaRoller(pid).some((r) => STYRELSE.includes(r.roll as string))
const farHantera = (pid: string | null) => aktivaRoller(pid).some((r) => STYRELSE.includes(r.roll as string) && (r.roll === 'ordforande' || r.firmatecknare))
const harRoll = (pid: string | null) => aktivaRoller(pid).length > 0

function abonnemangLage(): string {
  const a = db.abonnemang[0]
  if (a.faktura_forfaller && !a.faktura_betald) return idag() <= (a.faktura_forfaller as string) ? 'fakturerad' : 'last'
  if (a.betald_till && (a.betald_till as string) >= idag()) return 'aktiv'
  if (a.uppsagd && a.slutar && (a.slutar as string) < idag()) return 'slut'
  if (a.bestalld) return 'bestalld'
  if ((a.prov_till as string) >= idag()) return 'prov'
  return 'slut'
}
// Den som får beställa får också säga upp: ordföranden eller en firmatecknare, eller en ordinarie ledamot med ett styrelsebeslut.
function kravBestallare(pid: string | null, beslut: unknown, vad: string): Svar | null {
  if (farHantera(pid)) return null
  if (!ordinarieNu().includes(pid ?? '')) return fel(`Bara ordinarie ledamöter i styrelsen kan ${vad}`, '42501')
  return String(beslut ?? '').trim().length < 3 ? fel('Skriv vilket styrelsebeslut det bygger på, till exempel protokoll och paragraf', '22023') : null
}
const raderasDen = (): string | null => {
  const a = db.abonnemang[0]
  if (a.radering_begard) return dagStr(new Date(new Date((a.radering_begard as string).slice(0, 10) + 'T12:00:00').getTime() + 30 * 864e5))
  if (abonnemangLage() !== 'slut') return null
  const d = (a.slutar ?? a.prov_till) as string
  return `${Number(d.slice(0, 4)) + 1}${d.slice(4)}`
}
const respitTill = () => abonnemangLage() === 'slut' ? dagStr(new Date(new Date((db.abonnemang[0].slutar ?? db.abonnemang[0].prov_till) + 'T12:00:00').getTime() + 30 * 864e5)) : null
const lasLage = () => ['slut', 'last'].includes(abonnemangLage())
const iRespit = () => { const r = respitTill(); return !!r && r >= idag() }
// Får personen skriva? I läsläge bara attest och svar till medlemmar, och bara under respiten.
function taBortLjud(i: Rad): string[] {
  const vagar = db.inspelningsdelar.filter((x) => x.inspelning_id === i.id && x.filvag).map((x) => x.filvag as string)
  db.inspelningsdelar = db.inspelningsdelar.filter((x) => x.inspelning_id !== i.id)
  db.motesinspelningar = db.motesinspelningar.filter((x) => x !== i)
  return vagar
}
const taBortMotetsLjud = (mote: unknown) => db.motesinspelningar.filter((x) => x.mote_id === mote).flatMap(taBortLjud)
const fastBeslut = (b: Rad) => db.protokoll.some((p) => p.mote_id === b.mote_id && b.mote_id && p.status !== 'utkast') || (db.forslag ?? []).some((x) => x.beslut_id === b.id)
// Enheten som spelar in har hörts av de senaste tio minuterna.
const spelasIn = (i: Rad) => !i.avslutad && [i.senast_liv, i.startad, ...db.inspelningsdelar.filter((d) => d.inspelning_id === i.id).map((d) => d.skapad)].some((t) => t && Date.now() - new Date(String(t)).getTime() < 600e3)
const ANNAN_ENHET = 'Mötet spelas in just nu på en annan enhet. Den som spelar in avslutar inspelningen.'
const farSkriva = (pid: string | null, respitOk = false) => iStyrelsen(pid) && (!lasLage() || (respitOk && iRespit()))

/* ---------------------------------------------------------------- svar och fel */

const ok = (kropp?: unknown, status = 200): Svar => ({ status, kropp })
const fel = (message: string, code: string, status = code === '42501' ? 403 : code === '23505' || code === 'PT409' ? 409 : 400): Svar => ({ status, kropp: { code, message, details: null, hint: null } })
const ingenRatt = (tabell: string) => fel(`new row violates row-level security policy for table "${tabell}"`, '42501')

/* ---------------------------------------------------------------- frågor mot tabellerna */

// Samma kontroller som rensa_protokoll i databasen. Lämnar tillbaka det rensade innehållet eller ett felmeddelande.
function rensaProtokoll(p: unknown): Rad | string {
  if (!p || typeof p !== 'object' || Array.isArray(p)) return 'Protokollet kunde inte läsas'
  const i = p as Rad
  const finns = (id: unknown) => db.roller.some((r) => r.person_id === id && r.forening_id === FORENING)
  const narv = i.narvarande ?? []
  if (!Array.isArray(narv) || narv.length > 30) return 'Närvarolistan kunde inte läsas'
  if (!narv.every(finns)) return 'Den som var med på mötet måste finnas i föreningen'
  const ut: Rad = { narvarande: [...new Set(narv)] }
  for (const r of ['ordforande', 'sekreterare', 'justerare']) {
    if (!i[r]) continue
    if (!finns(i[r])) return 'Mötets ordförande, sekreterare och justerare måste finnas i föreningen'
    ut[r] = i[r]
  }
  const punkter = i.punkter ?? []
  if (!Array.isArray(punkter) || punkter.length > 40) return 'Protokollet får ha högst 40 punkter'
  const rena: Rad[] = []
  for (const pk of punkter as Rad[]) {
    const rubrik = String(pk.rubrik ?? '').trim()
    if (rubrik.length < 1 || rubrik.length > 200) return 'Varje punkt behöver en rubrik'
    if (String(pk.text ?? '').length > 6000) return 'En punkt är för lång. Dela upp den i flera.'
    const besl = pk.beslut ?? []
    if (!Array.isArray(besl) || besl.length > 10) return 'En punkt får ha högst tio beslut'
    const b2: Rad[] = []
    for (const b of besl as Rad[]) {
      const t = String(b.text ?? '').trim()
      if (t.length < 3 || t.length > 500) return 'Skriv vad styrelsen beslutade, med minst tre tecken'
      if (b.ansvarig && !finns(b.ansvarig)) return 'Den som är ansvarig för ett beslut måste sitta i styrelsen'
      const resIn = b.reservationer ?? []
      if (!Array.isArray(resIn) || resIn.length > 10) return 'Reservationerna kunde inte läsas'
      const res: Rad[] = []
      for (const y of resIn as Rad[]) {
        if (!y || !finns(y.person)) return 'Den som reserverar sig måste finnas i föreningen'
        if (String(y.skal ?? '').length > 300) return 'Skälet till en reservation får vara högst 300 tecken'
        if (!res.some((z) => z.person === y.person)) res.push({ person: y.person, ...(String(y.skal ?? '').trim() ? { skal: String(y.skal).trim() } : {}) })
      }
      b2.push({ text: t, ...(b.ansvarig ? { ansvarig: b.ansvarig } : {}), ...(b.uppfoljning ? { uppfoljning: b.uppfoljning } : {}), ...(res.length ? { reservationer: res } : {}) })
    }
    rena.push({ rubrik, text: String(pk.text ?? ''), beslut: b2 })
  }
  ut.punkter = rena
  const anm = i.anmalda ?? []
  if (!Array.isArray(anm) || anm.length > 20) return 'Listan över beslut mellan möten kunde inte läsas'
  if (!anm.every((x) => (db.forslag ?? []).some((fo) => fo.id === x && fo.status === 'beslutat'))) return 'Bara beslut som är fattade mellan mötena kan anmälas i protokollet'
  if (anm.length) ut.anmalda = [...new Set(anm)]
  return ut
}

// Samma regler som databasen har för ansökningar: vem som beslutar, vad ett beslut behöver och när det ligger fast.
const nyAnsokan = (d: Rad): Rad => ({
  id: nyttId(), arende_id: null, kontakt: null, motpart: null, skal: null, delar: [], fran: null, till: null, beskrivning: null, underlag_dokument_id: null, svar_senast: null, kollat: [], status: 'ny', villkor: null, avgift: null,
  skal_nej: null, beslut_datum: null, beslutsform: null, beslut_av: null, besked: null, besked_lamnat: null, besked_via: null, besked_av: null, avslutad: null, avslutad_av: null, intyg_dokument_id: null, skapad: nu(), skapad_av: null, andrad: nu(),
  ...d, forening_id: FORENING,
})
function ansokanFel(gammal: Rad, ny: Rad, pid: string | null): Svar | null {
  const avgjord = (s: unknown) => s === 'beviljad' || s === 'nekad'
  const andrat = Object.keys(ny).some((k) => !['avslutad', 'avslutad_av', 'intyg_dokument_id', 'andrad'].includes(k) && JSON.stringify(ny[k] ?? null) !== JSON.stringify(gammal[k] ?? null))
  if (gammal.besked_lamnat && andrat) return fel('Beskedet är lämnat, så beslutet ligger fast. Lägg in en ny ansökan om något ska prövas igen', '42501')
  if (!gammal.besked_lamnat && avgjord(gammal.status) && ny.status === gammal.status && andrat) return fel('Beslutet är inskrivet. Öppna ansökan igen om något ska ändras', '42501')
  if (ny.fran && ny.till && String(ny.till) < String(ny.fran)) return fel('new row for relation "ansokningar" violates check constraint', '23514')
  if (ny.status !== gammal.status) {
    if (avgjord(ny.status)) {
      if (avgjord(gammal.status) || gammal.status === 'aterkallad') return fel('Ansökan väntar inte på beslut', '22023')
      if (!arOrdinarieI(pid)) return fel('Bara en ordinarie ledamot skriver in beslutet', '42501')
      if (String(db.personer.find((p) => p.id === pid)?.namn ?? '').trim().toLowerCase() === String(ny.sokande).trim().toLowerCase()) return fel('Ansökan är din egen. En annan i styrelsen skriver in beslutet', '42501')
      if (!ny.beslut_datum || String(ny.beslut_datum) > idag()) return fel('Skriv vilken dag styrelsen beslutade. Den kan inte ligga framåt i tiden', '22023')
      if (ny.status === 'nekad' && !String(ny.skal_nej ?? '').trim()) return fel('Skriv varför styrelsen säger nej', '22023')
      if (ny.status === 'beviljad' && ny.slag === 'andrahand' && (!ny.fran || !ny.till)) return fel('Skriv från och till vilken dag tillståndet gäller', '22023')
      Object.assign(ny, { beslut_av: pid }, ny.status === 'beviljad' ? { skal_nej: null } : { villkor: null, avgift: null })
    } else if (avgjord(gammal.status)) {
      if (!arOrdinarieI(pid)) return fel('Bara en ordinarie ledamot öppnar ett beslut igen', '42501')
      Object.assign(ny, { beslut_datum: null, beslutsform: null, beslut_av: null, skal_nej: null, avslutad: null })
    }
  }
  if ((ny.avslutad ?? null) !== (gammal.avslutad ?? null)) {
    if (ny.avslutad && ny.status !== 'beviljad') return fel('Bara en beviljad ansökan kan markeras som avslutad', '22023')
    if (ny.avslutad && String(ny.avslutad) > idag()) return fel('Dagen kan inte ligga framåt i tiden', '22023')
    ny.avslutad_av = ny.avslutad ? pid : null
  }
  return null
}

// Tabeller som bara den med en roll i föreningen får läsa.
const LASBARA = new Set(['foreningar', 'roller', 'attestordning', 'leverantorer', 'fakturor', 'attester', 'leverantorskontroller', 'arenden', 'dokument', 'avtal', 'avtal_uppsagning', 'beslut', 'inbjudningar', 'abonnemang', 'logg', 'personer', 'arshjul', 'moten', 'stammor', 'motioner', 'bedrageri_rapporter', 'behorigheter', 'jav', 'javsdeklarationer', 'rutin_lasningar', 'protokoll', 'underhall', 'avstamningar', 'bankrader', 'forslag', 'forslag_svar', 'besiktningar', 'besiktningsanmarkningar',
  'motessvar', 'moteshandlingar', 'motesanteckningar', 'arendehandelser', 'revisorsfragor', 'motesinspelningar', 'inspelningsdelar', 'nyheter', 'arende_meddelanden', 'lan', 'handelseuppgifter', 'budgetar', 'offertforfragningar', 'offerter', 'ansokningar', ...PLATSTABELLER])

function tabell(namn: string): Rad[] {
  if (namn === 'avtal_uppsagning') {
    return db.avtal.map((a) => {
      const p = avtalsperiod({ slut: a.slut as string | null, uppsagningstid: a.uppsagningstid_manader as number | null, forlangs: !!a.forlangs_automatiskt, forlangning: a.forlangning_manader as number | null, uppsagd: a.uppsagd as string | null }, idag())
      return { ...a, sag_upp_senast: p.sagUppSenast, loper_till: p.loperTill }
    })
  }
  return db[namn] ?? []
}

function varde(v: string): unknown {
  if (v === 'null') return null
  if (v === 'true') return true
  if (v === 'false') return false
  return v
}
function jamfor(a: unknown, b: unknown): number {
  if (a == null && b == null) return 0
  if (a == null) return 1
  if (b == null) return -1
  if (typeof a === 'number' || typeof b === 'number') return Number(a) - Number(b)
  return String(a).localeCompare(String(b))
}
function matchar(r: Rad, kol: string, uttryck: string): boolean {
  let neg = false, u = uttryck
  if (u.startsWith('not.')) { neg = true; u = u.slice(4) }
  const i = u.indexOf('.')
  const op = u.slice(0, i), v = u.slice(i + 1), x = r[kol]
  let svar: boolean
  if (op === 'eq') svar = String(x) === v
  else if (op === 'neq') svar = String(x) !== v
  else if (op === 'is') svar = v === 'null' ? x == null : x === varde(v)
  else if (op === 'in') { const lista = v.replace(/^\(|\)$/g, '').split(',').map((s) => s.replace(/^"|"$/g, '')); svar = lista.includes(String(x)) }
  else if (op === 'gt') svar = x != null && jamfor(x, v) > 0
  else if (op === 'gte') svar = x != null && jamfor(x, v) >= 0
  else if (op === 'lt') svar = x != null && jamfor(x, v) < 0
  else if (op === 'lte') svar = x != null && jamfor(x, v) <= 0
  else svar = true
  return neg ? !svar : svar
}
const RESERVERADE = new Set(['select', 'order', 'limit', 'offset', 'columns', 'on_conflict'])
function filtrera(rader: Rad[], q: URLSearchParams): Rad[] {
  let ut = rader
  for (const [k, v] of q) {
    if (RESERVERADE.has(k)) continue
    // or=(a.is.null,and(b.is.null,c.gte.x)): raden räcker att matcha ett av villkoren, och i and(...) alla.
    if (k === 'or') {
      const villkor = v.slice(1, -1).split(/,(?![^(]*\))/).map((d) => (d.startsWith('and(') ? d.slice(4, -1).split(',') : [d])
        .map((e) => { const i = e.indexOf('.'); return [e.slice(0, i), e.slice(i + 1)] }))
      ut = ut.filter((r) => villkor.some((alla) => alla.every(([kol, u]) => matchar(r, kol, u))))
    } else ut = ut.filter((r) => matchar(r, k, v))
  }
  return ut
}
function sortera(rader: Rad[], order: string | null): Rad[] {
  if (!order) return rader
  const delar = order.split(',').map((o) => { const [kol, ...m] = o.split('.'); return { kol, ned: m.includes('desc'), forst: m.includes('nullsfirst') } })
  return [...rader].sort((a, b) => {
    for (const d of delar) {
      const x = a[d.kol], y = b[d.kol]
      if (x == null && y == null) continue
      if (x == null) return d.forst ? -1 : 1
      if (y == null) return d.forst ? 1 : -1
      const c = jamfor(x, y)
      if (c) return d.ned ? -c : c
    }
    return 0
  })
}
// Inbäddade tabeller, som fakturor(leverantorer(namn)), på samma sätt som databasens främmande nycklar.
const RELATIONER: Record<string, { tabell: string; nyckel: string; flera?: boolean }> = {
  'fakturor.leverantorer': { tabell: 'leverantorer', nyckel: 'leverantor_id' },
  'fakturor.attester': { tabell: 'attester', nyckel: 'faktura_id', flera: true },
  'roller.foreningar': { tabell: 'foreningar', nyckel: 'forening_id' },
  'roller.personer': { tabell: 'personer', nyckel: 'person_id' },
  'stammor.moten': { tabell: 'moten', nyckel: 'mote_id' },
  'protokoll.moten': { tabell: 'moten', nyckel: 'mote_id' },
  'bedrageri_rapporter.fakturor': { tabell: 'fakturor', nyckel: 'faktura_id' },
  'moteshandlingar.dokument': { tabell: 'dokument', nyckel: 'dokument_id' },
  'arendehandelser.dokument': { tabell: 'dokument', nyckel: 'dokument_id' },
}
function badda(namn: string, rader: Rad[], select: string | null): Rad[] {
  const inbaddat = [...(select ?? '').matchAll(/([a-z_]+)\(/g)].map((m) => m[1])
  if (!inbaddat.length) return rader.map((r) => ({ ...r }))
  return rader.map((r) => {
    const ut: Rad = { ...r }
    for (const rel of inbaddat) {
      const def = RELATIONER[`${namn}.${rel}`]
      if (!def) continue
      // En inbäddad rad kan ha egna inbäddade tabeller, som fakturor(leverantorer(namn)) i en rapport.
      ut[rel] = def.flera ? tabell(def.tabell).filter((x) => x[def.nyckel] === r.id).map((x) => ({ ...x }))
        : badda(def.tabell, tabell(def.tabell).filter((x) => x.id === r[def.nyckel]), select)[0] ?? null
    }
    return ut
  })
}

function las(namn: string, q: URLSearchParams, pid: string | null): Svar {
  if (!LASBARA.has(namn)) return ok([])
  let rader = tabell(namn)
  // Den som inte har någon roll ser ingenting, utom sig själv.
  if (namn === 'personer') rader = rader.filter((p) => harRoll(pid) || p.id === pid)
  else if (namn === 'roller') rader = rader.filter((r) => harRoll(pid) || r.person_id === pid)
  else if (!harRoll(pid)) rader = []
  if (namn === 'inbjudningar' && !farHantera(pid)) rader = []
  // De egna anteckningarna inför mötet läser bara den som skrev dem.
  if (namn === 'motesanteckningar') rader = rader.filter((r) => r.person_id === pid)
  // Inspelningarna, utskriften och förslaget till protokoll läser bara styrelsen.
  if ((namn === 'motesinspelningar' || namn === 'inspelningsdelar') && !iStyrelsen(pid)) rader = []
  // Ett utkast till protokoll är styrelsens arbete. Revisorn ser det när det är underskrivet.
  if (namn === 'protokoll' && !iStyrelsen(pid)) rader = rader.filter((r) => r.status !== 'utkast')
  if (namn === 'dokument' && !iStyrelsen(pid)) rader = rader.filter((r) => !BARA_STYRELSEN.includes(r.typ as string))
  rader = sortera(filtrera(rader, q), q.get('order'))
  const fran = Number(q.get('offset') ?? 0), antal = q.get('limit') ? Number(q.get('limit')) : undefined
  rader = rader.slice(fran, antal != null ? fran + antal : undefined)
  return ok(badda(namn, rader, q.get('select')))
}

/* ---------------------------------------------------------------- att skriva i tabellerna */

function infoga(namn: string, kropp: Rad | Rad[], pid: string | null): Svar {
  const rader = Array.isArray(kropp) ? kropp : [kropp]
  const sparade: Rad[] = []
  for (const in_ of rader) {
    if (namn === 'attester') {
      if (!farSkriva(pid, true)) return ingenRatt(namn)
      const f = db.fakturor.find((x) => x.id === in_.faktura_id)
      if (!f || f.status !== 'att_attestera') return fel(!f ? 'Fakturan finns inte kvar.' : f.status === 'attesterad' ? 'Fakturan är redan färdigattesterad.' : f.status === 'avvisad' ? 'Fakturan har avvisats och ska inte betalas.'
        : 'Fakturan är spärrad. Läs varför innan någon attesterar den.', '42501')
      const supp = !!db.attestordning[0]?.suppleanter_attesterar
      const behorig = aktivaRoller(pid).some((r) => ['ordforande', 'sekreterare', 'kassor', 'ledamot'].includes(r.roll as string) || (supp && r.roll === 'suppleant'))
      if (!behorig) return fel('Bara ledamöter som styrelsen gett rätt att attestera kan attestera', '42501')
      if (f.inlagd_av && f.inlagd_av === pid) return fel('Du lade in fakturan själv. En annan ledamot attesterar den.', '42501')
      if (db.jav.some((j) => j.person_id === pid && j.leverantor_id === f.leverantor_id && !j.upphort))
        return fel('Du har anmält jäv mot leverantören. En annan ledamot attesterar fakturan.', '42501')
      if (db.attester.some((a) => a.faktura_id === f.id && a.person_id === pid)) return fel('duplicate key value violates unique constraint', '23505')
      const rad = { id: nyttId(), forening_id: FORENING, faktura_id: f.id, person_id: pid, attesterad: nu() }
      db.attester.push(rad); sparade.push(rad)
      const grans = Number(db.attestordning[0]?.grans ?? 25000)
      const kravs = Number(f.belopp) > grans || f.bankgiro_bekraftat_av != null || uppdeladSumma(f, grans) > grans ? 2 : 1
      if (db.attester.filter((a) => a.faktura_id === f.id).length >= kravs) Object.assign(f, { status: 'attesterad', kravda_attester: kravs })
      logga('attester', rad.id, 'insert', pid)
      continue
    }
    if (namn === 'arenden') {
      if (!farSkriva(pid)) return ingenRatt(namn)
      if (!String(in_.rubrik ?? '').trim() || String(in_.avsandare_namn ?? '').length > 100 || String(in_.avsandare_kontakt ?? '').length > 200) return fel('new row for relation "arenden" violates check constraint', '23514')
      const rad = { id: nyttId(), kategori: 'ovrigt', kanal: null, meddelande: null, avsandare_namn: null, avsandare_kontakt: null, kalla: null, ...in_, forening_id: FORENING,
        skapad: nu(), status: 'nytt', svar: null, svar_via: null, besvarad: null, besvarad_av: null }
      db.arenden.push(rad); sparade.push(rad); logga('arenden', rad.id as string, 'insert', pid)
      continue
    }
    if (namn === 'beslut') {
      if (!farSkriva(pid)) return ingenRatt(namn)
      if (in_.ansvarig_person_id && !sitterIStyrelsen(in_.ansvarig_person_id as string)) return fel('Den som är ansvarig för ett beslut måste sitta i styrelsen', '22023')
      const rad = { id: nyttId(), mote_id: null, status: 'beslutat', ...in_ }
      db.beslut.push(rad); sparade.push(rad); logga('beslut', rad.id as string, 'insert', pid)
      continue
    }
    if (namn === 'arshjul') {
      if (!farSkriva(pid)) return ingenRatt(namn)
      const text = String(in_.handelse ?? '').trim()
      if (!text || text.length > 200 || !in_.datum) return fel('new row for relation "arshjul" violates check constraint', '23514')
      if (in_.ansvarig_person_id && !db.roller.some((r) => r.person_id === in_.ansvarig_person_id)) return fel('Den ansvariga ska ha ett uppdrag i föreningen', '42501')
      const rad = { id: nyttId(), forening_id: FORENING, handelse: text, datum: in_.datum, upprepning: in_.upprepning ?? 'arligen', typ: in_.typ ?? 'ovrigt', ansvarig_person_id: in_.ansvarig_person_id ?? null, senast_klar: null, klar_av: null, avslutad: false }
      db.arshjul.push(rad); sparade.push(rad); logga('arshjul', rad.id, 'insert', pid)
      continue
    }
    if (namn === 'moten' || namn === 'stammor' || namn === 'motioner') {
      if (!farSkriva(pid)) return ingenRatt(namn)
      if (namn === 'moten' && !['styrelsemote', 'konstituerande', 'stamma', 'extrastamma'].includes(String(in_.typ))) return fel('new row for relation "moten" violates check constraint', '23514')
      if (namn === 'stammor' && in_.mote_id && !db.moten.some((m) => m.id === in_.mote_id)) return fel('insert or update on table "stammor" violates foreign key constraint', '23503')
      if (namn === 'motioner') {
        if (!db.stammor.some((x) => x.id === in_.stamma_id)) return fel('insert or update on table "motioner" violates foreign key constraint', '23503')
        if (!String(in_.rubrik ?? '').trim() || String(in_.rubrik).length > 200 || !String(in_.text ?? '').trim()) return fel('new row for relation "motioner" violates check constraint', '23514')
      }
      const grund: Record<string, Rad> = {
        moten: { plats: null, kallelse: null, dagordning: [], narvaro: [] },
        stammor: { mote_id: null, form: 'fysisk', stadgarna_tillater_digital: false, motion_sista_dag: null, kallelse_skickad: null, kallelse_veckor: 2 },
        motioner: { medlem_id: null, inlamnad_av: null, inkom: idag(), ai_forslag: null, styrelsens_yttrande: null, beslut: null },
      }
      const rad = { id: nyttId(), ...grund[namn], ...in_, forening_id: FORENING }
      db[namn].push(rad); sparade.push(rad); logga(namn, rad.id as string, 'insert', pid)
      continue
    }
    if (namn === 'lan' || namn === 'handelseuppgifter') {
      if (!farSkriva(pid)) return ingenRatt(namn)
      const brist = namn === 'lan' ? lanFel(in_) : handelseFel(in_)
      if (brist) return brist
      if (namn === 'handelseuppgifter' && db.handelseuppgifter.length >= 60) return fel('Det finns redan 60 rader. Ta bort någon först.', '54000')
      const rad = { id: nyttId(), skapad: nu(), andrad: nu(), ...in_, forening_id: FORENING }
      db[namn].push(rad); sparade.push(rad); logga(namn, rad.id as string, 'insert', pid)
      continue
    }
    if (namn === 'budgetar') {
      if (!farSkriva(pid)) return ingenRatt(namn)
      if (db.budgetar.some((b) => Number(b.ar) === Number(in_.ar))) return fel('duplicate key value violates unique constraint', '23505')
      const rad: Rad = { id: nyttId(), hojning: 0, fran_manad: 1, utfall: {}, utfall_till: null, antagen: null, antagen_av: null, skapad: nu(), rader: [], ...in_, forening_id: FORENING, andrad: nu(), andrad_av: pid }
      const brist = budgetFel(null, rad, pid)
      if (brist) return brist
      db.budgetar.push(rad); sparade.push(rad); logga(namn, rad.id as string, 'insert', pid)
      continue
    }
    if (PLATSTABELLER.includes(namn)) {
      if (!farSkriva(pid)) return ingenRatt(namn)
      const rad = platsInfoga(platsmiljo(), namn, in_, pid)
      if ('kropp' in rad) return rad as Svar
      sparade.push(rad)
      continue
    }
    if (namn === 'ansokningar') {
      if (!farSkriva(pid)) return ingenRatt(namn)
      if (in_.arende_id && db.ansokningar.some((x) => x.arende_id === in_.arende_id)) return fel('duplicate key value violates unique constraint', '23505')
      const rad = nyAnsokan({ ...in_, skapad_av: pid })
      if (!String(rad.lagenhet ?? '').trim() || !String(rad.sokande ?? '').trim()) return fel('new row for relation "ansokningar" violates check constraint', '23514')
      db.ansokningar.push(rad); sparade.push(rad); logga(namn, rad.id as string, 'insert', pid)
      continue
    }
    if (namn === 'offertforfragningar' || namn === 'offerter') {
      if (!farSkriva(pid)) return ingenRatt(namn)
      const grund: Rad = namn === 'offerter'
        ? { orgnr: null, pris: null, moms: 'inkl', prisform: 'fast', villkor: null, ingar_inte: null, giltig_till: null, kan_borja: null, garanti: null, fskatt: false, forsakring: false, referenser: false, dokument_id: null, inkom: nu(), inlagd_av: pid }
        : { underlag: null, sista_svarsdag: null, pris_per: 'totalt', underhall_id: null, vald_offert: null, vald_nar: null, vald_av: null, motivering: null, skapad: nu(), skapad_av: pid }
      const rad: Rad = { id: nyttId(), ...grund, ...in_, forening_id: FORENING }
      if (namn === 'offerter') {
        const w = db.offertforfragningar.find((x) => x.id === rad.forfragan_id)
        if (!w || !String(rad.anbudsgivare ?? '').trim()) return fel('new row for relation "offerter" violates check constraint', '23514')
        if (w.vald_offert) return fel(OFFERT_VALD, '42501')
        if (db.offerter.filter((x) => x.forfragan_id === w.id).length >= 20) return fel('Det finns redan 20 offerter på arbetet', '54000')
      } else if (!String(rad.rubrik ?? '').trim()) return fel('new row for relation "offertforfragningar" violates check constraint', '23514')
      db[namn].push(rad); sparade.push(rad); logga(namn, rad.id as string, 'insert', pid)
      continue
    }
    if (namn === 'underhall') {
      if (!farSkriva(pid)) return ingenRatt(namn)
      const brist = underhallFel(in_)
      if (brist) return brist
      if (db.underhall.length >= 400) return fel('Underhållsplanen har redan 400 rader. Ta bort gamla rader först.', '54000')
      const rad = { id: nyttId(), genomfort: false, genomfort_ar: null, kalla: null, planerat_ar: null, kostnad: null, ...in_, forening_id: FORENING }
      db.underhall.push(rad); sparade.push(rad); logga('underhall', rad.id as string, 'insert', pid)
      continue
    }
    return ingenRatt(namn)
  }
  return ok(sparade, 201)
}

function uppdatera(namn: string, q: URLSearchParams, kropp: Rad, pid: string | null): Svar {
  const rader = filtrera(db[namn] ?? [], q)
  if (namn === 'arenden') {
    if (!farSkriva(pid)) return ingenRatt(namn)
    if (kropp.ansvarig_person_id && !db.roller.some((r) => r.person_id === kropp.ansvarig_person_id)) return fel('Den ansvariga ska ha ett uppdrag i föreningen', '42501')
    for (const r of rader) { Object.assign(r, kropp); if (kropp.status === 'klart') { r.avslutad = nu(); r.avslutad_av = pid } logga('arenden', r.id as string, 'update', pid) }
    return ok(undefined, 204)
  }
  if (namn === 'beslut' || namn === 'avtal') {
    if (!farSkriva(pid)) return ingenRatt(namn)
    if (namn === 'beslut') {
      // Ett beslut ur ett klart protokoll, eller ett som alla har svarat på mellan mötena, står kvar som det skrevs.
      if (['beslutstext', 'paragraf', 'reservationer', 'mote_id'].some((k) => k in kropp && rader.some((r) => JSON.stringify(kropp[k]) !== JSON.stringify(r[k] ?? null) && fastBeslut(r))))
        return fel('Beslutet är fattat och står i protokollet. Texten går inte att ändra.', '42501')
      if (kropp.ansvarig_person_id && !sitterIStyrelsen(kropp.ansvarig_person_id as string)) return fel('Den som är ansvarig för ett beslut måste sitta i styrelsen', '22023')
      if (['genomfort', 'avbrutet'].includes(kropp.status as string) && !arOrdinarieI(pid) && rader.some((r) => r.ansvarig_person_id !== pid))
        return fel('Bara den ansvariga eller en ordinarie ledamot bockar av ett beslut', '42501')
    }
    for (const r of rader) { Object.assign(r, kropp); logga(namn, r.id as string, 'update', pid) }
    return ok(undefined, 204)
  }
  if (namn === 'dokument') {
    if (!farSkriva(pid)) return ingenRatt(namn)
    if (Object.keys(kropp).some((k) => !['typ', 'titel', 'datum', 'utdrag', 'for_boende'].includes(k))) return fel('permission denied for table dokument', '42501')
    for (const r of rader) {
      if (kropp.for_boende && ['ansokan', 'motesutskrift', 'protokollforslag'].includes(String(kropp.typ ?? r.typ).toLowerCase()))
        return fel('new row for relation "dokument" violates check constraint "dokument_for_boende_check"', '23514')
      Object.assign(r, kropp); logga('dokument', r.id as string, 'update', pid)
    }
    return ok(undefined, 204)
  }
  if (namn === 'nyheter') {
    if (!farSkriva(pid)) return ingenRatt(namn)
    const t = (v: unknown) => String(v ?? '').trim()
    if (Object.keys(kropp).some((k) => !['rubrik', 'text', 'visas_till'].includes(k))) return fel('permission denied for table nyheter', '42501')
    for (const r of rader) {
      const andrat = ('rubrik' in kropp && t(kropp.rubrik) !== r.rubrik) || ('text' in kropp && t(kropp.text) !== r.text)
      Object.assign(r, kropp, 'rubrik' in kropp ? { rubrik: t(kropp.rubrik) } : {}, 'text' in kropp ? { text: t(kropp.text) } : {}, andrat ? { andrad: nu() } : {})
      logga('nyheter', r.id as string, 'update', pid)
    }
    return ok(undefined, 204)
  }
  if (namn === 'stammor' || namn === 'motioner' || namn === 'moten') {
    if (!farSkriva(pid)) return ingenRatt(namn)
    for (const r of rader) { Object.assign(r, kropp); logga(namn, r.id as string, 'update', pid) }
    return ok(undefined, 204)
  }
  if (namn === 'foreningar') {
    if (!farSkriva(pid)) return ingenRatt(namn)
    if (!arOrdinarieI(pid)) return fel('Bara ordinarie ledamöter ändrar jour, förvaltare, husets yta och vem som betalar', '42501')
    for (const r of rader) for (const k of ['jour_telefon', 'forvaltare', 'betalar_sjalv', 'boarea', 'rakenskapsar_startmanad']) if (k in kropp) r[k] = kropp[k]
    return ok(undefined, 204)
  }
  if (namn === 'arshjul') {
    if (!farSkriva(pid)) return ingenRatt(namn)
    // Bara texten, dagen, hur ofta och vem som ansvarar går att ändra. Avbockningen sätts av arshjul_klart.
    if ('avslutad' in kropp || 'senast_klar' in kropp || 'klar_av' in kropp) return fel('permission denied for table arshjul', '42501')
    if (kropp.ansvarig_person_id && !db.roller.some((r) => r.person_id === kropp.ansvarig_person_id)) return fel('Den ansvariga ska ha ett uppdrag i föreningen', '42501')
    for (const r of rader) { if (kropp.datum && kropp.datum !== r.datum) r.dag_i_manaden = Number(String(kropp.datum).slice(8)); Object.assign(r, kropp); logga('arshjul', r.id as string, 'update', pid) }
    return ok(undefined, 204)
  }
  if (namn === 'lan' || namn === 'handelseuppgifter') {
    if (!farSkriva(pid)) return ingenRatt(namn)
    for (const r of rader) {
      const brist = namn === 'lan' ? lanFel({ ...r, ...kropp }) : handelseFel({ ...r, ...kropp })
      if (brist) return brist
      Object.assign(r, kropp); logga(namn, r.id as string, 'update', pid)
    }
    return ok(undefined, 204)
  }
  if (namn === 'leverantorer') {
    if (!farSkriva(pid)) return ingenRatt(namn)
    if (Object.keys(kropp).some((k) => k !== 'kostnadsslag')) return fel('permission denied for table leverantorer', '42501')
    for (const r of rader) { Object.assign(r, kropp); logga(namn, r.id as string, 'update', pid) }
    return ok(undefined, 204)
  }
  if (namn === 'budgetar') {
    if (!farSkriva(pid)) return ingenRatt(namn)
    for (const r of rader) {
      const ny = { ...r, ...kropp }, brist = budgetFel(r, ny, pid)
      if (brist) return brist
      if (ny.antagen !== r.antagen) ny.antagen_av = ny.antagen ? pid : null
      // Två ändringar inom samma tusendels sekund får ändå var sin tid, som i databasen.
      Object.assign(r, ny, { andrad: new Date(Math.max(Date.now(), Date.parse(String(r.andrad)) + 1)).toISOString(), andrad_av: pid })
      logga(namn, r.id as string, 'update', pid)
    }
    return ok(rader.map((r) => ({ id: r.id })))
  }
  if (PLATSTABELLER.includes(namn)) return farSkriva(pid) ? platsAndra(platsmiljo(), namn, rader, kropp, pid) : ingenRatt(namn)
  if (namn === 'ansokningar') {
    if (!farSkriva(pid)) return ingenRatt(namn)
    for (const r of rader) {
      const ny = { ...r, ...kropp }
      const brist = ansokanFel(r, ny, pid)
      if (brist) return brist
      Object.assign(r, ny, { andrad: nu() }); logga(namn, r.id as string, 'update', pid)
    }
    return ok(rader.map((r) => ({ id: r.id })))
  }
  if (namn === 'offertforfragningar' || namn === 'offerter') {
    if (!farSkriva(pid)) return ingenRatt(namn)
    for (const r of rader) {
      if (namn === 'offerter' && db.offertforfragningar.find((x) => x.id === r.forfragan_id)?.vald_offert) return fel(OFFERT_VALD, '42501')
      if (namn === 'offertforfragningar' && 'vald_offert' in kropp && kropp.vald_offert !== r.vald_offert) {
        if (!arOrdinarieI(pid)) return fel('Bara en ordinarie ledamot väljer offert', '42501')
        const o = db.offerter.find((x) => x.id === kropp.vald_offert && x.forfragan_id === r.id)
        if (kropp.vald_offert && !o) return fel('Offerten hör inte till det här arbetet', '22023')
        const lika = (a: unknown, b: unknown) => !!a && String(a).trim().toLowerCase() === String(b ?? '').trim().toLowerCase()
        if (o && db.jav.some((j) => j.person_id === pid && !j.upphort && db.leverantorer.some((l) => l.id === j.leverantor_id && (lika(l.namn, o.anbudsgivare) || lika(l.orgnr, o.orgnr)))))
          return fel('Du har uppgett en koppling till firman. En annan i styrelsen behöver välja', '42501')
        Object.assign(r, kropp, o ? { vald_nar: nu(), vald_av: pid } : { vald_nar: null, vald_av: null, motivering: null })
      } else Object.assign(r, kropp)
      logga(namn, r.id as string, 'update', pid)
    }
    return ok(rader.map((r) => ({ id: r.id })))
  }
  if (namn === 'underhall') {
    if (!farSkriva(pid)) return ingenRatt(namn)
    for (const r of rader) {
      const brist = underhallFel({ ...r, ...kropp })
      if (brist) return brist
      Object.assign(r, kropp); logga('underhall', r.id as string, 'update', pid)
    }
    return ok(undefined, 204)
  }
  return ingenRatt(namn)
}

function taBort(namn: string, q: URLSearchParams, pid: string | null): Svar {
  if (namn === 'platser' || namn === 'platsinnehav') return farSkriva(pid) ? platsTaBort(platsmiljo(), namn, filtrera(db[namn], q), pid) : ingenRatt(namn)
  if (namn === 'beslut') {
    if (!farSkriva(pid)) return ingenRatt(namn)
    const valda = filtrera(db.beslut, q)
    if (valda.some(fastBeslut)) return fel('Beslutet är fattat och står i protokollet. Det går inte att ta bort.', '42501')
    db.beslut = db.beslut.filter((r) => !valda.includes(r))
    for (const r of valda) logga(namn, r.id as string, 'delete', pid)
    return ok(undefined, 204)
  }
  if (namn === 'avtal') {
    if (!farSkriva(pid)) return ingenRatt(namn)
    const bort = filtrera(db.avtal, q)
    if (bort.some((r) => db.fakturor.some((x) => x.grund_avtal === r.id))) return fel('Avtalet hör ihop med en faktura och sparas. Markera det som uppsagt i stället', '42501')
    db.avtal = db.avtal.filter((r) => !bort.includes(r))
    for (const r of bort) logga(namn, r.id as string, 'delete', pid)
    return ok(undefined, 204)
  }
  if (namn === 'ansokningar') {
    if (!farSkriva(pid)) return ingenRatt(namn)
    const bort = new Set(filtrera(db.ansokningar, q).filter((r) => !['beviljad', 'nekad'].includes(String(r.status))).map((r) => r.id))
    const underlag = db.ansokningar.filter((r) => bort.has(r.id)).map((r) => r.underlag_dokument_id)
    db.ansokningar = db.ansokningar.filter((r) => !bort.has(r.id))
    // Underlaget följer med ansökan i papperskorgen, om ingen annan ansökan använder det.
    for (const d of db.dokument) if (underlag.includes(d.id) && d.typ === 'ansokan' && !d.borttagen && !db.ansokningar.some((r) => r.underlag_dokument_id === d.id)) Object.assign(d, { borttagen: nu(), borttagen_av: pid, radering_begard: null, radering_begard_av: null })
    for (const id of bort) logga(namn, id as string, 'delete', pid)
    return ok([...bort].map((id) => ({ id })))
  }
  if (namn === 'nyheter') {
    if (!farSkriva(pid)) return ingenRatt(namn)
    const bort = new Set(filtrera(db.nyheter, q).map((r) => r.id))
    db.nyheter = db.nyheter.filter((r) => !bort.has(r.id))
    for (const id of bort) logga('nyheter', id as string, 'delete', pid)
    return ok(undefined, 204)
  }
  if (namn === 'inbjudningar') {
    if (!farHantera(pid)) return ingenRatt(namn)
    const bort = new Set(filtrera(db.inbjudningar, q).map((r) => r.id))
    db.inbjudningar = db.inbjudningar.filter((r) => !bort.has(r.id))
    return ok(undefined, 204)
  }
  if (namn === 'arshjul') {
    if (!farSkriva(pid)) return ingenRatt(namn)
    const bort = new Set(filtrera(db.arshjul, q).map((r) => r.id))
    db.arshjul = db.arshjul.filter((r) => !bort.has(r.id))
    return ok(undefined, 204)
  }
  if (namn === 'lan' || namn === 'handelseuppgifter' || namn === 'motioner') {
    if (!farSkriva(pid)) return ingenRatt(namn)
    const bort = new Set(filtrera(db[namn], q).map((r) => r.id))
    db[namn] = db[namn].filter((r) => !bort.has(r.id))
    for (const id of bort) logga(namn, id as string, 'delete', pid)
    return ok(undefined, 204)
  }
  if (namn === 'budgetar' || namn === 'offertforfragningar' || namn === 'offerter') {
    if (!farSkriva(pid)) return ingenRatt(namn)
    const valda = filtrera(db[namn], q).filter((r) => (namn === 'budgetar' ? !r.antagen : !r.vald_offert))
    if (namn === 'offerter' && valda.some((r) => db.offertforfragningar.find((x) => x.id === r.forfragan_id)?.vald_offert)) return fel(OFFERT_VALD, '42501')
    const bort = new Set(valda.map((r) => r.id))
    db[namn] = db[namn].filter((r) => !bort.has(r.id))
    if (namn === 'offertforfragningar') db.offerter = db.offerter.filter((o) => !bort.has(o.forfragan_id))
    for (const id of bort) logga(namn, id as string, 'delete', pid)
    return ok([...bort].map((id) => ({ id })))
  }
  if (namn === 'underhall') {
    if (!farSkriva(pid)) return ingenRatt(namn)
    const bort = new Set(filtrera(db.underhall, q).map((r) => r.id))
    db.underhall = db.underhall.filter((r) => !bort.has(r.id))
    for (const w of db.offertforfragningar) if (bort.has(w.underhall_id)) w.underhall_id = null
    return ok(undefined, 204)
  }
  return ingenRatt(namn)
}

// Samma gränser som databasens regler för lånen och för Om något händer.
function lanFel(r: Rad): Svar | null {
  const namn = String(r.namn ?? '').trim(), b = Number(r.belopp), ranta = r.ranta == null ? 0 : Number(r.ranta), a = r.amortering == null ? 0 : Number(r.amortering)
  return namn && namn.length <= 80 && b >= 0 && ranta >= 0 && ranta <= 30 && a >= 0 ? null : fel('new row for relation "lan" violates check constraint', '23514')
}
function handelseFel(r: Rad): Svar | null {
  const rubrik = String(r.rubrik ?? '').trim()
  const fint = !!rubrik && rubrik.length <= 80 && (r.slag === 'ring' ? /^[0-9 +()-]{3,20}$/.test(String(r.telefon ?? '')) : r.slag === 'plats' && !!String(r.text ?? '').trim()) && !(r.for_boende && r.typ === 'nycklar')
  return fint ? null : fel('new row for relation "handelseuppgifter" violates check constraint', '23514')
}

const OFFERT_VALD = 'Offerten är vald. Ångra valet först om något ska ändras'
// Samma regler som budget_regler i databasen.
function budgetFel(forra: Rad | null, r: Rad, pid: string | null): Svar | null {
  const lika = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b)
  if (forra?.antagen && r.antagen && !(lika(forra.rader, r.rader) && Number(forra.hojning) === Number(r.hojning) && forra.fran_manad === r.fran_manad)) return fel('Budgeten är antagen. Öppna den igen om den ska ändras', '42501')
  const l = Array.isArray(r.rader) ? r.rader as Rad[] : [], ids = new Set(l.map((x) => x.id)), summa = (n: unknown) => typeof n === 'number' && n >= 0 && n <= 1e10
  if (l.length > 60) return fel('Budgeten får ha högst 60 rader', '22023')
  if (ids.size !== l.length || !l.every((x) => /^[a-z0-9_-]{1,40}$/.test(String(x.id)) && summa(x.belopp) && String(x.namn ?? '').length <= 80 && String(x.anteckning ?? '').length <= 300)) return fel('En rad i budgeten är inte rätt ifylld', '22023')
  const u = Object.entries((r.utfall ?? {}) as Rad)
  if (!u.every(([k, v]) => ids.has(k) && summa(v))) return fel('Utfallet är inte rätt ifyllt', '22023')
  if (u.length > 0 && !r.utfall_till) return fel('Välj till och med vilken dag utfallet gäller', '22023')
  if (!(Number(r.hojning) >= -50 && Number(r.hojning) <= 100)) return fel('new row for relation "budgetar" violates check constraint', '23514')
  if (forra && r.antagen !== forra.antagen) {
    if (!arOrdinarieI(pid)) return fel('Bara en ordinarie ledamot antar en budget eller öppnar den igen', '42501')
    if (r.antagen && String(r.antagen) > idag()) return fel('Dagen då budgeten antogs kan inte ligga framåt i tiden', '22023')
    if (r.antagen && l.length === 0) return fel('Budgeten är tom', '22023')
  }
  return null
}

// Samma gränser som databasens regler för underhållsplanen.
function underhallFel(r: Rad): Svar | null {
  const del = String(r.komponent ?? '').trim(), atgard = String(r.atgard ?? '').trim()
  const ar = r.planerat_ar == null ? null : Number(r.planerat_ar), kostnad = r.kostnad == null ? null : Number(r.kostnad)
  const fint = !!del && del.length <= 120 && !!atgard && atgard.length <= 300 && (ar == null || (Number.isInteger(ar) && ar >= 1990 && ar <= 2100))
    && (kostnad == null || (kostnad >= 0 && kostnad <= 1e9))
  return fint ? null : fel('new row for relation "underhall" violates check constraint', '23514')
}

function arOrdinarieI(pid: string | null) {
  return aktivaRoller(pid).some((r) => ['ordforande', 'sekreterare', 'kassor', 'ledamot'].includes(r.roll as string))
}
function sitterIStyrelsen(person: string) {
  return aktivaRoller(person).some((r) => ['ordforande', 'sekreterare', 'kassor', 'ledamot', 'suppleant'].includes(r.roll as string))
}

// Samma regel som i databasen: samma leverantörs fakturor inom 30 dagar som var och en är minst 40 procent av gränsen.
function uppdeladSumma(f: Rad, grans: number): number {
  const del = (x: Rad) => x.grund !== 'avtal' && Number(x.belopp) <= grans && Number(x.belopp) >= grans * 0.4
  if (!del(f)) return 0
  const t0 = Date.parse(String(f.inkom))
  return db.fakturor.filter((x) => x.leverantor_id === f.leverantor_id && ['att_attestera', 'attesterad'].includes(x.status as string) && del(x)
    && Math.abs(Date.parse(String(x.inkom)) - t0) <= 30 * 864e5).reduce((s, x) => s + Number(x.belopp), 0)
}
const OKAND_GRUND = 'Ingen i styrelsen har sagt vad fakturan gäller. Betala inte för något som ingen har beställt.'
const BLOCKERAD = 'Styrelsen har spärrat leverantören som misstänkt bedrägeri. Betala inte. Bestrid fakturan skriftligen.'
function provaGrund(a: Rad): Svar | null {
  const g = a.p_grund
  if (g == null) return null
  if (!['avtal', 'beslut', 'bestallning', 'okand'].includes(String(g))) return fel('Okänt svar om vad fakturan gäller', '22023')
  if (g === 'avtal' && !db.avtal.some((x) => x.id === a.p_avtal)) return fel('Välj vilket avtal fakturan gäller', '22023')
  if (g === 'beslut' && !db.beslut.some((x) => x.id === a.p_beslut)) return fel('Välj vilket beslut fakturan gäller', '22023')
  if (g === 'bestallning' && !sitterIStyrelsen(String(a.p_bestallare ?? ''))) return fel('Välj vem i styrelsen som beställde', '22023')
  return null
}

function logga(tabell: string, rad_id: string, handling: string, pid: string | null) {
  db.logg.push({ forening_id: FORENING, tid: nu(), tabell, rad_id, handling, andrade_falt: null, person_id: pid })
}

/* ---------------------------------------------------------------- databasens funktioner */

// Ärendet bakom en medlems länk. Visningsläget sparar nycklarna som de är, eftersom inget lämnar webbläsaren.
const arendeForLank = (nyckel: unknown) => {
  if (typeof nyckel !== 'string' || !/^[0-9a-f]{64}$/.test(nyckel)) return null
  const l = db.arende_lankar.find((x) => x.nyckel === nyckel)
  return l ? db.arenden.find((x) => x.id === l.arende_id) ?? null : null
}
const KATEGORINAMN: Record<string, string> = { felanmalan: 'Felanmälan', fraga: 'Fråga', storning: 'Störning', ovrigt: 'Meddelande', andrahand: 'Ansökan om andrahand', renovering: 'Ansökan om ombyggnad' }
const SKYDDADE = ['protokoll', 'stadgar', 'arsredovisning']

const EGET_ORGNR = 'Det är föreningens eget organisationsnummer. Skriv leverantörens, eller lämna fältet tomt.'
// Samma ordning som databasens hitta_leverantor. En text är ett fel att visa.
const sammaNamn = (a: unknown, b: unknown) => String(a ?? '').trim().toLowerCase() === String(b ?? '').trim().toLowerCase()
function hittaLeverantor(namn: string, org: string | null): Rad | undefined | string {
  if (org && org === db.foreningar.find((x) => x.id === FORENING)?.orgnr) return EGET_ORGNR
  const paNummer = org ? db.leverantorer.find((l) => l.orgnr === org) : undefined
  if (paNummer) {
    const annan = sammaNamn(paNummer.namn, namn) ? undefined : db.leverantorer.find((l) => l.id !== paNummer.id && sammaNamn(l.namn, namn))
    return annan ? `Organisationsnumret ${org} hör till ${paNummer.namn} i Styrsam, inte till ${annan.namn}. Kontrollera namnet och numret mot fakturan.` : paNummer
  }
  return db.leverantorer.find((l) => sammaNamn(l.namn, namn) && (!org || !l.orgnr))
}
function funktion(namn: string, a: Rad, pid: string | null): Svar {
  const t = (v: unknown) => String(v ?? '').trim()
  if (PLATSFUNKTIONER.has(namn)) return platsfunktion(platsmiljo(), namn, a, pid)
  switch (namn) {
    case 'abonnemang_lage': return ok(harRoll(pid) ? abonnemangLage() : null)
    case 'respit_till': return ok(respitTill())
    case 'raderas_den': return ok(harRoll(pid) ? raderasDen() : null)
    case 'mitt_uppdrag_utanfor': {
      const idag = dagStr(new Date()), r = tabell('roller').filter((x) => x.person_id === pid && ((x.mandat_fran as string) > idag || (!!x.mandat_till && (x.mandat_till as string) < idag)))
        .sort((x, y) => Number((y.mandat_fran as string) > idag) - Number((x.mandat_fran as string) > idag) || String(y.mandat_till ?? '').localeCompare(String(x.mandat_till ?? '')))[0]
      return ok(r ? [{ forening: tabell('foreningar').find((f) => f.id === r.forening_id)?.namn, roll: r.roll, fran: r.mandat_fran, till: r.mandat_till ?? null }] : [])
    }
    case 'far_hantera_roller': return ok(farHantera(pid))
    case 'registrera_besok': return ok(undefined, 204)

    case 'lagg_in_faktura': {
      if (!farSkriva(pid)) return fel('Bara styrelsen kan lägga in fakturor', '42501')
      const namnL = t(a.p_leverantor), org = t(a.p_orgnr) || null, nr = t(a.p_fakturanummer), bg = t(a.p_bankgiro), belopp = Number(a.p_belopp)
      if (namnL.length < 2) return fel('Skriv leverantörens namn', '22023')
      if (org && !/^[0-9]{6}-[0-9]{4}$/.test(org)) return fel('Skriv organisationsnumret med tio siffror, till exempel 556600-0001', '22023')
      if (!nr) return fel('Skriv fakturanumret', '22023')
      if (!(belopp > 0 && belopp < 1e8)) return fel('Skriv beloppet att betala', '22023')
      if (!/^[0-9]{3,4}-[0-9]{4}$/.test(bg)) return fel('Skriv bankgirot med bindestreck, till exempel 5512-0937', '22023')
      const ff = t(a.p_forfaller)
      if (!ff || ff < dag(-365) || ff > dag(365)) return fel('Skriv dagen fakturan förfaller', '22023')
      const ocr = t(a.p_ocr) || null
      if (ocr && ocr.length > 60) return fel('OCR-numret eller meddelandet får vara högst 60 tecken', '22023')
      const grundFel = provaGrund(a)
      if (grundFel) return grundFel
      const traff = hittaLeverantor(namnL, org)
      if (typeof traff === 'string') return fel(traff, '22023')
      let lev = traff
      if (!lev) { lev = { id: nyttId(), forening_id: FORENING, namn: namnL, orgnr: org, bankgiro: null, bankgiro_historik: [], foreslaget_bankgiro: null, foreslaget_av: null, foreslaget_nar: null, blockerad: null, blockerad_av: null, blockerad_skal: null }; db.leverantorer.push(lev) }
      if (db.fakturor.some((f) => f.leverantor_id === lev!.id && f.fakturanummer === nr && f.status !== 'avvisad')) return fel(`Fakturan ${nr} från ${namnL} finns redan i Styrsam`, '23505')
      const kant = lev.bankgiro as string | null
      const id = nyttId()
      // Samma ordning som databasen: spärrad leverantör, varnat bankgiro, ny leverantör, nytt bankgiro, ingen vet vad den gäller.
      const [sparr_typ, sparr_skal] = lev.blockerad ? ['blockerad', BLOCKERAD]
        : kant !== bg && db.bedrageri_rapporter.some((r) => r.bankgiro === bg) ? ['varnat_bankgiro', `Styrelsen har tidigare avvisat en faktura till bankgirot ${bg} som misstänkt bedrägeri. Ring leverantören på numret i avtalet, inte numret på fakturan.`]
        : db.varnade_bankgiron.some((v) => v.bankgiro === bg) ? ['varnat_bankgiro', `Bankgirot ${bg} har stoppats som misstänkt bedrägeri i en annan förening i Styrsam. Ring leverantören på numret i avtalet, inte numret på fakturan.`]
        : kant == null ? ['ny_leverantor', 'Första fakturan från leverantören. Ring numret i avtalet och kontrollera bankgirot.']
        : kant !== bg ? ['nytt_bankgiro', `Bankgirot ${bg} skiljer sig från det kända ${kant}. Ring numret i avtalet, inte numret på fakturan.`]
        : a.p_grund === 'okand' ? ['okand_grund', OKAND_GRUND] : [null, null]
      db.fakturor.push({
        id, forening_id: FORENING, leverantor_id: lev.id, fakturanummer: nr, belopp: Math.round(belopp * 100) / 100, bankgiro: bg, forfaller: ff, inkom: nu(),
        status: sparr_typ ? 'sparrad' : 'att_attestera', sparr_typ, sparr_skal, misstankt: false,
        grund: a.p_grund ?? null, grund_avtal: a.p_grund === 'avtal' ? a.p_avtal : null, grund_beslut: a.p_grund === 'beslut' ? a.p_beslut : null,
        bestalld_av: a.p_grund === 'bestallning' ? a.p_bestallare : null,
        bankgiro_bekraftat_av: null, underlag: a.p_underlag ?? null, inlagd_av: pid, ocr, betald: null, betald_av: null, betald_markerad: null,
      })
      logga('fakturor', id, 'insert', pid)
      return ok(id)
    }
    case 'bekrafta_bankgiro': {
      const f = db.fakturor.find((x) => x.id === a.p_faktura)
      if (!f || !farSkriva(pid)) return fel('Fakturan finns inte', '42501')
      if (f.status !== 'sparrad') return fel('Fakturan är inte spärrad', '22023')
      if (f.sparr_typ === 'blockerad') return fel('Leverantören är spärrad som misstänkt bedrägeri. Häv spärren under Leverantörer om det var fel.', '42501')
      if (f.sparr_typ === 'okand_grund') return fel('Fakturan väntar på att någon säger vad den gäller, inte på ett samtal', '22023')
      if (f.inlagd_av && f.inlagd_av === pid) return fel('Du lade in fakturan själv. En annan ledamot ringer och bekräftar bankgirot.', '42501')
      if (!String(a.p_nummer ?? '').trim() || !String(a.p_person ?? '').trim()) return fel('Skriv numret du ringde och vem du talade med', '22023')
      db.leverantorskontroller.push({
        id: nyttId(), forening_id: f.forening_id, leverantor_id: f.leverantor_id, typ: 'ringd_pa_avtalets_nummer', resultat: 'stammer', kalla: 'ledamot', kontrollerad: nu(), kontrollerad_av: pid,
        detalj: `Bankgiro ${f.bankgiro} bekräftat i telefon. Ringde ${String(a.p_nummer).trim()} och talade med ${String(a.p_person).trim()}.`,
      })
      if (!db.leverantorskontroller.some((k) => k.leverantor_id === f.leverantor_id && k.typ === 'ringd_pa_avtalets_nummer' && k.resultat === 'stammer' && (k.kontrollerad as string) >= (f.inkom as string)))
        return fel('Ring leverantören på avtalets nummer och spara samtalet innan bankgirot bekräftas', '42501')
      const l = db.leverantorer.find((x) => x.id === f.leverantor_id)!
      if (l.foreslaget_bankgiro === f.bankgiro && l.foreslaget_av && l.foreslaget_av !== pid) {
        // Någon annan har redan föreslagit samma bankgiro. Två är överens, så det blir det kända.
        l.bankgiro_historik = [...(l.bankgiro_historik as Rad[]), { bankgiro: f.bankgiro, fran: idag(), tidigare: l.bankgiro, inlagt_av: l.foreslaget_av, kontrollerad_av: pid, satt: 'samtal_och_godkant' }]
        Object.assign(l, { bankgiro: f.bankgiro, foreslaget_bankgiro: null, foreslaget_av: null, foreslaget_nar: null })
      } else if (l.bankgiro !== f.bankgiro) {
        // Det nya bankgirot väntar på en andra ledamot. Fakturan släpps redan nu, med två attester.
        Object.assign(l, { foreslaget_bankgiro: f.bankgiro, foreslaget_av: pid, foreslaget_nar: nu() })
      }
      if (f.grund === 'okand') Object.assign(f, { sparr_typ: 'okand_grund', bankgiro_bekraftat_av: pid,
        sparr_skal: 'Bankgirot stämmer, men ingen i styrelsen har sagt vad fakturan gäller. Betala inte för något som ingen har beställt.' })
      else Object.assign(f, { status: 'att_attestera', sparr_skal: null, sparr_typ: null, bankgiro_bekraftat_av: pid })
      logga('fakturor', f.id as string, 'update', pid)
      return ok(undefined, 204)
    }

    case 'ange_grund': {
      const f = db.fakturor.find((x) => x.id === a.p_faktura)
      if (!f || !farSkriva(pid)) return fel('Fakturan finns inte', '42501')
      if (!['sparrad', 'att_attestera'].includes(f.status as string)) return fel(`Fakturan är redan ${f.status === 'attesterad' ? 'attesterad' : 'avvisad'}`, '22023')
      if (a.p_grund == null || a.p_grund === 'okand') return fel('Välj ett avtal, ett beslut eller vem som beställde', '22023')
      const grundFel = provaGrund(a)
      if (grundFel) return grundFel
      Object.assign(f, { grund: a.p_grund, grund_avtal: a.p_grund === 'avtal' ? a.p_avtal : null, grund_beslut: a.p_grund === 'beslut' ? a.p_beslut : null,
        bestalld_av: a.p_grund === 'bestallning' ? a.p_bestallare : null })
      if (f.sparr_typ === 'okand_grund') Object.assign(f, { status: 'att_attestera', sparr_typ: null, sparr_skal: null })
      logga('fakturor', f.id as string, 'update', pid)
      return ok(undefined, 204)
    }

    case 'misstankt_bedrageri': {
      const f = db.fakturor.find((x) => x.id === a.p_faktura)
      if (!f || !pid || !farSkriva(pid, true)) return fel('Fakturan finns inte', '42501')
      if (f.status === 'avvisad') return fel('Fakturan är redan avvisad', '22023')
      if (f.misstankt) return fel('Fakturan är redan märkt som misstänkt bedrägeri', '22023')
      const o = t(a.p_skal)
      if (o.length < 3) return fel('Skriv varför ni tror att fakturan är falsk', '22023')
      const l = db.leverantorer.find((x) => x.id === f.leverantor_id)!
      Object.assign(f, { status: f.betald ? f.status : 'avvisad', misstankt: true, avvisad_av: pid, avvisad_nar: nu(), avvisad_orsak: ('Misstänkt bedrägeri: ' + o).slice(0, 300) })
      if (l.bankgiro == null || l.bankgiro === f.bankgiro) {
        Object.assign(l, { blockerad: nu(), blockerad_av: pid, blockerad_skal: o.slice(0, 300), foreslaget_bankgiro: null, foreslaget_av: null, foreslaget_nar: null })
        for (const x of db.fakturor.filter((x) => x.leverantor_id === l.id && ['sparrad', 'att_attestera'].includes(x.status as string)))
          Object.assign(x, { status: 'sparrad', sparr_typ: 'blockerad', sparr_skal: BLOCKERAD })
      } else if (l.foreslaget_bankgiro === f.bankgiro) Object.assign(l, { foreslaget_bankgiro: null, foreslaget_av: null, foreslaget_nar: null })
      if (!db.bedrageri_rapporter.some((r) => r.faktura_id === f.id))
        db.bedrageri_rapporter.push({ id: nyttId(), forening_id: FORENING, faktura_id: f.id, bankgiro: f.bankgiro, rapporterad_av: pid, rapporterad: nu(), bekraftad_av: null, bekraftad: null })
      logga('fakturor', f.id as string, 'update', pid)
      return ok(undefined, 204)
    }
    case 'bekrafta_bedrageri': {
      const r = db.bedrageri_rapporter.find((x) => x.id === a.p_rapport)
      if (!r || !pid || !farSkriva(pid)) return fel('Rapporten finns inte', '42501')
      if (r.bekraftad) return fel('Rapporten är redan bekräftad', '22023')
      if (!arOrdinarieI(pid)) return fel('Bara ordinarie ledamöter bekräftar en misstanke om bedrägeri', '42501')
      if (r.rapporterad_av === pid) return fel('Du rapporterade fakturan själv. En annan ordinarie ledamot bekräftar.', '42501')
      Object.assign(r, { bekraftad: nu(), bekraftad_av: pid })
      const v = db.varnade_bankgiron.find((x) => x.bankgiro === r.bankgiro)
      if (v) v.senast_varnad = idag()
      else db.varnade_bankgiron.push({ bankgiro: r.bankgiro, forst_varnad: idag(), senast_varnad: idag(), antal_foreningar: 1 })
      return ok(undefined, 204)
    }
    case 'hav_blockering': {
      const l = db.leverantorer.find((x) => x.id === a.p_leverantor)
      if (!l || !pid || !farSkriva(pid)) return fel('Leverantören finns inte', '42501')
      if (!l.blockerad) return fel('Leverantören är inte spärrad', '22023')
      if (!arOrdinarieI(pid)) return fel('Bara ordinarie ledamöter häver en spärr', '42501')
      if (l.blockerad_av === pid) return fel('Du spärrade leverantören själv. En annan ordinarie ledamot häver spärren.', '42501')
      Object.assign(l, { blockerad: null, blockerad_av: null, blockerad_skal: null })
      for (const f of db.fakturor.filter((x) => x.leverantor_id === l.id && x.status === 'sparrad' && x.sparr_typ === 'blockerad')) {
        if (l.bankgiro && f.bankgiro === l.bankgiro) Object.assign(f, f.grund === 'okand' ? { sparr_typ: 'okand_grund', sparr_skal: OKAND_GRUND } : { status: 'att_attestera', sparr_typ: null, sparr_skal: null })
        else Object.assign(f, l.bankgiro ? { sparr_typ: 'nytt_bankgiro', sparr_skal: `Bankgirot ${f.bankgiro} skiljer sig från det kända ${l.bankgiro}. Ring numret i avtalet, inte numret på fakturan.` }
          : { sparr_typ: 'ny_leverantor', sparr_skal: 'Första fakturan från leverantören. Ring numret i avtalet och kontrollera bankgirot.' })
      }
      logga('leverantorer', l.id as string, 'update', pid)
      return ok(undefined, 204)
    }

    case 'avvisa_faktura': {
      const f = db.fakturor.find((x) => x.id === a.p_faktura)
      if (!f || !pid || !farSkriva(pid, true)) return fel('Fakturan finns inte', '42501')
      if (f.status === 'avvisad') return fel('Fakturan är redan avvisad', '22023')
      if (f.betald) return fel('Fakturan är markerad som betald och kan inte avvisas. Kontakta leverantören om beloppet blev fel.', '22023')
      const supp = !!db.attestordning[0]?.suppleanter_attesterar
      const farAtt = aktivaRoller(pid).some((r) => ['ordforande', 'sekreterare', 'kassor', 'ledamot'].includes(r.roll as string) || (supp && r.roll === 'suppleant'))
      if (f.inlagd_av !== pid && !farAtt) return fel('Bara den som lade in fakturan eller en ledamot som attesterar kan avvisa den', '42501')
      const orsak = t(a.p_orsak)
      if (orsak.length < 3) return fel('Skriv varför fakturan avvisas', '22023')
      Object.assign(f, { status: 'avvisad', avvisad_av: pid, avvisad_nar: nu(), avvisad_orsak: orsak.slice(0, 300) })
      logga('fakturor', f.id as string, 'update', pid)
      return ok(undefined, 204)
    }

    // Styrsam flyttar aldrig pengar. Den som har betalat i banken säger till, också under respiten i läsläget.
    case 'faktura_betald': {
      const f = db.fakturor.find((x) => x.id === a.p_faktura)
      if (!f || !farSkriva(pid, true)) return fel('Fakturan finns inte', '42501')
      if (f.status !== 'attesterad') return fel('Fakturan är inte attesterad och ska inte betalas än', '22023')
      if (f.betald) return fel('Fakturan är redan markerad som betald', '22023')
      Object.assign(f, { betald: idag(), betald_av: pid, betald_markerad: nu() })
      logga('fakturor', f.id as string, 'update', pid)
      return ok(undefined, 204)
    }
    case 'faktura_inte_betald': {
      const f = db.fakturor.find((x) => x.id === a.p_faktura)
      if (!f || !farSkriva(pid, true)) return fel('Fakturan finns inte', '42501')
      if (!f.betald) return fel('Fakturan är inte markerad som betald', '22023')
      if (f.betald_av !== pid || (f.betald_markerad as string) < new Date(Date.now() - 7 * 864e5).toISOString())
        return fel('Bara den som markerade fakturan som betald kan ta tillbaka det, inom sju dagar', '42501')
      Object.assign(f, { betald: null, betald_av: null, betald_markerad: null })
      logga('fakturor', f.id as string, 'update', pid)
      return ok(undefined, 204)
    }

    case 'foresla_leverantor': {
      if (!farSkriva(pid)) return fel('Bara styrelsen kan lägga in leverantörer', '42501')
      const namnL = t(a.p_namn), org = t(a.p_orgnr) || null, bg = t(a.p_bankgiro)
      if (namnL.length < 2 || namnL.length > 200) return fel('Skriv leverantörens namn', '22023')
      if (org && !/^[0-9]{6}-[0-9]{4}$/.test(org)) return fel('Skriv organisationsnumret med tio siffror, till exempel 556600-0001', '22023')
      if (!/^[0-9]{3,4}-[0-9]{4}$/.test(bg)) return fel('Skriv bankgirot med bindestreck, till exempel 5512-0937', '22023')
      const traff = hittaLeverantor(namnL, org)
      if (typeof traff === 'string') return fel(traff, '22023')
      let l = traff
      if (!l) { l = { id: nyttId(), forening_id: FORENING, namn: namnL, orgnr: org, bankgiro: null, bankgiro_historik: [] }; db.leverantorer.push(l) }
      else if (l.bankgiro === bg) return fel(`${l.namn} finns redan med bankgiro ${bg}`, '23505')
      else if (l.bankgiro) return fel(`${l.namn} har redan bankgiro ${l.bankgiro}. Ett nytt bankgiro bekräftas när en faktura med det kommer in, efter ett samtal till leverantören.`, '42501')
      Object.assign(l, { foreslaget_bankgiro: bg, foreslaget_av: pid, foreslaget_nar: nu(), orgnr: l.orgnr ?? org })
      return ok(l.id)
    }
    case 'andra_leverantor': {
      const l = db.leverantorer.find((x) => x.id === a.p_leverantor)
      if (!l || !farSkriva(pid)) return fel('Leverantören finns inte', '42501')
      const n = t(a.p_namn), o = t(a.p_orgnr) || null
      if (n.length < 2 || n.length > 200) return fel('Skriv leverantörens namn', '22023')
      if (o && !/^[0-9]{6}-[0-9]{4}$/.test(o)) return fel('Skriv organisationsnumret med tio siffror, till exempel 556600-0001', '22023')
      if (o && o === db.foreningar.find((x) => x.id === FORENING)?.orgnr) return fel(EGET_ORGNR, '22023')
      if (db.leverantorer.some((x) => x.id !== l.id && ((o && x.orgnr === o) || (sammaNamn(x.namn, n) && (x.orgnr ?? null) === o)))) return fel('Det finns redan en leverantör med det namnet eller organisationsnumret', '23505')
      Object.assign(l, { namn: n, orgnr: o }); logga('leverantorer', l.id as string, 'update', pid)
      return ok(undefined, 204)
    }
    case 'ta_bort_leverantor': {
      const l = db.leverantorer.find((x) => x.id === a.p_leverantor)
      if (!l || !farSkriva(pid)) return fel('Leverantören finns inte', '42501')
      if (!arOrdinarieI(pid)) return fel('Bara ordinarie ledamöter tar bort en leverantör', '42501')
      if (db.fakturor.some((x) => x.leverantor_id === l.id)) return fel('Leverantören har fakturor i Styrsam och går inte att ta bort. Är namnet fel går det att ändra.', '22023')
      if (l.blockerad) return fel('Leverantören är spärrad som misstänkt bedrägeri. Häv spärren först, om den var fel.', '22023')
      if (db.jav.some((x) => x.leverantor_id === l.id && !x.upphort)) return fel('En ledamot har anmält jäv mot leverantören. Den går inte att ta bort så länge jävet gäller.', '22023')
      db.leverantorer = db.leverantorer.filter((x) => x.id !== l.id); logga('leverantorer', l.id as string, 'delete', pid)
      return ok(undefined, 204)
    }
    case 'godkann_leverantor': {
      const l = db.leverantorer.find((x) => x.id === a.p_leverantor)
      if (!l || !farSkriva(pid)) return fel('Leverantören finns inte', '42501')
      if (l.blockerad) return fel('Leverantören är spärrad som misstänkt bedrägeri', '42501')
      if (!l.foreslaget_bankgiro) return fel('Det finns inget bankgiro att godkänna', '22023')
      const supp = !!db.attestordning[0]?.suppleanter_attesterar
      if (!aktivaRoller(pid).some((r) => ['ordforande', 'sekreterare', 'kassor', 'ledamot'].includes(r.roll as string) || (supp && r.roll === 'suppleant')))
        return fel('Bara ledamöter som får attestera kan godkänna ett bankgiro', '42501')
      if (!l.foreslaget_av) return fel('Det går inte att se vem som lade in bankgirot. Lägg in leverantören igen.', '42501')
      if (l.foreslaget_av === pid) return fel('Du lade in bankgirot själv. En annan ledamot godkänner det.', '42501')
      const bg = l.foreslaget_bankgiro as string
      l.bankgiro_historik = [...((l.bankgiro_historik as Rad[]) ?? []), { bankgiro: bg, fran: idag(), tidigare: l.bankgiro ?? null, inlagt_av: l.foreslaget_av, kontrollerad_av: pid, satt: l.bankgiro ? 'samtal_och_godkant' : 'godkant_av_tva' }]
      Object.assign(l, { bankgiro: bg, foreslaget_bankgiro: null, foreslaget_av: null, foreslaget_nar: null })
      // Fakturor som spärrades för att leverantören var ny släpps om bankgirot är det godkända. De kräver två attester.
      for (const f of db.fakturor.filter((x) => x.leverantor_id === l.id && x.status === 'sparrad' && ['ny_leverantor', 'nytt_bankgiro'].includes(x.sparr_typ as string))) {
        if (f.bankgiro === bg) Object.assign(f, f.grund === 'okand'
          ? { sparr_typ: 'okand_grund', bankgiro_bekraftat_av: pid, sparr_skal: 'Bankgirot stämmer, men ingen i styrelsen har sagt vad fakturan gäller. Betala inte för något som ingen har beställt.' }
          : { status: 'att_attestera', sparr_skal: null, sparr_typ: null, bankgiro_bekraftat_av: pid })
        else Object.assign(f, { sparr_typ: 'nytt_bankgiro', sparr_skal: `Bankgirot ${f.bankgiro} skiljer sig från det kända ${bg}. Ring numret i avtalet, inte numret på fakturan.` })
      }
      logga('leverantorer', l.id as string, 'update', pid)
      return ok(undefined, 204)
    }
    case 'foresla_attestregler': {
      const o = db.attestordning[0]
      if (!aktivaRoller(pid).some((r) => ['ordforande', 'sekreterare', 'kassor', 'ledamot'].includes(r.roll as string))) return fel('Bara ordinarie ledamöter kan föreslå nya attestregler', '42501')
      if (!farSkriva(pid)) return fel('Föreningen är i läsläge', '42501')
      const g = Number(a.p_grans), b = t(a.p_beslut), sup = a.p_suppleanter === true
      if (!Number.isInteger(g) || g < 0 || g > 10000000) return fel('Skriv gränsen i hela kronor, högst 10 000 000', '22023')
      if (b.length < 1 || b.length > 200) return fel('Skriv var beslutet står', '22023')
      if (Number(o.grans) === g && !!o.suppleanter_attesterar === sup) return fel('Reglerna är redan sådana', '22023')
      Object.assign(o, { foreslagen_grans: g, foreslaget_suppleanter: sup, foreslaget_beslut: b, foreslaget_av: pid, foreslaget_nar: nu() })
      return ok(undefined, 204)
    }
    case 'godkann_attestregler': {
      const o = db.attestordning[0]
      if (!aktivaRoller(pid).some((r) => ['ordforande', 'sekreterare', 'kassor', 'ledamot'].includes(r.roll as string))) return fel('Bara ordinarie ledamöter kan godkänna nya attestregler', '42501')
      if (!farSkriva(pid)) return fel('Föreningen är i läsläge', '42501')
      if (o.foreslagen_grans == null) return fel('Det finns inget förslag att godkänna', '22023')
      if (o.foreslaget_av === pid) return fel('Du föreslog reglerna själv. En annan ledamot godkänner dem.', '42501')
      o.historik = [...((o.historik as Rad[]) ?? []), { grans: o.grans, suppleanter: o.suppleanter_attesterar, beslut: o.beslut ?? null, till: idag(), foreslaget_av: o.foreslaget_av, godkant_av: pid }]
      Object.assign(o, { grans: o.foreslagen_grans, suppleanter_attesterar: o.foreslaget_suppleanter, beslut: o.foreslaget_beslut, beslutad: idag(), foreslagen_grans: null, foreslaget_suppleanter: null, foreslaget_beslut: null, foreslaget_av: null, foreslaget_nar: null })
      logga('attestordning', FORENING, 'update', pid)
      return ok(undefined, 204)
    }
    case 'avvisa_attestregler': {
      const o = db.attestordning[0]
      if (!farSkriva(pid)) return fel('Bara styrelsen kan ta bort förslaget', '42501')
      Object.assign(o, { foreslagen_grans: null, foreslaget_suppleanter: null, foreslaget_beslut: null, foreslaget_av: null, foreslaget_nar: null })
      return ok(undefined, 204)
    }
    case 'avvisa_leverantor': {
      const l = db.leverantorer.find((x) => x.id === a.p_leverantor)
      if (!l || !farSkriva(pid)) return fel('Leverantören finns inte', '42501')
      if (!l.foreslaget_bankgiro) return fel('Det finns inget bankgiro att ta bort', '22023')
      Object.assign(l, { foreslaget_bankgiro: null, foreslaget_av: null, foreslaget_nar: null })
      if (!l.bankgiro && !db.fakturor.some((f) => f.leverantor_id === l.id)) db.leverantorer = db.leverantorer.filter((x) => x.id !== l.id)
      return ok(undefined, 204)
    }

    // Klart: en uppgift som inte kommer tillbaka avslutas. En som kommer tillbaka får nästa dag.
    case 'arshjul_klart': {
      const u = db.arshjul.find((x) => x.id === a.p_uppgift)
      if (!u || !farSkriva(pid)) return fel('Uppgiften finns inte', '42501')
      if (u.avslutad) return fel('Uppgiften är redan klar', '22023')
      const man = ({ manadsvis: 1, kvartalsvis: 3, arligen: 12, vart_tredje_ar: 36, vart_sjatte_ar: 72, vart_tionde_ar: 120 } as Record<string, number>)[String(u.upprepning)]
      if (!man) { Object.assign(u, { avslutad: true, senast_klar: idag(), klar_av: pid }); return ok(null) }
      if (a.p_datum && a.p_datum !== u.datum) return fel('Uppgiften är redan markerad som klar eller ändrad av någon annan. Titta på dagen i listan', '22023')
      // Som i databasen: en dag som inte finns i den nya månaden blir månadens sista dag, och den 31:a kommer tillbaka.
      const dd = Number(u.dag_i_manaden ?? String(u.datum).slice(8))
      u.dag_i_manaden = dd
      const fram = (d: string) => {
        const [y, m] = d.split('-').map(Number); const t = (m - 1) + man
        const ny = y + Math.floor(t / 12), nm = (t % 12) + 1, sista = new Date(Date.UTC(ny, nm, 0)).getUTCDate()
        return `${ny}-${String(nm).padStart(2, '0')}-${String(Math.min(dd, sista)).padStart(2, '0')}`
      }
      let nasta = fram(u.datum as string)
      while (nasta <= idag()) nasta = fram(nasta)
      Object.assign(u, { datum: nasta, senast_klar: idag(), klar_av: pid })
      logga('arshjul', u.id as string, 'update', pid)
      return ok(nasta)
    }

    // Påminnelserna: valet sparas på personen. I visningsläget skickas aldrig något mejl.
    case 'satt_leverantor_telefon': {
      const l = db.leverantorer.find((x) => x.id === a.p_leverantor)
      if (!l || !farSkriva(pid)) return fel('Leverantören finns inte', '42501')
      const t = typeof a.p_telefon === 'string' ? a.p_telefon.trim() : ''
      if (t && !/^[0-9+][0-9 ()-]{5,19}$/.test(t)) return fel('Skriv telefonnumret med siffror, till exempel 08-465 004 50', '22023')
      Object.assign(l, { telefon: t || null, telefon_av: t ? pid : null, telefon_nar: t ? nu() : null })
      logga('leverantorer', l.id as string, 'update', pid)
      return ok(undefined, 204)
    }
    case 'lagg_till_behorighet': {
      if (!farSkriva(pid)) return fel('Bara styrelsen lägger in behörigheter', '42501')
      if (!db.roller.some((r) => r.person_id === a.p_person)) return fel('Personen har inget uppdrag i föreningen', '22023')
      const typer = ['bank_betala', 'bank_se', 'kort', 'firmatecknare', 'nycklar', 'forvaltare', 'annat']
      if (!typer.includes(a.p_typ as string)) return fel('Välj vilken sorts behörighet det är', '22023')
      const b = typeof a.p_beskrivning === 'string' && a.p_beskrivning.trim() ? a.p_beskrivning.trim() : null
      if (a.p_typ === 'annat' && !b) return fel('Skriv vad behörigheten gäller', '22023')
      const rad = { id: nyttId(), forening_id: FORENING, person_id: a.p_person, typ: a.p_typ, beskrivning: b, tillagd: nu(), tillagd_av: pid, borttagen: null, borttagen_av: null }
      db.behorigheter.push(rad); logga('behorigheter', rad.id, 'insert', pid)
      return ok(rad.id)
    }
    case 'ta_bort_behorighet': {
      const b = db.behorigheter.find((x) => x.id === a.p_behorighet)
      if (!b || !farSkriva(pid)) return fel('Behörigheten finns inte', '42501')
      if (b.borttagen) return fel('Behörigheten är redan borttagen', '22023')
      if (b.person_id === pid) return fel('Det är din egen behörighet. En annan i styrelsen bekräftar att den är borttagen.', '42501')
      Object.assign(b, { borttagen: nu(), borttagen_av: pid }); logga('behorigheter', b.id as string, 'update', pid)
      return ok(undefined, 204)
    }
    case 'lamna_javsdeklaration': {
      if (!farSkriva(pid)) return fel('Bara styrelsen lämnar jävsdeklarationer', '42501')
      const lista = Array.isArray(a.p_kopplingar) ? a.p_kopplingar as Rad[] : null
      if (!lista || lista.length > 50) return fel('Deklarationen kunde inte läsas', '22023')
      const med = new Set<string>()
      for (const k of lista) {
        const lev = String(k.leverantor ?? ''), besk = String(k.beskrivning ?? '').trim()
        if (!db.leverantorer.some((l) => l.id === lev)) return fel('Leverantören finns inte i föreningen', '22023')
        if (besk.length < 3 || besk.length > 300) return fel('Skriv kort vad kopplingen är, till exempel att din bror äger firman', '22023')
        med.add(lev)
        const finns = db.jav.find((j) => j.person_id === pid && j.leverantor_id === lev && !j.upphort)
        if (finns) finns.beskrivning = besk
        else db.jav.push({ id: nyttId(), forening_id: FORENING, person_id: pid, leverantor_id: lev, beskrivning: besk, anmald: nu(), upphort: null })
      }
      for (const j of db.jav) if (j.person_id === pid && !j.upphort && !med.has(j.leverantor_id as string)) j.upphort = nu()
      const ar = Number(idag().slice(0, 4))
      const d = db.javsdeklarationer.find((x) => x.person_id === pid && x.ar === ar)
      if (d) d.lamnad = nu()
      else db.javsdeklarationer.push({ id: nyttId(), forening_id: FORENING, person_id: pid, ar, lamnad: nu() })
      logga('javsdeklarationer', FORENING, 'insert', pid)
      return ok(undefined, 204)
    }
    case 'spara_protokollutkast': {
      const pr = db.protokoll.find((x) => x.id === a.p_protokoll && x.status === 'utkast')
      if (pr && farSkriva(pid) && a.p_sedan !== pr.andrad) return fel('Någon annan i styrelsen har sparat utkastet medan du skrev', 'PT409')
      const s = funktion('spara_protokoll', a, pid)
      if (s.status >= 300) return s
      return ok({ id: s.kropp, andrad: db.protokoll.find((x) => x.id === s.kropp)!.andrad })
    }
    case 'spara_protokoll': {
      if (!farSkriva(pid)) return fel('Bara styrelsen skriver protokoll', '42501')
      const datum = String(a.p_datum ?? '')
      if (!/^\d{4}-\d{2}-\d{2}$/.test(datum) || datum < '2000-01-01') return fel('Skriv mötets datum', '22023')
      const plats = String(a.p_plats ?? '').trim()
      if (plats.length > 1000) return fel('Platsen får vara högst 1000 tecken', '22023')
      const ren = rensaProtokoll(a.p_innehall)
      if (typeof ren === 'string') return fel(ren, '22023')
      const klockan = svenskKlocka(datum, '18:00')
      if (!a.p_protokoll) {
        const mote = { id: nyttId(), forening_id: FORENING, typ: 'styrelsemote', datum: klockan, plats: plats || null, kallelse: null, dagordning: [], narvaro: [] }
        const pr = { id: nyttId(), forening_id: FORENING, mote_id: mote.id, status: 'utkast', underskrivet: null, skapad: nu(), andrad: nu(), skapad_av: pid, text: '', innehall: ren }
        db.moten.push(mote); db.protokoll.push(pr); logga('protokoll', pr.id, 'insert', pid)
        return ok(pr.id)
      }
      const pr = db.protokoll.find((x) => x.id === a.p_protokoll && x.status === 'utkast')
      if (!pr) return fel('Protokollet är redan klart och går inte att ändra', '42501')
      Object.assign(pr, { innehall: ren, andrad: nu() })
      const m = db.moten.find((x) => x.id === pr.mote_id)
      // Mötets klockslag står kvar. Svaren på kallelsen också, eftersom mötet har ett protokoll.
      if (m) Object.assign(m, { datum: dagStr(new Date(m.datum as string)) === datum ? m.datum : svenskKlocka(datum, new Date(m.datum as string).toLocaleTimeString('sv-SE', { timeZone: 'Europe/Stockholm', hour: '2-digit', minute: '2-digit' })), plats: plats || null })
      logga('protokoll', pr.id as string, 'update', pid)
      return ok(pr.id)
    }
    case 'protokoll_klart': {
      const pr = db.protokoll.find((x) => x.id === a.p_protokoll)
      if (!pr) return fel(BORTA.protokoll, 'PT409')
      if (!farSkriva(pid)) return fel('Bara styrelsen gör protokollet klart', '42501')
      if (pr.status !== 'utkast') return fel('Protokollet är redan klart', '42501')
      const inn = pr.innehall as { justerare?: string; anmalda?: string[]; punkter: { rubrik: string; text: string; beslut: { text: string; ansvarig?: string; uppfoljning?: string; reservationer?: { person: string; skal?: string }[] }[] }[] }
      if (!inn.punkter.length) return fel('Protokollet har inga punkter', '22023')
      if (!inn.justerare) return fel('Välj vem som justerar protokollet', '22023')
      let antal = 0, text = ''
      inn.punkter.forEach((p, i) => {
        text += `§ ${i + 1} ${p.rubrik}\n${p.text}\n`
        for (const b of p.beslut) {
          const res = (b.reservationer ?? []).map((y) => ({ person_id: y.person, namn: String(db.personer.find((x) => x.id === y.person)?.namn ?? 'En ledamot'), skal: y.skal ?? null }))
          const rad = { id: nyttId(), forening_id: FORENING, mote_id: pr.mote_id, dokument_id: null, paragraf: `§ ${i + 1}`, beslutstext: b.text, ansvarig_person_id: b.ansvarig ?? null, uppfoljning: b.uppfoljning ?? null, status: 'beslutat', reservationer: res }
          db.beslut.push(rad); logga('beslut', rad.id, 'insert', pid)
          text += `Beslut: ${b.text}\n`; antal++
          for (const y of res) text += `Reservation: ${y.namn} reserverade sig mot beslutet.${y.skal ? ` Skäl: ${y.skal}` : ''}\n`
        }
        text += '\n'
      })
      Object.assign(pr, { status: 'for_justering', text: text.trim(), andrad: nu() })
      for (const fo of db.forslag ?? []) if ((inn.anmalda ?? []).includes(fo.id as string) && !fo.anmalt_i) fo.anmalt_i = pr.id
      logga('protokoll', pr.id as string, 'update', pid)
      return ok(antal)
    }
    case 'planera_mote': {
      if (!farSkriva(pid)) return fel('Bara styrelsen bestämmer möten', '42501')
      const datum = String(a.p_datum ?? ''), klocka = String(a.p_tid ?? '').slice(0, 5)
      const sist = dagStr(new Date(Date.now() + 366 * 864e5))
      if (!/^\d{4}-\d{2}-\d{2}$/.test(datum) || !/^\d{2}:\d{2}$/.test(klocka) || datum < idag() || datum > sist) return fel('Välj en dag från i dag och högst ett år framåt', '22023')
      const plats = String(a.p_plats ?? '').trim()
      if (plats.length > 1000) return fel('Platsen får vara högst 1000 tecken', '22023')
      if (!Array.isArray(a.p_dagordning) || a.p_dagordning.some((x) => typeof x !== 'string')) return fel('Dagordningen kunde inte läsas', '22023')
      const punkter = (a.p_dagordning as string[]).map((x) => x.trim()).filter(Boolean)
      if (punkter.some((x) => x.length > 200)) return fel('En punkt på dagordningen får vara högst 200 tecken', '22023')
      if (punkter.length < 1 || punkter.length > 40) return fel('Dagordningen behöver mellan en och 40 punkter', '22023')
      if (!a.p_mote) {
        const rad = { id: nyttId(), forening_id: FORENING, typ: 'styrelsemote', datum: svenskKlocka(datum, klocka), plats: plats || null, kallelse: null, narvaro: [], dagordning: punkter, kallelse_skickad: null, spelas_in: a.p_spelas_in === true, andrad: nu(), planerat_av: pid }
        db.moten.push(rad); logga('moten', rad.id, 'insert', pid)
        return ok(rad.id)
      }
      const m = db.moten.find((x) => x.id === a.p_mote && x.typ === 'styrelsemote')
      if (!m || db.protokoll.some((x) => x.mote_id === m.id)) return fel('Mötet finns inte, eller har redan ett protokoll', '42501')
      // Flyttas mötet till en annan dag eller tid gäller svaren inte längre.
      if (m.datum !== svenskKlocka(datum, klocka)) db.motessvar = db.motessvar.filter((x) => x.mote_id !== m.id)
      Object.assign(m, { datum: svenskKlocka(datum, klocka), plats: plats || null, dagordning: punkter, andrad: nu() })
      if (typeof a.p_spelas_in === 'boolean') m.spelas_in = a.p_spelas_in
      logga('moten', m.id as string, 'update', pid)
      return ok(m.id)
    }
    case 'markera_kallelse': {
      const m = db.moten.find((x) => x.id === a.p_mote && x.typ === 'styrelsemote')
      if (!m) return fel(BORTA.mote, 'PT409')
      if (!farSkriva(pid)) return fel('Bara styrelsen skickar kallelsen', '42501')
      m.kallelse_skickad = nu(); logga('moten', m.id as string, 'update', pid)
      return ok(undefined, 204)
    }
    case 'ta_bort_mote': {
      const m = db.moten.find((x) => x.id === a.p_mote && x.typ === 'styrelsemote')
      if (!m || !farSkriva(pid) || db.protokoll.some((x) => x.mote_id === m.id) || db.beslut.some((b) => b.mote_id === m.id)) return fel('Mötet finns inte, eller har redan ett protokoll', '42501')
      if (db.motesinspelningar.some((i) => i.mote_id === m.id && spelasIn(i))) return fel('Mötet spelas in just nu. Avsluta inspelningen först.', '22023')
      const ljud = taBortMotetsLjud(m.id)
      db.moten = db.moten.filter((x) => x !== m); logga('moten', m.id as string, 'delete', pid)
      for (const t of ['motessvar', 'moteshandlingar', 'motesanteckningar']) db[t] = db[t].filter((x) => x.mote_id !== m.id)
      return ok(ljud)
    }
    case 'protokoll_for_mote': {
      const m = db.moten.find((x) => x.id === a.p_mote && x.typ === 'styrelsemote')
      if (!m) return fel(BORTA.mote, 'PT409')
      if (!farSkriva(pid)) return fel('Bara styrelsen skriver protokoll', '42501')
      const finns = db.protokoll.find((x) => x.mote_id === m.id)
      if (finns) return ok(finns.id)
      if (dagStr(new Date(m.datum as string)) > dagStr(new Date())) return fel('Protokollet skrivs tidigast dagen för mötet', '22023')
      const fast: [RegExp, string][] = [[/^mötets öppnande/i, 'Ordföranden öppnade mötet.'], [/^godkännande av dagordningen/i, 'Dagordningen godkändes.'],
        [/^föregående protokoll/i, 'Föregående protokoll lades till handlingarna.'], [/^mötets avslutande/i, 'Ordföranden avslutade mötet.']]
      // De som satt i styrelsen på mötesdagen, också om styrelsen har bytts sedan dess.
      const dagen = dagStr(new Date(m.datum as string)), satt = (r: Rad) => (r.mandat_fran as string) <= dagen && (!r.mandat_till || (r.mandat_till as string) >= dagen)
      const ordinarie = db.roller.filter((r) => ['ordforande', 'sekreterare', 'kassor', 'ledamot'].includes(r.roll as string) && satt(r))
      // De som har svarat att de kommer står som närvarande, också en suppleant. Den som har svarat nej står inte med.
      const svaret = (p: unknown) => db.motessvar.find((x) => x.mote_id === m.id && x.person_id === p)?.svar
      const suppleanter = db.roller.filter((r) => r.roll === 'suppleant' && satt(r))
      const narvarande = [...new Set([...ordinarie.filter((r) => svaret(r.person_id) !== 'kommer_inte'), ...suppleanter.filter((r) => svaret(r.person_id) === 'kommer')].map((r) => r.person_id))]
      const pr = { id: nyttId(), forening_id: FORENING, mote_id: m.id, status: 'utkast', underskrivet: null, skapad: nu(), andrad: nu(), skapad_av: pid, text: '', innehall: {
        narvarande: narvarande, ordforande: ordinarie.find((r) => r.roll === 'ordforande')?.person_id, sekreterare: pid,
        punkter: (m.dagordning as string[]).map((rubrik) => ({ rubrik, text: fast.find(([re]) => re.test(rubrik))?.[1] ?? '', beslut: [] })) } as Rad }
      const oanmalda = (db.forslag ?? []).filter((fo) => fo.status === 'beslutat' && !fo.anmalt_i).sort((x, y) => String(x.avgjort).localeCompare(String(y.avgjort)))
      const anmPunkt = (pr.innehall.punkter as Rad[]).find((x) => /^anmälan av beslut mellan möten/i.test(String(x.rubrik)))
      if (anmPunkt && oanmalda.length) {
        const javNamn = (fo: Rad) => (db.forslag_svar ?? []).filter((sv) => sv.forslag_id === fo.id && sv.svar === 'jav').map((sv) => String(db.personer.find((x) => x.id === sv.person_id)?.namn ?? '')).sort((a, b) => a.localeCompare(b, 'sv'))
        anmPunkt.text = 'Följande beslut har fattats mellan mötena. Alla ordinarie ledamöter har svarat, och ingen har sagt nej. Besluten anmäls här.\n' + oanmalda.map((fo) => `– ${fo.text} (${dagStr(new Date(fo.avgjort as string))})${javNamn(fo).length ? `. Deltog inte på grund av jäv: ${javNamn(fo).join(', ')}` : ''}`).join('\n')
        pr.innehall.anmalda = oanmalda.map((fo) => fo.id)
      }
      db.protokoll.push(pr); logga('protokoll', pr.id, 'insert', pid)
      return ok(pr.id)
    }
    case 'svara_mote': {
      const m = db.moten.find((x) => x.id === a.p_mote && x.typ === 'styrelsemote' && x.planerat_av)
      if (!m) return fel(BORTA.mote, 'PT409')
      if (!pid || !farSkriva(pid)) return fel('Bara styrelsen svarar på kallelsen', '42501')
      if (new Date(m.datum as string).getTime() < Date.now()) return fel('Mötet har redan börjat', '22023')
      if (!['kommer', 'kommer_inte'].includes(String(a.p_svar))) return fel('Välj om du kommer eller inte', '22023')
      const k = String(a.p_kommentar ?? '').trim()
      if (k.length > 200) return fel('Kommentaren får vara högst 200 tecken', '22023')
      const finns = db.motessvar.find((x) => x.mote_id === m.id && x.person_id === pid)
      if (finns) { Object.assign(finns, { svar: a.p_svar, kommentar: k || null, svarat: nu() }); logga('motessvar', finns.id as string, 'update', pid) }
      else { const rad = { id: nyttId(), mote_id: m.id, forening_id: FORENING, person_id: pid, svar: a.p_svar, kommentar: k || null, svarat: nu() }; db.motessvar.push(rad); logga('motessvar', rad.id, 'insert', pid) }
      return ok(undefined, 204)
    }
    case 'lagg_till_handling': {
      const m = db.moten.find((x) => x.id === a.p_mote && x.typ === 'styrelsemote' && x.planerat_av)
      if (!m) return fel(BORTA.mote, 'PT409')
      if (!pid || !farSkriva(pid)) return fel('Bara styrelsen lägger till handlingar', '42501')
      if (!(m.dagordning as string[]).includes(String(a.p_punkt))) return fel('Punkten finns inte i dagordningen', '22023')
      const t = String(a.p_text ?? '').trim()
      if (!a.p_dokument && !t) return fel('Välj ett dokument eller skriv en kort text', '22023')
      if (t.length > 1000) return fel('Texten får vara högst 1 000 tecken', '22023')
      if (a.p_dokument && !db.dokument.some((d) => d.id === a.p_dokument && !d.borttagen)) return fel('Dokumentet finns inte bland föreningens dokument', '22023')
      if (db.moteshandlingar.filter((h) => h.mote_id === m.id).length >= 40) return fel('Mötet har redan 40 handlingar. Ta bort någon först.', '54000')
      const rad = { id: nyttId(), forening_id: FORENING, mote_id: m.id, punkt: String(a.p_punkt), dokument_id: a.p_dokument ?? null, text: t || null, skapad: nu(), skapad_av: pid }
      db.moteshandlingar.push(rad); logga('moteshandlingar', rad.id, 'insert', pid)
      return ok(rad.id)
    }
    case 'ta_bort_handling': {
      const h = db.moteshandlingar.find((x) => x.id === a.p_handling)
      if (!h || !farSkriva(pid)) return fel('Handlingen finns inte', '42501')
      db.moteshandlingar = db.moteshandlingar.filter((x) => x !== h); logga('moteshandlingar', h.id as string, 'delete', pid)
      return ok(undefined, 204)
    }
    case 'spara_anteckning': {
      const m = db.moten.find((x) => x.id === a.p_mote && x.typ === 'styrelsemote')
      if (!m) return fel(BORTA.mote, 'PT409')
      if (!pid || !farSkriva(pid)) return fel('Bara styrelsen antecknar inför mötet', '42501')
      const punkt = String(a.p_punkt ?? ''), t = String(a.p_text ?? '').trim()
      if (!punkt.trim() || punkt.length > 200) return fel('Punkten kunde inte läsas', '22023')
      if (t.length > 2000) return fel('Anteckningen får vara högst 2 000 tecken', '22023')
      const finns = db.motesanteckningar.find((x) => x.mote_id === m.id && x.person_id === pid && x.punkt === punkt)
      // Anteckningarna loggas inte: de är den enskildes.
      if (!t) db.motesanteckningar = db.motesanteckningar.filter((x) => x !== finns)
      else if (finns) Object.assign(finns, { text: t, andrad: nu() })
      else db.motesanteckningar.push({ mote_id: m.id, forening_id: FORENING, person_id: pid, punkt, text: t, andrad: nu() })
      return ok(undefined, 204)
    }
    case 'lamna_synpunkt': {
      if (!harRoll(pid)) return fel('Du har inget uppdrag i föreningen', '42501')
      const text = String(a.p_text ?? '').trim(), sida = String(a.p_sida ?? '').trim()
      if (text.length < 3 || text.length > 2000) return fel('Skriv synpunkten med mellan tre och 2 000 tecken', '22023')
      if (sida.length > 40) return fel('Välj vad synpunkten gäller i listan', '22023')
      if (db.synpunkter.filter((x) => x.person_id === pid && String(x.skapad).slice(0, 10) === nu().slice(0, 10)).length >= 10) return fel('Du har skickat tio synpunkter i dag. Skicka fler i morgon.', '54000')
      // I visningsläget stannar synpunkten här. Ingenting skickas någonstans.
      db.synpunkter.push({ id: nyttId(), forening_id: FORENING, person_id: pid, roll: aktivaRoller(pid)[0]?.roll ?? null, sida: sida || null, text, vill_ha_svar: !!a.p_vill_ha_svar, skapad: nu() })
      return ok(undefined, 204)
    }
    case 'stall_revisorsfraga': {
      if (!aktivaRoller(pid).some((r) => r.roll === 'revisor')) return fel('Bara revisorn ställer frågor till styrelsen här', '42501')
      if (lasLage()) return fel('Föreningen är i läsläge', '42501')
      if (a.p_faktura && a.p_beslut) return fel('En fråga gäller en faktura eller ett beslut, inte båda', '22023')
      const text = String(a.p_text ?? '').trim()
      if (text.length < 3 || text.length > 1000) return fel('Skriv frågan med mellan tre och 1 000 tecken', '22023')
      let galler: string | null = null
      if (a.p_faktura) {
        const fa = db.fakturor.find((x) => x.id === a.p_faktura)
        if (!fa) return fel('Fakturan finns inte i föreningen', '22023')
        const lev = db.leverantorer.find((l) => l.id === fa.leverantor_id)
        const belopp = Number(fa.belopp).toLocaleString('sv-SE', { minimumFractionDigits: 2, maximumFractionDigits: 2 }).replace(/\u00a0|\u202f/g, ' ')
        galler = `Fakturan från ${lev?.namn ?? 'okänd leverantör'}, nummer ${fa.fakturanummer}, ${belopp} kr`
      }
      if (a.p_beslut) {
        const b = db.beslut.find((x) => x.id === a.p_beslut)
        if (!b) return fel('Beslutet finns inte i föreningen', '22023')
        galler = 'Beslutet: ' + String(b.beslutstext).slice(0, 240)
      }
      if (db.revisorsfragor.filter((x) => !x.svar).length >= 50) return fel('Det finns redan 50 frågor som väntar på svar', '54000')
      const rad = { id: nyttId(), forening_id: FORENING, faktura_id: a.p_faktura ?? null, beslut_id: a.p_beslut ?? null, galler, text, stalld: nu(), stalld_av: pid, svar: null, svarad: null, svarad_av: null }
      db.revisorsfragor.push(rad); logga('revisorsfragor', rad.id, 'insert', pid)
      return ok(rad.id)
    }
    case 'svara_revisorsfraga': {
      const q = db.revisorsfragor.find((x) => x.id === a.p_fraga)
      if (!q) return fel(BORTA.revisorsfraga, 'PT409')
      if (!farSkriva(pid) || !arOrdinarieI(pid)) return fel('Bara ordinarie ledamöter svarar revisorn', '42501')
      if (q.svar) return fel('Frågan är redan besvarad', '23505')
      const svar = String(a.p_svar ?? '').trim()
      if (svar.length < 1 || svar.length > 2000) return fel('Skriv svaret med högst 2 000 tecken', '22023')
      Object.assign(q, { svar, svarad: nu(), svarad_av: pid }); logga('revisorsfragor', q.id as string, 'update', pid)
      return ok(undefined, 204)
    }
    case 'ta_tillbaka_revisorsfraga': {
      const q = db.revisorsfragor.find((x) => x.id === a.p_fraga)
      if (!q || q.stalld_av !== pid || !aktivaRoller(pid).some((r) => r.roll === 'revisor')) return fel('Bara den som ställde frågan tar tillbaka den', '42501')
      if (q.svar) return fel('Frågan är besvarad och står kvar', '23505')
      db.revisorsfragor = db.revisorsfragor.filter((x) => x !== q); logga('revisorsfragor', q.id as string, 'delete', pid)
      return ok(undefined, 204)
    }
    case 'logga_handelse': {
      const ar = db.arenden.find((x) => x.id === a.p_arende)
      if (!ar) return fel(BORTA.arende, 'PT409')
      if (!pid || !farSkriva(pid)) return fel('Bara styrelsen skriver i händelseloggen', '42501')
      const datum = String(a.p_datum ?? ''), t = String(a.p_text ?? '').trim()
      if (!/^\d{4}-\d{2}-\d{2}$/.test(datum) || datum > idag() || datum < dag(-1830)) return fel('Välj dagen då det hände. Den kan inte ligga i framtiden.', '22023')
      if (!['samtal', 'brev', 'mejl', 'besok', 'iakttagelse', 'beslut', 'annat'].includes(String(a.p_typ))) return fel('Välj vad som hände', '22023')
      if (t.length < 3 || t.length > 1000) return fel('Skriv vad som hände, med mellan tre och 1 000 tecken', '22023')
      if (a.p_dokument && !db.dokument.some((d) => d.id === a.p_dokument && !d.borttagen)) return fel('Dokumentet finns inte bland föreningens dokument', '22023')
      if (db.arendehandelser.filter((h) => h.arende_id === ar.id).length >= 200) return fel('Ärendet har redan 200 händelser', '54000')
      const rad = { id: nyttId(), forening_id: FORENING, arende_id: ar.id, datum, typ: a.p_typ, text: t, dokument_id: a.p_dokument ?? null, skapad: nu(), skapad_av: pid }
      db.arendehandelser.push(rad); logga('arendehandelser', rad.id, 'insert', pid)
      return ok(rad.id)
    }
    case 'spara_avstamning': {
      if (!farSkriva(pid)) return fel('Bara styrelsen stämmer av mot banken', '42501')
      return stamAv(String(a.p_fran ?? ''), String(a.p_till ?? ''), a.p_rader, pid)
    }
    case 'forklara_betalningar': {
      const ids = Array.isArray(a.p_rader) ? a.p_rader as string[] : []
      const t = String(a.p_text ?? '').trim()
      if (!pid || ids.length < 1 || ids.length > 500) return fel('Välj mellan en och 500 utbetalningar', '22023')
      if (!['bankavgift', 'lan', 'skatt', 'arvode', 'autogiro', 'faktura_utanfor', 'annat'].includes(String(a.p_typ))) return fel('Välj vad utbetalningen gäller', '22023')
      if (t.length > 300) return fel('Förklaringen får vara högst 300 tecken', '22023')
      const valda = db.bankrader.filter((b) => ids.includes(b.id as string))
      if (!farSkriva(pid) || valda.some((b) => b.utfall === 'attesterad' && !b.varnat && b.annat_bankgiro == null)) return fel('Bara styrelsen förklarar utbetalningar, och bara dem som inte stämmer med en attesterad faktura', '42501')
      if (t.length < 3 && (a.p_typ === 'annat' || valda.some((b) => ['fore_attest', 'inte_attesterad', 'dubbel'].includes(b.utfall as string) || b.varnat || b.annat_bankgiro != null))) return fel('Skriv en förklaring med minst tre tecken', '22023')
      if (valda.length === 0) return fel('Utbetalningarna finns inte', '42501')
      for (const b of valda) { Object.assign(b, { forklaring_typ: a.p_typ, forklaring: t || null, forklarad_av: pid, forklarad: nu() }); logga('bankrader', b.id as string, 'update', pid) }
      return ok(valda.length)
    }
    case 'ta_bort_avstamning': {
      const av = db.avstamningar.find((x) => x.id === a.p_avstamning)
      if (!av) return fel('Kontoutdraget är redan borttaget.', 'PT409')
      if (!farSkriva(pid)) return fel('Bara styrelsen tar bort ett inläst kontoutdrag', '42501')
      const n = db.bankrader.filter((b) => b.avstamning_id === av.id).length
      db.bankrader = db.bankrader.filter((b) => b.avstamning_id !== av.id); db.avstamningar = db.avstamningar.filter((x) => x !== av)
      logga('avstamningar', av.id as string, 'delete', pid); paraBetalningar(db as never)
      return ok(n)
    }
    case 'jamfor_betalningar': {
      if (!farSkriva(pid)) return fel('Bara styrelsen stämmer av mot banken', '42501')
      const lage = () => db.bankrader.filter((b) => !b.forklarad).map((b) => `${b.id}${b.utfall}${b.faktura_id ?? ''}`)
      const forut = new Set(lage()); paraBetalningar(db as never)
      return ok(lage().filter((x) => !forut.has(x)).length)
    }
    case 'betald_enligt_banken': {
      const ids = Array.isArray(a.p_rader) ? a.p_rader as string[] : []
      if (!pid || ids.length < 1 || ids.length > 500) return fel('Välj mellan en och 500 utbetalningar', '22023')
      if (!farSkriva(pid)) return fel('Bara styrelsen markerar fakturor som betalda', '42501')
      let n = 0
      for (const b of db.bankrader.filter((x) => ids.includes(x.id as string) && ['attesterad', 'fore_attest'].includes(x.utfall as string))) {
        const f = db.fakturor.find((x) => x.id === b.faktura_id)
        if (!f || f.status !== 'attesterad' || f.betald) continue
        Object.assign(f, { betald: b.datum, betald_av: pid, betald_markerad: nu() }); logga('fakturor', f.id as string, 'update', pid); n++
      }
      return n ? ok(n) : fel('Fakturorna är redan markerade som betalda, eller inte attesterade', '22023')
    }
    case 'foresla_beslut': {
      if (!farSkriva(pid) || !arOrdinarieI(pid)) return fel('Bara ordinarie ledamöter föreslår beslut mellan möten', '42501')
      const text = String(a.p_text ?? '').trim(), bakgrund = String(a.p_bakgrund ?? '')
      if (text.length < 3 || text.length > 500) return fel('Skriv vad styrelsen ska besluta, med mellan tre och 500 tecken', '22023')
      if (bakgrund.length > 2000) return fel('Bakgrunden får vara högst 2 000 tecken', '22023')
      const senast = String(a.p_svara_senast ?? '')
      if (!/^\d{4}-\d{2}-\d{2}$/.test(senast) || senast < idag() || senast > dag(30)) return fel('Välj en sista dag att svara, från i dag och högst 30 dagar framåt', '22023')
      if (a.p_uppfoljning && (String(a.p_uppfoljning) < idag() || String(a.p_uppfoljning) > dag(1100))) return fel('Välj en dag för uppföljning från i dag och framåt', '22023')
      if (a.p_ansvarig && !sitterIStyrelsen(String(a.p_ansvarig))) return fel('Den som är ansvarig för ett beslut måste sitta i styrelsen', '22023')
      if (ordinarieNu().length < 2) return fel('Det behövs minst två ordinarie ledamöter för ett beslut mellan möten', '22023')
      if (db.forslag.filter((x) => x.status === 'oppet').length >= 10) return fel('Det finns redan tio öppna frågor. Avsluta en först.', '54000')
      const rad = { id: nyttId(), forening_id: FORENING, text, bakgrund: bakgrund.trim() || null, skapad: nu(), skapad_av: pid, svara_senast: senast, ansvarig_person_id: a.p_ansvarig ?? null,
        uppfoljning: a.p_uppfoljning ?? null, status: 'oppet', avgjort: null, beslut_id: null, anmalt_i: null }
      db.forslag.push(rad); db.forslag_svar.push({ forslag_id: rad.id, forening_id: FORENING, person_id: pid, svar: 'ja', kommentar: null, svarat: nu() })
      logga('forslag', rad.id, 'insert', pid)
      return ok(rad.id)
    }
    case 'svara_forslag': {
      const fo = db.forslag.find((x) => x.id === a.p_forslag)
      if (!fo) return fel(BORTA.fraga, 'PT409')
      if (!farSkriva(pid) || !arOrdinarieI(pid)) return fel('Bara ordinarie ledamöter svarar på frågan', '42501')
      if (fo.status !== 'oppet') return fel('Frågan är redan avslutad', '22023')
      if ((fo.svara_senast as string) < idag()) return fel('Tiden för att svara har gått ut. Ta upp frågan på nästa möte.', '22023')
      if (!['ja', 'nej', 'jav'].includes(String(a.p_svar))) return fel('Svara ja, nej eller jäv', '22023')
      if (String(a.p_kommentar ?? '').length > 300) return fel('Kommentaren får vara högst 300 tecken', '22023')
      const ny = { forslag_id: fo.id, forening_id: FORENING, person_id: pid, svar: a.p_svar, kommentar: String(a.p_kommentar ?? '').trim() || null, svarat: nu() }
      const gammal = db.forslag_svar.find((x) => x.forslag_id === fo.id && x.person_id === pid)
      if (gammal) Object.assign(gammal, ny); else db.forslag_svar.push(ny)
      logga('forslag_svar', fo.id as string, gammal ? 'update' : 'insert', pid)
      const avgor = (status: string, extra: Rad = {}) => { Object.assign(fo, { status, avgjort: nu(), ...extra }); logga('forslag', fo.id as string, 'update', pid); return ok(status) }
      if (a.p_svar === 'nej') return avgor('till_mote')
      const alla = ordinarieNu()
      const svarat = db.forslag_svar.filter((x) => x.forslag_id === fo.id && alla.includes(x.person_id as string))
      if (svarat.length < alla.length) return ok('oppet')
      if (svarat.filter((x) => x.svar === 'ja').length * 2 <= alla.length) return avgor('till_mote')
      const b = { id: nyttId(), forening_id: FORENING, mote_id: null, dokument_id: null, paragraf: 'Mellan möten', beslutstext: fo.text,
        ansvarig_person_id: fo.ansvarig_person_id && sitterIStyrelsen(String(fo.ansvarig_person_id)) ? fo.ansvarig_person_id : null, uppfoljning: fo.uppfoljning ?? null, status: 'beslutat', reservationer: [] }
      db.beslut.push(b); logga('beslut', b.id, 'insert', pid)
      return avgor('beslutat', { beslut_id: b.id })
    }
    case 'avsluta_forslag': {
      const fo = db.forslag.find((x) => x.id === a.p_forslag)
      if (!fo) return fel(BORTA.fraga, 'PT409')
      if (!farSkriva(pid) || !arOrdinarieI(pid)) return fel('Bara ordinarie ledamöter avslutar frågan', '42501')
      if (!['aterkallat', 'till_mote'].includes(String(a.p_hur))) return fel('Välj om frågan dras tillbaka eller tas på nästa möte', '22023')
      if (fo.status !== 'oppet') return fel('Frågan är redan avslutad', '22023')
      const ordf = aktivaRoller(pid).some((r) => r.roll === 'ordforande')
      if (!(fo.skapad_av === pid || ordf || (a.p_hur === 'till_mote' && (fo.svara_senast as string) < idag()))) return fel('Bara den som frågade eller ordföranden avslutar frågan innan svarstiden har gått ut', '42501')
      Object.assign(fo, { status: a.p_hur, avgjort: nu() }); logga('forslag', fo.id as string, 'update', pid)
      return ok(undefined, 204)
    }
    case 'spara_besiktning': {
      if (!farSkriva(pid)) return fel('Bara styrelsen sparar besiktningar', '42501')
      if (!['ovk', 'hiss', 'brandskydd', 'energideklaration', 'radon', 'portar', 'lekplats', 'el', 'annat'].includes(String(a.p_typ))) return fel('Välj vilken besiktning det gäller', '22023')
      const namn = String(a.p_namn ?? '').trim(), utford = String(a.p_utford ?? ''), nasta = a.p_nasta ? String(a.p_nasta) : null
      if (namn.length < 1 || namn.length > 120) return fel('Skriv vad som besiktades, med högst 120 tecken', '22023')
      if (!/^\d{4}-\d{2}-\d{2}$/.test(utford) || utford > idag() || utford < '1990-01-01') return fel('Välj dagen då besiktningen gjordes. Den kan inte ligga i framtiden.', '22023')
      if (nasta && (nasta <= utford || new Date(nasta).getTime() - new Date(utford).getTime() > 5500 * 864e5)) return fel('Nästa besiktning ska ligga efter den här, och högst 15 år fram', '22023')
      if (!['utan', 'med', 'underkand'].includes(String(a.p_resultat))) return fel('Välj hur besiktningen gick', '22023')
      if (String(a.p_utford_av ?? '').length > 120 || String(a.p_anteckning ?? '').length > 1000) return fel('Texten är för lång', '22023')
      if (a.p_dokument && !db.dokument.some((d) => d.id === a.p_dokument && (!d.borttagen || db.besiktningar.some((b) => b.id === a.p_besiktning && b.dokument_id === d.id)))) return fel('Intyget finns inte bland föreningens dokument', '22023')
      const falt = { typ: a.p_typ, namn, utford, utford_av: String(a.p_utford_av ?? '').trim() || null, resultat: a.p_resultat, nasta, dokument_id: a.p_dokument ?? null, anteckning: String(a.p_anteckning ?? '').trim() || null, andrad: nu() }
      if (a.p_besiktning) {
        const b = db.besiktningar.find((x) => x.id === a.p_besiktning)
        if (!b) return fel('Besiktningen finns inte', '42501')
        Object.assign(b, falt); logga('besiktningar', b.id as string, 'update', pid)
        return ok(b.id)
      }
      const anm = a.p_anmarkningar ?? []
      if (!Array.isArray(anm) || anm.length > 30) return fel('En besiktning får ha högst 30 anmärkningar', '22023')
      if (db.besiktningar.length >= 300) return fel('Det finns redan 300 besiktningar. Ta bort gamla först.', '54000')
      if (anm.some((x) => typeof x !== 'string')) return fel('Anmärkningarna kunde inte läsas', '22023')
      const texter = (anm as string[]).map((x) => x.trim()).filter(Boolean)
      if (texter.some((x) => x.length > 300)) return fel('En anmärkning får vara högst 300 tecken', '22023')
      if (texter.length > 0 && a.p_resultat === 'utan') return fel('En besiktning utan anmärkning kan inte ha anmärkningar. Ändra hur besiktningen gick.', '22023')
      const rad = { id: nyttId(), forening_id: FORENING, ...falt, skapad: nu(), skapad_av: pid }
      db.besiktningar.push(rad); logga('besiktningar', rad.id, 'insert', pid)
      for (const t of texter) db.besiktningsanmarkningar.push({ id: nyttId(), forening_id: FORENING, besiktning_id: rad.id, text: t, skapad: nu(), atgardad: null, atgardad_av: null, atgard: null })
      return ok(rad.id)
    }
    case 'ny_anmarkning': {
      const b = db.besiktningar.find((x) => x.id === a.p_besiktning)
      if (!b) return fel(BORTA.besiktning, 'PT409')
      if (!farSkriva(pid)) return fel('Bara styrelsen lägger till anmärkningar', '42501')
      const t = String(a.p_text ?? '').trim()
      if (t.length < 1 || t.length > 300) return fel('Skriv anmärkningen, med högst 300 tecken', '22023')
      if (db.besiktningsanmarkningar.filter((x) => x.besiktning_id === b.id).length >= 30) return fel('En besiktning får ha högst 30 anmärkningar', '54000')
      const rad = { id: nyttId(), forening_id: FORENING, besiktning_id: b.id, text: t, skapad: nu(), atgardad: null, atgardad_av: null, atgard: null }
      db.besiktningsanmarkningar.push(rad)
      if (b.resultat === 'utan') Object.assign(b, { resultat: 'med', andrad: nu() })
      logga('besiktningsanmarkningar', rad.id, 'insert', pid)
      return ok(rad.id)
    }
    case 'anmarkning_atgardad': {
      if (String(a.p_atgard ?? '').length > 300) return fel('Texten får vara högst 300 tecken', '22023')
      const x = db.besiktningsanmarkningar.find((y) => y.id === a.p_anmarkning)
      if (!x) return fel(BORTA.anmarkning, 'PT409')
      if (!farSkriva(pid)) return fel('Bara styrelsen märker anmärkningar som åtgärdade', '42501')
      Object.assign(x, a.p_klar ? { atgardad: nu(), atgardad_av: pid, atgard: String(a.p_atgard ?? '').trim() || null } : { atgardad: null, atgardad_av: null, atgard: null })
      logga('besiktningsanmarkningar', x.id as string, 'update', pid)
      return ok(undefined, 204)
    }
    case 'ta_bort_besiktning': {
      const b = db.besiktningar.find((x) => x.id === a.p_besiktning)
      if (!b) return fel('Besiktningen är redan borttagen.', 'PT409')
      if (!farSkriva(pid)) return fel('Bara styrelsen tar bort besiktningar', '42501')
      db.besiktningar = db.besiktningar.filter((x) => x !== b)
      db.besiktningsanmarkningar = db.besiktningsanmarkningar.filter((x) => x.besiktning_id !== b.id)
      logga('besiktningar', b.id as string, 'delete', pid)
      return ok(undefined, 204)
    }
    case 'styrelsens_epost': {
      if (!farSkriva(pid)) return ok([])
      const ids = new Set(db.roller.filter((r) => STYRELSE.includes(r.roll as string) && (r.mandat_fran as string) <= idag() && (!r.mandat_till || (r.mandat_till as string) >= idag())).map((r) => r.person_id))
      return ok(db.personer.filter((p) => ids.has(p.id) && p.epost).map((p) => ({ namn: p.namn, epost: p.epost })))
    }
    case 'styrelsens_kontakt': {
      if (!pid) return ok([])
      const ids = new Set(db.roller.filter((r) => (r.mandat_fran as string) <= idag() && (!r.mandat_till || (r.mandat_till as string) >= idag())).map((r) => r.person_id))
      return ok(db.personer.filter((p) => ids.has(p.id)).map((p) => ({ person_id: p.id, epost: p.epost ?? null, telefon: p.telefon ?? null })))
    }
    case 'satt_min_telefon': {
      const p = db.personer.find((x) => x.id === pid)
      const t = String(a.p_telefon ?? '').trim().replace(/\s+/g, ' ')
      if (!p) return fel('Bara den som har ett uppdrag i en förening kan lägga in sitt nummer', '42501')
      if (t && (!/^[0-9+][0-9 ()-]{5,19}$/.test(t) || t.replace(/\D/g, '').length < 6)) return fel('Skriv telefonnumret med siffror, till exempel 070-123 45 67', '22023')
      p.telefon = t || null
      return ok(p.telefon)
    }
    case 'satt_mitt_namn': {
      const p = db.personer.find((x) => x.id === pid)
      const n = String(a.p_namn ?? '').trim().replace(/\s+/g, ' ')
      if (!p) return fel('Logga in igen', '42501')
      if (n.length < 2 || n.length > 100 || /[<>@/\\]/.test(n)) return fel('Skriv ditt för- och efternamn', '22023')
      if (db.personer.some((x) => x !== p && db.roller.some((r) => r.person_id === x.id) && String(x.namn).trim().toLowerCase() === n.toLowerCase())) return fel('Någon annan i föreningen heter redan så. Lägg till ett mellannamn eller en bokstav, så att ni går att skilja åt', '23505')
      p.namn = n
      return ok(n)
    }
    case 'satt_firmatecknare': {
      if (!farHantera(pid)) return fel('Bara ordföranden eller en firmatecknare kan ändra vilka som tecknar firman', '42501')
      const v = (a.p_personer ?? []) as string[]
      const sitter = db.roller.filter((r) => STYRELSE.includes(r.roll as string) && (!r.mandat_till || (r.mandat_till as string) >= idag()))
      if (v.some((x) => !sitter.some((r) => r.person_id === x && (r.mandat_fran as string) <= idag()))) return fel('Bara den som sitter i styrelsen går att kryssa för', '22023')
      if (!v.length && !sitter.some((r) => r.roll === 'ordforande')) return fel('Utan ordförande behöver minst en vara firmatecknare. Annars kan ingen bjuda in nya ledamöter', '22023')
      for (const r of sitter) r.firmatecknare = v.includes(r.person_id as string)
      return ok(undefined, 204)
    }
    case 'ta_bort_protokollutkast': {
      const pr = db.protokoll.find((x) => x.id === a.p_protokoll)
      if (!pr) return fel(BORTA.protokoll, 'PT409')
      if (!farSkriva(pid)) return fel('Bara styrelsen tar bort utkast', '42501')
      if (pr.status !== 'utkast') return fel('Bara utkast kan tas bort. Ett klart protokoll sparas för gott.', '42501')
      const bort = db.moten.find((m) => m.id === pr.mote_id && !m.planerat_av && m.typ === 'styrelsemote' && !db.beslut.some((b) => b.mote_id === m.id))
      if (bort && db.motesinspelningar.some((i) => i.mote_id === bort.id && spelasIn(i))) return fel('Mötet spelas in just nu. Avsluta inspelningen först.', '22023')
      db.protokoll = db.protokoll.filter((x) => x !== pr)
      const ljud = bort ? taBortMotetsLjud(bort.id) : []
      if (bort) db.moten = db.moten.filter((m) => m !== bort)
      else for (const i of db.motesinspelningar) if (i.mote_id === pr.mote_id) i.anvant = null
      logga('protokoll', pr.id as string, 'delete', pid)
      return ok(ljud)
    }
    case 'koppla_underskrivet': {
      const pr = db.protokoll.find((x) => x.id === a.p_protokoll)
      if (!pr) return fel(BORTA.protokoll, 'PT409')
      if (!farSkriva(pid)) return fel('Bara styrelsen kopplar det underskrivna protokollet', '42501')
      if (pr.status !== 'for_justering') return fel('Gör protokollet klart först', '42501')
      if (!db.dokument.some((d) => d.id === a.p_dokument && d.typ === 'protokoll' && !d.borttagen)) return fel('Välj ett protokoll under Dokument', '22023')
      pr.underskrivet = a.p_dokument
      logga('protokoll', pr.id as string, 'update', pid)
      return ok(undefined, 204)
    }
    case 'las_rutin': {
      if (!iStyrelsen(pid)) return fel('Bara styrelsen bekräftar rutinen', '42501')
      if (typeof a.p_version !== 'string' || !/^[a-z0-9-]{1,64}$/.test(a.p_version)) return fel('Rutinen kunde inte läsas', '22023')
      if (!db.rutin_lasningar.some((r) => r.person_id === pid && r.version === a.p_version))
        db.rutin_lasningar.push({ id: nyttId(), forening_id: FORENING, person_id: pid, version: a.p_version, last: nu() })
      return ok(undefined, 204)
    }
    case 'mina_paminnelser': return ok(!!pid && paminnelser[pid] !== false)
    case 'satt_paminnelser': { if (!pid) return fel('Du behöver vara inloggad', '42501'); paminnelser[pid] = a.p_pa !== false; return ok(a.p_pa !== false) }

    /* inspelade möten, som funktionerna i migreringen om inspelade möten */
    case 'starta_inspelning': {
      const m = db.moten.find((x) => x.id === a.p_mote && x.typ === 'styrelsemote')
      if (!m) return fel(BORTA.mote, 'PT409')
      if (!farSkriva(pid)) return fel('Bara styrelsen spelar in sina möten', '42501')
      if (!['inspelning', 'uppladdad'].includes(String(a.p_satt))) return fel('Välj om mötet spelas in nu eller om en inspelning laddas upp', '22023')
      if (a.p_samtycke !== true) return fel('Bekräfta att alla som är med vet att mötet spelas in', '22023')
      const t = new Date(m.datum as string).getTime()
      if (dagStr(new Date(m.datum as string)) > dagStr(new Date())) return fel('Mötet kan spelas in tidigast samma dag', '22023')
      if (t < Date.now() - 365 * 864e5) return fel('Mötet är mer än ett år gammalt', '22023')
      if (db.protokoll.some((x) => x.mote_id === m.id && x.status !== 'utkast')) return fel('Protokollet från mötet är redan klart', '22023')
      if (db.motesinspelningar.filter((x) => x.mote_id === m.id).length >= 10) return fel('Mötet har redan tio inspelningar. Ta bort en som inte behövs.', '22023')
      const id = nyttId()
      db.motesinspelningar.push({ id, forening_id: FORENING, mote_id: m.id, satt: a.p_satt, startad: a.p_satt === 'uppladdad' ? m.datum : nu(), startad_av: pid, samtycke: nu(),
        avslutad: null, antal_delar: null, senast_liv: nu(), forslag: null, forslag_tid: null, utskrift_dokument: null, forslag_dokument: null, anvant: null })
      return ok(id)
    }
    case 'lagg_till_inspelningsdel': {
      const i = db.motesinspelningar.find((x) => x.id === a.p_inspelning)
      if (!i) return fel(BORTA.inspelning, 'PT409')
      if (!farSkriva(pid)) return fel('Bara styrelsen spelar in sina möten', '42501')
      if (i.avslutad) return fel('Inspelningen är redan avslutad', '22023')
      const nr = Number(a.p_nr), sek = Number(a.p_sekunder)
      if (!(nr >= 1 && nr <= 200)) return fel('En inspelning får ha högst 200 delar', '22023')
      if (!(sek >= 1 && sek <= 3600) || !(Number(a.p_start) >= 0)) return fel('Delens längd kunde inte läsas', '22023')
      const vag = String(a.p_filvag ?? '')
      if (!vag.startsWith(`${FORENING}/${i.id}/`) || vag.includes('..')) return fel('Ljudet ligger inte i inspelningens mapp', '22023')
      if (!filer.has('inspelningar/' + vag)) return fel('Ljudet kom inte fram. Försök igen.', '22023')
      const finns = db.inspelningsdelar.find((x) => x.inspelning_id === i.id && x.nr === nr)
      if (finns && finns.status !== 'fel') return finns.filvag === vag ? ok(undefined, 204) : fel('Delen finns redan', '22023')
      if (finns) db.inspelningsdelar = db.inspelningsdelar.filter((x) => x !== finns)
      db.inspelningsdelar.push({ forening_id: FORENING, inspelning_id: i.id, nr, filvag: vag, start_sekund: Math.round(Number(a.p_start)), sekunder: Math.round(sek), text: null, status: 'vantar', fel: null, skapad: nu(), utskriven: null })
      return ok(undefined, 204)
    }
    case 'inspelning_lever': {
      const i = db.motesinspelningar.find((x) => x.id === a.p_inspelning && !x.avslutad && x.startad_av === pid)
      if (i) i.senast_liv = nu()
      return ok(undefined, 204)
    }
    case 'avsluta_inspelning': {
      const i = db.motesinspelningar.find((x) => x.id === a.p_inspelning)
      if (!i) return fel(BORTA.inspelning, 'PT409')
      if (!farSkriva(pid)) return fel('Bara styrelsen spelar in sina möten', '42501')
      if (i.avslutad) return ok(undefined, 204)
      if (i.startad_av !== pid && spelasIn(i)) return fel(ANNAN_ENHET, '22023')
      const n = db.inspelningsdelar.filter((x) => x.inspelning_id === i.id).length
      if (Number(a.p_delar) !== n) return fel('Alla delar har inte kommit fram än. Vänta en stund och försök igen.', '22023')
      if (n === 0) return fel('Inget ljud kom med. Ta bort inspelningen och börja om.', '22023')
      Object.assign(i, { avslutad: nu(), antal_delar: n })
      return ok(undefined, 204)
    }
    case 'planera_stamma': {
      if (!farSkriva(pid)) return fel('Bara styrelsen planerar stämman', '42501')
      if (!['stamma', 'extrastamma'].includes(String(a.p_slag))) return fel('Välj ordinarie eller extra stämma', '22023')
      const datum = String(a.p_datum ?? ''), klocka = String(a.p_tid ?? '').slice(0, 5)
      if (!/^\d{4}-\d{2}-\d{2}$/.test(datum) || !/^\d{2}:\d{2}$/.test(klocka) || datum < idag() || datum > dagStr(new Date(Date.now() + 730 * 864e5))) return fel('Välj en dag från i dag och högst två år framåt', '22023')
      const plats = String(a.p_plats ?? '').trim(), veckor = Number(a.p_kallelse_veckor)
      if (plats.length > 1000) return fel('Platsen får vara högst 1000 tecken', '22023')
      if (!(veckor >= 2 && veckor <= 6)) return fel('Kallelsen ska ut minst två och högst sex veckor före stämman', '22023')
      if (a.p_motion_sista_dag && String(a.p_motion_sista_dag) >= datum) return fel('Sista dag för motioner måste vara före stämman', '22023')
      if (!Array.isArray(a.p_dagordning) || !Array.isArray(a.p_frister)) return fel('Dagordningen kunde inte läsas', '22023')
      const punkter = (a.p_dagordning as unknown[]).map((x) => String(x).trim()).filter(Boolean)
      if (punkter.some((x) => x.length > 200)) return fel('En punkt på dagordningen får vara högst 200 tecken', '22023')
      if (punkter.length < 1 || punkter.length > 40) return fel('Dagordningen behöver mellan en och 40 punkter', '22023')
      const nar = svenskKlocka(datum, klocka)
      let s = db.stammor.find((x) => x.id === a.p_stamma)
      if (a.p_stamma) {
        const m = s && db.moten.find((x) => x.id === s!.mote_id && dagStr(new Date(x.datum as string)) >= idag())
        if (!s || !m) return fel('Stämman finns inte, eller har redan varit', '42501')
        if (m.typ !== a.p_slag || m.datum !== nar || (m.plats ?? '') !== plats || JSON.stringify(m.dagordning) !== JSON.stringify(punkter)) Object.assign(m, { typ: a.p_slag, datum: nar, plats: plats || null, dagordning: punkter, andrad: nu() })
        Object.assign(s, { motion_sista_dag: a.p_motion_sista_dag ?? null, kallelse_veckor: veckor })
        db.arshjul = db.arshjul.filter((x) => x.stamma_id !== s!.id || x.avslutad)
        logga('stammor', s.id as string, 'update', pid)
      } else {
        const m = { id: nyttId(), forening_id: FORENING, typ: a.p_slag, datum: nar, plats: plats || null, kallelse: null, narvaro: [], dagordning: punkter, kallelse_skickad: null, andrad: nu(), planerat_av: null }
        s = { id: nyttId(), forening_id: FORENING, mote_id: m.id, form: 'fysisk', stadgarna_tillater_digital: false, motion_sista_dag: a.p_motion_sista_dag ?? null, kallelse_skickad: null, kallelse_veckor: veckor }
        db.moten.push(m); db.stammor.push(s); logga('stammor', s.id as string, 'insert', pid)
      }
      for (const x of a.p_frister as { text: string; datum: string; typ: string }[]) {
        if (x.datum < idag() || db.arshjul.some((u) => u.stamma_id === s!.id && u.avslutad && u.handelse === x.text)) continue
        db.arshjul.push({ id: nyttId(), forening_id: FORENING, handelse: x.text.trim(), datum: x.datum, upprepning: 'ingen', typ: x.typ, ansvarig_person_id: null, senast_klar: null, klar_av: null, avslutad: false, stamma_id: s.id })
      }
      return ok(s.id)
    }
    case 'stammans_kallelse': {
      const s = db.stammor.find((x) => x.id === a.p_stamma)
      if (!s) return fel(BORTA.stamma, 'PT409')
      if (!farSkriva(pid)) return fel('Bara styrelsen skickar kallelsen', '42501')
      s.kallelse_skickad = a.p_skickad === true ? nu() : null; logga('stammor', s.id as string, 'update', pid)
      return ok(undefined, 204)
    }
    case 'ta_bort_stamma': {
      const s = db.stammor.find((x) => x.id === a.p_stamma)
      if (!s) return fel('Stämman är redan borttagen.', 'PT409')
      if (!farSkriva(pid)) return fel('Bara styrelsen tar bort stämman', '42501')
      if (db.moten.some((m) => m.id === s.mote_id && dagStr(new Date(m.datum as string)) < idag())) return fel('Stämman har varit och sparas', '22023')
      db.arshjul = db.arshjul.filter((x) => x.stamma_id !== s.id || x.avslutad)
      db.motioner = db.motioner.filter((x) => x.stamma_id !== s.id)
      db.stammor = db.stammor.filter((x) => x !== s); db.moten = db.moten.filter((m) => m.id !== s.mote_id)
      logga('stammor', s.id as string, 'delete', pid)
      return ok(undefined, 204)
    }
    case 'motesdokument_att_ta_bort': {
      if (!iStyrelsen(pid)) return ok([])
      const dagen = (t: string) => dagStr(new Date(t))
      const klara = db.moten.filter((m) => m.typ === 'styrelsemote' && db.protokoll.some((p) => p.mote_id === m.id
        && (p.status === 'justerat' || (p.status === 'for_justering' && p.underskrivet))))
      return ok(db.dokument.filter((d) => BARA_STYRELSEN.includes(d.typ as string) && !d.borttagen
        && klara.some((m) => dagen(m.datum as string) === d.datum)).map((d) => d.id))
    }
    case 'anvand_protokollforslag': {
      const i = db.motesinspelningar.find((x) => x.id === a.p_inspelning)
      if (!i) return fel(BORTA.inspelning, 'PT409')
      if (!farSkriva(pid)) return fel('Bara styrelsen skriver protokoll', '42501')
      const f = i.forslag as { punkter: { rubrik: string; text: string; beslut: { text: string }[] }[] } | null
      if (!f) return fel('Det finns inget förslag än', '22023')
      const s = funktion('protokoll_for_mote', { p_mote: i.mote_id }, pid)
      if (s.status >= 300) return s
      const pr = db.protokoll.find((x) => x.id === s.kropp)!
      if (pr.status !== 'utkast') return fel('Protokollet är redan klart och går inte att ändra', '42501')
      const standard = new Set(['', 'Ordföranden öppnade mötet.', 'Dagordningen godkändes.', 'Föregående protokoll lades till handlingarna.', 'Ordföranden avslutade mötet.'])
      const inn = pr.innehall as { punkter: { rubrik?: string; text?: string; beslut?: unknown[] }[] }
      const arAnm = (p: { rubrik?: string }) => /^anmälan av beslut mellan möten/i.test(String(p.rubrik ?? ''))
      const egen = inn.punkter.some((p) => (!standard.has(String(p.text ?? '').trim()) && !arAnm(p)) || (p.beslut ?? []).length > 0)
      // Punkten med beslut som fattades mellan mötena hör till protokollet och står kvar när förslaget läggs in.
      const anmNr = inn.punkter.findIndex((p) => arAnm(p) && String(p.text ?? '').trim()), anm = inn.punkter[anmNr]
      // Ett förslag som ingen har rört sedan det lades in får bytas utan fråga.
      const inlagt = db.motesinspelningar.filter((x) => x.mote_id === i.mote_id && x.anvant).map((x) => String(x.anvant)).sort().pop()
      const orord = !!pr.ai_utkast && !!inlagt && String(pr.andrad) <= inlagt
      if (egen && a.p_ersatt !== true && !orord) return fel('Protokollet har redan egen text. Bekräfta att punkterna ska bytas mot förslaget.', '22023')
      const nya: unknown[] = f.punkter.map((p) => ({ rubrik: p.rubrik, text: p.text, beslut: p.beslut.map((b) => ({ text: b.text })) }))
      if (anm) { const n = f.punkter.findIndex(arAnm); if (n >= 0) nya[n] = anm; else nya.splice(Math.max(0, Math.min(anmNr, nya.length - 1)), 0, anm) }
      const ren = rensaProtokoll({ ...(pr.innehall as Rad), punkter: nya })
      if (typeof ren === 'string') return fel(ren, '22023')
      i.anvant = nu()
      Object.assign(pr, { innehall: ren, ai_utkast: true, andrad: i.anvant })
      logga('protokoll', pr.id as string, 'update', pid)
      return ok(pr.id)
    }
    case 'spara_motesdokument': {
      const i = db.motesinspelningar.find((x) => x.id === a.p_inspelning)
      if (!i) return fel(BORTA.inspelning, 'PT409')
      if (!farSkriva(pid)) return fel('Bara styrelsen sparar dokument från möten', '42501')
      if (!['utskrift', 'forslag'].includes(String(a.p_slag))) return fel('Välj utskrift eller förslag', '22023')
      if (a.p_slag === 'forslag' && !i.forslag) return fel('Det finns inget förslag än', '22023')
      if (a.p_slag === 'utskrift' && (!i.avslutad || db.inspelningsdelar.some((x) => x.inspelning_id === i.id && x.status !== 'klar'))) return fel('Hela mötet är inte utskrivet än', '22023')
      const vag = String(a.p_filvag ?? '')
      if (!vag.startsWith(`${FORENING}/moten/`) || !vag.endsWith('.pdf') || vag.includes('..')) return fel('Dokumentet ligger inte i föreningens mapp', '22023')
      if (!t(a.p_titel)) return fel('Dokumentet behöver en titel', '22023')
      const kol = a.p_slag === 'utskrift' ? 'utskrift_dokument' : 'forslag_dokument'
      const finns = db.dokument.find((d) => d.id === i[kol] && !d.borttagen)
      if (finns) return ok(finns.id)
      const m = db.moten.find((x) => x.id === i.mote_id)
      const id = nyttId()
      db.dokument.push({ id, forening_id: FORENING, typ: a.p_slag === 'utskrift' ? 'motesutskrift' : 'protokollforslag', titel: t(a.p_titel), datum: m ? dagStr(new Date(m.datum as string)) : idag(),
        filvag: vag, uppladdad: nu(), uppladdad_av: pid, borttagen: null, borttagen_av: null, radering_begard: null, radering_begard_av: null })
      i[kol] = id
      logga('dokument', id, 'insert', pid)
      return ok(id)
    }
    case 'ta_bort_inspelning': {
      const i = db.motesinspelningar.find((x) => x.id === a.p_inspelning)
      if (!i) return fel(BORTA.inspelning, 'PT409')
      if (!farSkriva(pid)) return fel('Bara styrelsen tar bort inspelningar', '42501')
      if (i.startad_av !== pid && spelasIn(i)) return fel(ANNAN_ENHET, '22023')
      if (a.p_dokument === true) for (const d of db.dokument) if ((d.id === i.utskrift_dokument || d.id === i.forslag_dokument) && !d.borttagen) Object.assign(d, { borttagen: nu(), borttagen_av: pid, radering_begard: null, radering_begard_av: null })
      return ok(taBortLjud(i))
    }

    case 'spara_dokument': {
      if (!farSkriva(pid)) return fel('Bara styrelsen kan spara dokument', '42501')
      const id = nyttId()
      db.dokument.push({ id, forening_id: FORENING, typ: a.p_typ, titel: t(a.p_titel), datum: a.p_datum ?? null, filvag: a.p_filvag, uppladdad: nu(), uppladdad_av: pid, borttagen: null, borttagen_av: null, radering_begard: null, radering_begard_av: null })
      if (a.p_motpart) db.avtal.push({ id: nyttId(), forening_id: FORENING, motpart: t(a.p_motpart), dokument_id: id, start: null, slut: a.p_slut ?? null, uppsagningstid_manader: a.p_uppsagningstid ?? null, forlangs_automatiskt: a.p_forlangs ?? true, forlangning_manader: a.p_forlangning ?? null, kategori: null, kostnad_per_ar: null, uppsagd: null })
      logga('dokument', id, 'insert', pid)
      return ok(id)
    }
    case 'kasta_dokument': {
      const d = db.dokument.find((x) => x.id === a.p_dokument)
      if (!d || !farSkriva(pid)) return fel('Dokumentet finns inte', '42501')
      if (d.borttagen) return fel('Dokumentet ligger redan i papperskorgen', '23505')
      if (SKYDDADE.includes(String(d.typ)) && (d.uppladdad as string) < new Date(Date.now() - 864e5).toISOString())
        return fel('Protokoll, stadgar och årsredovisningar sparas för gott. Bara ett som lades in av misstag kan läggas i papperskorgen, och bara det första dygnet.', '42501')
      Object.assign(d, { borttagen: nu(), borttagen_av: pid, radering_begard: null, radering_begard_av: null })
      return ok(undefined, 204)
    }
    case 'aterstall_dokument': {
      const d = db.dokument.find((x) => x.id === a.p_dokument)
      if (!d || !farSkriva(pid)) return fel('Dokumentet finns inte', '42501')
      Object.assign(d, { borttagen: null, borttagen_av: null, radering_begard: null, radering_begard_av: null })
      return ok(undefined, 204)
    }
    case 'radera_dokument': {
      const d = db.dokument.find((x) => x.id === a.p_dokument)
      if (!d || !farSkriva(pid)) return fel('Dokumentet finns inte', '42501')
      if (!d.borttagen) return fel('Lägg dokumentet i papperskorgen först', '22023')
      if (!arOrdinarieI(pid)) return fel('Bara ordinarie ledamöter kan radera ett dokument för gott', '42501')
      if (!d.radering_begard_av) { Object.assign(d, { radering_begard: nu(), radering_begard_av: pid }); return ok('begard') }
      if (d.radering_begard_av === pid) return fel('Du har redan bett om att radera dokumentet. En annan i styrelsen måste också säga ja.', '42501')
      // Ett avtal som en faktura gäller sparas utan sitt dokument.
      db.avtal = db.avtal.filter((x) => x.dokument_id !== d.id || db.fakturor.some((q) => q.grund_avtal === x.id))
      for (const x of db.avtal.filter((y) => y.dokument_id === d.id)) x.dokument_id = null
      db.dokument = db.dokument.filter((x) => x.id !== d.id)
      // Raderas utskriften för gott försvinner också texten som den gjordes av.
      for (const i of db.motesinspelningar.filter((x) => x.utskrift_dokument === d.id)) taBortLjud(i)
      return ok(d.filvag)
    }

    case 'svara_arende': {
      const r = db.arenden.find((x) => x.id === a.p_arende)
      if (!r || !farSkriva(pid, true)) return fel('Ärendet finns inte', '42501')
      if (t(a.p_svar).length < 2) return fel('Skriv svaret till medlemmen', '22023')
      if (!['epost', 'brev', 'telefon'].includes(String(a.p_via))) return fel('Välj hur svaret når medlemmen', '22023')
      if (r.svar) return fel('Ärendet är redan besvarat. Svaret som gick ut står kvar vid ärendet.', '23505')
      Object.assign(r, { svar: t(a.p_svar), svar_via: a.p_via, besvarad: nu(), besvarad_av: pid, status: r.status === 'nytt' ? 'pagar' : r.status, vantar_pa_svar: false })
      logga('arenden', r.id as string, 'update', pid)
      return ok(undefined, 204)
    }
    case 'ny_formularnyckel': {
      if (!farSkriva(pid) || !arOrdinarieI(pid)) return fel('Bara ordinarie ledamöter kan byta formulärets länk', '42501')
      const n = nyttId().replace(/-/g, '')
      Object.assign(db.foreningar[0], { formular_nyckel: n, formular_bytt: nu() })
      return ok(n)
    }
    case 'formular_info': {
      const f = db.foreningar.find((x) => x.formular_nyckel === a.p_nyckel)
      const svarar = !['slut', 'last'].includes(String(abonnemangLage())) || (!!respitTill() && String(respitTill()) >= idag())
      return ok(f ? [{ namn: f.namn, typ: f.typ, jour_telefon: f.jour_telefon, svarar }] : [])
    }
    case 'skicka_arende': {
      const f = db.foreningar.find((x) => x.formular_nyckel === a.p_nyckel)
      if (!f) return fel('Formuläret hittades inte', '22023')
      const samf = f.typ === 'samfallighet'
      if (!t(a.p_meddelande) || !t(a.p_lagenhet) || !t(a.p_namn)) return fel(`Fyll i ${samf ? 'adress' : 'lägenhet'}, namn och meddelande`, '22023')
      if (String(a.p_meddelande).length > 4000) return fel('Meddelandet får vara högst 4 000 tecken. Korta det lite', '22023')
      if (t(a.p_lagenhet).length > 60 || t(a.p_namn).length > 100 || t(a.p_kontakt).length > 200)
        return fel(`${t(a.p_lagenhet).length > 60 ? samf ? 'Adressen' : 'Lägenheten' : t(a.p_namn).length > 100 ? 'Raden med ditt namn' : 'Kontaktuppgiften'} är för lång. Korta uppgiften`, '22023')
      const kat = KATEGORINAMN[String(a.p_kategori)]
      if (!kat) return fel('Okänd kategori', '22023')
      const id = nyttId()
      const kontakt = a.p_kontakt ? t(a.p_kontakt) : null
      const epost = kontakt && /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(kontakt) ? kontakt.toLowerCase() : null
      const nyckel = (nyttId() + nyttId()).replace(/-/g, '')
      db.arenden.push({ id, forening_id: f.id, rubrik: `${kat} från ${lgh(t(a.p_lagenhet))}`, kategori: a.p_kategori, kanal: 'formular', meddelande: a.p_meddelande, avsandare_namn: t(a.p_namn), avsandare_kontakt: kontakt, skapad: nu(), status: 'nytt', svar: null, svar_via: null, besvarad: null, besvarad_av: null, kalla: 'formulär',
        vantar_pa_svar: true, har_lank: true, avisera_epost: a.p_avisera ? epost : null })
      db.arende_lankar.push({ nyckel, arende_id: id })
      // Visningsläget skickar inga mejl.
      return ok([{ kod: id.replace(/-/g, '').slice(0, 6).toUpperCase(), lank: nyckel, mejlad: false }])
    }
    case 'boendesidan': {
      const f = db.foreningar.find((x) => x.formular_nyckel === a.p_nyckel)
      if (!f) return fel('Sidan hittades inte. Länken kan vara felskriven eller gammal.', '22023')
      const idag0 = idag()
      return ok({ forening: f.namn, samfallighet: f.typ === 'samfallighet', jour: f.jour_telefon ?? null,
        nyheter: db.nyheter.filter((n) => !n.visas_till || String(n.visas_till) >= idag0).sort((x, y) => String(y.publicerad).localeCompare(String(x.publicerad))).slice(0, 30)
          .map((n) => ({ id: n.id, rubrik: n.rubrik, text: n.text, publicerad: n.publicerad, andrad: n.andrad ?? null })),
        dokument: db.dokument.filter((d) => d.for_boende && !d.borttagen).slice(0, 60).map((d) => ({ id: d.id, titel: d.titel, typ: d.typ, datum: d.datum, filvag: d.filvag })),
        handelse: db.handelseuppgifter.filter((h) => h.for_boende).sort((x, y) => String(y.slag).localeCompare(String(x.slag))).map((h) => ({ id: h.id, slag: h.slag, typ: h.typ, rubrik: h.rubrik, telefon: h.telefon, text: h.text })) })
    }
    case 'prenumerera_nyheter': {
      const f = db.foreningar.find((x) => x.formular_nyckel === a.p_nyckel)
      if (!f) return fel('Sidan hittades inte. Länken kan vara felskriven eller gammal.', '22023')
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(t(a.p_epost))) return fel('Skriv hela e-postadressen, till exempel namn@exempel.se', '22023')
      // Visningsläget skickar inga mejl och sparar inga adresser.
      return ok(undefined, 204)
    }
    case 'nyhetsmejl_status': case 'bekrafta_nyhetsmejl': case 'sluta_nyhetsmejl':
      return fel('Länken fungerar inte. Du kanske redan har slutat få mejl, eller så bekräftades adressen aldrig.', '22023')
    case 'nyhetsmejl_antal':
      return ok(harRoll(pid) ? db.nyhetsmejl.filter((x) => x.bekraftad).length : null)
    case 'nyhetsmejl_lage':
      return ok([])
    case 'publicera_nyhet': {
      if (!farSkriva(pid)) return fel('Bara styrelsen kan skriva till de boende', '42501')
      const rubrik = t(a.p_rubrik).replace(/\s+/g, ' '), text = t(a.p_text)
      if (rubrik.length < 2 || rubrik.length > 120) return fel('Skriv en rubrik, högst 120 tecken', '22023')
      if (!text || text.length > 4000) return fel('Skriv texten, högst 4 000 tecken', '22023')
      if (a.p_visas_till && String(a.p_visas_till) < idag()) return fel('Datumet har redan varit', '22023')
      const idag0 = idag()
      if (a.p_mejla && db.nyheter.filter((n) => n.mejlad && String(n.mejlad).slice(0, 10) === idag0).length >= 3) return fel('Styrelsen har redan mejlat tre nyheter i dag. Publicera utan mejl, eller vänta till i morgon.', '54000')
      const mottagare = a.p_mejla ? db.nyhetsmejl.filter((x) => x.bekraftad).length : 0
      const id = nyttId()
      // Visningsläget skickar inga mejl. Därför står det att inget mejl gick iväg, som när e-posten inte är inställd.
      db.nyheter.push({ id, forening_id: FORENING, rubrik, text, publicerad: nu(), andrad: null, visas_till: a.p_visas_till ?? null, av: pid, mejlad: a.p_mejla ? nu() : null, mejlade: a.p_mejla ? 0 : null })
      logga('nyheter', id, 'insert', pid)
      return ok({ id, mejlade: 0, mottagare })
    }
    case 'avsluta_arende': case 'oppna_arende': {
      const r = db.arenden.find((x) => x.id === a.p_arende)
      if (!r || !farSkriva(pid, true)) return fel('Ärendet finns inte', '42501')
      const klar = namn === 'avsluta_arende'
      if ((r.status === 'klart') === klar) return ok(undefined, 204)
      Object.assign(r, klar ? { status: 'klart', avslutad: nu(), avslutad_av: pid } : { status: 'pagar', avslutad: null, avslutad_av: null })
      logga('arenden', r.id as string, 'update', pid)
      return ok(undefined, 204)
    }
    case 'mitt_arende': {
      const r = arendeForLank(a.p_nyckel)
      if (!r) return fel('Länken till ärendet fungerar inte. Den kan vara felskriven, eller så är ärendet borttaget.', '22023')
      const f = db.foreningar.find((x) => x.id === r.forening_id)!
      const m = db.arende_meddelanden.filter((x) => x.arende_id === r.id).sort((x, y) => String(x.skapad).localeCompare(String(y.skapad)))
      const tidigt = r.svar && ['epost', 'brev'].includes(String(r.svar_via))
        ? { via: r.svar_via, text: r.svar, nar: r.besvarad } : r.svar_via === 'telefon' ? { via: 'telefon', nar: r.besvarad } : null
      return ok({ kod: String(r.id).replace(/-/g, '').slice(0, 6).toUpperCase(), forening: f.namn, samfallighet: f.typ === 'samfallighet', jour: f.jour_telefon ?? null,
        formular: f.formular_bytt && String(r.skapad) < String(f.formular_bytt) ? null : f.formular_nyckel, kategori: r.kategori, rubrik: r.rubrik, skapad: r.skapad, status: r.status, avslutad: r.avslutad ?? null,
        namn: r.avsandare_namn, meddelande: r.meddelande, epost: r.avisera_epost ?? null, tidigt_svar: tidigt,
        ansokan: (() => {
          const s = db.ansokningar.find((x) => x.arende_id === r.id)
          return s ? { slag: s.slag, status: s.besked_lamnat || s.status === 'kompletteras' || s.status === 'aterkallad' ? s.status : 'provas', fran: s.fran, till: s.till, beslutad: s.besked_lamnat ? s.beslut_datum : null } : null
        })(),
        meddelanden: m.map((x) => ({ fran: x.fran, text: x.text, skapad: x.skapad })) })
    }
    case 'skicka_ansokan': {
      const f = db.foreningar.find((x) => x.formular_nyckel === a.p_nyckel)
      if (!f || f.typ !== 'brf') return fel('Formuläret hittades inte', '22023')
      const u = (a.p_uppgifter ?? {}) as Formularsansokan, text = t(u.beskrivning), vem = t(u.motpart), delar = u.delar ?? []
      if (!u.fran) return fel('Skriv från vilken dag', '22023')
      if (u.till && u.till < u.fran) return fel('Slutet kan inte ligga före början', '22023')
      const rader: string[] = []
      if (a.p_slag === 'andrahand') {
        if (!u.till) return fel('Skriv till vilken dag', '22023')
        if (!u.skal) return fel('Välj varför du vill hyra ut', '22023')
        if (u.skal === 'annat' && !text) return fel('Skriv varför du vill hyra ut', '22023')
        rader.push(`Skäl: ${u.skal === 'annat' ? 'annat, se nedan' : gemen(SKAL[u.skal])}.`, `Tid: ${dagOrdAr(u.fran)} till ${dagOrdAr(u.till)}.`, vem ? `Ska hyra: ${vem}.` : 'Det är inte klart än vem som ska hyra.')
      } else {
        if (!text) return fel('Beskriv vad du vill göra', '22023')
        rader.push(`Berör: ${delar.length ? delar.map((d) => gemen(DELAR[d].namn)).join(', ') : 'inget av det som formuläret frågar om'}.`, `Arbetet börjar ${dagOrdAr(u.fran)}${u.till ? ` och ska vara klart ${dagOrdAr(u.till)}` : ''}.`,
          vem ? `Gör arbetet: ${vem}.` : 'Det är inte klart än vem som gör arbetet.')
      }
      const svar = funktion('skicka_arende', { p_nyckel: a.p_nyckel, p_lagenhet: a.p_lagenhet, p_namn: a.p_namn, p_kategori: a.p_slag === 'andrahand' ? 'andrahand' : 'renovering', p_meddelande: `${rader.join('\n')}${text ? `\n\n${text}` : ''}`, p_kontakt: a.p_kontakt, p_avisera: a.p_avisera }, pid)
      if (svar.status >= 400) return svar
      const ar = db.arenden[db.arenden.length - 1]
      db.ansokningar.push(nyAnsokan({ slag: a.p_slag, arende_id: ar.id, lagenhet: t(a.p_lagenhet), sokande: t(a.p_namn), kontakt: ar.avsandare_kontakt, motpart: vem || null, skal: a.p_slag === 'andrahand' ? u.skal : null, delar: a.p_slag === 'andrahand' ? [] : delar,
        fran: u.fran, till: u.till || null, beskrivning: text || null }))
      return svar
    }
    case 'lamna_besked': {
      const s = db.ansokningar.find((x) => x.id === a.p_ansokan)
      if (!s || !farSkriva(pid)) return fel('Ansökan finns inte', '42501')
      if (!['beviljad', 'nekad'].includes(String(s.status))) return fel('Skriv in styrelsens beslut först', '22023')
      if (s.besked_lamnat) return fel('Beskedet är redan lämnat', '23505')
      const text = t(a.p_text), r = db.arenden.find((x) => x.id === s.arende_id)
      if (text.length < 10 || text.length > 4000) return fel('Skriv beskedet, högst 4 000 tecken', '22023')
      if (a.p_via === 'styrsam' && !r?.har_lank) return fel('Den som sökte har ingen länk till ärendet. Lämna beskedet med e-post eller brev', '22023')
      if (a.p_via === 'styrsam' && r!.status === 'klart') return fel('Ärendet är avslutat. Lämna beskedet med e-post eller brev', '22023')
      Object.assign(s, { besked: text, besked_lamnat: nu(), besked_via: a.p_via, besked_av: pid }); logga('ansokningar', s.id as string, 'update', pid)
      if (!r || r.status === 'klart') return ok(undefined, 204)
      const klar = a.p_avsluta !== false
      Object.assign(r, { vantar_pa_svar: false, svar: r.svar ?? text, svar_via: r.svar_via ?? a.p_via, besvarad: r.besvarad ?? nu(), besvarad_av: r.besvarad_av ?? pid, status: klar ? 'klart' : r.status === 'nytt' ? 'pagar' : r.status, avslutad: klar ? nu() : r.avslutad ?? null })
      if (a.p_via === 'styrsam') db.arende_meddelanden.push({ id: nyttId(), forening_id: r.forening_id, arende_id: r.id, fran: 'styrelsen', person_id: pid, text, skapad: nu() })
      logga('arenden', r.id as string, 'update', pid)
      return ok(undefined, 204)
    }
    case 'skriv_till_styrelsen': {
      const r = arendeForLank(a.p_nyckel)
      if (!r) return fel('Länken till ärendet fungerar inte. Den kan vara felskriven, eller så är ärendet borttaget.', '22023')
      if (r.status === 'klart') return fel('Ärendet är avslutat. Har du något nytt skickar du ett nytt ärende.', '22023')
      const text = t(a.p_text)
      if (!text || text.length > 2000) return fel('Skriv ditt meddelande, högst 2 000 tecken', '22023')
      db.arende_meddelanden.push({ id: nyttId(), forening_id: r.forening_id, arende_id: r.id, fran: 'medlem', person_id: null, text, skapad: nu() })
      r.vantar_pa_svar = true
      return ok(undefined, 204)
    }
    case 'andra_arendemejl': {
      const r = arendeForLank(a.p_nyckel)
      if (!r) return fel('Länken till ärendet fungerar inte. Den kan vara felskriven, eller så är ärendet borttaget.', '22023')
      const e = t(a.p_epost).toLowerCase() || null
      if (e && !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(e)) return fel('Skriv hela e-postadressen, till exempel namn@exempel.se', '22023')
      r.avisera_epost = e
      return ok(e)
    }
    case 'skriv_till_medlem': {
      const r = db.arenden.find((x) => x.id === a.p_arende)
      if (!r || !farSkriva(pid, true)) return fel('Ärendet finns inte', '42501')
      if (!r.har_lank) return fel('Medlemmen har ingen länk till ärendet. Ge medlemmen en länk först, eller svara med e-post, brev eller telefon.', '22023')
      if (r.status === 'klart') return fel('Ärendet är avslutat. Öppna det igen om ni vill skriva mer.', '22023')
      const text = t(a.p_text)
      if (text.length < 2 || text.length > 4000) return fel('Skriv till medlemmen, högst 4 000 tecken', '22023')
      db.arende_meddelanden.push({ id: nyttId(), forening_id: r.forening_id, arende_id: r.id, fran: 'styrelsen', person_id: pid, text, skapad: nu() })
      Object.assign(r, { vantar_pa_svar: false, status: r.status === 'nytt' ? 'pagar' : r.status, svar: r.svar ?? text, svar_via: r.svar_via ?? 'styrsam',
        besvarad: r.besvarad ?? nu(), besvarad_av: r.besvarad_av ?? pid })
      logga('arenden', r.id as string, 'update', pid)
      return ok(undefined, 204)
    }
    case 'ny_medlemslank': {
      const r = db.arenden.find((x) => x.id === a.p_arende)
      if (!r || !farSkriva(pid, true)) return fel('Ärendet finns inte', '42501')
      const nyckel = (nyttId() + nyttId()).replace(/-/g, '')
      db.arende_lankar = db.arende_lankar.filter((x) => x.arende_id !== r.id)
      db.arende_lankar.push({ nyckel, arende_id: r.id })
      r.har_lank = true
      return ok(nyckel)
    }
    case 'arendemeddelanden': {
      if (!pid) return ok([])
      const ids = new Set((a.p_arenden as string[] | undefined ?? []).slice(0, 500))
      return ok(db.arende_meddelanden.filter((x) => ids.has(String(x.arende_id))).sort((x, y) => String(x.skapad).localeCompare(String(y.skapad))))
    }
    case 'lamna_arende': {
      const f = db.foreningar.find((x) => x.formular_nyckel === a.p_nyckel)
      if (!f) return fel('Formuläret hittades inte', '22023')
      const samf = f.typ === 'samfallighet'
      if (!t(a.p_meddelande) || !t(a.p_lagenhet) || !t(a.p_namn)) return fel(`Fyll i ${samf ? 'adress' : 'lägenhet'}, namn och meddelande`, '22023')
      if (String(a.p_meddelande).length > 4000) return fel('Meddelandet får vara högst 4 000 tecken. Korta det lite', '22023')
      if (t(a.p_lagenhet).length > 60 || t(a.p_namn).length > 100 || t(a.p_kontakt).length > 200)
        return fel(`${t(a.p_lagenhet).length > 60 ? samf ? 'Adressen' : 'Lägenheten' : t(a.p_namn).length > 100 ? 'Raden med ditt namn' : 'Kontaktuppgiften'} är för lång. Korta uppgiften`, '22023')
      const kat = KATEGORINAMN[String(a.p_kategori)]
      if (!kat) return fel('Okänd kategori', '22023')
      const id = nyttId()
      db.arenden.push({ id, forening_id: f.id, rubrik: `${kat} från ${lgh(t(a.p_lagenhet))}`, kategori: a.p_kategori, kanal: 'formular', meddelande: a.p_meddelande, avsandare_namn: t(a.p_namn), avsandare_kontakt: a.p_kontakt ?? null, skapad: nu(), status: 'nytt', svar: null, svar_via: null, besvarad: null, besvarad_av: null, kalla: 'formulär' })
      return ok(id.replace(/-/g, '').slice(0, 6).toUpperCase())
    }

    case 'bjud_in': {
      if (!farHantera(pid)) return fel('Bara ordföranden eller en firmatecknare kan bjuda in', '42501')
      const e = t(a.p_epost).toLowerCase()
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e)) return fel('Skriv e-postadressen till den du bjuder in', '22023')
      const nyckel = (nyttId() + nyttId()).replace(/-/g, '')
      db.inbjudningar = db.inbjudningar.filter((x) => !(x.epost === e && x.roll === a.p_roll && !x.anvand))
      db.inbjudningar.push({ id: nyttId(), forening_id: FORENING, nyckel, roll: a.p_roll, epost: e, giltig_till: tid(14), skapad: nu(), anvand: null, inbjuden_av: pid, mandat_fran: idag(), mandat_till: null })
      return ok(nyckel)
    }
    case 'forny_inbjudan': {
      const i = db.inbjudningar.find((x) => x.id === a.p_inbjudan)
      if (!i || !farHantera(pid)) return fel('Bara ordföranden eller en firmatecknare kan skicka en inbjudan igen', '42501')
      if (i.anvand) return fel('Inbjudan är redan använd', '22023')
      const nyckel = (nyttId() + nyttId()).replace(/-/g, '')
      Object.assign(i, { nyckel, giltig_till: tid(14), skapad: nu() })
      return ok(nyckel)
    }
    case 'inbjudan_info': {
      const i = db.inbjudningar.find((x) => x.nyckel === a.p_nyckel && !x.anvand && (x.giltig_till as string) > nu())
      if (!i) return ok([])
      const av = db.personer.find((p) => p.id === i.inbjuden_av)
      return ok([{ forening: db.foreningar[0].namn, roll: i.roll, giltig_till: i.giltig_till, inbjuden_av: av?.namn ?? null }])
    }
    case 'tacka_ja': {
      if (!pid) return fel('Logga in först', '42501')
      const i = db.inbjudningar.find((x) => x.nyckel === a.p_nyckel && !x.anvand && (x.giltig_till as string) > nu())
      if (!i) return fel('Inbjudan gäller inte längre', '22023')
      i.anvand = nu()
      if (a.p_namn) { const p = db.personer.find((x) => x.id === pid); if (p) p.namn = t(a.p_namn) }
      db.roller.push({ id: nyttId(), forening_id: i.forening_id, person_id: pid, roll: i.roll, firmatecknare: false, mandat_fran: i.mandat_fran, mandat_till: i.mandat_till })
      return ok(i.forening_id)
    }
    case 'avsluta_uppdrag': {
      if (!farHantera(pid)) return fel('Bara ordföranden eller en firmatecknare kan avsluta ett uppdrag', '42501')
      const r = db.roller.find((x) => x.id === a.p_roll)
      if (!r) return fel('Uppdraget finns inte', '22023')
      if (r.person_id === pid) return fel('Ditt eget uppdrag avslutas av den som tar över efter dig', '42501')
      r.mandat_till = dag(-1)
      return ok(undefined, 204)
    }
    case 'byt_uppdrag': {
      if (!farHantera(pid)) return fel('Bara ordföranden eller en firmatecknare kan byta ett uppdrag', '42501')
      const r = db.roller.find((x) => x.id === a.p_roll)
      if (!r) return fel('Uppdraget finns inte', '22023')
      if (r.person_id === pid) return fel('Ditt eget uppdrag byts av någon annan som får bjuda in', '42501')
      const styrelse = ['ordforande', 'sekreterare', 'kassor', 'ledamot', 'suppleant']
      if (!styrelse.includes(String(a.p_ny)) || !styrelse.includes(String(r.roll))) return fel('Välj ett uppdrag i styrelsen', '22023')
      if (db.roller.some((x) => x.person_id === r.person_id && x.roll === a.p_ny && (!x.mandat_till || (x.mandat_till as string) >= idag()))) return fel('Personen har redan det uppdraget', '22023')
      const ny = { ...r, id: nyttId(), roll: a.p_ny, mandat_fran: idag() }
      const kvar = db.roller.filter((x) => x !== r).concat(ny).some((x) => (x.roll === 'ordforande' || x.firmatecknare) && styrelse.includes(String(x.roll)) && (!x.mandat_till || (x.mandat_till as string) >= idag()))
      if (!kvar) return fel('Föreningen måste ha minst en ordförande eller firmatecknare kvar', '42501')
      if ((r.mandat_fran as string) >= idag()) r.roll = a.p_ny
      else { db.roller.push(ny); r.mandat_till = dag(-1) }
      return ok(undefined, 204)
    }
    case 'bestall': {
      const nej = kravBestallare(pid, a.p_beslut, 'beställa')
      if (nej) return nej
      const hushall = Number(a.p_hushall)
      if (!(hushall >= 1 && hushall <= 10000)) return fel('Skriv hur många hushåll föreningen har', '22023')
      if (t(a.p_fakturaadress).length < 5) return fel('Skriv föreningens fakturaadress', '22023')
      if (!['peppol', 'pdf'].includes(String(a.p_leverans))) return fel('Välj hur fakturan ska komma', '22023')
      const m = t(a.p_mottagare).toLowerCase()
      if (a.p_leverans === 'pdf' && !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(m)) return fel('Skriv e-postadressen som fakturan ska skickas till', '22023')
      if (a.p_leverans === 'peppol' && m.length < 4) return fel('Skriv föreningens adress för e-faktura, som ni fått av banken eller förvaltaren', '22023')
      const ab = db.abonnemang[0]
      if (ab.bestalld && abonnemangLage() !== 'slut') return fel('Föreningen har redan beställt Styrsam', '22023')
      // Samma prisstege som databasen och prislistan.
      const pris = prisniva(String(db.foreningar[0].typ ?? 'brf'), hushall).exklMoms
      const jag = db.personer.find((p) => p.id === pid)
      Object.assign(ab, { hushall, fakturaadress: t(a.p_fakturaadress), leverans: a.p_leverans, mottagare: m, pris_per_ar: pris, bestalld: nu(), bestalld_av_namn: jag?.namn ?? null, bestallt_enligt: t(a.p_beslut) || null, referens: t(a.p_referens) || null,
        uppsagd: null, uppsagd_av_namn: null, slutar: null, radering_begard: null, radering_begard_av_namn: null, betald_till: null, faktura_belopp: null, faktura_forfaller: null, faktura_betald: null })
      return ok(pris)
    }
    case 'andra_fakturauppgifter': {
      if (!ordinarieNu().includes(pid ?? '') && !farHantera(pid)) return fel('Bara ordinarie ledamöter i styrelsen kan ändra fakturauppgifterna', '42501')
      const ab = db.abonnemang[0], m = t(a.p_mottagare).toLowerCase()
      if (!ab.bestalld) return fel('Föreningen har inte beställt Styrsam än', '22023')
      if (t(a.p_fakturaadress).length < 5) return fel('Skriv föreningens fakturaadress', '22023')
      if (a.p_leverans === 'pdf' && !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(m)) return fel('Skriv e-postadressen som fakturan ska skickas till', '22023')
      if (a.p_leverans === 'peppol' && m.length < 4) return fel('Skriv föreningens adress för e-faktura, som ni fått av banken eller förvaltaren', '22023')
      Object.assign(ab, { fakturaadress: t(a.p_fakturaadress), leverans: a.p_leverans, mottagare: m, referens: t(a.p_referens) || null })
      return ok(undefined, 204)
    }
    case 'sag_upp_abonnemang': {
      const nej = kravBestallare(pid, a.p_beslut, 'säga upp')
      if (nej) return nej
      const ab = db.abonnemang[0], till = ab.betald_till as string | null
      if (!ab.bestalld) return fel('Föreningen har inte beställt Styrsam, så det finns inget att säga upp', '22023')
      if (ab.uppsagd) return fel('Styrsam är redan uppsagt', '22023')
      const slutar = !till ? null : till >= dag(30) ? till : `${Number(till.slice(0, 4)) + 1}${till.slice(4)}`
      Object.assign(ab, { uppsagd: nu(), uppsagd_av_namn: db.personer.find((p) => p.id === pid)?.namn ?? null, slutar })
      return ok(slutar)
    }
    case 'begar_radering': {
      const nej = kravBestallare(pid, a.p_beslut, 'begära att allt raderas')
      if (nej) return nej
      const ab = db.abonnemang[0]
      if (ab.radering_begard) return fel('Det är redan begärt att allt ska raderas', '22023')
      if (!['prov', 'slut', 'last'].includes(abonnemangLage()) && !ab.uppsagd) return fel('Säg upp Styrsam först. Sedan går det att begära att allt raderas', '22023')
      Object.assign(ab, { radering_begard: nu(), radering_begard_av_namn: db.personer.find((p) => p.id === pid)?.namn ?? null })
      return ok(raderasDen())
    }
    case 'angra_radering': {
      if (!ordinarieNu().includes(pid ?? '') && !farHantera(pid)) return fel('Bara ordinarie ledamöter i styrelsen kan ta tillbaka begäran', '42501')
      const ab = db.abonnemang[0]
      if (!ab.radering_begard) return fel('Ingen har begärt att allt ska raderas', '22023')
      Object.assign(ab, { radering_begard: null, radering_begard_av_namn: null })
      return ok(undefined, 204)
    }
    case 'angra_uppsagning': {
      const nej = kravBestallare(pid, a.p_beslut, 'ångra uppsägningen')
      if (nej) return nej
      const ab = db.abonnemang[0]
      if (!ab.uppsagd) return fel('Styrsam är inte uppsagt', '22023')
      if (ab.slutar && (ab.slutar as string) < idag()) return fel('Abonnemanget har tagit slut. Beställ Styrsam på nytt', '22023')
      Object.assign(ab, { uppsagd: null, uppsagd_av_namn: null, slutar: null, radering_begard: null, radering_begard_av_namn: null })
      return ok(undefined, 204)
    }
  }
  return fel(`function public.${namn} does not exist`, 'PGRST202', 404)
}

/* ---------------------------------------------------------------- inloggning och inbjudan */

let senasteEpost = ''
export function token(authId: string) {
  const b64 = (o: unknown) => btoa(JSON.stringify(o)).replace(/=+$/, '').replace(/\+/g, '-').replace(/\//g, '_')
  const exp = Math.floor(Date.now() / 1000) + 24 * 3600
  return b64({ alg: 'HS256', typ: 'JWT' }) + '.' + b64({ sub: authId, exp, role: 'authenticated', aud: 'authenticated' }) + '.visning'
}
export function session(authId: string) {
  const p = db.personer.find((x) => x.auth_user_id === authId)
  const exp = Math.floor(Date.now() / 1000) + 24 * 3600
  return {
    access_token: token(authId), token_type: 'bearer', expires_in: 24 * 3600, expires_at: exp, refresh_token: 'visning-' + authId,
    user: { id: authId, aud: 'authenticated', role: 'authenticated', email: p?.epost ?? senasteEpost, app_metadata: {}, user_metadata: {}, created_at: '2026-01-01T00:00:00Z' },
  }
}

function inloggning(vag: string, kropp: Rad, auth: string | null): Svar {
  if (vag === '/auth/v1/otp') {
    const e = String(kropp.email ?? '').trim().toLowerCase()
    if (!db.personer.some((p) => p.epost === e)) return { status: 422, kropp: { code: 422, error_code: 'otp_disabled', msg: 'Signups not allowed for otp' } }
    senasteEpost = e
    return ok({})
  }
  // Byta adress: som på riktigt räcker det inte med koden från den nya, den gamla ska också bekräftas.
  if (vag === '/auth/v1/verify' && kropp.type === 'email_change') {
    const e = String(kropp.email ?? '').toLowerCase()
    const p = db.personer.find((x) => x.ny_epost && (x.epost === e || x.ny_epost === e))
    if (!p) return { status: 403, kropp: { code: 403, error_code: 'otp_expired', msg: 'Token has expired or is invalid' } }
    const klara = new Set([...(p.epost_bekraftad as string[] ?? []), e])
    if (klara.size < 2) { p.epost_bekraftad = [...klara]; return ok({ code: 200, msg: 'Confirmation link accepted. Please proceed to confirm link sent to the other email' }) }
    p.epost = p.ny_epost; delete p.ny_epost; delete p.epost_bekraftad
    return ok(session(p.auth_user_id as string))
  }
  if (vag === '/auth/v1/verify') {
    const p = db.personer.find((x) => x.epost === (String(kropp.email ?? '') || senasteEpost).toLowerCase())
    if (!p) return { status: 403, kropp: { code: 403, error_code: 'otp_expired', msg: 'Token has expired or is invalid' } }
    return ok(session(p.auth_user_id as string))
  }
  if (vag === '/auth/v1/user') {
    const pid = personFranToken(auth)
    const p = db.personer.find((x) => x.id === pid)
    if (p && kropp.email) {
      const e = String(kropp.email).trim().toLowerCase()
      if (db.personer.some((x) => x.epost === e)) return { status: 422, kropp: { code: 422, error_code: 'email_exists', msg: 'A user with this email address has already been registered' } }
      p.ny_epost = e; p.epost_bekraftad = []
    }
    return p ? ok(session(p.auth_user_id as string).user) : { status: 401, kropp: { code: 401, msg: 'invalid JWT' } }
  }
  if (vag === '/auth/v1/logout') return ok(undefined, 204)
  // En flik som står öppen längre än ett dygn förnyar inloggningen, som i den riktiga appen.
  if (vag === '/auth/v1/token') {
    const id = String(kropp.refresh_token ?? '').replace(/^visning-/, '')
    if (id && db.personer.some((x) => x.auth_user_id === id)) return ok(session(id))
    return { status: 400, kropp: { code: 400, error_code: 'refresh_token_not_found', msg: 'Invalid Refresh Token' } }
  }
  return ok({})
}

// Samma som edge-funktionen ta-emot-inbjudan: inbjudan låses till adressen och kontot skapas.
function taEmotInbjudan(kropp: Rad): Svar {
  const epost = String(kropp.epost ?? '').trim().toLowerCase()
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(epost)) return { status: 400, kropp: { fel: 'Skriv en hel e-postadress, till exempel namn@exempel.se.' } }
  const i = db.inbjudningar.find((x) => x.nyckel === kropp.nyckel && !x.anvand && (x.giltig_till as string) > nu())
  if (!i || (i.epost && i.epost !== epost)) return { status: 410, kropp: { fel: 'Inbjudan går inte att använda med den här adressen. Skriv den adress som inbjudan skickades till. Har inbjudan redan använts eller gått ut, be den som bjöd in dig om en ny.' } }
  if (!db.personer.some((p) => p.epost === epost)) db.personer.push({ id: 'p-' + nyttId().slice(0, 8), namn: epost.split('@')[0], auth_user_id: 'u-' + nyttId().slice(0, 8), epost })
  return ok({ ok: true })
}

/* ---------------------------------------------------------------- filer */

export function filUrl(vag: string): string {
  const f = filer.get(vag)
  if (!f) throw new Error('saknas')
  return URL.createObjectURL(f)
}

/* ---------------------------------------------------------------- funktionen som skriver ut inspelade möten */

// I Prova utan konto finns inget riktigt ljud. Utskriften är påhittad, och förslaget följer dagordningen,
// så att det syns hur det blir. Ljudet tas bort när delen är utskriven, som i den riktiga funktionen.
const REPLIKER = [
  'Birgitta: Då öppnar jag mötet. Välkomna allihop.', 'Birgitta: Anna, kan du justera i dag? Anna: Ja, det går bra.', 'Birgitta: Dagordningen har ni fått. Några ändringar? Nej, då kör vi på den.',
  'Birgitta: Förra protokollet är justerat, så det lägger vi till handlingarna.', 'Anna: Ekonomin ser bra ut, men värmen har kostat lite mer än vi räknade med i höstas.',
  'Erik: Vi har två offerter på cykelställ. Jag tycker vi tar den billigare. Birgitta: Är alla med på det? Bra, då gör vi så.', 'Johan: Laddplatserna på gården, kan vi ta det nästa gång? Birgitta: Ja, vi tar upp det igen då.',
  'Birgitta: Då har vi gått igenom allt. Tack för i kväll.',
]
const klockslag = (start: string, sek: number) => new Date(new Date(start).getTime() + sek * 1000)
  .toLocaleTimeString('sv-SE', { timeZone: 'Europe/Stockholm', hour: '2-digit', minute: '2-digit' }).replace(':', '.')
function motesutskrift(k: Rad, pid: string | null): Svar {
  if (!pid) return { status: 401, kropp: { fel: 'Logga in igen.' } }
  if (k.steg === 'status') return ok({ pa: true })
  const i = db.motesinspelningar.find((x) => x.id === k.inspelning)
  if (!i || !farSkriva(pid)) return { status: 403, kropp: { fel: 'Bara styrelsen kan skriva ut sina möten.' } }
  const delar = db.inspelningsdelar.filter((x) => x.inspelning_id === i.id).sort((a, b) => Number(a.nr) - Number(b.nr))
  if (k.steg === 'del') {
    const d = delar.find((x) => x.nr === Number(k.nr))
    if (!d) return { status: 404, kropp: { fel: 'Delen finns inte.' } }
    if (d.status === 'klar') return ok({ text: d.text })
    const n = Number(d.nr), start = Number(d.start_sekund), sek = Number(d.sekunder)
    const text = [`[${klockslag(i.startad as string, start)}] ${REPLIKER[(2 * n - 2) % REPLIKER.length]}`,
      `[${klockslag(i.startad as string, start + Math.floor(sek / 2))}] ${REPLIKER[(2 * n - 1) % REPLIKER.length]}`].join('\n')
    filer.delete('inspelningar/' + d.filvag)
    Object.assign(d, { text, status: 'klar', fel: null, filvag: null, utskriven: nu() })
    return ok({ text })
  }
  if (k.steg === 'forslag') {
    if (!i.avslutad || delar.some((x) => x.status !== 'klar')) return { status: 409, kropp: { fel: 'Hela mötet är inte utskrivet än.' } }
    const m = db.moten.find((x) => x.id === i.mote_id)
    const pr = db.protokoll.find((x) => x.mote_id === i.mote_id)
    const fran = ((m?.dagordning as string[] | undefined)?.length ? (m!.dagordning as string[])
      : ((pr?.innehall as { punkter?: { rubrik: string }[] } | undefined)?.punkter ?? []).map((p) => p.rubrik))
    const rubriker = fran.length ? fran : ['Mötets öppnande', 'Val av justerare', 'Godkännande av dagordningen', 'Ekonomi', 'Övriga frågor', 'Mötets avslutande']
    const text = (r: string) => /öppnande/i.test(r) ? 'Ordföranden öppnade mötet.' : /justerare/i.test(r) ? 'Till justerare valdes kassören.'
      : /dagordning/i.test(r) ? 'Dagordningen godkändes.' : /föregående/i.test(r) ? 'Föregående protokoll lades till handlingarna.'
        : /ekonomi/i.test(r) ? 'Kassören redovisade ekonomin. Värmekostnaderna ligger något över budgeten för hösten.'
          : /avslut/i.test(r) ? 'Ordföranden avslutade mötet.' : /övrig/i.test(r) ? 'Frågan om laddplatser på gården tas upp igen på nästa möte.' : ''
    const punkter = rubriker.map((r) => ({ rubrik: r, text: text(r), beslut: [] as { text: string }[] }))
    const sista = punkter.findIndex((p) => /avslut/i.test(p.rubrik))
    punkter.splice(sista >= 0 ? sista : punkter.length, 0, { rubrik: 'Cykelställ', text: 'Styrelsen gick igenom två offerter på nya cykelställ.', beslut: [{ text: 'Anta den lägre av de två offerterna på nya cykelställ' }] })
    const forslag = { punkter, oklart: ['Det sades inte vem som beställer cykelställen.', 'En del av samtalet om laddplatser hördes inte tydligt.'] }
    Object.assign(i, { forslag, forslag_tid: nu() })
    return ok({ forslag })
  }
  return { status: 400, kropp: { fel: 'Styrsam förstod inte frågan.' } }
}

async function lagring(metod: string, vag: string, init: RequestInit | undefined, pid: string | null): Promise<Svar> {
  const rest = decodeURIComponent(vag.replace(/^\/storage\/v1\/object\//, ''))
  if (metod === 'POST' && rest.startsWith('sign/')) {
    const fv = rest.replace(/^sign\/dokument\//, '')
    if (!harRoll(pid) || !filer.has(fv)) return { status: 400, kropp: { statusCode: '404', error: 'not_found', message: 'Object not found' } }
    return ok({ signedURL: `/object/sign/dokument/${fv}?token=visning` })
  }
  if (metod === 'POST' || metod === 'PUT') {
    const fv = rest.replace(/^dokument\//, '')
    if (!farSkriva(pid)) return { status: 403, kropp: { statusCode: '403', error: 'Unauthorized', message: 'new row violates row-level security policy' } }
    const b = init?.body
    const blob = b instanceof FormData ? (b.get('') as Blob) ?? ([...b.values()].find((v) => v instanceof Blob) as Blob) : b instanceof Blob ? b : new Blob([b as BlobPart])
    filer.set(fv, blob)
    return ok({ Key: 'dokument/' + fv, Id: nyttId() })
  }
  if (metod === 'DELETE') {
    // Ljudet från inspelade möten ligger med hinkens namn först, så att det inte blandas med dokumenten.
    const hink = rest.split('/')[0] === 'inspelningar' ? 'inspelningar/' : ''
    try { for (const p of (JSON.parse(String(init?.body ?? '{}')).prefixes ?? []) as string[]) filer.delete(hink + p) } catch { /* inget att ta bort */ }
    return ok([])
  }
  if (metod === 'GET') {
    const fv = rest.replace(/^(authenticated|public|sign)\//, '').replace(/^dokument\//, '').split('?')[0]
    const f = filer.get(fv)
    if (!f || !harRoll(pid)) return { status: 400, kropp: { statusCode: '404', error: 'not_found', message: 'Object not found' } }
    return { status: 200, kropp: f, typ: f.type }
  }
  return ok({})
}

/* ---------------------------------------------------------------- ingången: samma som fetch */

borjaOm()

export async function svara(input: RequestInfo | URL, init?: RequestInit): Promise<Response> {
  const req = input instanceof Request ? input : null
  const url = new URL(req ? req.url : String(input))
  const metod = (init?.method ?? req?.method ?? 'GET').toUpperCase()
  const huvud = new Headers(init?.headers ?? req?.headers)
  const auth = huvud.get('Authorization')
  const pid = personFranToken(auth)
  const lasKropp = async (): Promise<Rad> => {
    const b = init?.body ?? (req && metod !== 'GET' ? await req.text() : null)
    if (typeof b !== 'string' || !b) return {}
    try { return JSON.parse(b) } catch { return {} }
  }
  // Lite väntan, så att laddningen syns som i den riktiga appen.
  await new Promise((r) => setTimeout(r, 120))
  let s: Svar
  const p = url.pathname
  if (p.startsWith('/auth/v1/')) s = inloggning(p, await lasKropp(), auth)
  else if (p.startsWith('/functions/v1/ta-emot-inbjudan')) s = taEmotInbjudan(await lasKropp())
  else if (p.startsWith('/functions/v1/motesutskrift')) s = motesutskrift(await lasKropp(), pid)
  else if (p.startsWith('/functions/v1/')) s = ok({})
  else if (p.startsWith('/storage/v1/')) s = await lagring(metod, p + url.search, init, pid)
  else if (p.startsWith('/rest/v1/rpc/')) s = funktion(p.slice('/rest/v1/rpc/'.length), await lasKropp(), pid)
  else if (p.startsWith('/rest/v1/')) {
    const namn = p.slice('/rest/v1/'.length)
    const q = url.searchParams
    if (metod === 'GET' || metod === 'HEAD') s = las(namn, q, pid)
    else if (metod === 'POST') s = infoga(namn, (await lasKropp()) as Rad, pid)
    else if (metod === 'PATCH') s = uppdatera(namn, q, await lasKropp(), pid)
    else if (metod === 'DELETE') s = taBort(namn, q, pid)
    else s = ok({})
    // Ett objekt i stället för en lista när appen ber om en enda rad.
    if (s.status < 300 && (huvud.get('Accept') ?? '').includes('vnd.pgrst.object') && Array.isArray(s.kropp)) {
      s = s.kropp.length === 1 ? ok(s.kropp[0], s.status) : fel('JSON object requested, multiple (or no) rows returned', 'PGRST116', 406)
    }
    if (metod !== 'GET' && !(huvud.get('Prefer') ?? '').includes('return=representation') && s.status < 300) s = ok(undefined, s.status === 200 ? 204 : s.status)
  } else s = ok({})
  if (s.kropp instanceof Blob) return new Response(s.kropp, { status: s.status, headers: { 'Content-Type': s.typ ?? 'application/octet-stream' } })
  const tom = s.kropp === undefined || s.status === 204 || metod === 'HEAD'
  const rubriker: Record<string, string> = { 'Content-Type': 'application/json' }
  // Appen kan be om bara antalet rader, som Postgrest svarar på med Content-Range.
  if ((huvud.get('Prefer') ?? '').includes('count=') && Array.isArray(s.kropp)) rubriker['Content-Range'] = `${s.kropp.length ? `0-${s.kropp.length - 1}` : '*'}/${s.kropp.length}`
  return new Response(tom ? null : JSON.stringify(s.kropp), { status: s.status, headers: rubriker })
}
