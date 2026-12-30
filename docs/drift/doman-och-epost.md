# styrsam.se: domänen och e-posten

**Senast ändrad 28 december 2026.**

Domänen är köpt hos Loopia. Den här guiden kopplar den till två saker:

1. **Hemsidan och appen.** Hemsidan ska öppnas på styrsam.se och appen på styrsam.se/app/. Hemsidan och appen ligger tills vidare kvar hos GitHub Pages, se [Underbiträden](../fortroende/underbitraden.md).
2. **Inloggningskoderna.** De ska skickas från inloggning@styrsam.se via Brevo, en e-posttjänst i Frankrike. Utan en egen e-posttjänst får bara du själv koden. De du bjuder in får den inte, eftersom Supabases inbyggda e-post bara skickar till projektets eget team.

Någon egen brevlåda på domänen finns inte än. Den kan läggas till senare, till exempel hos Loopia.

Alla ändringar i DNS görs i **Loopia Kundzon**:
1. Logga in.
2. Klicka på **styrsam.se** i listan **Domännamn**.
3. Klicka på den blå knappen **DNS-editor**.

Ändringar i DNS börjar gälla inom några minuter och senast inom ett dygn.

**Klistra aldrig in lösenord eller nycklar i chatten.** De skrivs bara in hos Brevo och Supabase.

---

## Först: stäng av nya konton i Supabase

Det här beror inte på domänen och bör göras direkt. Kontrollen den 18 december visade att vem som helst kan skapa ett konto i projektet genom att anropa Supabase direkt, med e-post och lösenord. Appen gör aldrig det, men den som känner till adressen kan.

Ett sådant konto ser ingenting i Styrsam. Det har ingen roll i någon förening. Men Supabase skickar ett bekräftelsemejl till den adress som anges. När inloggningskoderna går från styrsam.se kan det användas för att skicka skräppost i ert namn.

1. Öppna projektet i Supabase och välj **Authentication** och sedan **Sign In / Providers**.
2. Stäng av **Allow new users to sign up**.
3. Spara.

Inbjudningarna fungerar som förut. Funktionen `ta-emot-inbjudan` skapar kontot med Supabases administratörsnyckel, och den påverkas inte av inställningen.

Att det gäller syns i inställningarna som Supabase visar öppet: där ska det stå `"disable_signup": true`.

---

## Del 0. Kontrollera att domänen är aktiv

Den 9 december svarade .se-registret att styrsam.se inte fanns. Det betyder oftast att registreringen inte är klar än.

1. Öppna **Domännamn** i Loopia Kundzon och kontrollera att styrsam.se står som aktiv.
2. Står den som obetald eller väntande, gör klart beställningen först.

Allt nedan förutsätter att domänen använder Loopias namnservrar, vilket den gör om du inte har ändrat något.

---

## Del 1. Bekräfta domänen hos GitHub

Gör det här först. Det hindrar att någon annan kopplar styrsam.se till sin egen sida hos GitHub.

1. Logga in på GitHub.
2. Klicka på din profilbild uppe till höger och sedan på **Settings**.
3. Välj **Pages** i menyn till vänster, under *Code, planning, and automation*.
4. Klicka på **Add a domain**, skriv `styrsam.se` och klicka på **Add domain**.
5. GitHub visar en TXT-post. Namnet börjar med `_github-pages-challenge-adamkajlindberg-22`, och värdet är en lång kod.
6. Gå till DNS-editorn hos Loopia och lägg till en subdomän med namnet `_github-pages-challenge-adamkajlindberg-22`.
7. Lägg en post under den nya subdomänen:
   - **Typ:** TXT
   - **Data:** koden från GitHub
8. Spara. Vänta några minuter och klicka sedan på **Verify** hos GitHub.

---

## Del 2. Peka styrsam.se mot appen

### Ta bort Loopias standardposter

I DNS-editorn finns subdomänerna **@** och **www**.

