// Reglerna som räknar fram kontrollrapporten. Körs med: npm run test:kontroll
import test from 'node:test'
import assert from 'node:assert/strict'
import { perioder, raknaKontroll, sammanfattning } from '../src/live/kontroll.ts'

const P = { fran: '2026-01-01', till: '2026-12-31' }
const bas = (extra = {}) => ({
  hamtad: '2026-12-12T10:00:00Z', forening: { namn: 'Brf Test', betalar_sjalv: true }, styrelsen: [], attestordning: [{ grans: 25000 }],
  leverantorer: [{ id: 'l1', namn: 'Teströr AB' }, { id: 'l2', namn: 'Testel AB' }], kontroller: [], fakturor: [], attester: [], arenden: [], dokument: [], avtal: [], beslut: [], aret: [], logg: [],
  personer: { p1: 'Anna Ek', p2: 'Johan Nilsson', p3: 'Birgitta Holm' }, ...extra,
})
const f = (id, belopp, status, extra = {}) => ({ id, leverantor_id: 'l1', fakturanummer: 'F-' + id, belopp, bankgiro: '111-2222', inkom: '2026-05-10T09:00:00Z', status, sparr_skal: null, bankgiro_bekraftat_av: null, inlagd_av: null, betald: null, betald_av: null, ...extra })
const a = (faktura, person, tid = '2026-05-11T09:00:00Z') => ({ faktura_id: faktura, person_id: person, attesterad: tid })

test('räknar fakturorna per läge och summerar beloppen', () => {
  const k = raknaKontroll(bas({
    fakturor: [f('1', 1000, 'attesterad'), f('2', 2500.5, 'attesterad'), f('3', 300, 'att_attestera'), f('4', 9400, 'sparrad', { sparr_skal: 'Nytt bankgiro' }), f('5', 50, 'avvisad')],
    attester: [a('1', 'p1'), a('2', 'p2')],
  }), P)
  assert.deepEqual(k.alla, { antal: 5, summa: 13250.5 })
  assert.deepEqual(k.attesterade, { antal: 2, summa: 3500.5 })
  assert.deepEqual(k.vantar, { antal: 1, summa: 300 })
  assert.deepEqual(k.sparradeNu, { antal: 1, summa: 9400 })
  assert.deepEqual(k.avvisade, { antal: 1, summa: 50 })
  assert.deepEqual(k.avvikelser, [])
})

test('bara fakturor som kom in under perioden räknas, efter svensk tid', () => {
  const u = bas({ fakturor: [
    f('1', 100, 'att_attestera', { inkom: '2025-12-31T22:30:00Z' }),   // 23.30 svensk tid: 2025
    f('2', 200, 'att_attestera', { inkom: '2025-12-31T23:30:00Z' }),   // 00.30 svensk tid: 2026
    f('3', 400, 'att_attestera', { inkom: '2026-12-31T22:59:00Z' }),   // 23.59 svensk tid: 2026
    f('4', 800, 'att_attestera', { inkom: '2026-12-31T23:01:00Z' }),   // 00.01 svensk tid: 2027
  ] })
  assert.deepEqual(raknaKontroll(u, P).alla, { antal: 2, summa: 600 })
})

test('över gränsen och efter ett bekräftat bankgiro krävs två attester', () => {
  const k = raknaKontroll(bas({
    fakturor: [f('1', 25000, 'attesterad'), f('2', 25000.01, 'attesterad'), f('3', 500, 'attesterad', { bankgiro_bekraftat_av: 'p2' }), f('4', 46000, 'attesterad', { bankgiro_bekraftat_av: 'p2' })],
    attester: [a('1', 'p1'), a('2', 'p1'), a('2', 'p2'), a('3', 'p1'), a('3', 'p3'), a('4', 'p1'), a('4', 'p3')],
  }), P)
  assert.deepEqual(k.tva, { antal: 3, summa: 71500.01, overGrans: 2, nyttBankgiro: 2 })
  assert.deepEqual(k.avvikelser, [])
})

test('föreningens egen attestgräns används', () => {
  const k = raknaKontroll(bas({ attestordning: [{ grans: 10000 }], fakturor: [f('1', 12000, 'attesterad')], attester: [a('1', 'p1')] }), P)
  assert.equal(k.grans, 10000)
  assert.equal(k.avvikelser.length, 1)
  assert.match(k.avvikelser[0], /Teströr AB, faktura F-1 är attesterad med en attest men kräver två olika personer/)
})

