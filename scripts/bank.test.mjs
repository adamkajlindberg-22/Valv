// Läsningen av bankens kontoutdrag. Körs med: npm run test:bank
// Exemplen är skrivna för hand efter hur de fyra storbankernas filer brukar se ut. Riktiga filer från bankerna är inte provade.
import test from 'node:test'
import assert from 'node:assert/strict'
import { deflateRawSync } from 'node:zlib'
import { avkoda, delaRad, gissaForklaring, gruppnyckel, hittaSkilje, lasFil, lasTabell, lasUtbetalningar, rentext, tolkaBelopp, tolkaDatum } from '../src/live/bank.ts'

const las = (text, idag = '2026-12-31') => { const t = lasTabell(text); assert.ok(t?.val, 'kolumnerna hittades inte'); return lasUtbetalningar(t, t.val, idag) }

test('datum i de vanliga formaten', () => {
  assert.equal(tolkaDatum('2026-03-05'), '2026-03-05')
  assert.equal(tolkaDatum('2026/03/05'), '2026-03-05')
  assert.equal(tolkaDatum('20260305'), '2026-03-05')
  assert.equal(tolkaDatum('05.03.2026'), '2026-03-05')
  assert.equal(tolkaDatum('5/3/2026'), '2026-03-05')
  assert.equal(tolkaDatum('2026-03-05 14:32'), '2026-03-05')
  assert.equal(tolkaDatum('2026-02-30'), null)
  assert.equal(tolkaDatum('Summa'), null)
  assert.equal(tolkaDatum(''), null)
})

test('belopp med svenska och engelska decimaltecken', () => {
  assert.equal(tolkaBelopp('-1 234,50'), -1234.5)
  assert.equal(tolkaBelopp('-1\u00a0234,50'), -1234.5)
  assert.equal(tolkaBelopp('-1234.50'), -1234.5)
  assert.equal(tolkaBelopp('1.234,50'), 1234.5)
  assert.equal(tolkaBelopp('1,234.50'), 1234.5)
  assert.equal(tolkaBelopp('1 234,50-'), -1234.5)
  assert.equal(tolkaBelopp('\u22121234'), -1234)
  assert.equal(tolkaBelopp('12 500'), 12500)
  assert.equal(tolkaBelopp('12.500'), 12500)
  assert.equal(tolkaBelopp('45,5'), 45.5)
  assert.equal(tolkaBelopp('-900,00 kr'), -900)
  assert.equal(tolkaBelopp(''), null)
  assert.equal(tolkaBelopp('Belopp'), null)
  assert.equal(tolkaBelopp('12a'), null)
})

test('citattecken håller ihop en cell med skiljetecken i', () => {
  assert.deepEqual(delaRad('1,"Rörjouren, Norr AB","-1 234,50"', ','), ['1', 'Rörjouren, Norr AB', '-1 234,50'])
  assert.deepEqual(delaRad('a;"sa ""hej""";c', ';'), ['a', 'sa "hej"', 'c'])
})

test('en fil med semikolon, text och saldo, som från Handelsbanken', () => {
  const fil = [
    'Reskontradatum;Transaktionsdatum;Text;Belopp;Saldo',
    '2026-03-31;2026-03-31;Rörjouren Norr AB;-12 500,00;245 300,10',
    '2026-03-28;2026-03-28;Avgifter mars;4 200,00;257 800,10',
    '2026-03-25;2026-03-25;Bankavgift;-45,50;253 600,10',
    '2026-03-02;2026-03-01;Skatteverket;-8 000,00;253 645,60',
  ].join('\r\n')
  assert.equal(hittaSkilje(fil), ';')
  const l = las(fil)
  assert.equal(l.rader.length, 3)
  assert.equal(l.insattningar, 1)
  assert.deepEqual(l.rader[0], { datum: '2026-03-02', belopp: 8000, text: 'Skatteverket' })
  assert.deepEqual(l.rader[2], { datum: '2026-03-31', belopp: 12500, text: 'Rörjouren Norr AB' })
  assert.equal(l.fran, '2026-03-02'); assert.equal(l.till, '2026-03-31')
  assert.equal(l.summa, 20545.5)
})

