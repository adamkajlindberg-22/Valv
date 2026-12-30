# Registreringar från hemsidan

Formuläret Registrera föreningen på hemsidan sparar registreringar i tabellen `intresseanmalningar`. Bara den som driver Styrsam kan läsa dem, på sidan Styrsams drift i appen eller i Supabase. Länken Registrera föreningen finns överst på hemsidan, efter priset och i Prova utan konto, och leder till `#registrera`.

Hela flödet för en ny förening:

1. Föreningen registrerar sig med namn, organisationsnummer och den registrerandes namn, roll och e-post.
2. Vi kontrollerar hos Bolagsverket att personen sitter i styrelsen och om det är en firmatecknare.
3. Vi godkänner på sidan Styrsams drift. Föreningen läggs upp, provperioden startar, och vi får ett färdigt mejl med en länk till personen.
4. Personen öppnar länken, loggar in med en kod till sin e-post och bjuder in hela styrelsen på en gång under Styrelsen. Varje ledamot får en egen länk.
5. Idag påminner den som bjöd in om någon inte har tackat ja efter tre dagar. Skicka igen ger en ny länk, och den gamla slutar fungera.

Hemsidan lovar ett mejl inom två arbetsdagar. Titta därför minst varannan vardag.

## I appen

Den som är administratör ser nya registreringar under Meny, Styrsams drift, och på Idag när någon väntar. Där står allt från registreringen, hur många dagar den har väntat, och knapparna Godkänn och lägg upp föreningen och Avslå. Godkänn gör samma sak som `godkann_anmalan` nedan och visar mejlet färdigt att öppna i e-postprogrammet eller kopiera. Avslå markerar registreringen som hanterad utan att lägga upp föreningen, och inget mejl skickas. Det sparas vem som godkände eller avslog.

Administratörer läggs in i SQL Editor, med användarens id från Authentication, Users:

```sql
insert into public.styrsam_admin (user_id) values ('användarens-id');
```

Administratören ser driftläget, felen i appen, registreringarna och synpunkterna, men inget av föreningarnas fakturor, dokument, ärenden eller protokoll.

Fungerar inte länken för personen, eller är adressen fel, gör Ny länk på samma sida en ny. Den gamla slutar fungera.

Resten av den här texten behövs bara om appen inte går att använda.

## Läsa nya registreringar i databasen

Öppna SQL Editor i Supabase-projektet och kör:

```sql
select id, skapad, forening, orgnr, hushall, namn, roll, epost, telefon, meddelande
from public.intresseanmalningar
where hanterad is null
order by skapad desc;
```

## Kontrollera hos Bolagsverket

Sök på organisationsnumret i Bolagsverkets tjänst för att se föreningens styrelse och firmateckning. Kontrollera:

- att föreningen finns och har det namn som står i registreringen,
- att personen står som ledamot eller suppleant,
- om personen är firmatecknare, ensam eller i förening med andra.

Stämmer något inte, ring eller mejla personen innan föreningen läggs upp.

## Godkänna

Är personen ordförande räcker id:t:

```sql
select * from public.godkann_anmalan('id-från-listan');
```

Är personen kassör, sekreterare eller ledamot och firmatecknare enligt Bolagsverket:

```sql
select * from public.godkann_anmalan('id-från-listan', p_firmatecknare => true);
```

Valde personen Förvaltare eller Annat i formuläret anges rollen i styrelsen, till exempel `p_roll => 'ledamot'`. En samfällighet anges med `p_typ => 'samfallighet'`, och provperioden ändras med `p_prov_dagar` (1 till 90, 90 om inget anges, eftersom hemsidan lovar en provperiod till efter nästa styrelsemöte). Vet ni när styrelsen har sitt nästa möte kan ni ange en kortare period, till exempel en vecka efter mötet.

Kommandot:

- lägger upp föreningen som kontrollerad, med provperiod,
- skapar en inbjudan till personens e-postadress som gäller i 14 dagar och bara fungerar med den adressen,
- markerar registreringen som hanterad och kopplar den till föreningen,
- returnerar ett färdigt mejl i kolumnen `mejl`. Kopiera det och skicka det till adressen i kolumnen `epost`.

Den som inte är ordförande måste vara firmatecknare. Annars kan personen inte bjuda in resten av styrelsen, och kommandot stoppar. Ring i så fall och fråga vem som ska få länken, och be ordföranden registrera föreningen i stället.

Styrsam skickar inte mejlet av sig självt. Det är meningen: den som godkänner läser det först och skickar det från Styrsams egen e-post.

## Markera en registrering som hanterad utan att lägga upp föreningen

```sql
update public.intresseanmalningar set hanterad = now() where id = 'id-från-listan';
```

## Vad som sparas och hur länge

- Föreningens namn och organisationsnummer, antal hushåll, namn, roll, e-post och, om personen vill, telefon och ett meddelande.
- Styrsam är personuppgiftsansvarig för registreringarna, inte föreningen. Se `docs/fortroende/konsekvensbedomning.md`.
- En registrering raderas automatiskt efter tolv månader.
- Skickar någon samma förening två gånger uppdateras den första registreringen. En e-postadress kan registrera högst fem föreningar om dagen. Högst 30 registreringar tas emot i timmen, sedan får den som registrerar sig ett meddelande om att försöka igen om en stund.
