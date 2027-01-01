import { test } from 'node:test'
import assert from 'node:assert/strict'
import { lankrad, motesplats, platsText } from '../src/live/motesplats.ts'

const TEAMS = 'https://teams.microsoft.com/l/meetup-join/19%3ameeting_' + 'NjM0ZTk2Y2It'.repeat(5) + '%40thread.v2/0?context=%7b%22Tid%22%3a%22' + '0'.repeat(36) + '%22%7d'

test('en vanlig plats lämnas som den är', () => {
  for (const p of ['Föreningslokalen, Lindvägen 4', 'Hos Anna, 1203', 'Lokal 2.3', '', 'kontakta styrelsen@exempel.se/Anna']) assert.deepEqual(motesplats(p), { text: p, lank: null, video: false })
  assert.equal(platsText(null), '')
})
test('en länk till ett videomöte blir Videomöte och går att öppna hel', () => {
  assert.ok(TEAMS.length > 150)
  assert.deepEqual(motesplats(TEAMS), { text: 'Videomöte', lank: TEAMS, video: true })
  for (const p of [`Teams: ${TEAMS}`, `Microsoft Teams ${TEAMS}`, `Länk: ${TEAMS}`]) assert.equal(platsText(p), 'Videomöte')
  for (const l of ['https://meet.google.com/abc-defg-hij', 'https://us02web.zoom.us/j/81234567890?pwd=abc', 'https://whereby.com/styrelsen']) assert.deepEqual(motesplats(l), { text: 'Videomöte', lank: l, video: true })
})
test('utan https räcker det att det är ett videomöte', () => {
  assert.deepEqual(motesplats('meet.google.com/abc-defg-hij'), { text: 'Videomöte', lank: 'https://meet.google.com/abc-defg-hij', video: true })
  assert.equal(motesplats('styrsam.se').lank, null)
})
test('lokalen eller länken: båda står kvar', () => {
  assert.equal(platsText(`Föreningslokalen eller ${TEAMS}`), 'Föreningslokalen eller videomöte')
  assert.equal(platsText(`${TEAMS}, lösenord 1234`), 'Videomöte, lösenord 1234')
  assert.equal(motesplats(`Föreningslokalen (${'https://zoom.us/j/1'}).`).lank, 'https://zoom.us/j/1')
})
test('en annan länk visas med sin adress, aldrig som ett videomöte', () => {
  assert.deepEqual(motesplats('https://www.exempel.se/karta/lokalen'), { text: 'exempel.se', lank: 'https://www.exempel.se/karta/lokalen', video: false })
  assert.equal(motesplats('https://teams.microsoft.com.exempel.se/x').video, false)
  assert.equal(motesplats('javascript:alert(1)').lank, null)
})
test('kallelsen får länken på en egen rad', () => {
  assert.equal(lankrad(TEAMS), `Anslut till mötet: ${TEAMS}`)
  assert.equal(lankrad('Föreningslokalen'), '')
})
