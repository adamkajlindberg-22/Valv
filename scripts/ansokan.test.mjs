// Ansökningarnas räkning och texter: avgiften per kalendermånad, tidigare uthyrningar, det som ska kollas och beskedet.
import assert from 'node:assert/strict'
import { test } from 'node:test'
import * as m from '../src/live/ansokan.ts'

const ans = (x = {}) => ({ id: 'a', slag: 'andrahand', arendeId: null, lagenhet: '1203', sokande: 'Karin Berg', kontakt: null, motpart: 'Nils Ek', skal: 'arbete', delar: [], fran: '2027-02-01', till: '2028-01-31', beskrivning: null, underlagId: null, svarSenast: null,
  kollat: [], status: 'ny', villkor: null, avgift: null, skalNej: null, beslutDatum: null, beslutsform: null, beslutAv: null, besked: null, beskedLamnat: null, beskedVia: null, avslutad: null, intygId: null, skapad: '2027-01-02T10:00:00Z', ...x })

test('avgiften är högst tio procent av prisbasbeloppet om året, räknat per kalendermånad', () => {
  assert.deepEqual(m.hogstaAvgift('2027-01-01', '2027-12-31'), { kr: 5960, ar: [{ ar: 2027, manader: 12, kr: 5960 }], antaget: false })
  assert.equal(m.hogstaAvgift('2026-07-15', '2026-07-20').kr, 493)
  const over = m.hogstaAvgift('2026-11-10', '2027-02-09')
  assert.deepEqual(over.ar, [{ ar: 2026, manader: 2, kr: 986 }, { ar: 2027, manader: 2, kr: 993 }])
  assert.equal(over.kr, 1979)
  assert.equal(m.hogstaAvgift('2027-06-01', '2028-05-31').antaget, true)
})

test('tidigare uthyrningar räknar bara det som har varit, och samma lägenhet även med nolla framför', () => {
  const alla = [
    ans({ id: 'b', status: 'beviljad', lagenhet: '01203', fran: '2024-01-01', till: '2024-12-31' }),
    ans({ id: 'c', status: 'beviljad', fran: '2026-01-01', till: '2026-12-31', avslutad: '2026-03-31' }),
    ans({ id: 'd', status: 'nekad', fran: '2025-01-01', till: '2025-12-31' }),
    ans({ id: 'e', status: 'beviljad', lagenhet: '1204', fran: '2025-01-01', till: '2025-12-31' }),
    ans({ id: 'f', status: 'beviljad', fran: '2027-06-01', till: '2027-12-31' }),
  ]
  assert.deepEqual(m.tidigare(ans(), alla, '2027-01-10'), { antal: 2, manader: 15, sedan: '2024-01-01' })
  assert.equal(m.tidigare(ans({ lagenhet: '1301' }), alla, '2027-01-10'), null)
  assert.equal(m.manaderText(15), 'ett år och 3 månader')
  assert.equal(m.manaderText(24), '2 år')
  assert.equal(m.manaderText(1), 'en månad')
})

test('det som ska kollas följer av vad som byggs om, och bara det okollade blir frågor', () => {
  const o = ans({ slag: 'ombyggnad', delar: ['vatten', 'el'] })
  assert.deepEqual(m.kolla(o).map((p) => p.id), ['beskrivning', 'vatrum', 'elfirma', 'forsakring'])
  const t = m.kompletteringstext({ ...o, kollat: ['beskrivning', 'elfirma'] })
  assert.match(t, /vilken firma som gör våtrummet/); assert.match(t, /ansvarsförsäkring/); assert.doesNotMatch(t, /elfirma|ritning/)
  assert.doesNotMatch(m.kompletteringstext({ ...o, kollat: m.kolla(o).map((p) => p.id) }), /–/)
  assert.match(m.villkorsforslag({ slag: 'ombyggnad', delar: ['barande'] }), /konstruktörens ritningar/)
  assert.doesNotMatch(m.villkorsforslag({ slag: 'ombyggnad', delar: ['golv'] }), /konstruktör|våtrum/i)
  assert.equal(m.villkorsforslag({ slag: 'medlem', delar: [] }), '')
  for (const slag of ['andrahand', 'ombyggnad', 'medlem']) { const l = m.kolla({ slag, delar: Object.keys(m.DELAR) }); assert.equal(new Set(l.map((p) => p.id)).size, l.length); assert.ok(l.length <= 20) }
})