- Ta bort alla A-, AAAA- och CNAME-poster under **@** och under **www**. De pekar på Loopias parkeringssida.
- Finns en subdomän som heter **\*** (en stjärna), ta bort A-posterna där också. GitHub avråder från sådana poster.
- Rör inte posterna av typen MX och TXT, och inte heller **_dmarc**.

### Lägg till de nya posterna

**Under @**, lägg till fyra poster av typen **A**:

| Typ | Data |
| --- | --- |
| A | `185.199.108.153` |
| A | `185.199.109.153` |
| A | `185.199.110.153` |
| A | `185.199.111.153` |

Lägg också till fyra poster av typen **AAAA** under **@**:

| Typ | Data |
| --- | --- |
| AAAA | `2606:50c0:8000::153` |
| AAAA | `2606:50c0:8001::153` |
| AAAA | `2606:50c0:8002::153` |
| AAAA | `2606:50c0:8003::153` |

**Under www**, lägg till en enda post:

| Typ | Data |
| --- | --- |
| CNAME | `adamkajlindberg-22.github.io.` |

Spara, och säg till Claude att posterna är inlagda. Claude kopplar då domänen till appen i GitHub, väntar på HTTPS-certifikatet, slår på HTTPS och kontrollerar att allt fungerar.

Därefter leder den gamla adressen adamkajlindberg-22.github.io/Valv/ automatiskt till styrsam.se.

### Ändra i Supabase

När appen fungerar på styrsam.se:

1. Öppna projektet i Supabase och välj **Authentication** och sedan **URL Configuration**.
2. Ändra **Site URL** till `https://styrsam.se/app/`.
3. Lägg till `https://styrsam.se/**` under **Redirect URLs**. Den gamla adressen kan stå kvar tills vidare.
4. Ändra adressen i påminnelserna, se Del 4, steg 3.

### Det här märker användarna

- **Alla får logga in en gång till.** Inloggningen och inställningar som textstorlek och kvällsläge sparas per adress i webbläsaren.
- **Den som har appen på hemskärmen bör ta bort den och lägga till den igen** från styrsam.se.

---

## Del 3. Inloggningskoderna via Brevo

Brevo (Sendinblue SAS) är ett franskt bolag. Upp till 300 mejl om dagen är gratis, och inget kort behövs.

### 1. Skaffa konto

1. Gå till brevo.com och skaffa ett gratis konto.
2. Fyll i företagets uppgifter.
3. Hoppa över det som gäller nyhetsbrev och kontakter. Det används inte.

### 2. Lägg till domänen hos Brevo

1. Klicka på **Settings** längst ned till vänster och sedan på **Senders, Domains, IPs** och **Domains**.
2. Klicka på **Add a domain** och skriv `styrsam.se`.
3. Välj att lägga in posterna själv. Välj inte att Brevo loggar in hos Loopia åt dig.

Brevo visar då fyra poster.

### 3. Lägg in Brevos poster hos Loopia

| Post från Brevo | Subdomän hos Loopia | Typ | Data |
| --- | --- | --- | --- |
| Brevo code | **@** | TXT | Värdet Brevo visar, till exempel `brevo-code:…` |
| DKIM 1 | `brevo1._domainkey` (skapa subdomänen) | CNAME | Värdet Brevo visar |
| DKIM 2 | `brevo2._domainkey` (skapa subdomänen) | CNAME | Värdet Brevo visar |
| DMARC | `_dmarc` | TXT | Värdet Brevo visar, till exempel `v=DMARC1; p=none; rua=mailto:…` |

- **Finns subdomänen _dmarc redan, ändra den befintliga TXT-posten.** Lägg inte till en till. En domän får bara ha en DMARC-post, och finns det två gäller ingen av dem.
- **Brevo kan visa en enda DKIM-post av typen TXT** i stället för två CNAME. Byt i så fall till de två CNAME-posterna, som Brevo erbjuder. Loopia tar inte emot TXT-värden som är längre än 255 tecken.

