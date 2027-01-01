# Säkerhetskopian

**Byggd och testad. Väntar på konto hos Hetzner och nycklar.**

Varje natt kopieras Styrsams databas och alla uppladdade filer från Supabase till en lagringsplats hos Hetzner i Helsingfors. Kopiorna är låsta i 90 dagar. Under den tiden kan ingen radera dem, inte ens vi och inte heller någon som har kommit över våra nycklar.

Varför det behövs:

- Supabases säkerhetskopior av databasen tar inte med de uppladdade filerna. Utan den här kopian finns protokoll, stadgar och fakturabilder bara på ett ställe.
- På gratisabonnemanget hos Supabase finns ingen säkerhetskopia att hämta. Pro (25 dollar i månaden) ger dagliga kopior av databasen i 7 dagar, men fortfarande inte filerna.

## Så fungerar den

- `.github/workflows/sakerhetskopia.yml` körs varje natt klockan 02.17 (03.17 på sommaren), och kan startas för hand under Actions.
- Databasen kopieras med `pg_dump` och kontrolleras: filen ska gå att läsa och innehålla dokument, fakturor, personer, inloggningarna och listan över filer.
- `scripts/sakerhetskopia.mjs` kopierar nya och ändrade filer och sparar databasen som `databas/<datum>.dump`.
- En fil som har raderats i Styrsam markeras som borttagen i kopian. Den gamla versionen låses i 90 dagar från raderingen, så att den går att få tillbaka.
- Efter 90 dagar tas gamla versioner och databaskopior bort för gott, så att personuppgifter inte sparas längre än så.
- Om mer än en femtedel av filerna verkar ha försvunnit på en natt markeras inget som borttaget, och körningen slutar med fel. Det är troligare att något är fel inställt än att föreningarna har raderat allt. Filer från en förening som har raderats på sidan Styrsams drift räknas inte dit: de markeras som borttagna och försvinner efter 90 dagar.
- Mejl som väntar på att skickas tas inte med. De innehåller privata länkar, och efter en återställning skulle de annars gå iväg en gång till.
- Numren som gör att en sparning tas emot en enda gång tas inte heller med. De tas bort inom en timme och behövs bara medan någon väntar på ett svar.
- Om körningen misslyckas skickar GitHub ett mejl till den som senast ändrade filen med körschemat.
- Inga filnamn och inget innehåll skrivs i loggen, bara antal.
- När kopian har lyckats sparas ett kvitto i databasen (`notera_sakerhetskopia`). Sidan Styrsams drift i appen visar när den senaste kopian lyckades, och blir röd om det gått mer än ett och ett halvt dygn. Misslyckas en körning efter att databasen gick att nå sparas det också.

Så länge nycklarna inte är inlagda misslyckas körningen varje natt och säger vad som saknas. GitHub mejlar då den som äger repot. Det är avsiktligt: en grön körning ska betyda att det finns en kopia.

## Att ställa in, en gång (ungefär 15 minuter)

**1. Hetzner**

1. Skaffa ett konto på hetzner.com och logga in i Hetzners konsol.
2. Skapa ett projekt, till exempel Styrsam.
3. Under Object Storage: skapa en lagringsplats (bucket).
   - Plats: Helsingfors (hel1).
   - Namn: till exempel `styrsam-kopia`.
   - Synlighet: privat.
   - **Slå på låsning (Object Lock).** Det går inte att göra i efterhand. Glöms det måste en ny lagringsplats skapas.
4. Skapa nycklar för S3 (S3 credentials). Hetzner visar den hemliga nyckeln en enda gång.
5. Anteckna adressen till lagringsplatsen. Den står i konsolen och ser ut ungefär som `https://hel1.your-objectstorage.com`.

Låsningens längd behöver du inte ställa in. Första natten sätter Styrsam den till 90 dagar i läget COMPLIANCE, där ingen kan häva den.

**2. Supabase**

1. Under Storage och sedan S3 Configuration: skapa en nyckel (New access key). Den ger tillgång till alla filer, så den ska bara finnas i GitHub.
2. Klicka på Connect högst upp och kopiera adressen under Session pooler. Den börjar med `postgresql://postgres.fjqwtrqaftunbqzinhss:` och slutar med `/postgres`. Byt ut `[YOUR-PASSWORD]` mot databasens lösenord. Om ingen vet lösenordet kan det bytas under Database och sedan Settings.

**3. GitHub**

Under Settings, Secrets and variables och Actions i Styrsams kodförråd:

Under fliken **Secrets**, som ingen kan läsa i efterhand:

| Namn | Innehåll |
| --- | --- |
| `SUPABASE_S3_KEY_ID` | Supabase-nyckelns id |
| `SUPABASE_S3_SECRET` | Supabase-nyckelns hemliga del |
| `SUPABASE_DB_URL` | Adressen till databasen, med lösenordet |
| `KOPIA_S3_KEY_ID` | Hetzner-nyckelns id |
| `KOPIA_S3_SECRET` | Hetzner-nyckelns hemliga del |

