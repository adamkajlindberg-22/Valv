# Styrsam

Styrelsens digitala kansli för bostadsrätts- och samfällighetsföreningar. Allt om vad Styrsam är och ska bli står i huvuddokumentet *Styrsam: huvuddokument*; den här koden är steg 1–3 i dess byggordning, plus det som kom fram i genomgången 8 december 2026.

## Vad som finns

| Del | Var | Status |
| --- | --- | --- |
| Designsystem och rörelsesystem | `src/index.css`, `src/motion.ts`, `src/ui.tsx` | Klart. Visas på sidan `#designsystem` |
| Skal: sidomeny på dator och surfplatta, tre knappar på mobil | `src/Shell.tsx` | Klart |
| Skärmar med exempeldata för Brf Linden | `src/screens/` | Klickbar prototyp, ingen backend |
| Databas med radnivåskydd och loggning | `supabase/migrations/` (tjugo migreringar) | Klart och testat |
| Test av radnivåskydd och säkerhet | `supabase/tests/rls_test.sql` | 41 kontroller, alla gröna |
| Språkvakten: texter och former följer reglerna | `scripts/sprakvakt.mjs` | Alla sidor på dator och mobil |
| Avläsning av fakturor i webbläsaren | `src/live/avlas/`, `scripts/avlas.test.mjs` | 14 tester av reglerna. Prövad på en pdf och på efterliknade foton, inte på riktiga mobilfoton |

Skärmar: inloggning med BankID (simulerad), Idag, Möten med inspelning och protokollutkast, Justering med sigill, Föreningens minne med Fråga Styrsam, Huset, Ekonomi med Bedrägerivakten och attest mot avtalen, Räntekollen och nyckeltal, Föreningsprofilen för mäklare och banker, Medlemmar med utskick, Ärenden från medlemmarna, Bostadsrättsregistret 2027, Kopplingar, Stämman med motioner och röstning hemifrån, Årsredovisningen med K3, Avtalen med uppsägning och anonym jämförelse, Offerter som jämförs på vad en vanlig vinter kostar, Köp och försäljning med medlemsprövning, pantsättningar och bevakning av avgifter, Kom igång på en kväll, Måndagsbrevet, Årshjulet med överlämning och Meny med instruktion för hemskärmen. Medlemmarnas formulär för ärenden ligger på `#lamna` och visas utan styrelsens meny. Sidan väljs med adressens `#`, till exempel `#moten`.

## Migreringar