När posterna är sparade, gå tillbaka till Brevo och klicka på **Authenticate this email domain**. Det kan ta en stund innan Brevo hittar posterna.

### 4. Avsändaren

1. Gå till **Senders**, klicka på **Add a sender** och fyll i:
   - **Namn:** `Styrsam`
   - **Adress:** `inloggning@styrsam.se`
2. När domänen är bekräftad brukar avsändaren godkännas direkt. Vill Brevo skicka en kod till adressen går det inte, eftersom det inte finns någon brevlåda. Säg till i så fall.

### 5. SMTP-nyckeln

1. Gå till **SMTP & API** och fliken **SMTP**.
2. Klicka på **Generate a new SMTP key** och ge den namnet `Supabase`.
3. Brevo visar:
   - servern, `smtp-relay.brevo.com`;
   - porten, `587`;
   - inloggningen;
   - nyckeln. Den visas bara en gång.

Låt fönstret vara öppet till nästa steg.

### 6. Koppla Brevo till Supabase

1. Öppna projektet i Supabase och välj **Authentication**, **Emails** och sedan **SMTP Settings**.
2. Slå på **Enable custom SMTP** och fyll i:

| Fält | Värde |
| --- | --- |
| Sender email | `inloggning@styrsam.se` |
| Sender name | `Styrsam` |
| Host | `smtp-relay.brevo.com` |
| Port number | `587` |
| Username | inloggningen från Brevo |
| Password | nyckeln från Brevo |

3. Spara.

Gör sedan två saker till i Supabase:

1. **Mejlmallarna.** Under **Emails** och **Templates**:
   - Klistra in `supabase/templates/inloggningskod.html` i mallen **Magic Link**.
   - Klistra in `supabase/templates/forsta-inloggningen.html` i mallen **Confirm signup**.
   - Sätt ämnesraden till `Din kod till Styrsam` i båda.
   - Klistra in `supabase/templates/byt-adress.html` i mallen **Change Email Address** och sätt ämnesraden till `Din kod för att byta adress i Styrsam`. Den används när någon byter adress under Inställningar, och går till både den gamla och den nya.
   - Kontrollera under **Sign In / Providers**, **Email**, att **Secure email change** är på. Då krävs koden från båda adresserna, så att ingen kan ta över ett konto från en olåst telefon.
2. **Gränsen för antal mejl.** Under **Rate Limits**, höj gränsen för mejl i timmen till 100. Supabase sätter en låg gräns när en egen e-posttjänst kopplas in.

### 7. Prova

1. Logga ut ur appen och logga in igen med din egen adress.
2. Kontrollera tre saker:
   - mejlet kommer från Styrsam, inloggning@styrsam.se;
   - det hamnar i inkorgen och inte bland skräpposten;
   - koden fungerar.
3. Bjud in en testadress och se att den också får sin kod.
4. Byt adress på testkontot under Inställningar och se att det kommer en kod till båda adresserna.

---

## Del 4. Påminnelserna

Styrsam kan mejla en ledamot på måndagar när något väntar, och samma dag som en faktura spärras. Mejlen innehåller bara hur mycket som väntar och en länk till appen. De skickas av databasen genom Brevo.

Påminnelserna är avstängda tills nyckeln i steg 2 finns. Gör Del 3 först, så att domänen och avsändaren är godkända hos Brevo.

### 1. Skapa en API-nyckel hos Brevo

1. Gå till **SMTP & API** hos Brevo och fliken **API Keys**.
2. Klicka på **Generate a new API key** och ge den namnet `Styrsam påminnelser`.
3. Kopiera nyckeln. Den visas bara en gång. Det är en annan nyckel än SMTP-nyckeln i Del 3.

### 2. Lägg nyckeln i Supabase Vault

1. Öppna projektet i Supabase och välj **SQL Editor**.
2. Kör raden nedan, med nyckeln från Brevo i stället för texten inom citattecknen:

```sql
select vault.create_secret('NYCKELN FRÅN BREVO', 'brevo_api_key');
```

Nyckeln sparas krypterad. Den ska aldrig stå i koden, i GitHub eller i chatten.

### 3. Kontrollera adressen i mejlen

Länken i mejlen ska gå till appen. Från början står adressen hos GitHub. När styrsam.se är kopplad kör du:

```sql
update public.brev_installningar set varde = 'https://styrsam.se/app/' where nyckel = 'app_adress';
```

### 4. Prova

Kör i SQL Editor:

```sql
select public.skicka_veckobrev(true);  -- räknar bara hur många som skulle få ett mejl
select public.skicka_veckobrev();      -- skickar
```

Titta sedan på sidan **Styrsams drift** i appen, under **Mejlkön**. Där står hur många mejl som väntar, hur många som har gått det senaste dygnet och vad Brevo svarade om något gick fel.

- **Schemat.** Veckobrevet går på måndagar klockan sex UTC, alltså sju på morgonen svensk vintertid och åtta på sommaren.
- **Stänga av allt.** Ta bort nyckeln ur Vault, så skickas ingenting.
- **Var och en väljer själv.** En ledamot stänger av sina mejl under Meny i appen.

---

## Del 5. Mejlkön och gränsen för antal mejl

Alla mejl från Styrsam, utom inloggningskoderna, läggs i en kö i databasen. Kön skickar direkt när det går. Svarar inte Brevo försöker den igen, glesare och glesare. Ett mejl räknas som framme först när Brevo har tagit emot det.

**Två gränser styr kön.** De står i tabellen `brev_installningar`:

| Nyckel | Från början | Betyder |
| --- | --- | --- |
| `mejl_per_dygn` | 300 | Så många mejl Brevo tillåter på ett dygn. |
| `mejl_till_koder` | 60 | Så många som alltid hålls lediga för inloggningskoderna. |

Kön använder alltså högst 240 mejl på ett dygn, och nyheter till de boende högst 192 av dem. En nyhet till 900 boende tar då fem dagar, och det står på sidan när styrelsen publicerar.

**När ni köper fler mejl hos Brevo**, ändra gränsen till det nya antalet:

```sql
update public.brev_installningar set varde = '5000' where nyckel = 'mejl_per_dygn';
```

Gör det innan en stor förening börjar använda nyhetsmejlen.

**Det här betyder svaren från Brevo:**

- **401.** Nyckeln är fel, eller så har Brevo spärrat adressen som databasen ringer från. Gå till **Security** och **Authorized IPs** hos Brevo och stäng av **Block unknown IP addresses**. Supabase byter adress ibland, så en lista med tillåtna adresser fungerar inte.
- **402.** Mejlen är slut för dagen, eller så är kontot inte aktiverat än.
- **429.** För många på en gång. Kön väntar och försöker igen av sig själv.
- **400.** Mottagarens adress är felskriven, eller så är avsändaren inte godkänd.

Vid 401, 402 och 429 väntar hela kön en halvtimme i taget. Inget mejl försvinner. Ett mejl till en person försöker i tre dagar, veckobrevet i två dagar och en nyhet i tio dagar.

---

## Senare

- **Skärp DMARC.** När inloggningsmejlen har fungerat i några veckor, ändra `p=none` till `p=quarantine` och längre fram till `p=reject`. Då stoppas förfalskade mejl i Styrsams namn. Det är ett av skydden i konsekvensbedömningen.
- **Egen brevlåda.** Till exempel hej@styrsam.se hos Loopia, för 79 kronor i månaden exklusive moms. Då kan DMARC-rapporterna också skickas dit.
- **Flytta hemsidan och appen till en värd inom EU**, till exempel statichost.eu, om ni vill det längre fram. Det kräver bara att posterna under @ och www byts, och att listan över underbiträden ändras.
