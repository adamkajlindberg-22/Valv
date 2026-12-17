# Synpunkter från appen

Sidan Tyck till om Styrsam i appen sparar det användarna skriver i tabellen `synpunkter`. Ingen kan läsa den från appen, inte heller styrelsen eller den som skrev. Bara Styrsam läser den, i Supabase. Ingenting skickas när en synpunkt kommer in, så listan måste läsas för hand.

Appen lovar svar till den som har kryssat i Jag vill ha svar. Titta därför minst en gång i veckan, och oftare under en pilot.

## Läsa nya synpunkter

Öppna SQL Editor i Supabase-projektet och kör:

```sql
select s.skapad, f.namn as forening, p.namn, s.roll, s.sida, s.vill_ha_svar, s.text, p.epost
from public.synpunkter s
join public.foreningar f on f.id = s.forening_id
left join public.personer p on p.id = s.person_id
order by s.skapad desc
limit 50;
```

Kolumnen `sida` säger vilken del av Styrsam synpunkten gäller, till exempel fakturor eller möten. `roll` är personens roll när synpunkten skrevs.

## Svara

Den som har `vill_ha_svar = true` väntar på svar. Skriv till adressen i kolumnen `epost`, från Styrsams egen e-post. Styrsam skickar inget svar av sig självt. Svara också när svaret är att vi inte tänker ändra något, och säg varför.

## Ta bort

En synpunkt som är äldre än två år tas bort nästa gång någon skriver en ny. Kommer inga nya tar du bort de gamla själv:

```sql
delete from public.synpunkter where skapad < now() - interval '24 months';
```

Har någon skrivit ett personnummer eller uppgifter om en enskild medlem tar du bort synpunkten direkt, när du har antecknat vad den gällde utan de uppgifterna:

```sql
delete from public.synpunkter where id = 'synpunktens id';
```

## Att tänka på

- Styrsam är personuppgiftsansvarig för synpunkterna, inte föreningen. Se `docs/fortroende/konsekvensbedomning.md`.
- Synpunkterna följer inte med i föreningens export, och de raderas om föreningen raderas.
- En person kan skicka högst tio synpunkter per dygn.
- I Prova utan konto sparas ingenting. Där stannar synpunkten i webbläsaren.