1. `20261208000000_valv_grund.sql`: föreningar, personer, roller, möten, protokoll, dokument, ekonomi, loggen.
2. `20261208010000_valv_arenden_lan_profil.sql`: ärenden med AI-förslag och källor, lån och nyckeltal, föreningsprofilen med tidsbegränsade länkar (bara hashvärdet sparas), leverantörskontroller och kopplingar.
3. `20261208020000_valv_sakerhet.sql`: rättelser från säkerhetsgranskningen. Ett organisationsnummer kan inte kapas (föreningen är overifierad tills BankID-firmatecknare bekräftat), justering kan bara registreras av servern efter BankID, roller ges bara via inbjudan, en förening kan aldrig bli utan ordförande, rader kan inte peka in i en annan förening, och föreningar och personer kan raderas helt (GDPR).
4. `20261208030000_valv_stamma_formular.sql`: stämman med motioner, fullmakter (högst ett år) och hemlig röstning, där rösterna bara registreras av servern efter BankID och styrelsen bara ser resultatet. Komponenter för K3. Medlemmarnas formulär, som kan anropas utan inloggning med föreningens nyckel och tar emot högst 30 meddelanden i timmen.
5. `20261208040000_valv_avtal_jamforelse.sql`: avtalens kategori, pris per år och uppsägning. Föreningen väljer själv att dela sina priser (avstängt från början). `jamfor_avtal` visar bara kvartiler per kvadratmeter, bara för den som själv delar, och bara när minst fem andra verifierade föreningar finns med.
6. `20261208050000_valv_overlatelser_pant.sql`: köp och försäljning med medlemsprövning. Beslutet registreras bara av servern efter BankID från två ordinarie ledamöter med pågående mandat, och är sedan låst. Pantsättningar och avgifter, och `pant_att_varna` som visar när banken ska underrättas om obetalda avgifter (bostadsrättslagen 7 kap. 31 §).
7. `20261208060000_valv_attest_offerter.sql`: fakturor och attester. Bara ordinarie ledamöter attesterar, över attestgränsen krävs två olika personer, och en attesterad faktura kan inte ändras. En faktura till ett nytt bankgiro spärras tills någon har ringt leverantören på avtalets nummer, och första betalningen dit kräver alltid två attester. Leverantörens bankgiro kan bara ändras på det sättet. Offertförfrågningar där offerterna syns först efter sista svarsdagen, för alla samtidigt, och där sista svarsdagen inte kan flyttas.
8. `20261208070000_valv_harda_rattigheter.sql`: det Supabases egen granskning hittade när databasen lades upp. Ingen inloggad kan tömma en tabell (det skulle gå förbi radnivåskyddet), skriva i vyerna eller anropa triggerfunktionerna. Index på alla främmande nycklar, så att radering av en förening eller en person går snabbt.
9. `20261208080000_valv_arenden_avslut.sql`: styrelsen avslutar medlemmarnas ärenden. Databasen sätter själv dagen och vem som avslutade, så att rensningen efter två år räknas från rätt dag. Det medlemmen skrev, och vem som skrev det, går inte att ändra i efterhand. Formuläret får visa föreningens namn för rätt nyckel, och inget annat.
10. `20261208090000_valv_inbjudan.sql`: styrelsen bjuder in sina ledamöter. Den som har länken ser bara föreningens namn, rollen och sista dagen. Servern låser inbjudan till den första e-postadressen som skrivs in, och bara den som är inloggad med just den adressen kan tacka ja. Den som är ny i Styrsam får sin profil i samma steg.
11. `20261208100000_valv_abonnemang.sql`: abonnemang och provperiod. Varje ny förening får 60 dagars prov. Läget (prov, beställd, fakturerad, aktiv, obetald, läsläge) räknas ur datumen, och i läsläge stoppar databasen alla ändringar utom beställning, inbjudan, att avsluta uppdrag och medlemmarnas formulär. Allt kan alltid läsas och tas ut. Ordföranden eller en firmatecknare beställer, och databasen sparar vem, när och vilken version av villkoren. Vi markerar fakturor och betalningar med servernyckeln. `admin_ny_forening` lägger upp en förening med inbjudan till ordföranden, `pilot_lage` visar vilka piloter som använder Styrsam, och besöksdagar raderas efter 13 månader. Ordföranden kan avsluta en avgående ledamots uppdrag.
12. `20261208110000_valv_pris_exkl_moms.sql`: priset anges exklusive moms, eftersom Styrsam säljs till föreningar: 1 500, 3 500, 7 000 och 12 000 kr per år. Momsen läggs till på fakturan, och `faktura_belopp` är beloppet att betala med moms.
13. `20261208120000_valv_dokument_fakturor_svar.sql`: den privata lagringsplatsen `dokument` (pdf och foton, högst 20 MB) och dokumentarkivet, där varje rad bara kan peka på en fil i föreningens egen mapp. Fakturor som styrelsen lägger in själv med `lagg_in_faktura`, med foto, samma granskning av bankgirot som förvaltarens fakturor och regeln att den som lade in en faktura inte attesterar den. Svar till medlemmen med `svara_arende`: vad som svarades, hur, när och av vem. Styrsam skickar inte svaret själv.
14. `20261208130000_valv_granskning.sql`: rättelser efter granskningen. Den som lade in en faktura kan inte heller häva spärren på ett nytt bankgiro, ett svar till en medlem skrivs inte över, vem som laddade upp ett dokument kan inte anges av någon annan, sökvägar med `..` stoppas, bilden av en faktura kan inte tas bort så länge fakturan finns, och `spara_dokument` sparar ett dokument och dess avtal i ett steg.
15. `20261209100000_valv_dokumentskydd.sql`: papperskorg för dokument. Ingen raderar ett dokument direkt. `kasta_dokument` lägger det i papperskorgen, `aterstall_dokument` lägger tillbaka det, och `radera_dokument` raderar för gott först när två olika personer i styrelsen har sagt ja. Protokoll, stadgar och årsredovisningar kan bara läggas i papperskorgen det första dygnet. Filen kan bara tas bort ur lagringen när raden är raderad. Ett beslut kan peka på protokollet där det står, med paragraf.
16. `20261209110000_styrsam_namn.sql`: produkten heter Styrsam. Två felmeddelanden i `bestall` och `lagg_in_faktura` som nämnde det gamla namnet skrivs om, och inget annat i funktionerna ändras.
17. `20261209120000_styrsam_granskning.sql`: rättelser efter helhetsgranskningen. `skapa_forening` kan inte längre anropas från appen. Abonnemanget för en annan förening går inte att läsa. En inbjudan gäller bara den e-postadress den skickades till, och `inbjudan_info` visar vem som bjöd in. Ordföranden och firmatecknarna beställer fritt, och en annan ordinarie ledamot beställer med hänvisning till ett styrelsebeslut, som sparas i `abonnemang.bestallt_enligt`. Styrelsen väljer om suppleanter får attestera. I läsläge fungerar attest och svar till medlemmar 30 dagar till (`respit_till`). Styrelsen kan byta formulärets länk (`ny_formularnyckel`) och lägga in jourtelefon och förvaltare, som formuläret visar (`formular_info`). Gallringen schemaläggs med pg_cron när det finns. Priserna följer nya steg: 1 600, 2 800, 4 000, 5 600, 7 200 och 9 600 kronor om året för bostadsrättsföreningar, och 1 200, 2 400 och 3 600 kronor för samfälligheter, exklusive moms.
18. `20261210100000_styrsam_betala_leverantorer_aret.sql`: betalningen, leverantörerna och årets uppgifter. En faktura får OCR-nummer eller meddelande. `faktura_betald` markerar en attesterad faktura som betald, med vem och när, och samma person kan ångra i sju dagar. Föreningen svarar på om styrelsen betalar själv eller om förvaltaren gör det. `foresla_leverantor` lägger in en leverantör med bankgiro, och bankgirot gäller först när en annan ledamot som får attestera har godkänt det med `godkann_leverantor`. Årets uppgifter läggs in av styrelsen, och bara `arshjul_klart` bockar av och flyttar fram dagen.
19. `20261210110000_styrsam_paminnelser.sql`: påminnelser med e-post. `veckobrev_rader` räknar vad som väntar på var och en, med samma regler som Idag. `skicka_veckobrev` körs på måndagar och lämnar mejlen till Brevo med pg_net, och en spärrad faktura ger ett mejl samma dag till dem som kan kontrollera bankgirot. Mejlen innehåller bara antal och en länk. Nyckeln läses ur Vault (`brevo_api_key`), och utan den skickas ingenting. Var och en stänger av sina mejl med `satt_paminnelser`. Loggen `brev_logg` hindrar dubbla mejl och rensas efter 90 dagar.
20. `20261210120000_styrsam_pg_net_schema.sql`: flyttar tillägget pg_net från schemat `public` till `extensions`, som Supabases säkerhetsgranskning vill ha det. Gör ingenting där tillägget saknas.
21. `20261215100000_styrsam_attestregler.sql`: attestreglerna ändras av två. `foresla_attestregler` tar en ny beloppsgräns i hela kronor, om suppleanter får attestera och var beslutet står, och bara från en ordinarie ledamot. `godkann_attestregler` kräver en annan ordinarie ledamot och ett förslag som är högst 30 dagar gammalt, och sparar de gamla reglerna i `historik`. `avvisa_attestregler` tar bort förslaget. Tabellen går inte att ändra direkt, och i läsläge går inget av det.
22. `20261216100000_styrsam_avvisa_och_roller.sql`: en faktura som är fel avvisas med ett skäl (`avvisa_faktura`), av den som lade in den eller en ledamot som får attestera. Ett samtal till leverantören släpper en spärrad faktura, men leverantörens kända bankgiro byts först när en annan ledamot säger ja, och samtalet sparar vem som ringde. Suppleanter raderar inte dokument, byter inte formulärets länk och ändrar inte jour, förvaltare eller vem som betalar. Den som är ansvarig för ett beslut sitter i styrelsen, och bara den eller en ordinarie ledamot bockar av det. Formuläret säger om styrelsen kan svara via Styrsam. Årets uppgifter kan komma tillbaka varje månad eller kvartal. Stämman sparar kallelsetiden enligt stadgarna och vem som lämnade en motion.
23. `20261217100000_styrsam_bedrageriskydd.sql`: skydd mot bluffakturor, efter Brås rapport om bostadsrättsföreningar (mars 2026). Varje faktura säger vad den gäller (`grund`: ett avtal, ett beslut, vem i styrelsen som beställde eller vet inte), och vet ingen det spärras fakturan (`sparr_typ` `okand_grund`) tills någon svarar med `ange_grund`. Fakturor från samma leverantör inom 30 dagar som var och en är 40–100 procent av attestgränsen räknas ihop i `rakna_attester`, så att en stor faktura som delas upp kräver två attester. `misstankt_bedrageri` avvisar en faktura, spärrar leverantören (eller bara bankgirot om det var ett okänt bankgiro i en känd leverantörs namn) och skapar en rapport. När en annan ordinarie ledamot bekräftar med `bekrafta_bedrageri` läggs bankgironumret i `varnade_bankgiron`, som ingen kan läsa och som bara innehåller numret. En ny faktura till ett varnat bankgiro spärras i alla föreningar. `hav_blockering` häver en spärrad leverantör, av en annan ordinarie ledamot än den som spärrade.
24. `20261218100000_styrsam_skydd_och_stod.sql`: leverantörens telefonnummer från avtalet (`satt_leverantor_telefon`), visas vid en spärrad faktura. Behörigheter utanför Styrsam i `behorigheter`, inlagda med `lagg_till_behorighet` och bekräftade borttagna av någon annan än den som hade dem med `ta_bort_behorighet`. Jäv i `jav` och `javsdeklarationer` via `lamna_javsdeklaration`, och `prova_attest` stoppar attest från den som har anmält jäv mot leverantören. `rutin_lasningar` sparar vem som har läst vilken version av rutinen mot bedrägerier (`las_rutin`).

