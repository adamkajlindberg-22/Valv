import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { heterPdf, kollaPdf } from '../src/live/filkoll.ts'

const fil = (data, namn = 'faktura.pdf', type = 'application/pdf') => new File([data], namn, { type })
const aldrig = async () => { throw new Error('ska inte fråga om lösenord') }

test('en riktig pdf går igenom, också med något kort före', async () => {
  assert.deepEqual(await kollaPdf(fil('%PDF-1.4\n%%EOF'), aldrig), { fel: '', varning: '' })
  assert.deepEqual(await kollaPdf(fil('x'.repeat(900) + '%PDF-1.7'), aldrig), { fel: '', varning: '' })
})
test('en tom, olästlig eller felaktigt döpt fil sägs ifrån om, med filens namn', async () => {
  assert.match((await kollaPdf(fil(''), aldrig)).fel, /^”faktura\.pdf” är tom/)
  assert.match((await kollaPdf(fil('PK\u0003\u0004 ett dokument från Word'), aldrig)).fel, /heter pdf men är något annat/)
  const borta = fil('%PDF-1.4'); borta.arrayBuffer = async () => { throw new DOMException('borta', 'NotReadableError') }
  assert.match((await kollaPdf(borta, aldrig)).fel, /gick inte att läsa/)
})
test('bara den pdf som kräver ett lösenord får en varning', async () => {
  const last = fil(readFileSync('kontroller/filer/last.pdf')), skyddad = fil(readFileSync('kontroller/filer/skyddad.pdf'))
  assert.match((await kollaPdf(last, async () => true)).varning, /låst med ett lösenord/)
  assert.deepEqual(await kollaPdf(skyddad, async () => false), { fel: '', varning: '' })
  assert.deepEqual(await kollaPdf(last, async () => { throw new Error('läsaren kom inte') }), { fel: '', varning: '' })
})
test('en pdf känns igen på namnet när telefonen inte säger vad det är', () => {
  assert.ok(heterPdf(fil('', 'Faktura.PDF', '')) && heterPdf(fil('', 'a.pdf', 'application/octet-stream')) && !heterPdf(fil('', 'a.jpg', 'image/jpeg')))
})
