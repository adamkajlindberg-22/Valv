import test from 'node:test'
import assert from 'node:assert/strict'
import { kommande, grupper, kalenderfil } from '../src/live/kommande.ts'
import { omsattning, procent, summera, tal } from '../src/live/lan.ts'

const IDAG = '2026-12-22'
const tomt = { f: [], b: [], av: [], ar: [], mo: [], st: [], bes: [], fs: [], lan: [], of: [] }
const faktura = (d) => ({ id: 'f1', leverantor: 'Exempel AB', belopp: 1250.5, forfaller: '2026-12-30', status: 'att_attestera', betald: null, ...d })

test('betalda och avvisade fakturor och passerade uppsägningar är inte med', () => {
  const l = kommande({ ...tomt, f: [faktura(), faktura({ id: 'f2', betald: '2026-12-01' }), faktura({ id: 'f3', status: 'avvisad' })],
    av: [{ id: 'a1', motpart: 'Hiss AB', forlangs: true, sagUppSenast: '2026-12-01' }, { id: 'a2', motpart: 'Städ AB', forlangs: true, sagUppSenast: '2026-12-22' }] }, IDAG)
  assert.deepEqual(l.map((x) => x.id), ['a2', 'f1'])
  assert.match(l[1].titel, /Exempel AB, 1\s250,50\skr/)
})
test('stämman står en gång, med klockslaget, även när den finns i Årets uppgifter', () => {
  const st = { id: 's1', datum: '2027-05-20', tid: '18:30', plats: 'Lokalen', kallelseSkickad: null }
  const ar = [{ id: 'u1', text: 'Föreningsstämma', datum: '2027-05-20', ansvarigId: null }, { id: 'u2', text: 'Budget', datum: '2027-05-20', ansvarigId: 'p1' }]
  const l = kommande({ ...tomt, st: [st, { ...st, id: 's2', extra: true, datum: '2027-03-01' }], ar }, IDAG)
  assert.deepEqual(l.map((x) => x.id), ['s2', 'u2', 's1'])
  assert.match(l[0].titel, /Extra föreningsstämma/)
  assert.equal(l[2].tid, '18:30')
})
test('grupperna är passerat, närmaste veckan och sedan månad för månad', () => {
  const b = (id, d) => ({ id, text: id, uppfoljning: d, ansvarigId: null })
  const g = grupper(kommande({ ...tomt, b: [b('a', '2026-12-01'), b('b', '2026-12-22'), b('c', '2026-12-29'), b('d', '2026-12-30'), b('e', '2027-01-04'), b('f', '2027-01-20')] }, IDAG), IDAG)
  assert.deepEqual(g.map((x) => [x.namn, x.rader.length]), [['Dagen har passerat', 1], ['De närmaste sju dagarna', 2], ['Senare i december', 1], ['Januari 2027', 2]])
  assert.equal(g[0].sen, true)
})
test('kalenderfilen har svensk tid, hela dagar och rader på högst 75 byte', () => {
  const l = kommande({ ...tomt, mo: [{ id: 'm1', planerat: true, datum: '2027-01-11', tid: '18:30', plats: 'Lokalen, plan 1; vänster', kallelseSkickad: null }, { id: 'm2', planerat: true, datum: '2027-07-01', tid: '18:30', plats: '', kallelseSkickad: null }],
    b: [{ id: 'b1', text: 'Åäö '.repeat(40).trim(), uppfoljning: '2026-12-31', ansvarigId: null }] }, IDAG)
  const f = kalenderfil(l, 'Brf Exempel', new Date('2026-12-22T10:00:00Z'))
  assert.ok(f.startsWith('BEGIN:VCALENDAR\r\n') && f.endsWith('END:VCALENDAR\r\n'))
  assert.ok(f.includes('DTSTART:20270111T173000Z'), 'vintertid')
  assert.ok(f.includes('DTSTART:20270701T163000Z'), 'sommartid')
  assert.ok(f.includes('DTSTART;VALUE=DATE:20261231\r\nDTEND;VALUE=DATE:20270101'))
  assert.ok(f.includes('LOCATION:Lokalen\\, plan 1\\; vänster'))
  for (const rad of f.split('\r\n')) assert.ok(Buffer.byteLength(rad) <= 75, rad)
  assert.ok(f.replace(/\r\n /g, '').includes('Åäö '.repeat(40).trim()))
})

