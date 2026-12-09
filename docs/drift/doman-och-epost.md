# styrsam.se: domänen och e-posten

**Senast ändrad 9 december 2026.**

Domänen är köpt hos Loopia. Den här guiden kopplar den till två saker:

1. **Appen.** Den ska öppnas på styrsam.se. Tills vidare ligger den kvar hos GitHub Pages. Den flyttas till en värd inom EU före den första pilotföreningen, se [Underbiträden](../fortroende/underbitraden.md).
2. **Inloggningskoderna.** De ska skickas från inloggning@styrsam.se via Brevo, en e-posttjänst i Frankrike. Utan en egen e-posttjänst får bara du själv koden. De du bjuder in får den inte, eftersom Supabases inbyggda e-post bara skickar till projektets eget team.

Någon egen brevlåda på domänen finns inte än. Den kan läggas till senare, till exempel hos Loopia.

Alla ändringar i DNS görs i **Loopia Kundzon**:
1. Logga in.
2. Klicka på **styrsam.se** i listan **Domännamn**.
3. Klicka på den blå knappen **DNS-editor**.

Ändringar i DNS börjar gälla inom några minuter och senast inom ett dygn.

**Klistra aldrig in lösenord eller nycklar i chatten.** De skrivs bara in hos Brevo och Supabase.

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
2. Ändra **Site URL** till `https://styrsam.se`.
3. Lägg till `https://styrsam.se/**` under **Redirect URLs**. Den gamla adressen kan stå kvar tills vidare.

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
2. **Gränsen för antal mejl.** Under **Rate Limits**, höj gränsen för mejl i timmen till 100. Supabase sätter en låg gräns när en egen e-posttjänst kopplas in.

### 7. Prova

1. Logga ut ur appen och logga in igen med din egen adress.
2. Kontrollera tre saker:
   - mejlet kommer från Styrsam, inloggning@styrsam.se;
   - det hamnar i inkorgen och inte bland skräpposten;
   - koden fungerar.
3. Bjud in en testadress och se att den också får sin kod.

---

## Senare

- **Skärp DMARC.** När inloggningsmejlen har fungerat i några veckor, ändra `p=none` till `p=quarantine` och längre fram till `p=reject`. Då stoppas förfalskade mejl i Styrsams namn. Det är ett av skydden i konsekvensbedömningen.
- **Egen brevlåda.** Till exempel hej@styrsam.se hos Loopia, för 79 kronor i månaden exklusive moms. Då kan DMARC-rapporterna också skickas dit.
- **Flytta appen till en värd inom EU** före den första pilotföreningen, till exempel statichost.eu. Det kräver bara att posterna under @ och www byts.