## Riktigt läge

Med ett Supabase-projekt kopplat byggs den riktiga appen i stället för prototypen: inloggning med kod till e-posten, Idag, attest, ärenden från medlemmarna, dokument och avtal, beslut att följa upp och styrelsen med inbjudningar mot föreningens egen databas. Menyn har fyra val, Idag, Fakturor, Ärenden och Meny, uppe i listen på en dator och längst ned på telefonen. Idag är en numrerad lista över det som behöver någon, med de tre första uppgifterna synliga och resten bakom en länk: spärrade fakturor, fakturor att attestera, fakturor att betala, bankgiron att godkänna, medlemmar som väntar på svar, beslut att följa upp, årets uppgifter och avtal som snart ska sägas upp. En ny styrelse får dessutom kortet Kom igång, med sex steg som bockas av allt eftersom. Sidan Fakturor har två flikar, Att attestera och Att betala. Betalar styrelsen själv i banken visar Att betala bankgiro, OCR-nummer och belopp att kopiera och knappen Markera som betald. Det som är attesterat, betalt eller spärrat bär en stämpel. Under Meny finns Leverantörer, där styrelsen lägger in dem den redan litar på och en annan ledamot godkänner bankgirot, Årets uppgifter med en färdig lista att välja ur, och påminnelser med e-post som var och en kan stänga av. Under Meny finns också Underlag till nästa möte, en sida att skriva ut med allt som väntar på styrelsen. Sidan Stämman tar stämmans dag, kallelsetiden och sista dag för motioner och räknar fram fristerna före och efter (`src/live/stamma.ts`): årsredovisningen till revisorn, kallelsen, revisionsberättelsen, handlingarna till medlemmarna, protokollet och årsredovisningen till Bolagsverket. Fristerna läggs i Årets uppgifter. Där skrivs kallelsen ut med dagordningen efter normalstadgarna och motionerna, och styrelsen skriver sitt yttrande till varje motion. Styrsam skickar ingen kallelse och har ingen röstning. En faktura som är fel avvisas med ett skäl och kan läggas in rättad direkt. Där finns även Kontrollrapporten till revisorn och stämman: hur många fakturor som attesterades under perioden och av vilka, vilka som krävde två ledamöter, vilka bankgiron som stoppades och vem som bekräftade dem, och om något avviker från attestreglerna. Rapporten räknas fram i webbläsaren ur det som är sparat (`src/live/kontroll.ts`) och säger uttryckligen att Styrsam inte ser bankkontot. Allt som skrivs ut ur appen får ett brevhuvud med föreningens namn och dagen. På Fakturor kan styrelsen lägga in en faktura själv med ett foto eller en pdf. Styrsam läser då av bankgiro, OCR-nummer, belopp, förfallodag, fakturanummer, organisationsnummer och leverantör i webbläsaren och fyller i de tomma fälten, som ledamoten kontrollerar mot pappret (se Avläsning av fakturor nedan), och på Ärenden svarar ledamoten medlemmen med sin egen e-post, i telefon eller med ett utskrivet brev. Svaret sparas så att resten av styrelsen ser det. Medlemmarnas formulär nås utan inloggning på adressen med `?formular=` och föreningens nyckel. Styrelsen hittar länken längst ned på sidan Ärenden. Ordföranden och firmatecknarna bjuder in nya ledamöter på sidan Styrelsen, under Meny. Under Meny och Föreningen tar styrelsen ut föreningens uppgifter: attestlistan till revisorn, som öppnas i ett kalkylprogram, och en zip-fil med allt, även dokumenten och fakturornas bilder, för att byta system eller spara en egen kopia. På sidan Dokument och avtal blir flera foton en pdf, med en varning om ett foto är mörkt, suddigt eller litet. Ett dokument läggs i papperskorgen i stället för att raderas, och att radera för gott kräver två i styrelsen. Från ett protokoll skrivs besluten in direkt, kopplade till protokollet. Idag visar provperioden, och sidan Abonnemang har prislistan och beställningen, med villkoren i `public/villkor.txt` och `public/bitradesavtal.txt`. På sidan Styrelsen avslutar ordföranden avgående ledamöters uppdrag, och under Föreningen skrivs överlämningen till den nya styrelsen ut. I läsläge visar varje sida varför och hur föreningen kommer ur det. Under Meny och Inställningar finns textstorlek, kvällsläge, mer tid att ångra (trettio sekunder i stället för tio), påminnelserna och Logga ut. Attestreglerna, alltså beloppsgränsen för en attest och om suppleanter får attestera, ändras på sidan Föreningen: en ordinarie ledamot föreslår nya regler och skriver var beslutet står, en annan ordinarie ledamot godkänner, och först då gäller de. Databasen stoppar allt annat (`foresla_attestregler`, `godkann_attestregler`, `avvisa_attestregler`), och de gamla reglerna sparas i en historik. En ny förening ser Kom igång först på Idag, och Underlaget och Kontrollrapporten säger vad som saknas i stället för att visa tomma rader. Ord som attest, bankgiro, OCR, firmatecknare och suppleant förklaras under Så fungerar det där de används. Den inbjudna får en länk med `?inbjudan=`, skriver namn och e-post, får en kod och tackar ja. Kontot skapas av funktionen `ta-emot-inbjudan`, bara för en giltig inbjudan. Koden ligger i `src/live/`.