test('en fil med kommatecken, citattecken och en rad före rubrikerna, som från Swedbank', () => {
  const fil = [
    '* Transaktioner Period 2026-01-01 2026-01-31 Skapad 2026-02-01 08:14 CET',
    'Radnummer,Clearingnummer,Kontonummer,Produkt,Valuta,Bokföringsdag,Transaktionsdag,Valutadag,Referens,Beskrivning,Belopp,Bokfört saldo',
    '1,81234,1234567890,"Företagskonto",SEK,2026-01-30,2026-01-30,2026-01-30,"F-88001","Rörjouren, Norr AB",-12500.00,100000.00',
    '2,81234,1234567890,"Företagskonto",SEK,2026-01-15,2026-01-15,2026-01-15,"Avgifter","Bankgiro inbetalning",52000.00,112500.00',
    '3,81234,1234567890,"Företagskonto",SEK,2026-01-02,2026-01-02,2026-01-02,"","Pris bankpaket",-150.00,60500.00',
  ].join('\n')
  assert.equal(hittaSkilje(fil), ',')
  const l = las(fil)
  assert.equal(l.rader.length, 2)
  assert.deepEqual(l.rader[1], { datum: '2026-01-30', belopp: 12500, text: 'F-88001 Rörjouren, Norr AB' })
  assert.equal(l.rader[0].text, 'Pris bankpaket')
  // Kontonumret och saldot följer aldrig med.
  assert.ok(!JSON.stringify(l.rader).includes('1234567890') && !JSON.stringify(l.rader).includes('100000'))
})

test('flera textkolumner slås ihop, som från Nordea och SEB', () => {
  const nordea = [
    'Bokföringsdag;Belopp;Avsändare;Mottagare;Namn;Rubrik;Saldo;Valuta',
    '2026/02/27;-3300,00;12345678901;5050-1055;Hissbolaget AB;88002;150000,00;SEK',
    '2026/02/25;9000,00;;;Medlem;Avgift;153300,00;SEK',
  ].join('\n')
  const l = las(nordea)
  assert.equal(l.rader.length, 1)
  assert.equal(l.rader[0].datum, '2026-02-27')
  assert.equal(l.rader[0].belopp, 3300)
  assert.ok(l.rader[0].text.includes('Hissbolaget AB') && l.rader[0].text.includes('88002'))
  const seb = [
    'Bokföringsdatum;Valutadatum;Verifikationsnummer;Text/mottagare;Belopp;Saldo',
    '2026-02-27;2026-02-27;5490123456;STÄDBOLAGET AB;-4 500,00;88 000,00',
  ].join('\n')
  assert.deepEqual(las(seb).rader, [{ datum: '2026-02-27', belopp: 4500, text: 'STÄDBOLAGET AB' }])
})

test('egna kolumner för uttag och insättning', () => {
  const fil = ['Datum\tText\tUttag\tInsättning\tSaldo', '2026-05-02\tElbolaget\t1 200,00\t\t9 000,00', '2026-05-03\tAvgift lgh 1101\t\t4 000,00\t13 000,00'].join('\n')
  const l = las(fil)
  assert.deepEqual(l.rader, [{ datum: '2026-05-02', belopp: 1200, text: 'Elbolaget' }])
  assert.equal(l.insattningar, 1)
})

test('en fil utan rubriker läses efter innehållet', () => {
  const fil = ['2026-05-02;Elbolaget;-1 200,00;9 000,00', '2026-05-03;Avgift;4 000,00;13 000,00', '2026-05-04;Städbolaget;-4 500,00;8 500,00'].join('\n')
  const l = las(fil)
  assert.equal(l.rader.length, 2)
  assert.equal(l.rader[1].text, 'Städbolaget')
})

