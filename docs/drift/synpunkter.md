# Synpunkter från appen

Det användarna skriver på sidan Tyck till om Styrsam visas för den som driver Styrsam, under **Meny** och **Styrsams drift**. Styrelsen kan inte läsa synpunkterna, inte heller den som skrev dem. Inget mejl skickas när en synpunkt kommer in, så titta på sidan minst en gång i veckan, och oftare under en pilot.

Där står när synpunkten skrevs, vilken förening och roll den kommer från, vilken del av Styrsam den gäller och vad personen skrev. Sidan visar de senaste 60 dagarna.

## Svara

Appen lovar svar till den som har kryssat i Jag vill ha svar. Vid de synpunkterna finns en länk som öppnar ett mejl till personen. Svara från Styrsams egen e-post, också när svaret är att vi inte tänker ändra något, och säg varför. Den som inte har bett om svar visas utan e-postadress.

## Ta bort

Synpunkter tas bort automatiskt efter två år, av jobbet `styrsam-rensa-egna` varje natt.

Har någon skrivit ett personnummer eller uppgifter om en enskild medlem tar du bort synpunkten direkt, när du har antecknat vad den gällde utan de uppgifterna. Öppna SQL Editor i Supabase:

```sql
select id, skapad, text from public.synpunkter order by skapad desc limit 50;
delete from public.synpunkter where id = 'synpunktens id';
```

## Att tänka på

- Styrsam är personuppgiftsansvarig för synpunkterna, inte föreningen. Se `docs/fortroende/konsekvensbedomning.md`.
- Synpunkterna följer inte med i föreningens export, och de raderas om föreningen raderas.
- En person kan skicka högst tio synpunkter per dygn.
- I Prova utan konto sparas ingenting. Där stannar synpunkten i webbläsaren.