test('avvikelser: egen attest, samma person två gånger, betald utan attest, attesterad men spärrad', () => {
  const k = raknaKontroll(bas({
    fakturor: [f('1', 100, 'attesterad', { inlagd_av: 'p1' }), f('2', 30000, 'attesterad'), f('3', 100, 'att_attestera', { betald: '2026-06-01' }), f('4', 100, 'attesterad', { sparr_skal: 'Nytt bankgiro' })],
    attester: [a('1', 'p1'), a('2', 'p2'), a('2', 'p2'), a('4', 'p3')],
  }), P)
  assert.equal(k.avvikelser.length, 5)
  assert.ok(k.avvikelser.some((t) => /F-1 är attesterad av Anna Ek, som också lade in den/.test(t)))
  assert.ok(k.avvikelser.some((t) => /F-2 är attesterad med 2 attester men kräver två olika personer/.test(t)))
  assert.ok(k.avvikelser.some((t) => /F-2 har två attester av samma person/.test(t)))
  assert.ok(k.avvikelser.some((t) => /F-3 är markerad som betald utan att vara attesterad/.test(t)))
  assert.ok(k.avvikelser.some((t) => /F-4 är attesterad trots att den är spärrad/.test(t)))
})

test('spärrar: den som är stoppad i dag och den som har släppts efter ett samtal', () => {
  const k = raknaKontroll(bas({
    fakturor: [f('1', 9400, 'sparrad', { sparr_skal: 'Bankgirot skiljer sig' }), f('2', 5000, 'attesterad', { leverantor_id: 'l2', bankgiro_bekraftat_av: 'p2', inkom: '2026-03-01T08:00:00Z' }), f('3', 100, 'attesterad')],
    attester: [a('2', 'p1'), a('2', 'p3'), a('3', 'p1')],
    kontroller: [
      { leverantor_id: 'l2', typ: 'ringd_pa_avtalets_nummer', resultat: 'stammer', detalj: 'Gammalt samtal.', kontrollerad: '2026-02-01T08:00:00Z' },
      { leverantor_id: 'l2', typ: 'ringd_pa_avtalets_nummer', resultat: 'stammer', detalj: 'Bankgiro 333-4444 bekräftat i telefon. Ringde 08-465 004 20 och talade med Exempel Person.', kontrollerad: '2026-03-02T10:00:00Z' },
      { leverantor_id: 'l2', typ: 'f_skatt', resultat: 'stammer', detalj: 'Annat', kontrollerad: '2026-03-02T11:00:00Z' },
    ],
  }), P)
  assert.equal(k.sparrar.length, 2)
  assert.deepEqual(k.sparrar[0], { leverantor: 'Teströr AB', fakturanummer: 'F-1', belopp: 9400, inkom: '2026-05-10', lage: 'sparrad', bekraftatAv: null, samtal: null, samtalDag: null })
  assert.equal(k.sparrar[1].lage, 'bekraftat')
  assert.equal(k.sparrar[1].bekraftatAv, 'Johan Nilsson')
  assert.match(k.sparrar[1].samtal, /Ringde 08-465 004 20/)
  assert.equal(k.sparrar[1].samtalDag, '2026-03-02')
})

test('ett bekräftat bankgiro utan sparat samtal säger bara vem som bekräftade', () => {
  const k = raknaKontroll(bas({ fakturor: [f('1', 500, 'att_attestera', { bankgiro_bekraftat_av: 'p3' })] }), P)
  assert.deepEqual([k.sparrar[0].lage, k.sparrar[0].bekraftatAv, k.sparrar[0].samtal], ['bekraftat', 'Birgitta Holm', null])
})

test('vem som har attesterat, flest först, och en borttagen person får ett neutralt namn', () => {
  const k = raknaKontroll(bas({
    fakturor: [f('1', 100, 'attesterad'), f('2', 100, 'attesterad'), f('3', 100, 'attesterad')],
    attester: [a('1', 'p2'), a('2', 'p2'), a('3', 'p1'), a('3', 'borta')],
  }), P)
  assert.deepEqual(k.attesterare, [{ namn: 'Johan Nilsson', antal: 2 }, { namn: 'Anna Ek', antal: 1 }, { namn: 'Borttagen person', antal: 1 }])
})

test('betalning: bara attesterade fakturor räknas, och vem som betalar följer föreningen', () => {
  const u = bas({ fakturor: [f('1', 1000, 'attesterad', { betald: '2026-05-20' }), f('2', 2000, 'attesterad'), f('3', 4000, 'att_attestera')], attester: [a('1', 'p1'), a('2', 'p1')] })
  const k = raknaKontroll(u, P)
  assert.deepEqual([k.betalda, k.inteBetalda, k.betalarSjalv], [{ antal: 1, summa: 1000 }, { antal: 1, summa: 2000 }, true])
  assert.equal(raknaKontroll({ ...u, forening: { namn: 'x', betalar_sjalv: false } }, P).betalarSjalv, false)
  assert.equal(raknaKontroll({ ...u, forening: { namn: 'x', betalar_sjalv: null } }, P).betalarSjalv, null)
})

test('en tom period ger nollor och inga avvikelser', () => {
  const k = raknaKontroll(bas(), P)
  assert.deepEqual([k.alla, k.sparrar, k.attesterare, k.avvikelser], [{ antal: 0, summa: 0 }, [], [], []])
})