const lan = [
  { id: '1', namn: 'A', belopp: 6000000, ranta: 3, bundenTill: '2027-06-01', amortering: 60000 },
  { id: '2', namn: 'B', belopp: 2000000, ranta: 4, bundenTill: null, amortering: null },
  { id: '3', namn: 'C', belopp: 2000000, ranta: null, bundenTill: '2027-09-01', amortering: null },
]
test('lånen: snitträntan vägs efter beloppet och lån utan ränta räknas inte in', () => {
  const s = summera(lan, 5000)
  assert.equal(s.skuld, 10000000); assert.equal(s.rantaPerAr, 260000); assert.equal(s.snittranta, 3.25)
  assert.equal(s.procentenhet, 100000); assert.equal(s.perKvm, 2000); assert.equal(s.utanRanta, 1); assert.equal(s.rorligt, 2000000)
  assert.equal(summera([], null).snittranta, null); assert.equal(summera(lan, null).perKvm, null)
  assert.deepEqual(omsattning(lan).map((o) => [o.namn, o.andel]), [['Rörlig ränta', 0.2], ['2027', 0.8]])
})
test('belopp och ränta läses som man skriver dem', () => {
  assert.equal(tal('6 200 000 kr'), 6200000); assert.equal(tal('2,85 %'), 2.85); assert.equal(tal(''), null)
  assert.ok(Number.isNaN(tal('1.200.000'))); assert.ok(Number.isNaN(tal('-5'))); assert.ok(Number.isNaN(tal('mycket')))
  assert.equal(procent(3), '3,00 procent')
})
test('en attesterad faktura är försenad bara när styrelsen betalar själv', () => {
  const f = [faktura({ id: 'sen', status: 'attesterad', forfaller: '2026-11-30' }), faktura({ id: 'snart', status: 'attesterad' }), faktura({ id: 'glomd', forfaller: '2026-11-30' })]
  assert.deepEqual(kommande({ ...tomt, f, sjalv: true }, IDAG).map((x) => x.id).sort(), ['glomd', 'sen', 'snart'])
  const forvaltaren = kommande({ ...tomt, f, sjalv: false }, IDAG)
  assert.deepEqual(forvaltaren.map((x) => x.id), ['glomd', 'snart'])
  assert.equal(forvaltaren[1].text, 'Fakturan är attesterad. Förvaltaren betalar den.')
  // Har ingen svarat på vem som betalar säger Styrsam inte att något är sent.
  assert.deepEqual(kommande({ ...tomt, f, sjalv: null }, IDAG).map((x) => x.id), ['glomd', 'snart'])
})
test('platser: sista dagen att svara och dagen platsen lämnas, utan namn', () => {
  const pl = { platser: [{ id: 'g5', slag: 'garage', beteckning: 'G5' }, { id: 'p7', slag: 'pplats', beteckning: '7' }], regler: {},
    innehav: [{ id: 'i1', platsId: 'p7', namn: 'Nils Ek', lagenhet: '1101', till: '2027-01-31' }, { id: 'i2', platsId: 'g5', namn: 'Sara Winter', lagenhet: '1401', till: null }, { id: 'i3', platsId: 'p7', namn: 'Lena Forsberg', lagenhet: '1301', till: '2026-01-31' }],
    ko: [{ id: 'k1', slag: 'garage', status: 'erbjuden', platsId: 'g5', svaraSenast: '2026-12-29', namn: 'Mats Hedin' }, { id: 'k2', slag: 'garage', status: 'star', platsId: null, svaraSenast: [], namn: 'Olle Grip' }] }
  const l = kommande({ ...tomt, pl }, IDAG)
  assert.deepEqual(l.map((x) => [x.id, x.datum, x.titel, x.sida]), [['k1', '2026-12-29', 'Garageplats G5', 'platser'], ['i1', '2027-01-31', 'P-plats 7', 'platser']])
  assert.ok(!/Nils|Mats/.test(JSON.stringify(l)))
  assert.deepEqual(kommande({ ...tomt, pl: null }, IDAG), [])
})
