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
