import test from 'node:test'
import assert from 'node:assert/strict'
import { manaderIn, raknaUnderlag, underlagText, underlagPerioder, langDag } from '../src/live/forvaltning.ts'

// Påhittade uppgifter i samma form som hamtaAllt lämnar dem.
const tom = () => ({
  hamtad: '2027-02-01T10:00:00Z', forening: { namn: 'Brf Provet' }, styrelsen: [], attestordning: [{ grans: 25000 }], leverantorer: [], kontroller: [], fakturor: [], attester: [],
  arenden: [], dokument: [], avtal: [], beslut: [], aret: [], stammor: [], motioner: [], rapporter: [], moten: [], underhall: [], avstamningar: [], bankrader: [], forslag: [],
  forslagSvar: [], lan: [], budgetar: [], besiktningar: [], anmarkningar: [], behorigheter: [], jav: [], javsdeklarationer: [], rutin: [], logg: [], personer: { a: 'Birgitta Holm', b: 'Anna Ek', c: 'Gunnar Berglund', d: 'Lars Wik' },
})
const period = { fran: '2026-01-01', till: '2026-12-31' }
const del = (u, id) => u.avsnitt.find((a) => a.id === id)

test('datum skrivs ut i ord', () => {
  assert.equal(langDag('2026-03-04'), '4 mars 2026')
  assert.equal(langDag(''), '')
})

test('ett tomt år ger tomma avsnitt med förklaring och ingen text att kopiera', () => {
  const u = raknaUnderlag(tom(), [], period, '2027-02-01')
  assert.equal(u.avsnitt.length, 8)
  assert.ok(u.avsnitt.every((a) => a.rader.length === 0 && a.tomt.length > 10))
  assert.equal(underlagText(u, 'Brf Provet').split('\n').length, 2)
})

test('styrelsen: bara de som satt under perioden, med dag för den som tillträdde eller lämnade under året', () => {
  const d = tom()
  d.styrelsen = [
    { roll: 'kassor', person_id: 'b', mandat_fran: '2026-05-12', mandat_till: null },
    { roll: 'ordforande', person_id: 'a', mandat_fran: '2024-05-10', mandat_till: null },
    { roll: 'kassor', person_id: 'd', mandat_fran: '2023-05-10', mandat_till: '2026-05-12' },
    { roll: 'revisor', person_id: 'c', mandat_fran: '2024-05-10', mandat_till: null },
    { roll: 'ledamot', person_id: 'd', mandat_fran: '2020-01-01', mandat_till: '2025-06-01' },
    { roll: 'ledamot', person_id: 'b', mandat_fran: '2027-01-15', mandat_till: null },
    { roll: 'boende', person_id: 'd', mandat_fran: '2020-01-01', mandat_till: null },
  ]
  const r = del(raknaUnderlag(d, [], period, '2027-02-01'), 'styrelsen').rader
  assert.deepEqual(r, ['Birgitta Holm, ordförande', 'Anna Ek, kassör, från 12 maj 2026', 'Lars Wik, kassör, till 12 maj 2026', 'Gunnar Berglund, revisor'])
})

test('möten och beslut: utkast räknas inte, reservationer och beslut mellan möten kommer med i datumordning', () => {
  const d = tom()
  d.stammor = [{ datum: '2026-05-12T16:00:00Z', plats: 'Föreningslokalen' }, { datum: '2025-05-10T16:00:00Z', plats: 'Föreningslokalen' }]
  d.forslag = [
    { text: 'Anlita en jourfirma för stammen', status: 'beslutat', avgjort: '2026-04-02T09:00:00Z' },
    { text: 'Byta lås', status: 'till_mote', avgjort: '2026-04-03T09:00:00Z' },
    { text: 'Gammalt', status: 'beslutat', avgjort: '2025-04-03T09:00:00Z' },
  ]
  const prot = (datum, status, beslut) => ({ id: datum, datum, plats: '', status, underskrivet: null, andrad: datum, skapadAv: null, innehall: { narvarande: [], punkter: [{ rubrik: 'Punkt', text: '', beslut }] } })
  const p = [
    prot('2026-09-01', 'for_justering', [{ text: 'Styrelsen beslutade att måla trapphuset', reservationer: [{ person: 'b', skal: 'För dyrt' }] }]),
    prot('2026-02-10', 'justerat', [{ text: 'Styrelsen beslutade att anta budgeten.' }, { text: '  ' }]),
    prot('2026-11-01', 'utkast', [{ text: 'Inte klart' }]),
    prot('2025-11-01', 'justerat', [{ text: 'Förra året' }]),
  ]
  const u = raknaUnderlag(d, p, period, '2027-02-01')
  assert.deepEqual(del(u, 'moten').rader, [
    'Styrelsen har haft 2 sammanträden med protokoll i Styrsam: 10 februari 2026, 1 september 2026.',
    'Föreningsstämma hölls 12 maj 2026, Föreningslokalen.',
  ])
  assert.deepEqual(del(u, 'beslut').rader, [
    '10 februari 2026: Styrelsen beslutade att anta budgeten.',
    '2 april 2026, mellan möten: Anlita en jourfirma för stammen.',
    '1 september 2026: Styrelsen beslutade att måla trapphuset. Reservation av Anna Ek.',
  ])
})

