import { test } from 'node:test'
import assert from 'node:assert/strict'
import { anmarkningar, bakgrund, beslutstext, forfraganText, jamfor, kandFirma, medMoms, nejTackText, prisText, rubrikFranPlan } from '../src/live/offert.ts'

const o = (firma, pris, extra = {}) => ({ id: firma, firma, orgnr: null, pris, moms: 'inkl', prisform: 'fast', ingar: null, ingarInte: null, giltigTill: null, kanBorja: null, garanti: null, fskatt: false, forsakring: false, referenser: false, dokumentId: null, inkom: '', ...extra })
const arbete = (offerter, extra = {}) => ({ id: 'w', rubrik: 'LED-belysning i trapphusen', underlag: null, svarSenast: null, prisPer: 'totalt', underhallId: null, valdId: null, valdNar: null, valdAv: null, motivering: null, skapad: '', offerter, ...extra })
const d = (extra = {}) => ({ idag: '2027-01-10', firmor: [], jav: [], antalFakturor: () => 0, ...extra })
const rent = (t) => t.replace(/\u00a0/g, ' ')

test('priserna jämförs med moms, så att en offert utan moms inte ser billigast ut', () => {
  assert.equal(medMoms(o('A', 37000, { moms: 'exkl' })), 46250)
  const j = jamfor([o('Utan moms', 40000, { moms: 'exkl' }), o('Med moms', 48000), o('Inget pris', null)])
  assert.deepEqual(j.map((x) => x.offert.firma), ['Med moms', 'Utan moms', 'Inget pris'])
  assert.equal(j[0].lagst, true); assert.equal(j[1].mer, 2000); assert.equal(j[2].lagst, false); assert.equal(j[2].andel, 0)
  assert.equal(jamfor([o('Ensam', 100)])[0].lagst, false)
  assert.equal(rent(prisText(o('A', 1000), { prisPer: 'ar' })), '1 000 kr om året')
})

test('firman känns igen på organisationsnumret eller namnet, och aldrig på ett tomt namn', () => {
  const firmor = [{ id: '1', namn: 'Lumen Elinstallation AB', orgnr: '556600-0404', blockerad: null }, { id: '2', namn: 'AB', orgnr: null, blockerad: null }]
  assert.equal(kandFirma({ firma: 'lumen elinstallation', orgnr: null }, firmor).id, '1')
  assert.equal(kandFirma({ firma: 'Annat namn', orgnr: '5566000404' }, firmor).id, '1')
  assert.equal(kandFirma({ firma: 'AB', orgnr: null }, firmor), null)
  assert.equal(kandFirma({ firma: 'Lumen El', orgnr: null }, firmor), null)
})

test('det som är viktigt att veta sägs, allvarligast först', () => {
  const firmor = [{ id: '1', namn: 'Lumen', orgnr: null, blockerad: '2027-01-01' }]
  const billig = o('Lumen', 60, { giltigTill: '2027-01-09', prisform: 'lopande', ingarInte: 'Rivning.' })
  const a = anmarkningar(billig, [billig, o('B', 100)], d({ firmor, jav: [{ leverantorId: '1', namn: 'Erik Sandberg', beskrivning: 'x' }], antalFakturor: () => 3 }))
  assert.deepEqual(a.map((x) => x.slag), ['stopp', 'stopp', 'varning', 'varning', 'varning', 'info'])
  assert.match(a[3].text, /40 procent lägre/); assert.match(a[5].text, /Ingår inte: Rivning\./)
  const b = o('B', 100, { giltigTill: '2027-01-10' })
  assert.deepEqual(anmarkningar(b, [b, o('C', 71)], d()), [])
})

test('texterna till firmorna och till styrelsen', () => {
  const vald = o('Lumen Elinstallation AB', 37000, { moms: 'exkl', kanBorja: 'I februari' })
  const w = arbete([vald, o('Elfirman', null)], { motivering: 'Lägst pris.', svarSenast: '2027-02-01', underlag: 'Fyra trapphus.' })
  assert.equal(beslutstext(w, vald), 'Anta offerten från Lumen Elinstallation AB: LED-belysning i trapphusen, 46 250 kr med moms')
  assert.equal(bakgrund(w, vald), 'Styrelsen har fått 2 offerter:\nLumen Elinstallation AB: 46 250 kr med moms, fast pris, kan börja i februari.\nElfirman: inget pris än, fast pris.\nSkäl: Lägst pris.')
  const f = forfraganText(w, 'Brf Linden', 'Birgitta Holm')
  assert.match(f, /offert på det här arbetet:\n\nLED-belysning i trapphusen\nFyra trapphus\./); assert.match(f, /senast 1 februari 2027/); assert.match(f, /takpris/); assert.doesNotMatch(f, /!/)
  assert.match(forfraganText({ ...w, prisPer: 'ar', svarSenast: null }, 'Brf Linden', 'B'), /Pris per år/)
  assert.equal(rubrikFranPlan('Tak', 'lägga om taket och byta plåtdetaljer'), 'Lägga om taket och byta plåtdetaljer')
  assert.equal(rubrikFranPlan('Trapphus', 'Byta belysningen till LED'), 'Trapphus: byta belysningen till LED')
  assert.match(nejTackText(w, 'Brf Linden', 'Birgitta Holm'), /valt en annan firma/)
})