test('summarader hoppas över, och orimliga filer stoppas med en förklaring', () => {
  const fil = ['Datum;Text;Belopp', '2026-05-02;Elbolaget;-1 200,00', 'Summa;;-1 200,00'].join('\n')
  assert.equal(las(fil).hoppade, 1)
  assert.match(las(['Datum;Text;Belopp', '2026-05-02;Avgift;4 000,00'].join('\n')).fel, /inga utbetalningar/)
  assert.match(las(['Datum;Text;Belopp', '2027-01-02;Elbolaget;-1,00'].join('\n')).fel, /inte har varit än/)
  assert.match(las(['Datum;Text;Belopp', '2025-01-02;A;-1,00', '2026-05-02;B;-1,00'].join('\n')).fel, /tretton månader/)
  assert.equal(lasTabell('Hej\nhopp').val, null)
  assert.equal(lasTabell('Hej'), null)
  assert.equal(lasTabell('Namn;Adress;Telefon\nA;B;C').val, null)
})

test('två likadana utbetalningar samma dag finns kvar som två rader', () => {
  const fil = ['Datum;Text;Belopp', '2026-05-02;Bankavgift;-45,50', '2026-05-02;Bankavgift;-45,50'].join('\n')
  assert.equal(las(fil).rader.length, 2)
})

test('en fil i Windows-1252 läses med å, ä och ö', () => {
  const bytes = new Uint8Array([...'Datum;Text;Belopp\n2026-05-02;St'].map((c) => c.charCodeAt(0)).concat([0xe4], [...'dbolaget;-1,00'].map((c) => c.charCodeAt(0))))
  assert.ok(avkoda(bytes).includes('Städbolaget'))
  assert.ok(avkoda(new TextEncoder().encode('\uFEFFDatum;Städ')).startsWith('Datum;Städ'))
})

test('förslag på vad en utbetalning gäller', () => {
  assert.equal(gissaForklaring('SKATTEVERKET'), 'skatt')
  assert.equal(gissaForklaring('Ränta lån 123'), 'lan')
  assert.equal(gissaForklaring('Pris bankpaket'), 'bankavgift')
  assert.equal(gissaForklaring('Swish arvode'), 'arvode')
  assert.equal(gissaForklaring('Okänd mottagare'), null)
})

// Bygger en liten zip som kalkylprogrammen gör, med komprimerade delar.
function xlsx(filer) {
  const u32 = (n) => { const b = Buffer.alloc(4); b.writeUInt32LE(n); return b }, u16 = (n) => { const b = Buffer.alloc(2); b.writeUInt16LE(n); return b }
  const lokala = [], centrala = []; let p = 0
  for (const [namn, text] of Object.entries(filer)) {
    const n = Buffer.from(namn), ra = Buffer.from(text), d = deflateRawSync(ra)
    const huvud = Buffer.concat([u16(20), u16(0), u16(8), u16(0), u16(0), u32(0), u32(d.length), u32(ra.length), u16(n.length), u16(0)])
    lokala.push(Buffer.concat([u32(0x04034b50), huvud, n, d]))
    centrala.push(Buffer.concat([u32(0x02014b50), u16(20), huvud, u16(0), u16(0), u16(0), u32(0), u32(p), n]))
    p += lokala.at(-1).length
  }
  const c = Buffer.concat(centrala)
  return new Uint8Array(Buffer.concat([...lokala, c, u32(0x06054b50), u16(0), u16(0), u16(centrala.length), u16(centrala.length), u32(c.length), u32(p), u16(0)]))
}
const BLAD = `<?xml version="1.0"?><worksheet><sheetData>
<row r="1"><c r="A1" t="s"><v>0</v></c></row>
<row r="3"><c r="A3" t="s"><v>1</v></c><c r="B3" t="s"><v>2</v></c><c r="D3" t="s"><v>3</v></c><c r="E3" t="s"><v>4</v></c></row>
<row r="4"><c r="A4" s="1"><v>46144</v></c><c r="B4" t="inlineStr"><is><t>R&#246;rjouren &amp; S&#246;ner</t></is></c><c r="D4" s="2"><v>-12500.499999999998</v></c><c r="E4"><v>90000</v></c></row>
<row r="5"><c r="A5" s="1"><v>46145</v></c><c r="B5" t="s"><v>5</v></c><c r="C5"/><c r="D5" s="2"><v>4000</v></c><c r="E5"><v>94000</v></c></row>
</sheetData></worksheet>`
const DELAR = {
  'xl/worksheets/sheet1.xml': BLAD,
  'xl/sharedStrings.xml': '<sst><si><t>Kontoutdrag</t></si><si><t>Bokföringsdag</t></si><si><r><t>Te</t></r><r><t>xt</t></r></si><si><t>Belopp</t></si><si><t>Saldo</t></si><si><t>Avgift</t></si></sst>',
  'xl/styles.xml': '<styleSheet><numFmts><numFmt numFmtId="164" formatCode="yyyy\\-mm\\-dd"/></numFmts><cellStyleXfs><xf numFmtId="0"/></cellStyleXfs><cellXfs><xf numFmtId="0"/><xf numFmtId="164"/><xf numFmtId="4"/></cellXfs></styleSheet>',
}

