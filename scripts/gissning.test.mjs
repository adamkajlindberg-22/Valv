import test from 'node:test'
import assert from 'node:assert/strict'
import { gissaDokument } from '../src/live/gissning.ts'

const g = (n) => gissaDokument(n, '2026-12-24')

test('datum i olika former', () => {
  assert.deepEqual(g('Protokoll styrelsemöte 2024-03-15.pdf'), { typ: 'protokoll', titel: 'Protokoll styrelsemöte 15 mars 2024', datum: '2024-03-15' })
  assert.equal(g('20240315_protokoll.pdf').titel, 'Protokoll 15 mars 2024')
  assert.equal(g('protokoll 240315.pdf').datum, '2024-03-15')
  assert.equal(g('Protokoll 12 november 2023.pdf').datum, '2023-11-12')
  assert.equal(g('Protokoll 12 november 2023.pdf').titel, 'Protokoll 12 november 2023')
})
test('det som inte är ett datum lämnas kvar', () => {
  assert.deepEqual(g('Stadgar 2019.pdf'), { typ: 'stadgar', titel: 'Stadgar 2019', datum: '' })
  assert.equal(g('Faktura 20241399.pdf').datum, '')
  assert.equal(g('Avtal 2031-01-01.pdf').datum, '')
  assert.equal(g('Ritning 123456789.pdf').datum, '')
})
test('sorten gissas av namnet', () => {
  for (const [n, t] of [['Årsredovisning 2025.pdf', 'arsredovisning'], ['arsredovisning_2024.pdf', 'arsredovisning'], ['Försäkringsavtal.pdf', 'forsakring'], ['Hissavtal Lyftkraft.pdf', 'avtal'],
    ['Energideklaration.pdf', 'energideklaration'], ['OVK trapphus A.pdf', 'ritning'], ['Ansökan andrahand 1203.pdf', 'ansokan'], ['Kallelse till stämman.pdf', 'ovrigt'], ['Protokoll årsstämma med årsredovisning.pdf', 'protokoll'], ['Trivselregler.pdf', 'ovrigt']])
    assert.equal(g(n).typ, t, n)
})
test('å, ä och ö från en Mac', () => {
  const r = g('Försäkring och årsredovisning.pdf'.normalize('NFD'))
  assert.equal(r.titel, 'Försäkring och årsredovisning'.normalize('NFC'))
})
test('kamerans egna namn blir tomma', () => {
  for (const n of ['IMG_2034.jpg', 'scan0001.pdf', 'Skannad 12.pdf', '20240315.pdf', 'DSC_0012 (2).jpg']) assert.equal(g(n).titel, '', n)
})
