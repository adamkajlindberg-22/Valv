import test from 'node:test'
import assert from 'node:assert/strict'
import { raknaStyrelsear } from '../src/live/styrelsear.ts'

// Påhittade uppgifter i samma form som hamtaAllt lämnar dem.
const tom = () => ({
  attestordning: [{ grans: 25000 }], leverantorer: [{ id: 'l1', namn: 'Provrör AB' }], kontroller: [], fakturor: [], attester: [], arenden: [], ansokningar: [], beslut: [], underhall: [], bankrader: [], avstamningar: [],
  forslag: [], forslagSvar: [], besiktningar: [], anmarkningar: [], behorigheter: [], jav: [], javsdeklarationer: [], rutin: [], styrelsen: [], rapporter: [], nyheter: [], personer: { a: 'Birgitta Holm', b: 'Anna Ek' },
})
const period = { fran: '2026-01-01', till: '2026-12-31' }
const faktura = (id, mer = {}) => ({ id, leverantor_id: 'l1', fakturanummer: id, belopp: 1000, inkom: '2026-03-01T09:00:00Z', status: 'attesterad', bankgiro_bekraftat_av: null, sparr_skal: null, inlagd_av: null, ...mer })
const rad = (s, id) => s.rader.find((r) => r.id === id)

test('ett tomt år har inget att visa och inget att berätta', () => {
  const s = raknaStyrelsear(tom(), [], period)
  assert.deepEqual([s.rader, s.huset, s.nyhet], [[], [], null])
})

test('fakturor: bara attesterade i perioden, och de stoppade för sig', () => {
  const d = tom()
  d.fakturor = [faktura('1'), faktura('2', { bankgiro_bekraftat_av: 'a' }), faktura('3', { inkom: '2025-12-30T09:00:00Z' }), faktura('4', { status: 'att_attestera' }),
    faktura('5', { status: 'avvisad', misstankt: true, belopp: 12400, avvisad_orsak: 'Misstänkt bedrägeri: ingen beställning' })]
  const s = raknaStyrelsear(d, [], period)
  assert.equal(rad(s, 'fakturor').antal, 2)
  assert.equal(rad(s, 'skydd').antal, 2)
  assert.match(rad(s, 'skydd').mer, /En gick vidare när .* En avvisades som misstänkt falsk, på 12\s400\skr\./)
})

test('svar: räknas på dagen de fick svar, och farten nämns bara när mer än hälften fick svar inom en vecka', () => {
  const d = tom()
  d.arenden = [{ skapad: '2026-02-01T08:00:00Z', besvarad: '2026-02-03T08:00:00Z' }, { skapad: '2026-02-01T08:00:00Z', besvarad: null }]
  assert.equal(rad(raknaStyrelsear(d, [], period), 'svar').mer, 'Svaret kom inom en vecka.')
  d.arenden[1].besvarad = '2026-04-01T08:00:00Z'
  assert.equal(rad(raknaStyrelsear(d, [], period), 'svar').mer, undefined)
})

test('möten och beslut: utkast räknas inte, beslut mellan mötena gör det', () => {
  const d = tom()
  d.forslag = [{ status: 'beslutat', avgjort: '2026-04-02T09:00:00Z' }, { status: 'avslaget', avgjort: '2026-04-02T09:00:00Z' }]
  const p = (status, datum, n) => ({ status, datum, innehall: { punkter: [{ beslut: Array.from({ length: n }, () => ({ text: 'Beslut' })) }, { beslut: [{ text: ' ' }] }] } })
  const s = raknaStyrelsear(d, [p('justerat', '2026-02-10', 2), p('for_justering', '2026-03-10', 1), p('utkast', '2026-04-10', 5), p('justerat', '2025-04-10', 5)], period)
  assert.equal(rad(s, 'moten').antal, 2)
  assert.equal(rad(s, 'beslut').antal, 4)
})

test('nyheten till de boende har inga belopp, inga stoppade fakturor och inga anmärkningar', () => {
  const d = tom()
  d.fakturor = [faktura('1'), faktura('5', { status: 'avvisad', misstankt: true, belopp: 12400 })]
  d.underhall = [{ komponent: 'Trapphusen', atgard: 'Ny belysning.', kostnad: 84000, genomfort: true, genomfort_ar: 2026 }, { komponent: 'Taket', atgard: 'Målas', genomfort: true, genomfort_ar: 2025 }]
  d.anmarkningar = [{ atgardad: '2026-05-01T08:00:00Z' }]
  const { nyhet, huset } = raknaStyrelsear(d, [], period)
  assert.equal(nyhet.rubrik, 'Det här har styrelsen gjort under 2026')
  assert.match(nyhet.text, /kontrollerat en faktura\./)
  assert.match(nyhet.text, /– Trapphusen: Ny belysning\.\n/)
  assert.doesNotMatch(nyhet.text, /\d\s?kr|falsk|stoppa|anmärkning|Taket|84/)
  assert.deepEqual(huset, ['Trapphusen: Ny belysning', 'En anmärkning från besiktningarna är åtgärdad'])
})

test('ansökningar: de som fick beslut under året räknas, både ja och nej, utan att någon pekas ut', () => {
  const d = tom()
  const rad2 = (status, beslut_datum) => ({ slag: 'andrahand', lagenhet: '1203', sokande: 'Karin Berg', status, beslut_datum })
  d.ansokningar = [rad2('beviljad', '2026-02-10'), rad2('nekad', '2026-03-10'), rad2('beviljad', '2025-02-10'), rad2('ny', null), rad2('aterkallad', null)]
  const s = raknaStyrelsear(d, [], period)
  assert.equal(rad(s, 'ansokningar').antal, 2)
  assert.match(s.nyhet.text, /prövat två ansökningar/)
  assert.doesNotMatch(JSON.stringify(s), /Karin|1203/)
})