Styrsams projekt ligger i Supabase i Stockholm (`eu-north-1`). Alla migreringar är körda, lagringsplatsen `dokument` finns, Supabases säkerhetsgranskning är genomgången och funktionerna `ta-emot-faktura` och `ta-emot-inbjudan` är driftsatta. Adressen och den publika nyckeln står i `.env.live`.

- `npm run dev` och `npm run build` ger prototypen med påhittad data, precis som förut.
- `npm run dev:live` och `npm run build:live` ger den riktiga appen mot Styrsams projekt. Bygget hamnar i `dist-live`.

Det som återstår görs i Supabases kontrollpanel:

1. **Adressen till appen.** Authentication, URL Configuration: sätt Site URL till `https://adamkajlindberg-22.github.io/Valv/app/` och lägg till `https://adamkajlindberg-22.github.io/Valv/**` under Redirect URLs. Supabases vanliga mejl har en länk, och länken leder hit. Utan det leder den till en adress som inte finns.
2. **Din användare.** Authentication, Users, Add user, med din e-post. Appen skapar aldrig användare själv.
3. **Testföreningen.** Kör `supabase/seed/testforening.sql` i SQL-redigeraren. Finns bara en användare väljs den. Du blir kassör i Brf Testlinden med fyra påhittade fakturor och fyra påhittade ärenden från medlemmarna.
4. **Förvaltarens nyckel.** Edge Functions, Secrets: lägg till `VALV_FAKTURA_NYCKEL` med en lång slumpad nyckel. Tills den finns tar `ta-emot-faktura` inte emot något.
5. **Stäng för nya konton.** Authentication, Sign In / Providers: slå av "Allow new users to sign up". Appen ber aldrig om nya konton, men sidan är öppen för alla, och utan det kan vem som helst skapa ett tomt konto direkt mot Supabase. Ett sådant konto ser ingenting, men det ska inte finnas. Add user och inbjudningarna fungerar ändå.
6. **E-post till de andra i styrelsen.** Authentication, Emails, SMTP Settings: koppla Brevo enligt `docs/drift/doman-och-epost.md`. Supabases inbyggda e-post skickar bara till adresser i projektets team och tål få utskick i timmen. Utan egen e-post får du själv koden, men de du bjuder in får den inte.
7. **E-postmallarna, när egen e-post finns.** Authentication, Emails. Klistra in `supabase/templates/inloggningskod.html` i mallen Magic Link och `supabase/templates/forsta-inloggningen.html` i mallen Confirm signup, och sätt ämnesraden till "Din kod till Styrsam" i båda. Då står det bara en kod i mejlen och ingen länk att klicka på, och varje mejl säger att Styrsam aldrig ber någon klicka för att logga in. En tjänst som skyddar mot bedrägerier ska inte vänja sina användare vid att klicka på länkar i mejl. Tills dess fungerar länken i Supabases vanliga mejl: appen tar emot både kod och länk.
8. **Påminnelserna.** Skapa en API-nyckel hos Brevo och lägg den i Vault med namnet `brevo_api_key`, enligt Del 4 i `docs/drift/doman-och-epost.md`. Tills den finns skickas inga påminnelser, och inget annat påverkas.

