import test from 'node:test'
import assert from 'node:assert/strict'
import { svarslage, beslutsforText } from '../src/live/infor.ts'

const s = (personId, roll) => ({ personId, namn: personId.toUpperCase(), roll })
const styrelsen = [s('a', 'ordforande'), s('b', 'sekreterare'), s('c', 'kassor'), s('d', 'ledamot'), s('e', 'ledamot'), s('f', 'suppleant'), s('g', 'suppleant'), s('r', 'revisor')]
const ja = (personId) => ({ personId, svar: 'kommer', kommentar: null })
const nej = (personId, kommentar = null) => ({ personId, svar: 'kommer_inte', kommentar })

test('utan svar är mötet inte beslutsfört, och bara ordinarie står som inte svarat', () => {
  const l = svarslage(styrelsen, [])
  assert.equal(l.ordinarie, 5); assert.equal(l.behovs, 3); assert.equal(l.tjanstgor, 0)
  assert.equal(l.beslutsfort, false); assert.equal(l.allaSvarat, false)
  assert.deepEqual(l.inteSvarat.map((x) => x.personId), ['a', 'b', 'c', 'd', 'e'])
  assert.match(beslutsforText(l), /^Ingen har sagt att de kommer än\. .*minst tre, om inte stadgarna kräver fler\.$/)
})

test('fler än hälften av de ordinarie räcker', () => {
  const l = svarslage(styrelsen, [ja('a'), ja('b'), ja('c')])
  assert.equal(l.tjanstgor, 3); assert.equal(l.beslutsfort, true)
  assert.match(beslutsforText(l), /^Tre har sagt att de kommer/)
})

test('en suppleant går in för en ledamot som är borta', () => {
  const l = svarslage(styrelsen, [ja('a'), ja('b'), nej('c', 'Bortrest'), ja('f')])
  assert.equal(l.tjanstgor, 3); assert.equal(l.beslutsfort, true)
  assert.equal(l.kommerInte[0].kommentar, 'Bortrest')
})

test('suppleanter räknas aldrig som fler än de ordinarie som saknas', () => {
  const liten = [s('a', 'ordforande'), s('b', 'ledamot'), s('c', 'ledamot'), s('f', 'suppleant'), s('g', 'suppleant')]
  const l = svarslage(liten, [ja('a'), ja('b'), ja('c'), ja('f'), ja('g')])
  assert.equal(l.ordinarie, 3); assert.equal(l.tjanstgor, 3)
})

test('alla har svarat och för få kommer', () => {
  const l = svarslage(styrelsen, [ja('a'), ja('b'), nej('c'), nej('d'), nej('e')])
  assert.equal(l.allaSvarat, true); assert.equal(l.beslutsfort, false)
  assert.match(beslutsforText(l), /^Alla har svarat, och bara två kommer\. Mötet blir inte beslutsfört\./)
})

test('jämnt antal kräver fler än hälften, och en person med två uppdrag räknas en gång', () => {
  const fyra = [s('a', 'ordforande'), s('b', 'ledamot'), s('c', 'ledamot'), s('d', 'ledamot'), s('a', 'suppleant')]
  const l = svarslage(fyra, [ja('a'), ja('b')])
  assert.equal(l.ordinarie, 4); assert.equal(l.behovs, 3); assert.equal(l.tjanstgor, 2); assert.equal(l.beslutsfort, false)
})

test('revisorn och svar från någon utanför styrelsen räknas inte', () => {
  const l = svarslage(styrelsen, [ja('r'), ja('x'), ja('a')])
  assert.equal(l.kommer.length, 1); assert.equal(l.tjanstgor, 1)
})