test('perioderna: tolv månader först, sedan åren med fakturor, nyast först', () => {
  const p = perioder(bas({ fakturor: [f('1', 1, 'attesterad', { inkom: '2024-03-01T10:00:00Z' }), f('2', 1, 'attesterad')] }), '2026-12-12')
  assert.deepEqual(p.map((x) => x.id), ['tolv', '2026', '2024'])
  assert.deepEqual(p[0].period, { fran: '2025-12-13', till: '2026-12-12' })
  assert.deepEqual(p[1], { id: '2026', namn: '2026, hittills', period: { fran: '2026-01-01', till: '2026-12-12' } })
  assert.deepEqual(p[2].period, { fran: '2024-01-01', till: '2024-12-31' })
})

test('jäv, rutin och behörigheter räknas för styrelsen den sista dagen, utan revisorn', () => {
  const roll = (p, r, till = null) => ({ person_id: p, roll: r, mandat_fran: '2025-01-01', mandat_till: till })
  const k = raknaKontroll(bas({
    styrelsen: [roll('p1', 'ordforande'), roll('p2', 'ledamot'), roll('p3', 'revisor'), roll('p9', 'kassor', '2026-06-30')],
    personer: { p1: 'Anna Ek', p2: 'Johan Nilsson', p3: 'Birgitta Holm', p9: 'Karin Wiklund' },
    attestordning: [{ grans: 25000, suppleanter_attesterar: false }],
    javsdeklarationer: [{ person_id: 'p1', ar: 2026, lamnad: '2026-07-01T10:00:00Z' }, { person_id: 'p2', ar: 2025, lamnad: '2025-07-01T10:00:00Z' }],
    jav: [{ person_id: 'p1', leverantor_id: 'l2', beskrivning: 'Min bror äger firman', anmald: '2026-07-01T10:00:00Z', upphort: null }],
    rutin: [{ person_id: 'p2', version: 'g25000-s0-v1', last: '2026-08-01T10:00:00Z' }, { person_id: 'p1', version: 'g20000-s0-v1', last: '2026-02-01T10:00:00Z' }],
    behorigheter: [{ person_id: 'p9', typ: 'bank_betala', borttagen: null }, { person_id: 'p9', typ: 'kort', borttagen: '2026-07-02T10:00:00Z' }, { person_id: 'p1', typ: 'kort', borttagen: null }],
  }), P)
  const st = k.styrning
  assert.equal(st.styrelsen, 2)
  assert.deepEqual([st.javLamnat, st.javSaknas], [['Anna Ek'], ['Johan Nilsson']])
  assert.deepEqual(st.javAktiva, [{ namn: 'Anna Ek', leverantor: 'Testel AB', beskrivning: 'Min bror äger firman' }])
  // Anna läste en äldre version av rutinen, med en annan attestgräns.
  assert.deepEqual([st.rutinLast, st.rutinInte], [['Johan Nilsson'], ['Anna Ek']])
  assert.deepEqual(st.behorigheterKvar, [{ namn: 'Karin Wiklund', typ: 'kan betala från kontot' }])
})

test('en attest av någon som hade anmält jäv blir en avvikelse, men inte efter att jävet upphörde', () => {
  const jav = [{ person_id: 'p2', leverantor_id: 'l1', beskrivning: 'Äger aktier', anmald: '2026-01-01T10:00:00Z', upphort: '2026-06-01T10:00:00Z' }]
  const fore = raknaKontroll(bas({ jav, fakturor: [f('1', 100, 'attesterad')], attester: [{ faktura_id: '1', person_id: 'p2', attesterad: '2026-05-12T10:00:00Z' }] }), P)
  assert.ok(fore.avvikelser.some((x) => x.includes('hade anmält jäv')))
  const efter = raknaKontroll(bas({ jav, fakturor: [f('1', 100, 'attesterad')], attester: [{ faktura_id: '1', person_id: 'p2', attesterad: '2026-06-12T10:00:00Z' }] }), P)
  assert.ok(!efter.avvikelser.some((x) => x.includes('jäv')))
})

test('sammanfattningen till medlemmarna nämner inga leverantörer eller ledamöter', () => {
  const k = raknaKontroll(bas({
    styrelsen: [{ person_id: 'p1', roll: 'ordforande', mandat_fran: '2025-01-01', mandat_till: null }],
    fakturor: [f('1', 30000, 'attesterad', { bankgiro_bekraftat_av: 'p1' }), f('2', 500, 'sparrad', { sparr_skal: 'x' })],
    attester: [{ faktura_id: '1', person_id: 'p2', attesterad: '2026-05-12T10:00:00Z' }, { faktura_id: '1', person_id: 'p3', attesterad: '2026-05-13T10:00:00Z' }],
  }), P)
  const t = sammanfattning(k, 'Brf Test').join(' ')
  assert.ok(t.includes('Brf Test') && t.includes('2 fakturor'))
  assert.ok(!/Teströr|Anna|Johan|Birgitta/.test(t))
  assert.ok(t.includes('2 fakturor stoppades'))
  assert.ok(t.includes('0 av 1 i styrelsen har lämnat en jävsdeklaration'))
})
