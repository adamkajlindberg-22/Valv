import { test } from 'node:test'
import assert from 'node:assert/strict'
import { andelAvAret, arNu, arsnamn, folj, forslag, fragaOmForra, gissaSlag, harSiffror, helaAret, hogreRanta, hundralapp, period, rackerMed, rakna, saknarHelaAret, summaPerSlag, tioArsUnderhall, tips } from '../src/live/budget.ts'

const rad = (slag, belopp, extra = {}) => ({ id: slag, slag, namn: null, belopp, anteckning: null, ...extra })
const lan = (belopp, ranta, bundenTill, amortering = null) => ({ id: String(belopp), namn: 'Lån', kreditgivare: null, belopp, ranta, bundenTill, amortering, anteckning: null })
const grund = (extra = {}) => ({ forra: null, lan: [], underhall: [], kostnader: [], firmor: [], idag: '2026-10-15', start: 1, ...extra })
const budget = (extra = {}) => ({ id: 'b', ar: 2026, rader: [rad('arsavgifter', 1000000), rad('el', 100000)], hojning: 0, franManad: 1, utfall: {}, utfallTill: null, antagen: '2025-12-01', antagenAv: null, andrad: '', andradAv: null, ...extra })

test('räkenskapsåret, också när det inte följer kalendern', () => {
  assert.deepEqual(period(2027, 1), { fran: '2027-01-01', till: '2027-12-31' })
  assert.deepEqual(period(2027, 7), { fran: '2027-07-01', till: '2028-06-30' })
  assert.deepEqual(period(2027, 3), { fran: '2027-03-01', till: '2028-02-29' })
  assert.equal(arsnamn(2027, 7), '2027/2028'); assert.equal(arsnamn(2027, 1), '2027')
  assert.equal(arNu('2027-05-01', 7), 2026); assert.equal(arNu('2027-07-01', 7), 2027); assert.equal(arNu('2027-01-01', 1), 2027)
  assert.equal(andelAvAret('2027-12-31', period(2027, 1)), 1)
  assert.equal(andelAvAret('2026-12-31', period(2027, 1)), 0)
  assert.ok(Math.abs(andelAvAret('2027-06-30', period(2027, 1)) - 181 / 365) < 1e-9)
})

test('höjningen räknas från den månad den gäller, och behovet likaså', () => {
  const r = [rad('arsavgifter', 1200000), rad('hyror', 100000), rad('el', 400000), rad('underhall', 960000)]
  const utan = rakna(r, 0, 1)
  assert.equal(utan.over, -60000); assert.equal(utan.behov, 5)
  assert.equal(rakna(r, 5, 1).over, 0)
  const april = rakna(r, 5, 4)
  assert.equal(april.hojningKr, 45000); assert.ok(Math.abs(april.behov - 60000 / 900000 * 100) < 1e-9)
  assert.equal(rackerMed(april.behov), 7); assert.equal(rackerMed(5), 5); assert.equal(rackerMed(-1.2), -1)
  assert.equal(utan.drift, 400000); assert.equal(utan.kvarTillHuset, 900000)
  assert.equal(rakna([rad('el', 1)], 0, 1).behov, null)
})

test('hundralappen blir alltid hundra kronor', () => {
  for (const l of [[1, 1, 1], [333, 333, 334, 7, 7], [5], [100000, 1], [17, 23, 31, 41, 53, 61, 71]]) {
    const d = hundralapp(l.map((b, i) => rad('el', b, { id: 'r' + i })))
    assert.equal(d.reduce((s, x) => s + x.kronor, 0), 100)
    assert.ok(d.every((x, i) => i === 0 || d[i - 1].belopp >= x.belopp))
  }
  const d = hundralapp([rad('varme', 900), rad('el', 60), rad('hiss', 20), rad('sopor', 20), rad('arsavgifter', 5000)], 5)
  assert.deepEqual(d.map((x) => [x.namn, x.kronor]), [['Värme', 90], ['El', 6], ['Annat', 4]])
  assert.deepEqual(hundralapp([rad('arsavgifter', 5)]), [])
})

