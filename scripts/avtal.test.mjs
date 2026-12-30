// Avtalens dagar: förlängning, månadsslut, uppsagda avtal och formulärets val.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { avtalsperiod, avtalFel, periodText, tillUppgifter, tillVal, tomtAvtal } from '../src/live/avtal.ts'

const a = (o = {}) => ({ slut: '2026-12-31', uppsagningstid: 3, forlangs: true, forlangning: 12, uppsagd: null, ...o })

test('ett avtal som förlängs får nästa dag så fort den sista har varit', () => {
  assert.deepEqual(avtalsperiod(a(), '2026-09-30'), { loperTill: '2026-12-31', sagUppSenast: '2026-09-30' })
  assert.deepEqual(avtalsperiod(a(), '2026-10-01'), { loperTill: '2027-12-31', sagUppSenast: '2027-09-30' })
  assert.deepEqual(avtalsperiod(a({ slut: '2015-12-31' }), '2026-10-01'), { loperTill: '2027-12-31', sagUppSenast: '2027-09-30' })
})
test('den 31:a glider inte', () => {
  assert.equal(avtalsperiod(a({ slut: '2026-01-31', uppsagningstid: 1, forlangning: 1 }), '2026-02-15').loperTill, '2026-03-31')
})
test('utan känd förlängning står den dag som skrevs in kvar', () => {
  assert.deepEqual(avtalsperiod(a({ forlangning: null }), '2028-01-01'), { loperTill: '2026-12-31', sagUppSenast: '2026-09-30' })
})
test('ett avtal som upphör behöver ingen säga upp, och ett utan slutdag har ingen dag', () => {
  assert.deepEqual(avtalsperiod(a({ forlangs: false }), '2028-01-01'), { loperTill: '2026-12-31', sagUppSenast: null })
  assert.deepEqual(avtalsperiod(a({ slut: null }), '2028-01-01'), { loperTill: null, sagUppSenast: null })
})
test('ett uppsagt avtal löper till slutet på perioden det sades upp i', () => {
  assert.equal(avtalsperiod(a({ uppsagd: '2026-08-01' }), '2028-01-01').loperTill, '2026-12-31')
  assert.equal(avtalsperiod(a({ uppsagd: '2026-11-01' }), '2028-01-01').loperTill, '2027-12-31')
  assert.equal(avtalsperiod(a({ slut: null, uppsagd: '2026-11-30' }), '2028-01-01').loperTill, '2027-02-28')
})
test('formuläret blir rätt uppgifter och tillbaka', () => {
  assert.match(avtalFel(tomtAvtal), /vem/)
  assert.match(avtalFel({ ...tomtAvtal, motpart: 'Kiwa' }), /löper ut/)
  assert.equal(avtalFel({ ...tomtAvtal, motpart: 'Kiwa', loper: 'tillsvidare' }), '')
  assert.deepEqual(tillUppgifter({ motpart: ' Kiwa ', loper: 'forlangs', slut: '2027-01-31', tid: '3', period: '12' }), { motpart: 'Kiwa', slut: '2027-01-31', uppsagningstid: 3, forlangs: true, forlangning: 12 })
  assert.deepEqual(tillUppgifter({ motpart: 'Kiwa', loper: 'upphor', slut: '2027-01-31', tid: '3', period: '12' }), { motpart: 'Kiwa', slut: '2027-01-31', uppsagningstid: null, forlangs: false, forlangning: null })
  assert.equal(tillVal({ motpart: 'Kiwa', ...a({ slut: null }) }).loper, 'tillsvidare')
  assert.equal(tillVal({ motpart: 'Kiwa', ...a({ forlangs: false }) }).loper, 'upphor')
})
test('tiden skrivs med ord', () => {
  assert.deepEqual([1, 3, 12, 24, 18].map(periodText), ['en månad', 'tre månader', 'ett år', 'två år', '18 månader'])
})
