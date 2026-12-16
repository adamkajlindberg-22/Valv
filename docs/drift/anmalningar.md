# Anmälningar från hemsidan

Formuläret under Kom igång på hemsidan sparar anmälningar i tabellen `intresseanmalningar`. Ingen kan läsa den från appen eller hemsidan, bara Styrsam i Supabase.

## Läsa nya anmälningar

Öppna SQL Editor i Supabase-projektet och kör:

```sql
select skapad, forening, hushall, namn, roll, epost, telefon, meddelande
from public.intresseanmalningar
where hanterad is null
order by skapad desc;
```

Hemsidan lovar svar inom två arbetsdagar. Titta därför minst varannan vardag.

## Markera en anmälan som hanterad

```sql
update public.intresseanmalningar set hanterad = now() where epost = 'adressen@exempel.se';
```

## Vad som sparas och hur länge

- Föreningens namn, antal hushåll, namn, roll, e-post och, om personen vill, telefon och ett meddelande.
- Styrsam är personuppgiftsansvarig för anmälningarna, inte föreningen. Se `docs/fortroende/konsekvensbedomning.md`.
- En anmälan raderas automatiskt efter tolv månader, nästa gång någon anmäler sig.
- Samma e-postadress sparas en gång per dag. Högst 30 anmälningar tas emot i timmen, sedan får den som anmäler sig ett meddelande om att försöka igen om en stund.

## När föreningen ska läggas upp

Kontrollera i Bolagsverkets register att den som anmälde sitter i styrelsen, eller ring föreningens ordförande. Lägg sedan upp föreningen som vanligt med `admin_ny_forening`.