Under fliken **Variables**:

| Namn | Innehåll |
| --- | --- |
| `KOPIA_ENDPOINT` | Adressen till lagringsplatsen, till exempel `https://hel1.your-objectstorage.com` |
| `KOPIA_REGION` | `hel1` |
| `KOPIA_BUCKET` | Namnet på lagringsplatsen, till exempel `styrsam-kopia` |

Klistra aldrig in nycklarna i en chatt, ett mejl eller en fil i kodförrådet.

**4. Första körningen**

Under Actions, Säkerhetskopia, tryck Run workflow. Efter några minuter står det i sammanfattningen hur många filer som kopierades och att databasen är sparad. Står det något annat, läs felet i loggen. Felen är på svenska och säger vad som ska rättas.

## Att hämta tillbaka

Hämta kopian till en mapp på datorn, som den såg ut en viss dag:

```
KOPIA_ENDPOINT=… KOPIA_REGION=hel1 KOPIA_BUCKET=styrsam-kopia KOPIA_KEY_ID=… KOPIA_SECRET=… \
  node scripts/aterstall-kopia.mjs ./kopia 2027-03-14
```

Utan datum hämtas det senaste. Med datum hämtas varje fil som den var vid slutet av den dagen, även filer som har raderats efteråt, och databaskopian från den dagen.

**En enstaka fil** som har raderats av misstag: leta upp den under `kopia/filer/dokument/` med samma sökväg som i Styrsam och ladda upp den igen i Supabase under Storage. Raden i databasen finns kvar i papperskorgen, eller läggs tillbaka från databaskopian.

**Allt, efter en olycka:**

1. Skapa ett nytt projekt i Supabase i Stockholm och kör migreringarna, se README. Läggs kopian in utan migreringarna saknas en inställning som hör till en roll och inte till databasen. Kör då `alter role authenticator set pgrst.db_pre_request = 'public.fore_anrop'; notify pgrst, 'reload config';` i SQL Editor. Utan den kan en sparning göras två gånger när uppkopplingen bryts.
2. Lägg tillbaka uppgifterna från databaskopian:
   ```
   scripts/aterstall-databas.sh kopia/databas/<datum>.dump "<adressen till det nya projektet>"
   ```
   Adressen är den under Connect och Session pooler, med det nya projektets lösenord. Allt läggs in i en enda omgång, så går något fel ändras ingenting. Skriptet rör aldrig ett projekt som redan har föreningar. Det behöver Postgres 17 på datorn (`pg_restore` och `psql`).
3. Ladda upp filerna till lagringsplatsen `dokument` med samma sökvägar, till exempel med `aws s3 sync kopia/filer/dokument s3://dokument --endpoint-url https://<nytt-projekt>.storage.supabase.co/storage/v1/s3`.
4. Lägg in Brevos nyckel i Vault och Bergets nyckel bland funktionernas hemligheter igen, och driftsätt funktionerna, se README. Nycklar följer aldrig med i kopian.
5. Byt adress och publik nyckel i `.env.live` och lägg upp appen igen.
6. Titta under Raderade föreningar på sidan Styrsams drift. Har en förening raderats efter kopians dag är den tillbaka och ska raderas igen.

Alla loggar in en gång till. De privata länkarna till ärenden, boendesidan och kön fungerar som förut. Mejl som väntade när kopian togs skickas inte.

## Prova en gång i kvartalet

En kopia som aldrig har provats är ingen kopia. En gång i kvartalet:

1. Hämta kopian från förra veckan med `aterstall-kopia.mjs`.
2. Kontrollera att antalet filer stämmer ungefär med Styrsam och att några slumpvis valda pdf:er går att öppna.
3. Läs in databaskopian med `aterstall-databas.sh` i ett tomt testprojekt. Skriptet säger hur många föreningar, dokument och fakturor som kom tillbaka.
4. Skriv datum och resultat här nedan.

| Datum | Vem | Resultat |
| --- | --- | --- |
| 30 december 2026 | Claude | Databasdelen provad med påhittade uppgifter, från kopia till ny databas: 2 294 rader i 82 tabeller kom tillbaka precis som de var. Filerna och den riktiga kopian är inte provade än. |

## Kostnad

Hetzner tar 6,49 euro i månaden utan moms för upp till 1 TB. Det räcker för flera hundra föreningar.

## Kvar att förbättra

- Kopieringen körs på GitHubs servrar, som kan ligga utanför EU. Uppgifterna finns där bara medan körningen pågår och tas bort efteråt, men det står som en överföring i listan över underbiträden. Körningen bör flyttas till en server inom EU, till exempel hos Hetzner, när egen domän och värd finns.
- Databaskopian krypteras inte innan den skickas. Den går över krypterad anslutning till en låst lagringsplats. Kryptering med en nyckel som bara finns offline kan läggas till, men då måste någon förvara den nyckeln säkert.
