// Varningstecknen på en faktura och brevet som bestrider den. Körs med: npm run test:bedrageri
import test from 'node:test'
import assert from 'node:assert/strict'
import { bestridandeBrev, varningstecken } from '../src/live/bedrageri.ts'
import { rutinText, rutinVersion } from '../src/live/rutin.ts'
import { medMall, SVARSMALLAR } from '../src/live/svarsmallar.ts'

const f = (id, o = {}) => ({ id, leverantorId: 'l1', leverantor: 'Takfirman Norr AB', fakturanummer: id, belopp: 15000, forfaller: '2026-12-30', inkom: '2026-12-01', status: 'att_attestera', grund: 'bestallning', ...o })
const ids = (t) => t.map((x) => x.id)

test('kort betaltid varnar inte för en väntad avtalsfaktura, men när den är spärrad', () => {
  const kort = { forfaller: '2026-12-05', belopp: 4000, grund: 'avtal' }
  assert.deepEqual(ids(varningstecken(f('A', kort), [], 25000)), [])
  assert.deepEqual(ids(varningstecken(f('A', { ...kort, status: 'sparrad' }), [], 25000)), ['bradskande'])
  assert.deepEqual(ids(varningstecken(f('A', { ...kort, grund: 'bestallning' }), [], 25000)), ['bradskande'])
})

test('två fakturor strax under gränsen från samma leverantör inom 30 dagar varnar som uppdelade', () => {
  const a = f('A'), b = f('B', { inkom: '2026-12-20', belopp: 14000 })
  assert.deepEqual(ids(varningstecken(a, [a, b], 25000)), ['uppdelad'])
  // 40 dagar isär, enligt avtal, eller små belopp räknas inte ihop.
  assert.deepEqual(ids(varningstecken(a, [a, f('C', { inkom: '2027-01-15', belopp: 14000 })], 25000)), [])
  assert.deepEqual(ids(varningstecken(a, [a, f('D', { grund: 'avtal', belopp: 14000 })], 25000)), [])
  assert.deepEqual(ids(varningstecken(f('E', { belopp: 9000 }), [f('E', { belopp: 9000 }), f('F', { belopp: 9000, inkom: '2026-12-05' })], 25000)), ['dubblett'])
})

test('samma belopp, registernamn och kort betaltid varnar', () => {
  const a = f('A', { leverantor: 'Exempelregistret AB', belopp: 4900, forfaller: '2026-12-06' })
  const t = varningstecken(a, [a, f('B', { belopp: 4900, inkom: '2026-10-01', status: 'attesterad' })], 25000)
  assert.deepEqual(ids(t), ['dubblett', 'register', 'bradskande'])
  assert.match(t[2].text, /5 dagar/)
  // En avvisad faktura är ingen dubblett.
  assert.deepEqual(ids(varningstecken(f('A', { belopp: 4900 }), [f('B', { belopp: 4900, status: 'avvisad' })], 25000)), [])
})

test('bestridandet skyddar texten och nämner fakturan', () => {
  const html = bestridandeBrev({ forening: 'Brf <Linden>', leverantor: 'Bluff & Co', fakturanummer: 'FR-1', belopp: 4900, bankgiro: '777-8888', datum: '15 december 2026' })
  assert.match(html, /Brf &lt;Linden&gt; bestrider fakturan i sin helhet/)
  assert.match(html, /Bluff &amp; Co/)
  assert.match(html, /bankgiro 777-8888/)
})

test('rutinen följer attestreglerna och får en ny version när de ändras', () => {
  assert.equal(rutinVersion({ grans: 25000, suppleanter: false }), 'g25000-s0-v1')
  assert.notEqual(rutinVersion({ grans: 25000, suppleanter: true }), rutinVersion({ grans: 25000, suppleanter: false }))
  const t = rutinText({ grans: 40000, suppleanter: true }).flatMap((a) => a.punkter).join(' ').replace(/\s/g, ' ')
  assert.ok(t.includes('40 000 kr') && t.includes('Suppleanter får attestera'))
  assert.ok(!/bank(en)? (flyttar|betalar)/.test(t))
})

test('ett färdigt svar hamnar mellan hälsningen och underskriften', () => {
  const tom = 'Hej Karin,\n\n\n\nHälsningar\nStyrelsen'
  const mall = SVARSMALLAR.find((m) => m.id === 'andrahand').text
  const ut = medMall(tom, tom, mall)
  assert.ok(ut.startsWith('Hej Karin,\n\n') && ut.endsWith('Hälsningar\nStyrelsen') && ut.includes('andra hand'))
  assert.ok(SVARSMALLAR.every((m) => m.text.length > 40 && !m.text.includes('!')))
})
