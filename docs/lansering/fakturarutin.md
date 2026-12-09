# Fakturarutin

Hur vi lägger upp föreningar, skickar fakturor och följer piloten. Allt i Styrsam följer av datumen: påminnelser, läsläge och vad styrelsen ser. Vi behöver bara markera när en faktura har skickats och när den är betald.

Funktionerna nedan körs i Supabase med servernyckeln, i SQL-redigeraren i Supabase. Appen kan aldrig anropa dem.

## Lägga upp en ny förening (piloten)

1. Kontrollera styrelsen och firmatecknarna hos Bolagsverket.
2. Kör, med föreningens namn, organisationsnummer, typ och antal dagars prov (högst 90):

   ```sql
   select * from public.admin_ny_forening('Brf Exempel', '769600-0000', 'brf', 60);
   ```

3. Svaret har en inbjudan. Skicka länken till ordföranden: `https://styrsam.se/?inbjudan=<inbjudan>`. Tills domänen pekar på appen är adressen `https://adamkajlindberg-22.github.io/Valv/?inbjudan=<inbjudan>`. Den gäller i 30 dagar och fungerar för en person.
4. När ordföranden har tackat ja bjuder ordföranden in resten av styrelsen under Styrelsen.

Ska provet gälla till dagen efter nästa styrelsemöte:

```sql
select public.forlang_prov('<föreningens id>', '2027-03-12');
```

## När en förening har beställt

Beställningarna syns här:

```sql
select f.namn, f.orgnr, a.hushall, a.pris_per_ar, a.leverans, a.mottagare, a.fakturaadress, a.referens,
       a.bestalld, a.bestalld_av_namn, a.villkor_version
from public.abonnemang a join public.foreningar f on f.id = a.forening_id
where a.bestalld is not null and a.faktura_forfaller is null;
```

1. Skicka fakturan från fakturaprogrammet, med OCR och bankgiro, inom en vecka. Belopp: `pris_per_ar` exklusive moms, plus 25 procent moms. 3 500 kr blir 4 375 kr att betala. Betalningstid 30 dagar.
2. Markera den i Styrsam:

   ```sql
   select public.markera_fakturerad('<föreningens id>', 'V-1001', 4375, current_date, current_date + 30);
   ```

## När betalningen har kommit

```sql
select public.markera_betald('<föreningens id>');
```

Svaret är dagen då året är betalt till. Styrsam öppnas direkt om det var i läsläge.

## Påminnelser

Kör varje måndag:

```sql
select f.namn, a.faktura_nummer, a.faktura_belopp, a.faktura_forfaller, current_date - a.faktura_forfaller as dagar_sen
from public.abonnemang a join public.foreningar f on f.id = a.forening_id
where a.faktura_forfaller < current_date and a.faktura_betald is null
order by a.faktura_forfaller;
```

| Dagar efter förfallodagen | Vad vi gör |
| --- | --- |
| 10 | Påminnelse från fakturaprogrammet, utan avgift |
| 30 | Mejl till ordföranden: fakturan är obetald, och efter 60 dagar blir Styrsam läsläge |
| 60 | Styrsam blir läsläge av sig självt. Ring ordföranden |

## Förnyelse

En månad innan `betald_till` skickas fakturan för nästa år, med förfallodag samma dag som `betald_till`. Kontrollera antalet hushåll med föreningen först. Markera den som ovan.

## Pilotens måndagslista

```sql
select * from public.pilot_lage();
```

Ring samma vecka:

- den förening där `senaste_besok` är mer än 14 dagar sedan, eller saknas,
- den förening där `lage` är `prov` och `prov_till` är inom 14 dagar.

För grind G2: räkna föreningarna med `aktiva_veckor_av_4` lika med 4. Minst hälften av piloterna ska ha det den 15 mars.

## En gång i månaden

```sql
select public.rensa_besok();
```

Tar bort besöksdagar äldre än 13 månader, så som biträdesavtalet lovar.