test('beskedet säger vad som beslutades, när det gäller och vart man vänder sig vid ett nej', () => {
  const ja = m.beskedstext(ans({ status: 'beviljad', beslutDatum: '2027-01-12', villkor: 'Högst ett år\nTystnad efter klockan 22.', avgift: 5960 }), 'Brf Linden', 'Anna Ek')
  assert.match(ja, /^Hej Karin\.\n\nStyrelsen beslutade den 12 januari 2027 att bevilja din ansökan om att hyra ut lägenhet 1203 i andra hand\. Tillståndet gäller från och med 1 februari 2027 till och med 31 januari 2028\. Den som får hyra är Nils Ek\./)
  assert.match(ja, /– Högst ett år\.\n– Tystnad efter klockan 22\.\n/); assert.match(ja, /5 960 kronor/); assert.doesNotMatch(ja, /hyresnämnden/)
  assert.match(ja, /Anna Ek\nStyrelsen i Brf Linden$/)
  const nej = m.beskedstext(ans({ slag: 'medlem', status: 'nekad', beslutDatum: '2027-01-12', skalNej: 'Uppfyller inte stadgarnas krav' }), 'Brf Linden', 'Anna Ek')
  assert.match(nej, /att säga nej till din ansökan om medlemskap för lägenhet 1203\./); assert.match(nej, /Skälet är: uppfyller inte stadgarnas krav\./); assert.match(nej, /hyresnämnden/)
  assert.match(m.beskedstext(ans({ slag: 'ombyggnad', status: 'nekad', beslutDatum: '2027-01-12', skalNej: 'Väggen bär.' }), 'X', 'Y'), /nej till din ansökan om att bygga om i lägenhet 1203\. ?\n/)
})

test('läget: väntar, pågår, över tiden och årets siffror', () => {
  const idag = '2027-06-15', b = ans({ status: 'beviljad', beslutDatum: '2027-01-12' })
  assert.equal(m.uthyrdNu(b, idag), true); assert.equal(m.uthyrdNu({ ...b, avslutad: '2027-06-01' }, idag), false)
  assert.equal(m.overTiden({ ...b, till: '2027-06-01' }, idag), true); assert.equal(m.utanBesked(b), true)
  assert.ok(m.delGatt(b, idag) > .3 && m.delGatt(b, idag) < .4); assert.equal(m.delGatt(b, '2029-01-01'), 1)
  assert.equal(m.periodText(b, idag), 'Till och med 31 januari 2028.'); assert.equal(m.periodText(b, '2027-01-15'), 'Börjar 1 februari 2027, till och med 31 januari 2028.')
  assert.equal(m.underlagsrad(ans()), 'Andrahand, lägenhet 1203: Karin Berg, 1 februari 2027 till 31 januari 2028. Arbete på annan ort')
  assert.deepEqual(m.aretsAnsokningar([b, ans({ id: 'x', slag: 'ombyggnad', status: 'beviljad', beslutDatum: '2027-03-01' }), ans({ id: 'y', status: 'nekad', beslutDatum: '2027-04-01' }), ans({ id: 'z', slag: 'medlem', status: 'beviljad', beslutDatum: '2026-12-01' })], '2027-01-01', '2027-12-31'),
    { andrahand: 1, ombyggnad: 1, medlemmar: 0, uthyrdaVidSlutet: 1, nej: 1 })
})
