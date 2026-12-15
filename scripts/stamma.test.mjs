// Fristerna kring stämman. Körs med: npm run test:stamma
import test from 'node:test'
import assert from 'node:assert/strict'
import { stammansFrister, DAGORDNING } from '../src/live/stamma.ts'

test('fristerna räknas från stämmans dag', () => {
  const f = Object.fromEntries(stammansFrister('2027-05-27', 2, '2027-02-28').map((x) => [x.id, x.datum]))
  assert.equal(f['till-revisorn'], '2027-04-15')
  assert.equal(f['kallelse-tidigast'], '2027-04-15')
  assert.equal(f['revisionsberattelse'], '2027-05-06')
  assert.equal(f['kallelse'], '2027-05-13')
  assert.equal(f['handlingar'], '2027-05-13')
  assert.equal(f['stamma'], '2027-05-27')
  assert.equal(f['protokoll'], '2027-06-17')
  assert.equal(f['ar-bolagsverket'], '2027-06-27')
  assert.equal(f['motioner'], '2027-02-28')
})

test('kallelsetiden enligt stadgarna styr när kallelsen ska ut', () => {
  const k = stammansFrister('2027-05-27', 4, null).find((x) => x.id === 'kallelse')
  assert.equal(k.datum, '2027-04-29')
  assert.match(k.grund, /fyra veckor/)
  assert.equal(stammansFrister('2027-05-27', 4, null).some((x) => x.id === 'motioner'), false)
})

test('en månad efter den 31 januari är den sista februari, och listan står i ordning', () => {
  const l = stammansFrister('2027-01-31', 2, null)
  assert.equal(l.find((x) => x.id === 'ar-bolagsverket').datum, '2027-02-28')
  assert.deepEqual(l.map((x) => x.datum), [...l.map((x) => x.datum)].sort())
  assert.equal(DAGORDNING.length, 18)
})