test('underhåll, besiktningar och kontroll', () => {
  const d = tom()
  d.underhall = [
    { komponent: 'Taket', atgard: 'Omläggning.', planerat_ar: 2026, kostnad: 450000, genomfort: true, genomfort_ar: 2026 },
    { komponent: 'Fönster', atgard: 'Målning', planerat_ar: 2028, kostnad: null, genomfort: false, genomfort_ar: null },
    { komponent: 'Stammar', atgard: 'Byte', planerat_ar: 2040, kostnad: 1, genomfort: false, genomfort_ar: null },
    { komponent: 'Hiss', atgard: 'Renovering', planerat_ar: 2024, kostnad: 1, genomfort: true, genomfort_ar: 2024 },
  ]
  d.besiktningar = [{ id: 'x', typ: 'hiss', namn: 'Hissen i trapphus B', utford: '2026-03-14', resultat: 'med' }, { id: 'y', typ: 'ovk', namn: 'Ventilationen', utford: '2024-03-14', resultat: 'utan' }]
  d.anmarkningar = [{ besiktning_id: 'x', atgardad: null }, { besiktning_id: 'x', atgardad: '2026-04-01' }]
  d.leverantorer = [{ id: 'l', namn: 'Firman' }]
  d.fakturor = [
    { id: 'f1', leverantor_id: 'l', fakturanummer: '1', belopp: 1000, inkom: '2026-03-01T10:00:00Z', status: 'attesterad', inlagd_av: 'a', grund: 'avtal' },
    { id: 'f2', leverantor_id: 'l', fakturanummer: '2', belopp: 2500, inkom: '2026-04-01T10:00:00Z', status: 'sparrad', inlagd_av: 'a' },
  ]
  d.attester = [{ faktura_id: 'f1', person_id: 'b', attesterad: '2026-03-02T10:00:00Z' }]
  d.bankrader = [
    { datum: '2026-03-05', utfall: 'attesterad', varnat: false, annat_bankgiro: null, forklarad: null },
    { datum: '2026-03-06', utfall: 'inte_attesterad', varnat: false, annat_bankgiro: null, forklarad: '2026-04-01' },
    { datum: '2026-03-07', utfall: 'utan_faktura', varnat: false, annat_bankgiro: null, forklarad: null },
    { datum: '2025-03-07', utfall: 'dubbel', varnat: false, annat_bankgiro: null, forklarad: null },
  ]
  const u = raknaUnderlag(d, [], period, '2027-02-01')
  assert.deepEqual(del(u, 'underhall').rader, ['Genomfört: Taket: Omläggning, 450 000 kr.', 'Planerat 2028: Fönster: Målning.'])
  assert.deepEqual(del(u, 'besiktningar').rader, ['Hiss, Hissen i trapphus B: 14 mars 2026, med anmärkningar.', 'En anmärkning från besiktningarna är inte åtgärdad i dag.'])
  const k = del(u, 'kontroll').rader
  assert.equal(k[0], '2 fakturor på sammanlagt 3 500 kr har lagts in i Styrsam, och en av dem är attesterad enligt föreningens attestordning.')
  assert.equal(k[1], 'En faktura är stoppad och har inte släppts fram till betalning.')
  assert.equal(k[2], '3 utbetalningar från föreningens konto har jämförts med de attesterade fakturorna. En avvek och står i kontrollrapporten till revisorn. En utbetalning har styrelsen inte skrivit någon förklaring till än.')
  const text = underlagText(u, 'Brf Provet')
  assert.match(text, /^Underlag till förvaltningsberättelsen, Brf Provet\nPerioden 1 januari 2026 till 31 december 2026\n/)
  assert.match(text, /\nUnderhåll\n– Genomfört: Taket/)
})

test('perioderna är förra året och det här året hittills', () => {
  assert.deepEqual(underlagPerioder('2027-02-01').map((p) => [p.id, p.period.fran, p.period.till]), [['2026', '2026-01-01', '2026-12-31'], ['2027', '2027-01-01', '2027-02-01']])
})

