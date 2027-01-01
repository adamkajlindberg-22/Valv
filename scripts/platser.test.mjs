// Platserna och kön: vem som står på tur, vad som väntar på styrelsen, momsen och det som klistras in från Excel.
import assert from 'node:assert/strict'
import { test } from 'node:test'
import * as m from '../src/live/platser.ts'

const plats = (x = {}) => ({ id: 'g1', slag: 'garage', beteckning: '1', laddning: false, avgift: 650, avgiftPer: 'manad', anteckning: null, ...x })
const vem = (x = {}) => ({ id: 'i1', platsId: 'g1', lagenhet: '1101', namn: 'Nils Ek', kontakt: null, fran: '2024-01-01', till: null, momsklausul: null, ...x })
const ko = (x = {}) => ({ id: 'k1', slag: 'garage', lagenhet: '1301', namn: 'Karin Berg', kontakt: null, harMejl: false, mejltill: null, laddning: false, onskemal: null, kodatum: '2025-01-01', ordning: '2025-01-01T10:00:00Z', kalla: 'styrelsen',
  status: 'star', platsId: null, erbjuden: null, svaraSenast: null, skal: null, svarade: null, svarVia: null, antalNej: 0, nejPlatser: [], fran: null, avslutad: null, ...x })
const idag = '2027-01-10'

test('platsernas läge: ledig, upptagen, blir ledig, erbjuden och tillträds snart', () => {
  const p = plats(), l = (innehav, k = []) => m.lage(p, { innehav, ko: k }, idag)
  assert.equal(l([]).typ, 'ledig'); assert.equal(l([vem()]).typ, 'har'); assert.equal(l([vem({ fran: null })]).typ, 'har')
  const slut = l([vem({ till: '2027-01-31' })]); assert.equal(slut.typ, 'slutar'); assert.equal(m.ledigFran(slut), '2027-02-01'); assert.equal(m.gerErbjudas(slut), true)
  assert.equal(l([vem({ till: '2027-01-31' }), vem({ id: 'i2', fran: '2027-02-01' })]).typ, 'har')
  assert.equal(l([vem({ till: '2027-01-09' }), vem({ id: 'i2', fran: '2027-02-01' })]).typ, 'kommer')
  assert.equal(l([vem({ till: '2027-01-31' })], [ko({ status: 'erbjuden', platsId: 'g1', svaraSenast: '2027-01-20' })]).typ, 'erbjuden')
  assert.deepEqual(m.iOrdning([plats({ beteckning: '10' }), plats({ beteckning: '2' }), plats({ slag: 'pplats', beteckning: '7' })]).map((x) => x.beteckning), ['7', '2', '10'])
})

test('kön: datumet först, sedan ordningen, och den som sagt nej till platsen hoppas över', () => {
  const a = ko({ id: 'a', kodatum: '2026-01-01' }), b = ko({ id: 'b', kodatum: '2025-06-01', ordning: '2' }), c = ko({ id: 'c', kodatum: '2025-06-01', ordning: '1' }), d = ko({ id: 'd', status: 'ute' }), e = ko({ id: 'e', slag: 'pplats' })
  const alla = [a, b, c, d, e]
  assert.deepEqual(m.kon('garage', alla).map((x) => x.id), ['c', 'b', 'a'])
  assert.equal(m.paTur(plats(), alla).id, 'c')
  assert.equal(m.paTur(plats(), alla.map((x) => (x.id === 'c' ? { ...x, nejPlatser: ['g1'] } : x))).id, 'b')
  assert.equal(m.gaForbi(plats(), a, alla), true); assert.equal(m.gaForbi(plats(), c, alla), false)
  assert.equal(m.sammaLagenhet('01203', '1203 '), true)
})

