// Reglerna som hittar fakturans uppgifter i dess text. Körs med: npm run test:avlas
import test from 'node:test'
import assert from 'node:assert/strict'
import { kontrollsiffraStammer, tolkaFaktura } from '../src/live/avlas/tolka.ts'
import { sakraRader } from '../src/live/avlas/sakra.ts'

// Lägger till rätt kontrollsiffra, så att testernas nummer är giltiga.
const medKontroll = (s) => { for (let k = 0; k < 10; k++) if (kontrollsiffraStammer(s + k)) return s + k }
const BG = medKontroll('820447')          // sju siffror
const BG8 = medKontroll('5050123')        // åtta siffror
const OCR = medKontroll('9930388007')
const ORG = medKontroll('556123456')
const bg = (s) => `${s.slice(0, -4)}-${s.slice(-4)}`

test('kontrollsiffran', () => {
  assert.equal(kontrollsiffraStammer('9912346'), true)   // bankgiro 991-2346
  assert.equal(kontrollsiffraStammer('9912347'), false)
  assert.equal(kontrollsiffraStammer(''), false)
  assert.equal(kontrollsiffraStammer('12a4'), false)
})

test('uppgifterna står efter sina rubriker på samma rad', () => {
  const ut = tolkaFaktura(`
Norrström Energi AB
Box 12, 901 03 Umeå
Org.nr ${ORG.slice(0, 6)}-${ORG.slice(6)}

FAKTURA
Fakturanummer: 9930417
Fakturadatum: 2026-11-19
Förfallodatum: 2026-12-19

Elnät november                      9 984,00
Moms 25 %                           2 496,00
Att betala SEK                     12 480,00

Bankgiro: ${bg(BG)}    OCR-nummer: ${OCR}
`)
  assert.deepEqual(ut, { leverantor: 'Norrström Energi AB', orgnr: `${ORG.slice(0, 6)}-${ORG.slice(6)}`, fakturanummer: '9930417',
    belopp: '12 480,00', bankgiro: bg(BG), ocr: OCR, forfaller: '2026-12-19' })
})

test('rubrikerna står över värdena, som i en tabell', () => {
  const ut = tolkaFaktura(`
Lindgrens Fastighetsservice AB                       Brf Linden
                                                     Lindvägen 4

Fakturanr      Fakturadatum     Förfallodatum     Er referens
24-1187        261113           261213            Birgitta Holm

Trappstädning november                              15 000,00
Moms                                                 3 750,00
Summa att betala                                    18 750,00 kr

Bankgiro       OCR
${bg(BG8)}      ${OCR}
`)
  assert.equal(ut.fakturanummer, '24-1187')
  assert.equal(ut.forfaller, '2026-12-13')
  assert.equal(ut.belopp, '18 750,00')
  assert.equal(ut.bankgiro, bg(BG8))
  assert.equal(ut.ocr, OCR)
  assert.equal(ut.leverantor, 'Lindgrens Fastighetsservice AB')
})

test('kodraden på en inbetalningsavi ger OCR, belopp och bankgiro', () => {
  const ut = tolkaFaktura(`INBETALNING/GIRERING AVI\nBetalningsmottagare Lumen Elinstallation AB\n#   ${OCR} #     46250 00   5 >                 ${BG}#41#`)
  assert.equal(ut.ocr, OCR)
  assert.equal(ut.belopp, '46 250,00')
  assert.equal(ut.bankgiro, bg(BG))
})

test('datum skrivna på olika sätt', () => {
  const d = (rad) => tolkaFaktura(rad).forfaller
  assert.equal(d('Förfallodag 30.12.2026'), '2026-12-30')
  assert.equal(d('Förfaller den 30 december 2026'), '2026-12-30')
  assert.equal(d('Betalas senast 30/12 2026'), '2026-12-30')
  assert.equal(d('Oss tillhanda senast 20261230'), '2026-12-30')
  assert.equal(d('Förfallodatum 261230'), '2026-12-30')
  assert.equal(d('Förfallodatum 2026-02-30'), undefined)      // dagen finns inte
  assert.equal(d('Fakturadatum 2026-11-30'), undefined)        // inte förfallodagen
})

test('belopp skrivna på olika sätt', () => {
  const b = (rad) => tolkaFaktura(rad).belopp
  assert.equal(b('Att betala: 12.480,00 SEK'), '12 480,00')
  assert.equal(b('ATT BETALA 980 kr'), '980,00')
  assert.equal(b('Belopp att betala 1 250:-'), '1 250,00')
  assert.equal(b('Summa att betala SEK 46250.50'), '46 250,50')
  assert.equal(b('Moms 25 % 2 496,00'), undefined)
  assert.equal(b('Att betala 0,00'), undefined)
})

test('ett belopp tas inte från en annan siffra på raden under', () => {
  // Rubrikraden har fallit bort vid avläsningen av ett foto, och raden under börjar med ett felläst bankgiro.
  assert.equal(tolkaFaktura(`Att betala\ns31-2087      20261180044      29 375,00`).belopp, undefined)
  assert.equal(tolkaFaktura(`OCR             Att betala\n20261180044     29 375,00`).belopp, '29 375,00')
  assert.equal(tolkaFaktura(`Att betala\ns31-2087      20261180044`).belopp, undefined)
  assert.equal(tolkaFaktura(`Att betala                                                                                              29 375,00 kr`).belopp, '29 375,00')
})