test('lån och avgifter: lånen med summa och yta, och bara budgetar som antogs i perioden', () => {
  const d = tom()
  d.forening = { namn: 'Brf Provet', typ: 'brf', boarea: '2000' }
  d.lan = [
    { id: '1', namn: 'Lån 2', kreditgivare: null, belopp: '4000000', ranta: null, bunden_till: null },
    { id: '2', namn: 'Lån 1', kreditgivare: 'Exempelbanken', belopp: '6000000', ranta: '2.85', bunden_till: '2028-06-30' },
  ]
  d.budgetar = [
    { ar: 2027, hojning: '4.5', antagen: '2026-12-03T18:00:00Z' }, { ar: 2026, hojning: '0', antagen: '2026-01-10T18:00:00Z' },
    { ar: 2025, hojning: '2', antagen: '2025-12-01T18:00:00Z' }, { ar: 2028, hojning: '3', antagen: null },
  ]
  assert.deepEqual(del(raknaUnderlag(d, [], period, '2027-02-01'), 'lan').rader, [
    'Lånen är sammanlagt 10 000 000 kr enligt det som är inskrivet i Styrsam 1 februari 2027. Det är 5 000 kr per kvadratmeter upplåten med bostadsrätt.',
    'Lån 1, Exempelbanken: 6 000 000 kr, ränta 2,85 procent, bunden till 30 juni 2028.',
    'Lån 2: 4 000 000 kr, rörlig ränta.',
    'Budgeten för 2026 antogs 10 januari 2026. Årsavgiften är oförändrad.',
    'Budgeten för 2027 antogs 3 december 2026. Årsavgiften höjs med 4,5 procent.',
  ])
  d.lan[0].bunden_till = '2027-03-01'
  assert.equal(del(raknaUnderlag(d, [], period, '2027-02-01'), 'lan').rader[2], 'Lån 2: 4 000 000 kr, räntan bunden till 1 mars 2027.')
  d.forening.typ = 'samfallighet'; d.lan = d.lan.slice(0, 1)
  const s = del(raknaUnderlag(d, [], period, '2027-02-01'), 'lan').rader
  assert.equal(s[0], 'Lånen är 4 000 000 kr enligt det som är inskrivet i Styrsam 1 februari 2027.')
  assert.ok(s[2].endsWith('Medlemmarnas avgifter är oförändrade.'))
})

test('ansökningar: bara det som avgjordes i perioden, utan namn, och inget avsnitt för en samfällighet', () => {
  const d = tom()
  const rad = (x) => ({ slag: 'andrahand', status: 'beviljad', sokande: 'Karin Berg', beslut_datum: '2026-03-01', fran: '2026-04-01', till: '2027-03-31', avslutad: null, ...x })
  d.ansokningar = [rad({}), rad({ till: '2026-10-01' }), rad({ avslutad: '2026-08-01' }), rad({ beslut_datum: '2025-03-01', fran: '2025-04-01', till: '2026-12-31' }), rad({ status: 'ny', beslut_datum: null }),
    rad({ slag: 'ombyggnad', till: '2026-06-01' }), rad({ slag: 'medlem', till: null }), rad({ status: 'nekad', slag: 'ombyggnad' })]
  const a = del(raknaUnderlag(d, [], period, '2027-02-01'), 'ansokningar')
  assert.deepEqual(a.rader, ['Styrelsen har beviljat medlemskap vid en överlåtelse.', 'Styrelsen har beviljat 3 ansökningar om uthyrning i andra hand.',
    'Vid periodens slut var 2 lägenheter uthyrda i andra hand med styrelsens tillstånd.', 'Styrelsen har beviljat en ombyggnad i en lägenhet.', 'En ansökan har fått nej.'])
  assert.ok(!JSON.stringify(a).includes('Karin'))
  d.forening.typ = 'samfallighet'
  assert.equal(del(raknaUnderlag(d, [], period, '2027-02-01'), 'ansokningar'), undefined)
})

test('platser: hur många av varje sort, och inget avsnitt utan platser', () => {
  const d = tom(); d.platser = [{ slag: 'pplats' }, { slag: 'pplats' }, { slag: 'garage' }]
  const a = del(raknaUnderlag(d, [], period, '2027-02-01'), 'platser')
  assert.match(a.rader[0], /2 p-platser/); assert.match(a.rader[0], /garageplats/)
  assert.equal(del(raknaUnderlag(tom(), [], period, '2027-02-01'), 'platser'), undefined)
})

test('perioderna följer föreningens räkenskapsår', () => {
  assert.deepEqual(underlagPerioder('2027-02-01', 7).map((p) => [p.id, p.kort, p.period.fran, p.period.till]), [['2025', '2025/2026', '2025-07-01', '2026-06-30'], ['2026', '2026/2027', '2026-07-01', '2027-02-01']])
  assert.equal(manaderIn('2027-02-01', 7), 7)
  assert.equal(manaderIn('2027-02-01'), 1)
})