Varje natt kopieras databasen och alla uppladdade filer till Hetzner i Helsingfors, låsta i 90 dagar (`.github/workflows/sakerhetskopia.yml` och `scripts/sakerhetskopia.mjs`). Supabases egna säkerhetskopior tar inte med filerna. Kopian väntar på konto och nycklar. Vad som ska läggas in, och hur en kopia hämtas tillbaka med `scripts/aterstall-kopia.mjs`, står i `docs/drift/sakerhetskopia.md`.

Kontaktuppgifterna på inloggningen och under Meny läses från `VITE_KONTAKT_TELEFON`, `VITE_KONTAKT_EPOST` och `VITE_KONTAKT_TIDER` när appen byggs. På GitHub läggs de in som variabler (inte hemligheter) med namnen `KONTAKT_TELEFON`, `KONTAKT_EPOST` och `KONTAKT_TIDER`. Saknas de visas ingen kontaktruta, så att inget påhittat nummer står i appen.

Bygget lägger in en säkerhetspolicy (CSP) i sidan: skript får bara komma från Styrsams egen adress och appen får bara tala med det egna Supabase-projektet. Appens policy tillåter också WebAssembly (`'wasm-unsafe-eval'`), som avläsningen av foton behöver. Det tillåter inte `eval` eller skript från andra adresser. Den riktiga appen vägrar att visas inuti en annan sida.