test('en Excel-fil läses med riktiga datum och belopp', async () => {
  const t = await lasFil(xlsx(DELAR))
  assert.ok(t.val, JSON.stringify(t))
  const l = lasUtbetalningar(t, t.val, '2026-12-31')
  assert.deepEqual(l.rader, [{ datum: '2026-05-02', belopp: 12500.5, text: 'Rörjouren & Söner' }])
  assert.equal(l.insattningar, 1)
})

test('en webbsida som heter xls läses som en tabell', async () => {
  const html = '<html><body><table><tr><td>Konto</td></tr></table><table><tr><th>Bokföringsdatum<th>Text<th>Belopp</tr><tr><td>2026-05-02</td><td>St&auml;dbolaget</td><td>-4&nbsp;500,00</td></tr></table></body></html>'
  const t = await lasFil(new TextEncoder().encode(html))
  assert.deepEqual(lasUtbetalningar(t, t.val, '2026-12-31').rader, [{ datum: '2026-05-02', belopp: 4500, text: 'Städbolaget' }])
})

test('filer som inte går att läsa får ett råd', async () => {
  assert.match((await lasFil(new Uint8Array([0xd0, 0xcf, 0x11, 0xe0, 1]))).fel, /Spara som/)
  assert.match((await lasFil(new TextEncoder().encode('%PDF-1.7'))).fel, /pdf/)
  assert.match((await lasFil(new Uint8Array([0x50, 0x4b, 3, 4, 0, 0]))).fel, /gick inte att öppna/)
  assert.match((await lasFil(new TextEncoder().encode('Hej'))).fel, /kan inte läsa/)
})

test('kontonummer och personnummer följer inte med, men bankgiron gör det', () => {
  const fil = ['Bokföringsdag;Belopp;Avsändare;Mottagare;Namn;Rubrik;Saldo;Valuta', '2026/05/02;-1 200,00;1234 56 78901;3300 900101 1234;;Överföring 900101-1234;9 000,00;SEK',
    '2026/05/03;-500,00;1234 56 78901;5050-1234;Rörjouren;Faktura 4711;8 500,00;SEK'].join('\n')
  const l = las(fil)
  assert.equal(l.rader[0].text, 'Överföring personnummer')
  assert.equal(l.rader[1].text, '5050-1234 Rörjouren Faktura 4711')
  assert.equal(rentext('Meddelande', '20260118001'), '20260118001')
  assert.equal(rentext('Text', 'Org 556677-8899'), 'Org 556677-8899')
})

test('utbetalningar grupperas efter mottagaren', () => {
  assert.equal(gruppnyckel('AUTOGIRO BREDBAND FASTIGHETSNÄT 2026-03'), gruppnyckel('Autogiro Bredband Fastighetsnät 2026-04'))
  assert.equal(gruppnyckel('Bankavgift mars'), gruppnyckel('Bankavgift april'))
  assert.notEqual(gruppnyckel('Överföring 1234 567'), gruppnyckel('Överföring 9876 543'))
  assert.notEqual(gruppnyckel('BG 123-4567'), gruppnyckel('BG 999-1111'))
  assert.equal(gruppnyckel('Bg 123-4567 ref 1'), gruppnyckel('BG 1234567 ref 2'))
  assert.notEqual(gruppnyckel('Swish Anna Ek'), gruppnyckel('Swish Kim Berg'))
  assert.equal(gruppnyckel(''), 'utan text')
})