test('ett nummer med fel kontrollsiffra tas inte med', () => {
  const felBg = BG.slice(0, -1) + ((Number(BG.at(-1)) + 1) % 10)
  const felOcr = OCR.slice(0, -1) + ((Number(OCR.at(-1)) + 3) % 10)
  const ut = tolkaFaktura(`Bankgiro ${bg(felBg)}\nOCR ${felOcr}\nOrg.nr 556123-4560`)
  assert.equal(ut.bankgiro, undefined)
  assert.equal(ut.ocr, undefined)
})

test('bankgiro utan rubrik tas bara med när det finns ett enda', () => {
  assert.equal(tolkaFaktura(`Betala till ${bg(BG)} senast den 30`).bankgiro, bg(BG))
  assert.equal(tolkaFaktura(`${bg(BG)} eller ${bg(BG8)}`).bankgiro, undefined)
  assert.equal(tolkaFaktura(`Plusgiro ${bg(BG)}`).bankgiro, undefined)
  assert.equal(tolkaFaktura(`Tel ${bg(BG)}`).bankgiro, undefined)
})

test('föreningens eget organisationsnummer och namn räknas inte som leverantörens', () => {
  const ut = tolkaFaktura(`Brf Linden ekonomisk förening\nOrg.nr ${ORG.slice(0, 6)}-${ORG.slice(6)}\nKund: Bostadsrättsföreningen Linden`, { orgnr: ORG })
  assert.equal(ut.orgnr, undefined)
  assert.equal(ut.leverantor, undefined)
})

test('momsregistreringsnumret ger organisationsnumret', () => {
  assert.equal(tolkaFaktura(`Momsreg.nr SE${ORG}01`).orgnr, `${ORG.slice(0, 6)}-${ORG.slice(6)}`)
})

test('text från ett avläst foto, med brus och utan prickar', () => {
  const ut = tolkaFaktura(`
Lyftkraft Hiss AB  |
Faktura nr LH-5521
Forfallodatum  2026-12-30
ATT BETALA   9 400,00
Bankgiro ${bg(BG)}
OCR: ${OCR.slice(0, 4)} ${OCR.slice(4)}
`)
  assert.equal(ut.fakturanummer, 'LH-5521')
  assert.equal(ut.forfaller, '2026-12-30')
  assert.equal(ut.belopp, '9 400,00')
  assert.equal(ut.bankgiro, bg(BG))
  assert.equal(ut.ocr, OCR)
  assert.equal(ut.leverantor, 'Lyftkraft Hiss AB')
})

test('osäkra ord från ett foto byts mot frågetecken och fylls aldrig i', () => {
  const rad = (text, ord) => ({ text: text + '\n', words: ord.map(([t, c]) => ({ text: t, confidence: c })) })
  const block = [{ paragraphs: [{ lines: [
    rad('Att betala   29 275,00 kr', [['Att', 95], ['betala', 94], ['29', 94], ['275,00', 61], ['kr', 90]]),
    rad('Förfallodatum 2026-12-25', [['Förfallodatum', 93], ['2026-12-25', 75]]),
    rad(`Bankgiro ${bg(BG)}`, [['Bankgiro', 96], [bg(BG), 92]]),
  ] }] }]
  const text = sakraRader(block)
  assert.equal(text, `Att betala   29 ?????? kr\nFörfallodatum ??????????\nBankgiro ${bg(BG)}`)
  assert.deepEqual(tolkaFaktura(text), { bankgiro: bg(BG) })
})

test('en text utan fakturauppgifter ger ingenting', () => {
  assert.deepEqual(tolkaFaktura('Hej styrelsen,\nhär kommer protokollet från mötet den 17 november.'), {})
  assert.deepEqual(tolkaFaktura(''), {})
})

test('Å skrivet som A med ring hålls ihop, och högerställda belopp under rubriken hittas', () => {
  const nfd = 'Åkerbergs Bygg AB'
  const ut = tolkaFaktura(`
${nfd}
Fakturanummer        Förfallodag        Att betala
71203                2027-01-31           12 480,00
Bankgiro ${bg(BG)}
`)
  assert.equal(ut.leverantor, 'Åkerbergs Bygg AB')
  assert.equal(ut.fakturanummer, '71203')
  assert.equal(ut.forfaller, '2027-01-31')
  assert.equal(ut.belopp, '12 480,00')
})

test('varningsord: erbjudanden och registreringar varnas, momsregistrering gör det inte', () => {
  const vanlig = tolkaFaktura('Lindgrens Fastighetsservice AB\nMomsregistreringsnummer SE556600010101\nRegistreringsnummer 556600-0101\nArbete enligt offert 12\nAtt betala 1 250,00')
  assert.equal(vanlig.varningsord, undefined)
  const bluff = tolkaFaktura('Fastighetsregistret Exempel AB\nDetta är ett erbjudande om registrering i vår katalog.\nGenom att betala godkänner ni villkoren.\nAtt betala 4 900,00')
  assert.deepEqual(bluff.varningsord, ['det står att det är ett erbjudande', 'det står att den som betalar godkänner villkor', 'det handlar om en registrering, en katalog eller en annons'])
  assert.equal(bluff.belopp, '4 900,00')
})