Ett eget projekt sätts upp så här: kör migreringarna med `supabase link` och `supabase db push`, kopiera `.env.example` till `.env.live.local` och fyll i projektets adress och publika nyckel, driftsätt `supabase/functions/ta-emot-faktura` och `supabase/functions/ta-emot-inbjudan` med `verify_jwt = false`, och gör sedan stegen ovan.

Flödet testas på två sätt. `supabase/tests/live_flode_test.sql` kör samma frågor som appen mot databasen (ingår i `npm run test:db`). I webbläsaren testas inloggning, attest, ångra, nytt bankgiro, ärenden och medlemmarnas formulär mot ett simulerat Supabase. Hela flödet har också körts mot databasen i Stockholm i en transaktion som rullades tillbaka.

BankID kopplas in när avtalet med en BankID-leverantör är klart. Till dess loggar man in med en kod till e-posten, och bara den som redan har en roll i en förening ser något.

## Kom igång

```bash
npm install
npm run dev        # utvecklingsserver
npm run build      # bygger till dist/, fungerar från vilken sökväg som helst
DATABASE_URL=postgres://localhost/valvtest npm run test:db
npm run test:text  # språkvakten, efter npm run build. Kräver Playwright
npm run test:avlas # reglerna som hittar fakturans uppgifter i dess text
npm run test:kontroll # reglerna som räknar fram kontrollrapporten
```

### Skydd mot bluffakturor

Brå visade i mars 2026 att sju procent av föreningarna utsattes för ekonomisk brottslighet under 2025, oftast fakturabedrägerier och falska mejl, och att tre av tio saknade eller inte följde sina rutiner. Styrsam gör rutinerna till en del av arbetet:

- Varje faktura säger vad den gäller. En faktura som ingen i styrelsen kan förklara spärras.
- Ett nytt bankgiro, en ny leverantör eller ett bankgiro som en annan förening har larmat om spärrar fakturan tills någon har ringt leverantören på numret i avtalet.
- Varningstecken visas vid fakturan: samma belopp som en betald faktura, fakturor som delas upp under attestgränsen, namn som liknar ett register eller en myndighet, och kort betalningstid. Avläsningen letar också efter ord som "erbjudande" och "inte en faktura".
- Knappen "Jag tror att fakturan är falsk" avvisar fakturan, spärrar leverantören och ger styrelsen ett bestridande att skriva ut och stegen för bank, polis och revisor (`src/live/Bedrageri.tsx`, `src/live/bedrageri.ts`).
- När två ordinarie ledamöter är överens varnas bankgirot för alla föreningar i Styrsam. Bara numret delas.
- Kontrollrapporten visar misstänkta bedrägerier och fakturor som ingen har sagt vad de gäller.
- Sidan `/bedrageri/` på hemsidan är öppen för alla styrelser, också de som inte använder Styrsam (`scripts/sajt/bedrageri.html`).

Styrelsen får också stöd för det som skyddar den själv (`src/live/Skydd.tsx`):

- Numret från avtalet står vid den spärrade fakturan, så att ingen ringer numret på fakturan.
- Behörigheter: vem som kan betala, har kortet, nycklarna eller tecknar firman. När någon lämnar styrelsen visar Idag vad som ska tas bort, och en annan ledamot bekräftar det.
- Jävsdeklaration en gång om året. Den som har jäv mot en leverantör kan inte attestera dess fakturor, och det stoppas i databasen.
- Föreningens rutin mot bedrägerier, skriven utifrån attestreglerna (`src/live/rutin.ts`). Var och en bekräftar att de har läst den, och en ny version kommer när reglerna ändras.
- Färdiga svar på vanliga frågor från medlemmar (`src/live/svarsmallar.ts`), kontrollen av registreringsbeviset i Årets uppgifter, och en kort sammanfattning till medlemmarna i kontrollrapporten.

