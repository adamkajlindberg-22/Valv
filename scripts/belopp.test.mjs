import { test } from 'node:test'
import assert from 'node:assert/strict'
import { krTal } from '../src/live/belopp.ts'

test('belopp tolkas som de skrivs', () => {
  const ratt = { '250.000': 250000, '1.250.000': 1250000, '12.450,50': 12450.5, '12 450,50': 12450.5, '12450.50': 12450.5, '5000,00': 5000, '5000': 5000,
    '1 234,5': 1234.5, '12,450.00': 12450, '250,000': 250000, '85 000 kr': 85000, '85 000 kronor': 85000, '500:-': 500, '1\u202f850\u00a0000': 1850000, '0': 0, '0,50': 0.5 }
  for (const [text, tal] of Object.entries(ratt)) assert.equal(krTal(text), tal, text)
  assert.equal(krTal('  '), null)
  for (const fel of ['abc', '12.4500', '1.25.000', '-500', '12,,5', '1.2.3', '12 kr 50 öre']) assert.ok(Number.isNaN(krTal(fel)), fel)
})