test('en högre ränta slår bara mot lån som är rörliga eller binds om under året', () => {
  const p = period(2027, 1)
  const r = hogreRanta([lan(1000000, 3, null), lan(2000000, 3, '2029-01-01'), lan(3650000, 3, '2027-06-30'), lan(500000, 3, '2026-11-01')], 1, p)
  assert.equal(r.berorda.length, 3)
  assert.equal(r.kostnad, 10000 + Math.round(36500 * 184 / 365) + 5000)
  assert.equal(r.skuld, 5150000)
  assert.equal(hogreRanta([], 2, p).kostnad, 0)
})

test('underhållet är snittet på tio år och räknar med det som är försenat', () => {
  const u = (ar, kostnad, klar = false) => ({ id: String(ar) + kostnad, del: 'Tak', atgard: 'x', ar, kostnad, klar, klarAr: null })
  const t = tioArsUnderhall([u(2025, 100000), u(2027, 200000), u(2036, 700000), u(2037, 9e6), u(2030, null), u(2028, 5e6, true), u(null, 1e6)], 2027)
  assert.deepEqual(t, { summa: 1000000, perAr: 100000, antal: 4, utanKostnad: 1, iAr: 300000 })
})

test('leverantörens namn ger rätt rad, och hellre ingen än fel', () => {
  const par = { 'Norrström Energi': 'varme', 'Lyftkraft Hiss AB': 'hiss', 'Lindgrens Fastighetsservice': 'skotsel', 'Lumen Elinstallation AB': 'reparationer', 'Björkens Trädgård och Snöröjning': 'tradgard',
    'Exempelförvaltning AB': 'forvaltning', 'Exempelregistret AB': null, 'Stadens vatten och avlopp': 'vatten', 'Hansson & Co': null, 'Fastighetsförsäkringar': 'forsakring', 'Elnät Syd': 'el' }
  for (const [namn, slag] of Object.entries(par)) assert.equal(gissaSlag(namn), slag, namn)
})

test('fakturorna läggs ihop på leverantörens rad, och styrelsens val går före gissningen', () => {
  const firmor = [{ id: 'a', namn: 'Norrström Energi', kostnadsslag: null }, { id: 'b', namn: 'Hansson', kostnadsslag: 'el' }, { id: 'c', namn: 'Hansson', kostnadsslag: null }]
  const k = [['a', 100.5, '2026-01-01'], ['a', 200, '2026-05-01'], ['b', 50, '2026-05-01'], ['c', 7, '2026-05-01'], ['a', 999, '2025-12-31']].map(([leverantorId, belopp, datum]) => ({ leverantorId, belopp, datum }))
  const s = summaPerSlag(k, firmor, '2026-01-01', '2026-12-31')
  assert.deepEqual(s.per.get('varme'), { belopp: 301, antal: 2 }); assert.deepEqual(s.per.get('el'), { belopp: 50, antal: 1 }); assert.equal(s.osorterat, 7)
})

test('förslaget bygger på förra budgeten, lånen och planen', () => {
  const g = grund({ lan: [lan(1000000, 3, null, 20000)], underhall: [{ id: 'u', del: 'Tak', atgard: 'x', ar: 2030, kostnad: 1500000, klar: false, klarAr: null }],
    forra: budget({ hojning: 2, franManad: 7, utfall: { el: 60000 }, utfallTill: '2026-06-30', rader: [rad('arsavgifter', 1000000), rad('el', 100000), rad('ovrigt', 5000), rad('ovrigt', 9000, { id: 'eget1', namn: 'Gemensam gård' })] }) })
  const f = Object.fromEntries(forslag(2027, g).map((r) => [r.id, r.belopp]))
  assert.equal(f.arsavgifter, 1020000)           // hela årets avgift efter förra höjningen
  assert.equal(f.el, 121000)                     // takten: 60 000 på 181 av 365 dagar
  assert.equal(f.rantor, 30000); assert.equal(f.amortering, 20000); assert.equal(f.underhall, 150000); assert.equal(f.eget1, 9000); assert.equal(f.varme, 0)
  assert.match(tips('el', 2027, g)[0].text, /I samma takt som hittills/)
})