Att dela bankgironummer mellan föreningar är beskrivet i konsekvensbedömningen och biträdesavtalet och ska läsas av en jurist före lansering.

### Avläsning av fakturor

När en ledamot väljer ett foto eller en pdf i formuläret Lägg in en faktura läser appen av fakturan i webbläsaren. Inget skickas till någon annan tjänst.

- En pdf med text läses med pdf.js (`pdfjs-dist`). En inskannad pdf utan text ritas upp och läses som ett foto.
- Ett foto läses med Tesseract (`tesseract.js`) och den svenska språkfilen. Filerna, ungefär 6 MB, kopieras ur `node_modules` till `avlas/` vid bygget (se `vite.config.ts`) och hämtas från Styrsams egen adress först när en faktura läses av. Webbläsaren sparar dem sedan.
- Reglerna i `src/live/avlas/tolka.ts` hittar uppgifterna i texten. Bankgiro, OCR-nummer och organisationsnummer tas bara med när kontrollsiffran stämmer. Ord som lästes osäkert ur ett foto byts mot frågetecken (`sakra.ts`) och fylls aldrig i: hellre ett tomt fält än ett felaktigt.
- Bara tomma fält fylls i, och varje ifyllt fält märks med "Avläst från fakturan. Kontrollera mot pappret." Databasen jämför fortfarande bankgirot med det leverantören hade förut, oavsett hur det kom in i fältet.
- Med `valv-avlas-logg` satt till `1` i webbläsarens lagring skrivs den lästa texten i konsolen, för felsökning.

Prövat i Chromium: en pdf gav alla sju uppgifter rätt, ett efterliknat hyggligt mobilfoto gav tre av sju och inget fel, och ett efterliknat dåligt foto gav inga siffror alls. Riktiga mobilfoton och Safari är inte prövade.

Hemsidans skärmbilder tas ur visningsläget med `node scripts/hemsida-bilder.mjs` och ligger i `hemsida/bilder/`. Ta om dem när appens utseende ändras.

`test:db` kör migreringarna och testerna mot en tom Postgres. Skriptet lägger först in `supabase/tests/lokal_supabase_shim.sql`, som efterliknar Supabase. Mot ett riktigt Supabase-projekt körs bara migreringen, med `supabase db push`.

## Val som gjorts

- **Byggt i kod, inte i Lovable.** React, Vite, Tailwind 4 och Motion (Framer Motion). Koden kan läggas i GitHub och kopplas till Lovable senare om ni vill.
- **Typsnitten ligger i appen** (Fontsource), inte hos Google, så inga besökardata lämnar EU.
- **Läsa och skriva skiljs åt.** Alla med aktiv roll läser. Bara ledamöter och suppleanter skriver. Revisor, förvaltare och valberedning läser. Roller ändras bara av ordförande eller firmatecknare.
- **Mandattid styr behörigheten.** När `mandat_till` har passerat försvinner åtkomsten automatiskt.
- **Personnummer** sparas bara som HMAC (`personnummer_hash`), sätts av servern efter BankID och kan inte läsas av inloggade användare.
- **Loggen** sparar vem, vad, när och vilka fält som ändrades, aldrig värdena. Den går inte att ändra eller radera.
- **Justerade protokoll är låsta** i databasen. Bara servern kan markera ett protokoll som justerat, och bara med minst två BankID-signaturer.
- **AI är alltid märkt.** Allt som Styrsam skrivit bär texten "Skrivet av AI. Granska innan …" och attributet `data-ai-genererat`, inför AI-förordningens artikel 50.
- **Ångra i stället för att fråga.** Varje åtgärd kan ångras i tio sekunder, eller trettio för den som valt mer tid. Rutan står kvar exakt så länge det går att ångra.
- **Språkvakten** stoppar utropstecken, orden dashboard, workflow, synka och notifikation, mässing som textfärg, knappar under 48 pixlar och för liten text.
- **Utskrift** ger svart på vitt utan menyer och knappar, för protokoll, föreningsprofilen och årsredovisningen.
- **Anonyma jämförelser** kräver att man delar själv, minst fem andra föreningar och visar aldrig lägsta eller högsta pris, bara kvartiler. Så går det inte att räkna ut en enskild förenings avtal.
- **Medlemsprövning** följer bostadsrättslagen 2 kap. och 6 kap. 4 §, med den nya regeln om brottslighet från 1 januari 2027. Styrsam söker inte i några register. Ett nej kräver ett skäl i databasen.
- **Hemskärmen**: Styrsam har ett manifest och ikoner, så att det kan läggas på telefonens hemskärm utan appbutik.
- **Tillgänglighet** kontrolleras automatiskt: fokus i dialoger, hopplänk, inget som blir bredare än skärmen vid största textstorlek på 390 px.

