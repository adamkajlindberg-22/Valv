// Påminn en kollega: texten, länkarna och vem som kan attestera.
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { bytHalsning, fornamn, giltigtNummer, kanAttestera, mejllank, paminnelsetext, smslank, tellank } from '../src/live/paminnelse.ts'

const alla = [
  { typ: 'faktura', leverantor: 'Lyftkraft Hiss AB', belopp: '12\u00a0400\u00a0kronor', forfaller: '14 januari', forfallen: false },
  { typ: 'fraga', fraga: 'Låta en elektriker laga porttelefonen i trapphus B för högst 12 000 kr', senast: '14 januari' },
  { typ: 'kallelse', mote: 'Torsdag 14 januari klockan 18.30' }, { typ: 'beslut', beslut: 'Byta lås i källaren', dag: '3 januari', passerad: true },
  { typ: 'uppgift', uppgift: 'Boka stämmolokal', dag: '31 januari 2027', passerad: false }, { typ: 'bankgiro', leverantor: 'Lyftkraft Hiss AB' }, { typ: 'jav', ar: 2027 }, { typ: 'rutin' }]

test('texten hälsar på rätt person, säger vad det gäller och skrivs under av den som påminner', () => {
  const { amne, text } = paminnelsetext(alla[0], 'Johan Nilsson', 'Birgitta Holm')
  assert.equal(amne, 'Faktura från Lyftkraft Hiss AB väntar på attest')
  assert.equal(text, 'Hej Johan\n\nFakturan från Lyftkraft Hiss AB på 12\u00a0400\u00a0kronor väntar på din attest. Den förfaller 14 januari.\n\nÖppna Styrsam som vanligt, så ligger den under Fakturor.\n\nBirgitta')
  assert.match(paminnelsetext({ ...alla[0], forfallen: true }, 'Johan Nilsson', 'B').text, /Den förföll 14 januari/)
})
test('till flera på en gång står ingen ensam tilltalad', () => {
  for (const p of alla.filter((x) => !['beslut', 'uppgift'].includes(x.typ))) {
    const { text } = paminnelsetext(p, null, 'Birgitta Holm')
    assert.match(text, /^Hej\n/); assert.ok(!/\b(din|ditt|dig)\b/i.test(text), text)
  }
})
test('ingen text har en länk, ett utropstecken eller lovar att något är skickat', () => {
  for (const p of alla) for (const till of ['Johan Nilsson', null]) {
    const { amne, text } = paminnelsetext(p, till, 'Birgitta Holm')
    assert.ok(!/https?:|www\.|\.se\b|!|undefined|null/.test(amne + text), text); assert.ok(text.length < 420 && amne.length < 70, amne)
  }
})
test('en lång fråga kortas vid ett ord', () => {
  const t = paminnelsetext({ typ: 'fraga', fraga: 'ord '.repeat(60), senast: '3 mars' }, 'Eva', 'Bo').text
  assert.match(t, /ord …”/); assert.ok(t.length < 260)
})
test('egen text behålls när mottagaren byts, bara namnet i hälsningen ändras', () => {
  assert.equal(bytHalsning('Hej Anna\n\nMin egen text om Anna\n\nBo', 'Per Åström'), 'Hej Per\n\nMin egen text om Anna\n\nBo')
  assert.equal(bytHalsning('Hej Anna\n\nText', null), 'Hej\n\nText'); assert.equal(bytHalsning('Hej\n\nText', 'Per Åström'), 'Hej Per\n\nText')
  assert.equal(bytHalsning('Tjena\n\nText', 'Per Åström'), 'Tjena\n\nText')
})

test('numret och länkarna', () => {
  for (const t of ['070-123 45 67', '+46 70 123 45 67', '08-465 004 10', '(08) 465 004'.slice(1).replace(')', '')]) assert.ok(giltigtNummer(t), t)
  for (const t of ['', 'ring', '12345', '0701234567?body=x', '((((((((', '070-123 45 67 89 01 23']) assert.ok(!giltigtNummer(t), t)
  assert.equal(tellank('+46 70-123 45 67'), 'tel:+46701234567'); assert.equal(tellank('070-123 45 67'), 'tel:0701234567')
  assert.equal(smslank('070-123 45 67', 'Hej Åsa & Bo\n?'), 'sms:0701234567?&body=Hej%20%C3%85sa%20%26%20Bo%0A%3F')
  assert.equal(mejllank(['a@b.se', 'c?bcc=x@d.se'], 'Å', 'b&c'), 'mailto:a@b.se,c%3Fbcc%3Dx@d.se?subject=%C3%85&body=b%26c')
  assert.equal(fornamn('  Eva  Lind '), 'Eva')
})
const s = [['o', 'ordforande'], ['k', 'kassor'], ['l', 'ledamot'], ['l', 'sekreterare'], ['s', 'suppleant'], ['r', 'revisor']].map(([personId, roll]) => ({ personId, roll, namn: personId }))
const id = (l) => l.map((p) => p.personId).join('')
test('bara de som får attestera just den fakturan påminns', () => {
  const f = { inlagdAv: 'k', attesterare: [], leverantorId: 'x' }
  assert.equal(id(kanAttestera(f, s, [], false, 'k')), 'ol'); assert.equal(id(kanAttestera(f, s, [], true, 'k')), 'ols'); assert.equal(id(kanAttestera({ ...f, attesterare: ['o'] }, s, [], false, 'o')), 'l')
  assert.equal(id(kanAttestera(f, s, [{ personId: 'l', leverantorId: 'x', upphort: null }, { personId: 'o', leverantorId: 'x', upphort: '2026-01-01' }], false, 'k')), 'o')
  assert.equal(id(kanAttestera({ ...f, attesterare: ['o', 'l'] }, s, [], false, 'k')), '')
})