test('det som väntar: ett ja först, sedan svar som dröjer, sedan lediga platser till den som står på tur', () => {
  const platser = [plats(), plats({ id: 'g2', beteckning: '2' }), plats({ id: 'g3', beteckning: '3' }), plats({ id: 'g4', beteckning: '4' })]
  const k = [ko({ id: 'a', status: 'erbjuden', platsId: 'g1', svaraSenast: '2027-01-05' }), ko({ id: 'b', status: 'ja', platsId: 'g2' }), ko({ id: 'c', kodatum: '2026-01-01' })]
  const l = m.vantarPaStyrelsen({ platser, innehav: [], ko: k, regler: m.INGA_REGLER }, idag)
  assert.deepEqual(l.map((x) => [x.typ, x.plats.id, x.ko.id]), [['ja', 'g2', 'b'], ['sent', 'g1', 'a'], ['ledig', 'g3', 'c']])
})

test('momsen räknas bara på p-platser och garage som någon har', () => {
  const platser = [plats(), plats({ id: 'p1', slag: 'pplats', avgift: 350 }), plats({ id: 'f1', slag: 'forrad', avgift: 100 }), plats({ id: 'g2', beteckning: '2' })]
  const l = m.momslage({ platser, innehav: [vem({ momsklausul: true }), vem({ id: 'i2', platsId: 'p1' }), vem({ id: 'i3', platsId: 'f1' })] }, idag)
  assert.equal(l.ar, 12000); assert.equal(l.laggsPa, 3000); assert.equal(l.urAvgiften, 2400); assert.equal(l.med.length, 1); assert.equal(l.okollade.length, 1)
  assert.equal(m.momslage({ platser, innehav: [] }, idag), null)
  assert.equal(m.intaktPerAr({ platser, innehav: [vem(), vem({ platsId: 'f1' })] }, idag), 9000)
})

test('många platser på en gång', () => {
  assert.deepEqual(m.nummerserie('G', '1', '3'), ['G1', 'G2', 'G3']); assert.deepEqual(m.nummerserie('', '08', '11'), ['08', '09', '10', '11'])
  assert.match(m.nummerserie('', '5', '1'), /högre/); assert.match(m.nummerserie('', 'a', '1'), /siffror/); assert.match(m.nummerserie('', '1', '900'), /500/)
})

test('klistrat från Excel: med och utan rubriker, och raderna som inte går säger varför', () => {
  const p = m.tolkaPlatser('Lgh\tPlats\tInnehavare\tAvgift\tFr.o.m.\n1101\t1\tNils Ek\t650 kr\t2024-05-01\n\t2\t\t650,00\t\n1102\t2\tEva Ek\t1 250\t1/6 2024\n1103\t4\t\t\t\n1104\t5\tOla Ek\t\t31/2 2024', ['9'])
  assert.deepEqual(p.map((x) => x.fel), ['', '', 'Platsen finns redan', 'Både lägenhet och namn behövs', 'Datumet går inte att läsa'])
  assert.deepEqual([p[0].beteckning, p[0].lagenhet, p[0].namn, p[0].avgift, p[0].fran], ['1', '1101', 'Nils Ek', 650, '2024-05-01']); assert.equal(p[1].avgift, 650); assert.equal(p[2].avgift, 1250); assert.equal(p[2].fran, '2024-06-01')
  assert.equal(m.tolkaPlatser('9;1101;Nils Ek', ['9'])[0].fel, 'Platsen finns redan')
  const k = m.tolkaKo('1301;Karin Berg;karin@exempel.se;2023-04-01\n1302;Olle Berg;230501\n1303;;x\n1304;Eva Berg;;2030-01-01', idag)
  assert.deepEqual(k.map((x) => [x.kodatum, x.kontakt, x.fel]), [['2023-04-01', 'karin@exempel.se', ''], ['2023-05-01', '', ''], [null, 'x', 'Både lägenhet och namn behövs'], ['2030-01-01', '', 'Datumet är framåt i tiden']])
  assert.deepEqual(m.tolkaKo('Namn\tLägenhet\tKödatum\nKarin Berg\t1301\t2023-04-01', idag).map((x) => [x.lagenhet, x.namn, x.kodatum]), [['1301', 'Karin Berg', '2023-04-01']])
})

