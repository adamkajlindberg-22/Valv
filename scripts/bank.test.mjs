// Läsningen av bankens kontoutdrag. Körs med: npm run test:bank
// Exemplen är skrivna för hand efter hur de fyra storbankernas filer brukar se ut. Riktiga filer från bankerna är inte provade.
import test from 'node:test'
import assert from 'node:assert/strict'
import { avkoda, delaRad, gissaForklaring, hittaSkilje, lasTabell, lasUtbetalningar, tolkaBelopp, tolkaDatum } from '../src/live/bank.ts'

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
