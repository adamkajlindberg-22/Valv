import { test } from 'node:test'
import assert from 'node:assert/strict'
import { forsta, listpapper, listtext, summa, valj } from '../src/live/forvaltarlista.ts'

const f = (id, extra = {}) => ({ id, leverantor: 'Lumen AB', fakturanummer: '10' + id, belopp: 100, bankgiro: '5000-1000', ocr: null, forfaller: '2027-01-20', attesterare: ['p1'], attesterad: '2027-01-10T09:00:00Z', ...extra })
const namn = { p1: 'Anna Ek', p2: 'Birgitta Holm' }, idag = '2027-01-10'
const rent = (t) => t.replace(/\u00a0/g, ' ')

test('de senaste sju dagarna räknas i Sverige, med i dag', () => {
  // 23.30 UTC den 3 januari är den 4 januari i Sverige, som är den sjunde dagen.
  const l = [f('a'), f('b', { attesterad: '2027-01-03T23:30:00Z' }), f('c', { attesterad: '2027-01-03T20:00:00Z' }), f('d', { attesterad: null })]
  assert.deepEqual(valj(l, 'vecka', idag).map((x) => x.id), ['a', 'b'])
  assert.deepEqual(valj(l, 'manad', idag).map((x) => x.id), ['a', 'b', 'c'])
  assert.equal(valj(l, 'alla', idag).length, 4)
})

test('det kortaste urvalet som har något väljs först', () => {
  assert.equal(forsta([f('a')], idag), 'vecka')
  assert.equal(forsta([f('a', { attesterad: '2026-12-20T09:00:00Z' })], idag), 'manad')
  assert.equal(forsta([f('a', { attesterad: '2026-10-20T09:00:00Z' })], idag), 'alla')
  assert.equal(forsta([], idag), 'alla')
})

test('den som förfaller först står först, och listan som skickades in ändras inte', () => {
  const l = [f('a', { forfaller: '2027-02-01' }), f('b', { forfaller: '2027-01-15' })]
  assert.deepEqual(valj(l, 'alla', idag).map((x) => x.id), ['b', 'a'])
  assert.deepEqual(l.map((x) => x.id), ['a', 'b'])
})

test('summan stämmer på öret', () => {
  assert.equal(summa([f('a', { belopp: 0.1 }), f('b', { belopp: 0.2 }), f('c', { belopp: 1000.05 })]), 1000.35)
})

test('texten säger vad, hur mycket, vart och av vem', () => {
  const t = rent(listtext([f('a', { belopp: 1250.5, ocr: '123456', attesterare: ['p1', 'p2'] }), f('b', { attesterare: ['borta'] })], namn, 'Brf Linden', idag))
  assert.match(t, /^Attesterade fakturor, Brf Linden, 10 januari 2027\n/)
  assert.match(t, /Lumen AB, faktura 10a\n1 250,50 kr, förfaller 20 januari 2027\nBankgiro 5000-1000, OCR eller meddelande 123456\nAttesterad av Anna Ek och Birgitta Holm 10 januari 2027/)
  assert.match(t, /Attesterad av en tidigare ledamot/)
  assert.match(t, /2 fakturor, 1 350,50 kr tillsammans\./)
})

test('pappret har föreningens namn, summan och inga råa tecken från leverantören', () => {
  const h = rent(listpapper([f('a', { leverantor: '<b>Rör & Son</b>' })], namn, 'Brf Linden', idag))
  assert.match(h, /&lt;b&gt;Rör &amp; Son&lt;\/b&gt;/)
  assert.ok(!h.includes('<b>Rör'))
  assert.match(h, /<b>Brf Linden<\/b><span>10 januari 2027<\/span>/)
  assert.match(h, /Summa för en faktura<\/td><td class="nr">100,00</)
  assert.match(h, /2027-01-20/)
})
