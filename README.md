# Valv

Styrelsens digitala kansli för bostadsrätts- och samfällighetsföreningar. Allt om vad Valv är och ska bli står i huvuddokumentet *Valv: huvuddokument*; den här koden är steg 1–3 i dess byggordning.

## Vad som finns

| Del | Var | Status |
| --- | --- | --- |
| Designsystem och rörelsesystem | `src/index.css`, `src/motion.ts`, `src/ui.tsx` | Klart. Visas på sidan `#designsystem` |
| Skal: sidomeny på dator och surfplatta, tre knappar på mobil | `src/Shell.tsx` | Klart |
| Skärmar med exempeldata för Brf Linden | `src/screens/` | Klickbar prototyp, ingen backend |
| Databas med radnivåskydd och loggning | `supabase/migrations/` | Klart och testat |
| Test: förening A ser aldrig förening B | `supabase/tests/rls_test.sql` | 10 kontroller, alla gröna |

Skärmar: inloggning med BankID (simulerad), Idag, Möten med inspelning och protokollutkast, Justering med sigill, Föreningens minne med Fråga Valv, Huset, Ekonomi med Bedrägerivakten, Medlemmar med utskick, Årshjulet och Meny. Sidan väljs med adressens `#`, till exempel `#moten`.

## Kom igång

```bash
npm install
npm run dev        # utvecklingsserver
npm run build      # bygger till dist/, fungerar från vilken sökväg som helst
DATABASE_URL=postgres://localhost/valvtest npm run test:db
```

`test:db` kör migreringen och testet mot en tom Postgres. Skriptet lägger först in `supabase/tests/lokal_supabase_shim.sql`, som efterliknar Supabase. Mot ett riktigt Supabase-projekt körs bara migreringen, med `supabase db push`.

## Val som gjorts

- **Byggt i kod, inte i Lovable.** React, Vite, Tailwind 4 och Motion (Framer Motion). Koden kan läggas i GitHub och kopplas till Lovable senare om ni vill.
- **Typsnitten ligger i appen** (Fontsource), inte hos Google, så inga besökardata lämnar EU.
- **Läsa och skriva skiljs åt.** Alla med aktiv roll läser. Bara ledamöter och suppleanter skriver. Revisor, förvaltare och valberedning läser. Roller ändras bara av ordförande eller firmatecknare.
- **Mandattid styr behörigheten.** När `mandat_till` har passerat försvinner åtkomsten automatiskt.
- **Personnummer** sparas bara som HMAC (`personnummer_hash`), sätts av servern efter BankID och kan inte läsas av inloggade användare.
- **Loggen** sparar vem, vad, när och vilka fält som ändrades, aldrig värdena. Den går inte att ändra eller radera.
- **Justerade protokoll är låsta** i databasen.

## Nästa steg

1. Supabase-projekt i EU-region, kör migreringen och koppla appen till riktig data.
2. Inloggning med e-postkod i testläge, sedan BankID via Criipto eller Signicat.
3. Importhjälpen och Fråga Valv mot riktiga dokument (Claude via API, svar med källa).
4. Mötesrummet med riktig ljudinspelning och tal till text.
