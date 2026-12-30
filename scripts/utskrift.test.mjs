import test from 'node:test'
import assert from 'node:assert/strict'
import { klockslag, lasUtskrift, rensaForslag, helaUtskriften, instruktion, lasSvaret, meddelanden, SCHEMA } from '../supabase/functions/motesutskrift/logik.ts'

// Mötet börjar 18.00 svensk vintertid.
const start = new Date('2026-12-17T17:00:00Z')

test('klockslaget är svensk tid räknat från när inspelningen startade', () => {
  assert.equal(klockslag(start, 0), '18.00')
  assert.equal(klockslag(start, 305), '18.05')
  assert.equal(klockslag(start, 3600 + 59), '19.00')
  // Sommartid: 18.00 är 16.00 i UTC.
  assert.equal(klockslag(new Date('2026-06-10T16:00:00Z'), 60), '18.01')
})

test('utskriften får klockslag per minut, och delens start räknas med', () => {
  const t = lasUtskrift({ text: 'x', segments: [
    { start: 0, text: ' Ordföranden öppnar mötet. ' },
    { start: 20, text: 'Dagordningen godkänns.' },
    { start: 70, text: 'Ekonomin  då.' },
    { start: 80, text: '   ' },
  ] }, start, 300)
  assert.equal(t, '[18.05] Ordföranden öppnar mötet. Dagordningen godkänns.\n[18.06] Ekonomin då.')
})

test('utan stycken blir hela texten en rad med delens klockslag', () => {
  assert.equal(lasUtskrift({ text: 'Hej  hej' }, start, 600), '[18.10] Hej hej')
  assert.equal(lasUtskrift({ text: '' }, start, 0), '')
  assert.equal(lasUtskrift(null, start, 0), '')
  assert.equal(lasUtskrift('inte json', start, 0), '')
})

test('hela utskriften går i delarnas ordning och visar tysta delar', () => {
  const t = helaUtskriften([{ nr: 2, text: '[18.05] Två', sekunder: 300 }, { nr: 1, text: '[18.00] Ett', sekunder: 300 }, { nr: 3, text: '  ', sekunder: 240 }])
  assert.equal(t, '[18.00] Ett\n[18.05] Två\n[Inget tal hördes i del 3, 4 minuter]')
})

test('förslaget håller sig till protokollets regler', () => {
  const lang = 'a'.repeat(7000)
  const f = rensaForslag(JSON.stringify({
    punkter: [
      { rubrik: ' Ekonomi ', text: 'Kassören redogjorde.', beslut: [{ text: 'Styrelsen beslutade att godkänna rapporten.' }, { text: 'ok' }, 'Styrelsen beslutade att anlita revisor.'] },
      { rubrik: '', text: 'utan rubrik', beslut: [] },
      { rubrik: 'Lång', text: lang, beslut: Array.from({ length: 14 }, (_, i) => ({ text: `Beslut nummer ${i}` })) },
      'skräp',
    ],
    oklart: ['Beloppet 45 000 kronor', 7, ''],
  }), ['Ekonomi'])
  assert.equal(f.punkter.length, 2)
  assert.equal(f.punkter[0].rubrik, 'Ekonomi')
  assert.deepEqual(f.punkter[0].beslut.map((b) => b.text), ['Styrelsen beslutade att godkänna rapporten.', 'Styrelsen beslutade att anlita revisor.'])
  assert.equal(f.punkter[1].text.length, 6000)
  assert.ok(f.punkter[1].text.endsWith('…'))
  assert.equal(f.punkter[1].beslut.length, 10)
  assert.deepEqual(f.oklart, ['Beloppet 45 000 kronor'])
})

test('ett svar som inte går att läsa blir dagordningen utan text, inte påhittat innehåll', () => {
  for (const s of ['inget json här', null, { punkter: [] }, { punkter: 'fel' }]) {
    const f = rensaForslag(s, ['Mötets öppnande', 'Taket', ''])
    assert.deepEqual(f.punkter, [{ rubrik: 'Mötets öppnande', text: '', beslut: [] }, { rubrik: 'Taket', text: '', beslut: [] }])
    assert.deepEqual(f.oklart, [])
  }
  // Ett svar inom ```json fungerar också.
  const f = rensaForslag('```json\n{"punkter":[{"rubrik":"Taket","text":"Diskuterades.","beslut":[]}],"oklart":[]}\n```', [])
  assert.equal(f.punkter[0].text, 'Diskuterades.')
})

test('högst 40 punkter', () => {
  const f = rensaForslag({ punkter: Array.from({ length: 60 }, (_, i) => ({ rubrik: `P${i}`, text: '', beslut: [] })), oklart: [] }, [])
  assert.equal(f.punkter.length, 40)
})

test('språkmodellen får dagordningen, styrelsen och utskriften, och reglerna om att inte hitta på', () => {
  const m = meddelanden({ typ: 'brf', forening: 'Brf Linden', datum: '17 december 2026', plats: 'Lokalen', dagordning: ['Ekonomi', 'Taket'], styrelsen: ['Birgitta Holm (ordförande)'], utskrift: '[18.00] Hej' })
  assert.equal(m[0].role, 'system')
  assert.match(m[0].content, /Hitta aldrig på/)
  assert.match(m[0].content, /oklart/)
  assert.match(m[1].content, /1\. Ekonomi\n2\. Taket/)
  assert.match(m[1].content, /Birgitta Holm \(ordförande\)/)
  assert.match(m[1].content, /\[18\.00\] Hej$/)
  assert.equal(SCHEMA.schema.required.join(), 'punkter,oklart')
})

test('ett svar som tog slut mitt i eller inte går att läsa blir inget förslag', () => {
  const svar = (content, finish_reason = 'stop') => ({ choices: [{ finish_reason, message: { content } }] })
  const bra = '{"punkter":[{"rubrik":"Taket","text":"Diskuterades.","beslut":[]}],"oklart":[]}'
  assert.equal(lasSvaret(svar(bra)).punkter.length, 1)
  assert.equal(lasSvaret(svar('```json\n' + bra + '\n```')).punkter.length, 1)
  assert.equal(lasSvaret(svar(bra, 'length')), null)
  assert.equal(lasSvaret(svar('{"punkter":[{"rubrik":"Tak')), null)
  assert.equal(lasSvaret(svar('{"punkter":[],"oklart":[]}')), null)
  assert.equal(lasSvaret(svar(null)), null)
  assert.equal(lasSvaret({}), null)
  assert.equal(lasSvaret(null), null)
})

test('samfälligheten kallas samfällighet, och inte bostadsrättsförening', () => {
  assert.match(instruktion('brf'), /svensk bostadsrättsförening/)
  assert.match(instruktion('samfallighet'), /svensk samfällighetsförening/)
  assert.doesNotMatch(instruktion('samfallighet'), /bostadsrätt|lägenhet/)
})