test('en förening som nyss har börjat får inte en budget ur några få fakturor', () => {
  const firmor = [{ id: 'a', namn: 'Norrström Energi', kostnadsslag: null }]
  const nya = grund({ firmor, kostnader: [{ leverantorId: 'a', belopp: 12345, datum: '2026-09-01' }] })
  assert.equal(helaAret(nya), false)
  assert.equal(forslag(2027, nya).find((r) => r.slag === 'varme').belopp, 0)
  assert.equal(tips('varme', 2027, nya)[0].belopp, 12000)   // men siffran visas som hjälp
  const gamla = grund({ firmor, kostnader: [{ leverantorId: 'a', belopp: 12345, datum: '2025-11-01' }, { leverantorId: 'a', belopp: 20000, datum: '2026-06-01' }] })
  assert.equal(forslag(2027, gamla).find((r) => r.slag === 'varme').belopp, 32000)
})

test('uppföljningen jämför med en jämn takt', () => {
  const b = budget({ utfall: { arsavgifter: 500000, el: 80000 }, utfallTill: '2026-07-01' })
  const f = folj(b, 1)
  const el = f.rader.find((r) => r.rad.id === 'el')
  assert.equal(el.vantat, Math.round(100000 * 182 / 365)); assert.equal(el.lage, 'mer')
  assert.equal(f.rader.find((r) => r.rad.id === 'arsavgifter').lage, 'takt')
  assert.equal(f.inn, 500000); assert.equal(f.ut, 80000)
  assert.equal(folj(budget(), 1), null)
  // Försäkringen betalas på en gång. Den är inte för dyr i mars, men den är det om den kostar mer än hela årets budget.
  const f2 = (utfall, till) => folj(budget({ rader: [rad('arsavgifter', 1000000), rad('forsakring', 100000)], utfall: { forsakring: utfall }, utfallTill: till }), 1).rader[0].lage
  assert.equal(f2(100000, '2026-03-31'), 'takt'); assert.equal(f2(0, '2026-09-30'), 'takt'); assert.equal(f2(140000, '2026-03-31'), 'mer'); assert.equal(f2(50000, '2026-12-31'), 'mindre')
})

test('avgifterna för p-platser och garage blir en hjälp, inte ett tal från fakturorna', () => {
  const platser = { platser: [{ id: 'a', slag: 'pplats', avgift: 450, avgiftPer: 'manad' }, { id: 'b', slag: 'garage', avgift: 650, avgiftPer: 'manad' }], innehav: [{ id: 'i', platsId: 'a', lagenhet: '1101', namn: 'Nils Ek', fran: '2020-01-01', till: null }] }
  const t = tips('parkering', 2027, grund({ platser }))
  assert.equal(t.at(-1).belopp, 5400); assert.match(t.at(-1).text, /Platser och kö/)
  assert.equal(tips('parkering', 2027, grund({})).some((x) => /Platser och kö/.test(x.text)), false)
})

test('efter årsskiftet frågar sidan hur året gick, och inte efter siffror som inte finns än', () => {
  const b = budget({ utfall: { el: 5 }, utfallTill: '2026-10-31' }), ny = budget({ ar: 2027, antagen: '2026-11-20' })
  assert.equal(saknarHelaAret(b, '2026-12-31', 1), false); assert.equal(saknarHelaAret(b, '2027-01-01', 1), true)
  assert.equal(saknarHelaAret({ ...b, utfallTill: '2026-12-31' }, '2027-02-01', 1), false)
  assert.equal(saknarHelaAret({ ...b, antagen: null }, '2027-02-01', 1), false)
  assert.equal(fragaOmForra(b, 2027, '2027-01-01', 1), true); assert.equal(fragaOmForra(b, 2027, '2027-06-30', 1), true)
  assert.equal(fragaOmForra(b, 2027, '2027-08-01', 1), false, 'årsredovisningen är klar'); assert.equal(fragaOmForra(null, 2027, '2027-01-01', 1), false)
  assert.equal(fragaOmForra(b, 2027, '2026-12-20', 1), false, 'nästa års budget före årsskiftet')
  assert.equal(harSiffror(ny, '2027-01-31', 1), false); assert.equal(harSiffror(ny, '2027-02-01', 1), true)
  // Ett brutet år: juli till juni.
  assert.equal(saknarHelaAret(b, '2027-06-30', 7), false); assert.equal(saknarHelaAret(b, '2027-07-01', 7), true)
  assert.equal(fragaOmForra(b, 2027, '2027-09-10', 7), true); assert.equal(harSiffror(ny, '2027-07-31', 7), false)
})
