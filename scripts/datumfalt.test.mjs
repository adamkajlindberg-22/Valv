import test from 'node:test'
import assert from 'node:assert/strict'
import { heltArtal } from '../src/datumfalt.ts'

test('årtal med två siffror blir det här århundradet', () => {
  assert.equal(heltArtal('0027-03-15'), '2027-03-15')
  assert.equal(heltArtal('0005-12-01'), '2005-12-01')
  assert.equal(heltArtal('2027-03-15'), '2027-03-15')
  assert.equal(heltArtal('1987-03-15'), '1987-03-15')
  assert.equal(heltArtal('0198-03-15'), '0198-03-15')
  assert.equal(heltArtal(''), '')
})
