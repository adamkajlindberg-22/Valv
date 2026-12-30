# Fakturarutin

Hur vi lägger upp föreningar, skickar fakturor och följer piloten. Allt i Styrsam följer av datumen: påminnelser, läsläge och vad styrelsen ser. Vi behöver bara markera när en faktura har skickats och när den är betald.

Allt görs i appen, under Meny och **Styrsams drift**. Bara den som är administratör ser sidan.

## Lägga upp en ny förening

1. Föreningen registrerar sig på hemsidan. Registreringen syns under **Nya registreringar**, och på Idag.
2. Kontrollera styrelsen och firmatecknarna hos Bolagsverket.
3. Välj **Godkänn och lägg upp föreningen**. Svaret är ett färdigt mejl med en länk som gäller i 7 dagar, för en person och bara med den e-postadressen.
4. När ordföranden har tackat ja bjuder ordföranden in resten av styrelsen under Styrelsen.

Ska provet gälla till dagen efter nästa styrelsemöte: öppna föreningen under **Föreningar och abonnemang** och välj **Ändra provperioden**. Högst 90 dagar från i dag.

## När en förening har beställt

Föreningen står överst under **Föreningar och abonnemang** med märket **Skicka fakturan**. Där står beloppet, adressen, referensen och hur fakturan ska skickas.

1. Skicka fakturan från fakturaprogrammet, med OCR och bankgiro, inom en vecka. Betalningstid 30 dagar.
2. Välj **Fakturan är skickad** och skriv fakturans nummer, datumen och antalet hushåll. Styrsam räknar ut beloppet med moms. Stämmer det inte med fakturan är det antalet hushåll som skiljer.

Blev något fel: välj **Rätta fakturan**.

## När betalningen har kommit

Välj **Betalningen har kommit**. Styrsam öppnas direkt om det var i läsläge. Ångra-tiden är till för att rätt förening ska bli betald, efteråt går det inte att ta tillbaka i appen.

## Påminnelser

En faktura som är sen har märket **Obetald**, och det står vad som ska göras.

| Dagar efter förfallodagen | Vad vi gör |
| --- | --- |
| 10 | Påminnelse från fakturaprogrammet, utan avgift |
| 30 | Mejl till ordföranden: fakturan är obetald, och efter 60 dagar blir Styrsam läsläge |
| 60 | Styrsam blir läsläge av sig självt. Ring ordföranden |

## Förnyelse

En månad innan året är slut får föreningen märket **Skicka fakturan** igen. Fråga föreningen om antalet hushåll först. Förfallodagen är föreslagen till samma dag som det nya året börjar.

## Uppsägning

Föreningen säger upp i appen, under Abonnemang. Det syns i listan med datum, vem som sade upp och vilken dag det slutar. Säger någon upp på telefon eller i mejl: be en ordförande eller firmatecknare göra det i appen, så att det blir rätt person och rätt dag. Kan de inte logga in: svara på mejlet med vilken dag abonnemanget slutar och hjälp dem in.

Efter sista dagen är Styrsam i läsläge. Föreningen kan läsa och ta ut allt i tolv månader, och beställa igen.

## Radering

Tolv månader efter att Styrsam har slutat ska allt raderas, eller tidigare om styrelsen har begärt det. Styrsam raderar aldrig något av sig självt. Det gör du på sidan Drift, och bara när databasen släpper fram det:

1. En månad innan mejlar Styrsam alla i styrelsen. Gick mejlet inte iväg får föreningen märket **Lämna besked**. Mejla eller ring då ordföranden och tryck på Jag har lämnat besked.
2. När dagen har kommit får föreningen märket **Ska raderas**. Tryck på Radera föreningen och skriv föreningens namn.
3. Styrsam tar bort allt som hör till föreningen, filerna, och kontona för dem som inte har uppdrag i en annan förening. Blir någon fil kvar står det under Raderade föreningar, med en knapp för att försöka igen.
4. Fakturorna som du har skickat till föreningen finns kvar i fakturaprogrammet. De är Styrsams egen bokföring och sparas i sju år.

En förening som provar eller betalar går inte att radera. Beställer föreningen igen, eller ångrar uppsägningen, stoppas raderingen.

## Pilotens måndagslista

Kör i Supabase, SQL Editor:

```sql
select * from public.pilot_lage();
```

Ring samma vecka:

- den förening där `senaste_besok` är mer än 14 dagar sedan, eller saknas,
- den förening där `lage` är `prov` och `prov_till` är inom 14 dagar.

För grind G2: räkna föreningarna med `aktiva_veckor_av_4` lika med 4. Minst hälften av piloterna ska ha det den 15 mars.

## Gallring

Med tillägget pg_cron påslaget (Database, Extensions) gallrar databasen själv varje natt: ärenden enligt sparreglerna (`rensa_gamla_arenden`), besöksdagar äldre än 13 månader (`rensa_besok`) och konton som aldrig bekräftats (`rensa_overifierade`). Migreringen `20261209120000_styrsam_granskning.sql` lägger in körningarna om pg_cron finns. Kontrollera att de finns med:

```sql
select jobname, schedule from cron.job where jobname like 'styrsam-%';
```

Saknas de, kör funktionerna för hand en gång i månaden:

```sql
select public.rensa_besok();
```

Tar bort besöksdagar äldre än 13 månader, så som biträdesavtalet lovar.
