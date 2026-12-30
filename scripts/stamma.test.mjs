// Fristerna kring stämman. Körs med: npm run test:stamma
import test from 'node:test'
import assert from 'node:assert/strict'
import { stammansFrister, vanligaVeckor, dagordningFor, harEgenPunkt, kallelseText, DAGORDNING } from '../src/live/stamma.ts'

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

test('en bostadsrättsförening kallar senast fyra veckor före, om stadgarna inte säger något annat', () => {
  const k = (veckor, slag) => stammansFrister('2027-05-27', veckor, null, slag).find((x) => x.id === 'kallelse').grund
  assert.equal(vanligaVeckor({}), 4)
  assert.equal(k(4, {}), 'Senast fyra veckor före, om stadgarna inte säger något annat')
  assert.equal(k(2, {}), 'Senast två veckor före, enligt stadgarna')
})

test('en extra stämma har två veckor, men fyra när stadgarna ändras eller föreningen upphör', () => {
  assert.equal(vanligaVeckor({ extra: true, dagordning: ['Beslut om stambyte'] }), 2)
  assert.equal(vanligaVeckor({ extra: true, dagordning: ['Beslut om ändring av stadgarna'] }), 4)
  assert.equal(vanligaVeckor({ extra: true, dagordning: ['Antagande av nya stadgar'] }), 4)
  assert.equal(vanligaVeckor({ extra: true, dagordning: ['Beslut om fusion med Brf Granen'] }), 4)
  assert.equal(vanligaVeckor({ extra: true, dagordning: ['Fråga om stämman blivit utlyst enligt stadgarna'] }), 2)
  const l = stammansFrister('2027-05-27', 2, null, { extra: true }).map((x) => x.id)
  for (const id of ['till-revisorn', 'revisionsberattelse', 'ar-bolagsverket', 'styrelse-anmalan']) assert.equal(l.includes(id), false, id)
  for (const id of ['kallelse', 'handlingar', 'stamma', 'protokoll']) assert.equal(l.includes(id), true, id)
  assert.equal(stammansFrister('2027-05-27', 4, null, { extra: true, dagordning: ['Ändring av stadgarna'] }).some((x) => x.id === 'stadgar'), true)
})

test('en samfällighet skickar inget till Bolagsverket och har protokollet klart på två veckor', () => {
  const l = stammansFrister('2027-05-27', 2, null, { samfallighet: true })
  assert.equal(l.some((x) => /Bolagsverket|Årsredovisning/.test(x.text)), false)
  assert.equal(l.find((x) => x.id === 'protokoll').datum, '2027-06-10')
  assert.match(l.find((x) => x.id === 'styrelse-anmalan').text, /Lantmäteriet/)
  assert.equal(dagordningFor({ samfallighet: true }).some((p) => /utgifts- och inkomststat/.test(p)), true)
})

test('extra stämmans dagordning behöver en egen punkt, och kallelsen bär motionerna under sin punkt', () => {
  const d = dagordningFor({ extra: true })
  assert.equal(harEgenPunkt(d), false)
  assert.equal(harEgenPunkt([...d, 'Beslut om stambyte']), true)
  const t = kallelseText({ forening: 'Brf Linden', nar: 'torsdag 27 maj 2027 klockan 18.30', plats: 'Lokalen', dagordning: ['Öppnande', 'Motioner från medlemmarna', 'Avslutande'],
    motioner: [{ rubrik: 'Fler cykelställ', inlamnadAv: 'Kim' }], handlingar: 'Årsredovisningen finns hos styrelsen.' })
  assert.match(t, /2\. Motioner från medlemmarna\n {3}Motion: Fler cykelställ, från Kim\n3\. Avslutande/)
  assert.match(t, /^Kallelse till ordinarie föreningsstämma/)
})