test('nästa som får platsen, och dubbletter i kön', () => {
  const p = plats(), a = vem({ till: '2027-01-31' }), b = vem({ id: 'i2', namn: 'Lisa Ny', fran: '2027-02-01' })
  const l = m.lage(p, { innehav: [a, b], ko: [] }, idag); assert.equal(l.typ, 'har'); assert.equal(l.nasta.namn, 'Lisa Ny')
  assert.deepEqual(m.kommandeInnehav('g1', [b, a, vem({ id: 'i3', fran: '2027-01-20' })], idag).map((x) => x.id), ['i3', 'i2'])
  const k = [ko(), ko({ id: 'k2', namn: 'Olle Ut', status: 'ute' })]
  assert.equal(m.redanIKo('garage', { lagenhet: '01301', namn: ' karin berg ' }, k)?.id, 'k1')
  assert.equal(m.redanIKo('garage', { lagenhet: '1302', namn: 'Karin Berg' }, k), null)
  assert.equal(m.redanIKo('pplats', { lagenhet: '1301', namn: 'Karin Berg' }, k), null)
  assert.equal(m.redanIKo('garage', { lagenhet: '1301', namn: 'Olle Ut' }, k), null, 'den som har lämnat kön får ställa sig igen')
  const r = m.tolkaKo('1301\tKarin Berg\n1302\tEva Lind\n1302\teva lind', idag, k)
  assert.deepEqual(r.map((x) => x.fel), ['Står redan i kön', '', 'Står två gånger i listan'])
})

test('långa listor kapas inte tyst', () => {
  const rader = Array.from({ length: 900 }, (_, i) => `${1000 + i}\tPerson ${i}`).join('\n')
  assert.equal(m.tolkaKo(rader, idag).length, 900); assert.equal(m.tolkaPlatser(Array.from({ length: 900 }, (_, i) => String(i + 1)).join('\n'), []).length, 900)
  assert.equal(m.MAX_RADER, 2000)
})

test('texterna till den boende', () => {
  const t = m.erbjudandetext(ko({ svaraSenast: '2027-01-20' }), plats({ laddning: true }), { fran: '2027-02-01', lank: 'https://exempel.se/?plats=abc', forening: 'Brf Linden', vem: 'Anna Ek', vidNej: 'sist' })
  assert.match(t, /^Hej Karin\.\n\nStyrelsen erbjuder dig garageplats 1, som har laddare\. Avgiften är 650 kronor i månaden\. Den blir ledig 1 februari 2027\./); assert.match(t, /senast 20 januari 2027/); assert.match(t, /sist i kön/)
  const b = m.platsbrev(vem({ fran: '2027-02-01' }), plats({ avgift: null }), { forening: 'Brf Linden', vem: 'Anna Ek', regler: 'En plats per lägenhet.' })
  assert.match(b, /Du har garageplats 1 från och med 1 februari 2027\.\n\nDet här gäller hos oss:\nEn plats/)
  assert.equal(m.platsmening([plats(), plats({ slag: 'pplats' }), plats({ slag: 'pplats' })]), 'Föreningen har 2 p-platser och 1 garageplats att fördela.'); assert.equal(m.platsmening([]), '')
  for (const x of [t, b, m.REGELFORSLAG]) assert.doesNotMatch(x, /!/)
})

test('samma dag nästa år, också från skottdagen och till ett skottår', () => {
  assert.equal(m.plusAr('2028-01-01', 1), '2029-01-01'); assert.equal(m.plusAr('2027-12-31', 1), '2028-12-31')
  assert.equal(m.plusAr('2028-02-29', 1), '2029-02-28'); assert.equal(m.plusAr('2028-02-29', 4), '2032-02-29')
  assert.equal(m.plusAr('2027-02-28', 1), '2028-02-28'); assert.equal(m.plusAr('2027-06-30', 6), '2033-06-30')
})