## På webben

Arbetsflödet `.github/workflows/sida.yml` körs vid varje push till `main`. Det kör databasens tester mot Postgres 16, bygger prototypen och kör språkvakten, bygger appen och hemsidan, och lägger sedan upp hemsidan och appen på GitHub Pages:

- `https://adamkajlindberg-22.github.io/Valv/` är hemsidan. Överst står vad Styrsam är och vem det är till för, med ett hus i skymningen där fönstren tänds och släcks och en etikett säger vad som blev klart. Sedan kommer vem det är för (ordföranden, kassören, ledamöterna och revisorn), vad som ingår med tre skärmbilder ur appen, en film i sex steg som spelas när man scrollar och visar hur ett falskt bankgiro stoppas, fem vanor för hur styrelsen använder Styrsam, pris, säkerhet, vanliga frågor och Kom igång. Rörelserna styrs av `hemsida/film.ts`. Den som har valt minskade rörelser, eller saknar JavaScript, får en stillastående sida där filmens steg är en vanlig lista. Huset ritas av `src/huset.ts`, som också används på Idag och inloggningen i appen, där varje mörkt fönster är något som väntar. Den byggs från `hemsida/` med `npm run build:hemsida`, och priserna kommer ur `src/pris.ts`. Hemsidan visas först för alla. Bara gamla länkar till appen och den som öppnar ikonen på hemskärmen och redan är inloggad skickas vidare till appen av `public/vidare.js`. Med `?hem` visas hemsidan ändå. Knappen Logga in överst leder direkt till inloggningen och heter Öppna Styrsam för den som redan är inloggad. Den som öppnar appen för första gången utan att vara inloggad möts av en välkomst med vad Styrsam är och knappen Logga in.
- `https://adamkajlindberg-22.github.io/Valv/app/` är den riktiga appen.
- `https://adamkajlindberg-22.github.io/Valv/prototyp/` leder till visningsläget. Prototypen byggs fortfarande för språkvakten och körs lokalt med `npm run dev`, men läggs inte upp, eftersom den visar mycket som inte finns i appen.
- `https://adamkajlindberg-22.github.io/Valv/app/?visning` är den riktiga appen i visningsläge, med en påhittad förening, Brf Linden. Överst väljer man vem man är: ordföranden, sekreteraren, kassören, en ledamot, en suppleant, revisorn, en medlem som skickar ett ärende eller en ny ledamot som har fått en inbjudan. Man kan också välja provperiod, läsläge eller låst abonnemang. Det som visas är samma sidor och regler som i den riktiga appen, men inga frågor går till Supabase: de besvaras av en databas i webbläsaren (`src/live/visning/server.ts`), som följer databasens regler för attest, bankgiro, papperskorg, inbjudan och läsläge. Inget sparas, och allt börjar om när sidan laddas om.
- Medlemmarnas formulär ligger på appens adress med `?formular=` och föreningens nyckel. Utskrivna QR-koder med den gamla adressen fungerar fortfarande, eftersom hemsidan skickar dem vidare.

Går ett test sönder läggs inget upp. Första gången måste Pages slås på i GitHub: Settings, Pages, Source: GitHub Actions. Kör sedan arbetsflödet igen under Actions.

## Nästa steg

1. BankID via Idura (tidigare Criipto) i stället för koden till e-posten.
2. Bolagsverkets API för styrelse och firmatecknare, Roaring för F-skatt och bolagsstatus, Boverkets API för energideklarationen.
3. Importhjälpen och Fråga Styrsam mot riktiga dokument (Claude via API, svar med källa).
4. Mötesrummet med riktig ljudinspelning och tal till text.

## Lanseringen

I `docs/lansering/` finns materialet för planen till lansering: samtalsguide med protokoll för grind G1, brev till föreningar, pilotavtal, förslag till styrelsebeslut, allmänna villkor och fakturarutinen med de SQL-anrop vi kör. Allt är utkast och ska granskas av en jurist. Ändras villkoren eller biträdesavtalet: kör `scripts/villkor-txt.sh` och byt `VILLKOR_VERSION` i `src/pris.ts`.

## Förtroendepaketet

I `docs/fortroende/` finns utkast till de handlingar en styrelse ska kunna läsa innan föreningen börjar: personuppgiftsbiträdesavtal, underbiträden, konsekvensbedömning, säkerhet på en sida, incidentrutin, export och kontinuitet, och tillgänglighetsredogörelse. Alla är utkast och ska granskas av en jurist före första betalande kund.
