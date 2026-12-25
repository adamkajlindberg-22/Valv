import test from 'node:test'
import assert from 'node:assert/strict'
import { dagensVinkel, initialer, platser, prickar, tioArsplan } from '../src/live/bilder.ts'

test('klockan: nyår står överst, halvåret nere, och skottår går jämnt upp', () => {
  assert.equal(dagensVinkel('2027-01-01'), 0)
  assert.ok(Math.abs(dagensVinkel('2027-07-02') - 180) < 1)
  assert.ok(dagensVinkel('2028-12-31') < 360 && dagensVinkel('2028-12-31') > 358)
})
test('klockan: uppgifter samma dag får varsin prick, och sena och avlägsna skiljs ut', () => {
  const p = prickar([{ id: 'a', datum: '2027-05-02' }, { id: 'b', datum: '2027-05-02' }, { id: 'c', datum: '2026-12-01' }, { id: 'd', datum: '2028-01-29' }], '2026-12-25')
  const av = Object.fromEntries(p.map((x) => [x.id, x]))
  assert.notEqual(av.a.rad, av.b.rad)
  assert.equal(av.c.sort, 'forsenad'); assert.equal(av.a.sort, 'snart'); assert.equal(av.d.sort, 'senare')
})
test('klockan: den 31 december och den 1 januari räknas som nära', () => {
  const p = prickar([{ id: 'a', datum: '2026-12-31' }, { id: 'b', datum: '2027-01-01' }], '2026-12-25')
  assert.notEqual(p[0].rad, p[1].rad)
})
test('bordet: stolarna står lika långt från varandra och aldrig på varandra', () => {
  for (const n of [3, 5, 7, 12]) {
    const p = platser(n, 41 * 1.6, 37), avst = p.map((a, i) => { const b = p[(i + 1) % n]; return Math.hypot(a.x - b.x, a.y - b.y) })
    assert.equal(p.length, n); assert.ok(Math.min(...avst) > 24, `${n}: ${Math.min(...avst)}`)
  }
})
test('initialer: för- och efternamn, och ett ensamt namn', () => {
  assert.equal(initialer('Per Åström'), 'PÅ'); assert.equal(initialer('Anna Maria Ek'), 'AE'); assert.equal(initialer('Leila'), 'LE'); assert.equal(initialer(' '), '')
})
test('tio år: alla år är med, summan per år stämmer och ett sent arbete får sitt år', () => {
  const r = tioArsplan([{ ar: 2029, kostnad: 1850000 }, { ar: 2029, kostnad: 140000 }, { ar: 2034, kostnad: null }, { ar: 2025, kostnad: 5 }, { ar: null, kostnad: 9 }, { ar: 2050, kostnad: 9 }], 2026)
  assert.equal(r[0].ar, 2025); assert.equal(r.at(-1).ar, 2036); assert.equal(r.length, 12)
  assert.deepEqual(r.find((x) => x.ar === 2029), { ar: 2029, antal: 2, kostnad: 1990000, utanKostnad: 0 })
  assert.equal(r.find((x) => x.ar === 2034).utanKostnad, 1)
})
