# Belastningsprov: ärenden från medlemmar

Provet visar att en förening med 900 lägenheter eller fler klarar sig, både för styrelsen och för medlemmarna som följer sina ärenden.

## Så gjordes det

Testdatabasen (Postgres 17, samma migreringar som i produktion) fylldes med:

- 60 000 ärenden i flera föreningar, varav 15 000 i en förening med 900 hushåll
- 120 000 meddelanden mellan medlemmar och styrelser
- 549 öppna ärenden i den stora föreningen, varav 416 som väntar på svar

Skripten ligger inte i koden. Provet går att göra om med samma upplägg: fyll tabellerna med `generate_series` och mät med `explain analyze` och `\timing`.

## Resultat

| Vad | Tid |
|---|---|
| Medlemmen öppnar sitt ärende (`mitt_arende`) | 1–3 ms |
| Medlemmen skriver till styrelsen | 4,5 ms |
| 150 nya ärenden i formuläret i följd | 45 ms totalt |
| Styrelsen hämtar öppna ärenden (index `arenden_oppna`) | 0,9 ms |
| Antal öppna ärenden | 0,5 ms |
| Antal som väntar på svar (index `arenden_vantar`) | 0,35 ms |
| Trådarna för 500 ärenden på en gång (799 meddelanden) | 2–3 ms |
| Styrelsen skriver till medlemmen | 3 ms |

## Gränser som skyddar en stor förening

- Formuläret tar emot högst ett antal ärenden i timmen som följer antalet hushåll: minst 40, och en femtedel av hushållen. 900 lägenheter ger 180 i timmen.
- En medlem kan skriva högst 20 meddelanden om dagen i ett ärende.
- Högst tre kvitton om dagen går till samma e-postadress, och högst ett mejl var tionde minut om samma ärende.
- Appen visar 25 ärenden åt gången och kan filtrera på dem som väntar på svar. Den hämtar högst 1 000 öppna ärenden och säger till om fler finns.

## Nyheter från styrelsen i en stor förening

- Sidan för de boende visar de 30 senaste nyheterna som fortfarande ska synas och högst 60 dokument. Den läser bara föreningens egna rader, med index på förening och datum.
- När styrelsen mejlar en nyhet lägger databasen ett mejl per bekräftad adress i kön hos pg_net, som skickar dem till Brevo efter att nyheten är sparad. Styrelsen väntar inte på att mejlen går iväg.
- Högst tre mejlade nyheter om dagen per förening.
- Brevos gratisnivå skickar högst 300 mejl om dagen för hela Styrsam. En förening med 900 lägenheter kan ha fler som vill ha nyheter än så. Innan en stor förening börjar mejla nyheter behöver Styrsam en betald nivå hos Brevo, som räknas per mejl i månaden. Mejl över gränsen skickas inte, och nyheten syns ändå på sidan.

## Fem års historik i en stor förening

Databasen lämnar högst 1 000 rader per fråga. Appen hämtar därför långa listor i delar tills allt har kommit (`helaListan` i `src/live/data.ts`), och visar 25 rader i taget. På papper kommer alla rader med.

Provat i december 2026 med 1 608 dokument, 3 006 ärenden, över 4 000 fakturor och en logg på mer än 40 000 rader, mot databasens riktiga regler:

| Vad | Tid |
|---|---|
| 1 000 fakturor med attester | 3–4 ms |
| 1 000 rader långt ner i loggen | 28 ms |
| En sida i appen | ungefär 0,1 s |
| Dokument och avtal | 0,1 s, mot 0,9 s innan listan delades |
| Sök, som läser allt | 1,6 s |

`kontroller/stor.cjs` prövar samma sak i webbläsaren, på telefon och dator.
