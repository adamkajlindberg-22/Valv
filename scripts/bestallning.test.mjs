// Beställ hjälp: rätt firma först, texten till firman, raden i loggen och meddelandet till medlemmen.
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { bestallningstext, bestallt, gissaTyp, loggrad, mottagare, tillMedlemmen } from '../src/live/bestallning.ts'

const ring = (id, typ, rubrik, telefon = null) => ({ id, slag: 'ring', typ, rubrik, telefon, text: null, forBoende: false })
const d = { forvaltare: 'Exempelförvaltning AB, teknisk förvaltning, 08-465 004 20',
  uppgifter: [ring('1', 'las', 'Exempellås AB', '08-465 004 40'), ring('2', 'hiss', 'Lyftkraft Hiss AB, jouren', '08-465 004 30'), ring('3', 'forsakring', 'Försäkringsbolaget'), { ...ring('4', 'vatten', 'Huvudkranen'), slag: 'plats' }],
  leverantorer: [{ id: 'a', namn: 'Lyftkraft Hiss AB', telefon: '08-465 004 33', blockerad: null }, { id: 'b', namn: 'Lumen Elinstallation AB', telefon: null, blockerad: null }, { id: 'c', namn: 'Exempelregistret AB', telefon: null, blockerad: '2026-12-01' }] }

test('felet avgör vem som står först', () => {
  assert.equal(gissaTyp('Hissen står still på plan 3'), 'hiss'); assert.equal(gissaTyp('Kranen i tvättstugan droppar'), 'vatten'); assert.equal(gissaTyp('Porten går inte i lås'), 'las')
  assert.equal(gissaTyp('Lampan i trapphuset är trasig'), 'el'); assert.equal(gissaTyp('Får man ha katt?'), null); assert.equal(gissaTyp('Hela transporten försenades'), null)
  assert.deepEqual(mottagare('Hissen låter konstigt', d).map((m) => m.namn), ['Lyftkraft Hiss AB, jouren', 'Exempelförvaltning AB', 'Exempellås AB', 'Lumen Elinstallation AB'])
  assert.deepEqual(mottagare('Kranen droppar', d).map((m) => m.namn)[0], 'Exempelförvaltning AB')
})
test('förvaltarens nummer läses ur raden, och en spärrad firma är aldrig med', () => {
  const l = mottagare('', d); assert.equal(l[0].telefon, '08-465 004 20'); assert.ok(!l.some((m) => m.namn.includes('registret') || m.namn.includes('Försäkring') || m.namn === 'Huvudkranen'))
  assert.deepEqual(mottagare('', { forvaltare: '', uppgifter: [], leverantorer: [] }), [])
})
const b = { nr: 'A4', rubrik: 'Felanmälan från lägenhet 1101', meddelande: 'Kranen i tvättstugan droppar hela tiden.', kontakt: null, tak: 5000, forening: 'Brf Linden', vem: 'Birgitta Holm' }
test('texten säger vad, taket och vad som ska stå på fakturan, och lämnar inte ut medlemmen av sig själv', () => {
  const t = bestallningstext(b)
  assert.match(t, /Kranen i tvättstugan/); assert.match(t, /5\u00a0000\u00a0kronor/); assert.match(t, /ärende A4 på fakturan/); assert.ok(!t.includes('Kontakt på plats')); assert.ok(!t.includes('!'))
  assert.match(bestallningstext({ ...b, kontakt: 'Lars Berg, 070-174 06 13' }), /Kontakt på plats: Lars Berg, 070-174 06 13/)
  assert.ok(!bestallningstext({ ...b, tak: null }).includes('dyrare'))
})
test('loggen bär firmans namn, även med punkter i, och den senaste gäller', () => {
  assert.deepEqual(bestallt([{ datum: '2026-12-20', text: loggrad('Exempellås AB', null) }, { datum: '2026-12-22', text: loggrad('A.B. Rör & Co.', 3000) }, { datum: '2026-12-23', text: 'Ringde Lars.' }]), { firma: 'A.B. Rör & Co.', datum: '2026-12-22' })
  assert.equal(bestallt([{ datum: '2026-12-23', text: 'Ringde Lars.' }]), null)
})
test('medlemmen får veta vem som kommer, och bara vad som stämmer', () => {
  assert.match(tillMedlemmen({ fornamn: 'Lars', firma: 'Exempellås AB', lamnat: true, forening: 'Brf Linden' }), /^Hej Lars\n\nVi har bett Exempellås AB om hjälp med det du skrev om\. Firman har fått ditt namn/)
  assert.ok(!tillMedlemmen({ firma: 'Exempellås AB', lamnat: false, forening: 'Brf Linden' }).includes('ditt namn'))
})
