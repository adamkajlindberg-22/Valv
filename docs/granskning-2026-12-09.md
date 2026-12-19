# Granskning av Styrsam, 9 december 2026

Fyra genomgångar gjordes samtidigt:

1. **Den riktiga appen.** Mobil och dator, inloggad som kassör, revisor och suppleant, i provperiod, läsläge och utan uppkoppling.
2. **Prototypen.** Alla 23 sidor, sedda med en 70-årig ordförandes ögon och med en skeptisk spekulants.
3. **Marknad och juridik.** Vad styrelser behöver, vad lagen kräver och vilka konkurrenterna är.
4. **Teknik, säkerhet och drift inför piloten.**

Inget ändrades i koden under granskningen. Skärmbilderna ligger i sessionens arbetsmapp.

## Status efter rättelserna, 9 december 2026

**Gjort.** Numren hänvisar till listan under Före piloten.

- 1, 3, 4, 5, 8, 9: appen säger det som har hänt. Fel står kvar tills man stänger dem, svar via e-post heter "Svar skrivet", bankgirot står på en rad, samtalet om ett nytt bankgiro sparas med nummer och namn, inloggningen har "Skicka ny kod" och anslaget med QR-kod går att skriva ut. Föreningen kan lägga in jour och förvaltare.
- 2: delvis. Ångra sparar fortfarande efter tidsfristen, men det som väntar sparas direkt om fliken stängs eller telefonen låses.
- 6: rutan "Behöver du hjälp?" finns på inloggningen och under Meny. Den visas när telefonnummer och e-post är inlagda som variabler på GitHub.
- 7: attest och svar till medlemmar fungerar 30 dagar in i läsläget.
- 12, 13: rättigheterna är borttagna. En inbjudan gäller bara sin e-postadress, och ordförandens i 7 dagar.
- 15: en felsida som går att ladda om från, felrapporter till databasen i Stockholm utan personuppgifter, och sidan Styrsams drift som visar felen, säkerhetskopian och det som saknas i inställningarna. Bevakning av att sidan svarar återstår.
- 16: delvis. Bygget har en säkerhetspolicy (CSP), och den riktiga appen vägrar att visas inuti en annan sida. Flytten till en värd inom EU återstår.
- 17: gallringen schemaläggs varje natt när pg_cron är påslaget.
- 18: en annan ordinarie ledamot kan beställa med hänvisning till ett styrelsebeslut.
- 19: delvis. Styrelsen väljer om suppleanter får attestera.
- 23: provperioden är högst 90 dagar överallt.
- 24–28: prototypen är rättad, med en sida om Styrsam.
- Priset: nya steg, med moms först, och egna steg för samfälligheter.
- Säkerhetskopian tar inte med inloggningar och engångskoder.

**Kvar, och kräver ägaren:** 10 (Supabase Pro och nycklarna till kopian), 11 (Brevo, stängda konton och kodens giltighetstid i Supabase), 14 (lämna förvaltarnyckeln oinlagd), 16 (värd inom EU), 20–22 (jurist och samfälligheternas röstregler).

## Byggt den 10 december 2026

Efter en ny genomgång av den riktiga appen som alla åtta personer i visningsläget byggdes fem delar. Efter dem byggs inget nytt förrän tre till fem föreningar har använt appen i några veckor.

1. **Betalningen.** En faktura får OCR-nummer eller meddelande. Föreningen svarar på om styrelsen betalar själv eller om förvaltaren gör det. Betalar styrelsen själv visar Attest listan Att betala, med bankgiro, OCR-nummer och belopp att kopiera, och knappen Markera som betald. Appen säger "Markerad som betald", aldrig att något är betalt.
2. **Påminnelser med e-post.** Ett mejl på måndagar till den som har något som väntar, och ett samma dag som en faktura spärras. Bara antal och en länk. Avstängt tills Brevo-nyckeln ligger i Vault, se `docs/drift/doman-och-epost.md`, Del 4.
3. **Hemsidan.** Ligger på roten, med vad Styrsam är, pris, säkerhet, kontakt och Prova utan konto. Appen ligger under `app/`. Gamla länkar skickas vidare.
4. **Kom igång och leverantörer.** Ett kort på Idag med sex steg för den första veckan. Under Meny lägger styrelsen in de leverantörer den redan litar på, och en annan ledamot godkänner bankgirot.
5. **Årets uppgifter.** Återkommande påminnelser på Idag, med en färdig lista för bostadsrättsföreningar att välja ur.

Dessutom: Logga ut ligger under Meny på telefonen, föreningens namn står i sidhuvudet, attestreglerna visas på sidan Föreningen, och överlämningen tar med obetalda fakturor och årets uppgifter.

**Beslut:** prototypen visas inte för föreningar. Vid samtal används visningsläget. Styrsam säljs bara till bostadsrättsföreningar tills delen för samfälligheter finns.

## Sammanfattning

Grunden är stark:
- **Databasen** är noggrant skyddad. Alla 47 säkerhetstester går igenom, och inga kända sårbarheter finns i beroendena.
- **Spärrarna är på riktigt:**
  - två som attesterar;
  - ett nytt bankgiro stoppas tills någon har ringt;
  - två som raderar för gott;
  - låsta protokoll;
  - en logg som inte kan ändras.
- **Kontinuiteten är byggd:** export av allt, säkerhetskopia, och läsläge i stället för radering.
- **Språket och formen passar äldre användare.** Det är lugnt och vardagligt, med ångra i stället för frågerutor, stora knappar och kvällsläge.

Det svaga finns på tre ställen:
- **Skärmen säger ibland att något har hänt fast det inte har det.** Det spelar större roll än utseendet för en produkt som säljer förtroende.
- **Prototypen visar mycket som inte finns** och lovar saker som en jurist bör läsa först.
- **Det finns ingen säkerhetskopia än, och några dörrar i säkerheten behöver stängas** innan riktiga föreningar släpps in.

Marknaden är trång:
- Boappa har över 2 200 betalande kunder.
- HSB:s Digitala styrelsestöd har nästan samma funktioner.
- Bostadsrätternas Styrelseportal är gratis för medlemmar.
- Förvaltarnas egna portaler, som Nabo, SBC och Riksbyggen, sköter attest och lägenhetsförteckning åt sina kunder.

Styrsam vinner inte som "ett digitalt kansli". Styrsam kan vinna på **kontroll och kontinuitet** för föreningar som betalar sina fakturor själva: mindre bostadsrättsföreningar och samfälligheter utan förvaltare. Ingen konkurrent säljer det som sitt huvudargument.

## Positionering

- **Vem vi säljer till:** föreningar som attesterar och betalar själva, bostadsrättsföreningar med upp till cirka 60 lägenheter, och samfälligheter.
- **Budskap:** "Ingen i styrelsen kan ensam flytta föreningens pengar, och inget försvinner när styrelsen byts."
- **Varför det håller:** de bedrägerier som syns i nyheterna görs nästan alltid inifrån. En ordförande förfalskade 47 fakturor för 14 miljoner kronor. En kassör flyttade 16 miljoner kronor. Swedbank varnar för att styrelseledamöter tar nya lån i föreningens namn.
- **Första fråga i säljsamtalet:** Vem betalar era fakturor i dag?
- **Bästa tiden att sälja:** april till juni, när en ny styrelse tar över, och hösten, när budgeten görs.

## Före piloten

### Appen säger det som har hänt, inget annat

| # | Problem | Ändring |
| --- | --- | --- |
| 1 | En attest som inte gick att spara står ändå kvar som "Attesterad av dig". Felet visas med samma bock som när det går bra, och försvinner efter sex sekunder. | Ta bort märket när det misslyckas. Visa fel med en varningssymbol, och låt felet stå kvar tills man stänger det. |
| 2 | Stänger man fliken eller låser telefonen medan man kan ångra, sparas ingenting. | Spara direkt, och låt Ångra ta tillbaka det i databasen. |
| 3 | Ett svar via e-post sparas som "Besvarat med e-post" innan något har skickats. | Skriv "Svar skrivet", eller fråga efteråt om det skickades. |
| 4 | Bankgironumret delas på två rader på mobilen. | Håll numret på en rad. |
| 5 | Olika råd om vem man ska ringa när ett bankgiro är nytt. "Jag har ringt" sparar ingenting om samtalet. | Ett enda råd i den röda rutan. Fråga vilket nummer man ringde och vem man talade med. |
| 6 | Det finns inget sätt att nå oss i appen. | "Ring oss" med ett riktigt nummer, synligt överallt. |
| 7 | När provperioden är slut kan ingen attestera, så leverantörerna får inte betalt. | Låt attest och svar till medlemmar fungera under en kort tid efteråt. |
| 8 | Inloggningssidan har en länk till prototypen och säger att avtalet med BankID inte är klart. | Ta bort båda. Lägg till "Skicka ny kod". |
| 9 | Ärenden lovar en QR-kod som inte finns, och formuläret säger "ring jouren" utan något nummer. | Ett anslag med QR-kod att skriva ut. Uppgifter om föreningen: jour, förvaltare och attestgräns. |

### Säkerhet och drift

| # | Problem | Ändring |
| --- | --- | --- |
| 10 | Det finns ingen säkerhetskopia, och återställning har aldrig provats. Gratisabonnemanget pausas efter en vecka. | Supabase Pro, nycklarna för kopian, en nattlig körning som går igenom, och en hel återställning till ett nytt projekt. |
| 11 | Inbjudna får ingen kod, och vem som helst kan skapa ett konto. | Brevo enligt `docs/drift/doman-och-epost.md`. Stäng nya konton, låt koden gälla i 10–15 minuter, och spara inställningarna i koden. |
| 12 | Den som har ett konto kan skapa en egen förening och ladda upp filer, och kan se andra föreningars abonnemang. | Ta bort de rättigheterna (`skapa_forening`, `abonnemang_lage`, `far_skriva`). |
| 13 | En inbjudan gäller för den som först öppnar länken, och ordförandens inbjudan gäller i 30 dagar. | Lås inbjudan till en e-postadress när den skapas. Ordförandens inbjudan ska gälla i högst 7 dagar. |
| 14 | Förvaltarens nyckel för fakturor gäller alla föreningar. | Lämna den oinlagd under piloten. Senare får varje förening en egen nyckel. |
| 15 | Ingen felrapportering och ingen bevakning. Ett fel ger en tom sida. | En felsida som går att ta sig vidare från, felrapportering inom EU utan personuppgifter, och bevakning av att sidan är uppe. |
| 16 | Appen ligger i USA, utan skydd mot inbäddning och andra säkerhetsrubriker. | Flytta till en värd inom EU före piloten, som dokumenten lovar. |
| 17 | Gallringen som konsekvensbedömningen lovar körs aldrig. | Schemalägg den, eller ändra texten. |

### Juridiken stämmer

18. **Beställningen.** "Ordföranden eller en firmatecknare beställer" stämmer inte alltid. Ordföranden är inte självklart firmatecknare, och ofta tecknar två tillsammans. Låt i stället ett styrelsebeslut avgöra. Förslaget till beslut finns redan.
19. **Reglerna för vem som får attestera och besluta ska gå att ställa in.** I dag är det produktens egna regler, till exempel att bara ordinarie ledamöter attesterar och att två ordinarie ledamöter beslutar om medlemskap. Det som gäller är föreningens attestinstruktion och arbetsordning.
20. **Samfälligheter röstar per huvud**, om ingen begär röstning efter andelstal (lagen om förvaltning av samfälligheter). De behöver också en debiteringslängd och en fond för underhåll.
21. **Pantsättningar.** Texten antyder att bankerna anmäler pant i det nya registret direkt. Föreningens egen lägenhetsförteckning gäller fram till omkring 2028–2030.
22. **Prototypens regelmeningar behöver läsas av en jurist.** Hit hör:
    - sista dag och förseningsavgift för årsredovisningen;
    - att hybridstämma inte kräver ändrade stadgar;
    - "de fem nyckeltal som lagen kräver";
    - datumen för registret;
    - "sju år" för bokföringen, som räknas till slutet av det sjunde året efter räkenskapsåret.

    Meningen om att poströstning inte är tillåten i en bostadsrättsförening stämmer, enligt bostadsrättslagen 9 kap. 14 §.
23. **Provperioden.** Den är 60 dagar i appen men upp till 90 dagar i pilotavtalet. Välj ett av dem.

### Prototypen säger vad som finns

24. **En rad på varje sida:** "Påhittad förening. Det märkta finns i dag, resten kommer." Märk varje del **Finns i dag** eller **Planerat**. Kopplingar visar i dag "På" för BankID, Bolagsverket och Boverket.
25. **"Styrsam förbereder, ni skickar".** Ta bort meningar där Styrsam gör saker själv:
    - "Skött av Styrsam";
    - mäklaren "får automatiskt" länken;
    - varningen till banken skickas åt er;
    - Lantmäteriet "som ombud";
    - "Styrsam gör överlämningen åt er".
26. **Ta bort exemplet där appen vet att någons svåger äger ett företag.** Jäv ska vara något ledamoten själv har anmält.
27. **En sida om Styrsam och era uppgifter:**
    - vem som står bakom och hur man når oss;
    - att uppgifterna ligger i Stockholm;
    - exporten;
    - provperioden;
    - vad som händer vid uppsägning;
    - var BankID står;
    - priset inklusive moms.
28. **Rätta exempeldatan:**
    - samma person har olika lägenhetsnummer på olika sidor;
    - "Lagkrav" står på saker som inte är lag;
    - Ekonomi säger att attesten sker i förvaltarens system;
    - datumet är låst till 8 december.

## Inom sex månader

1. **BankID** för inloggning, attest och beslut. Det är det viktigaste förtroendet styrelser frågar efter.
2. **Klart för registret 2027.** Kontrollera lägenhetsförteckningen, lista pantsättningarna och ta fram uppgifterna i Lantmäteriets format. Föreningar utan förvaltare måste lämna dem senast 31 december 2027, så det går att ta betalt för.
3. **Kontroll inifrån, utöver fakturorna:**
   - en checklista för behörigheterna i banken, till exempel att två tecknar tillsammans och att revisorn kan läsa;
   - en logg över nya lån och lånevillkor;
   - betalningar som inte gått via attesten flaggas för revisorn;
   - en enkel sammanställning för medlemmarna.
4. **Revisorn som egen roll som bara läser.** Den finns redan och kan lyftas fram när vi säljer.
5. **Inbjudan via e-post.** Ordföranden skriver namn och adress, och Styrsam skickar. Inbjudan visar "Olle bjöd in dig" och en rad om vad Styrsam är.
6. **Historik.** En lista över avslutade ärenden och attesterade fakturor, så att man ser tidigare ärenden när samma medlem hör av sig igen.
7. **Samfälligheter:** debiteringslängd, underhållsfond och rätt ord ("fastighet", inte "lägenhet" och "hissen").
8. **Mäklarbild för föreningar utan förvaltare**, betald per beställning, cirka 300–600 kronor.
9. **Mindre saker i appen:**
   - all viktig text i minst 18 px;
   - meddelanden som står kvar längre ju längre de är;
   - alla fel i ett formulär visas på en gång;
   - "Visa fakturan" före "Attestera";
   - "Försök igen" när servern svarar fel, och resten av sidan syns ändå.

## Ta bort, parkera eller köp in

| Del | Förslag | Varför |
| --- | --- | --- |
| Inspelning av möten med protokoll från AI | Parkera | Det är en risk för personuppgifterna, och protokollen innehåller känsliga uppgifter om medlemmar. Den ger dessutom lite för användare över 65. |
| Anonym prisjämförelse av avtal | Parkera | Den fungerar först när många föreningar är med. |
| Röstning hemifrån på stämman | Koppla till ett befintligt verktyg | Votarino och Easymeet finns redan, med BankID. |
| Räntekollen | Ta bort eller slå ihop med föreningsprofilen | BRF Kollen gör det gratis. |
| K3 och föreningsprofilen för föreningar med förvaltare | Visa inte för dem | Förvaltaren gör det redan och tar betalt för det. |
| En app för de boende | Bygg inte | Boappa och Kindra vinner där, och Kindra är gratis. |
| Fråga Styrsam | Behåll, men senare | Bara på föreningens egna dokument, med källa. |

**Prototypens meny.** Sikta på sex huvuddelar och högst åtta undersidor:
- Räntekollen och nyckeltalen flyttas till föreningsprofilen.
- Måndagsbrevet blir ett val på Idag.
- Kom igång och Kopplingar blir en sida, "Flytta in".
- Offerter flyttas till Avtal.
- Registret och Försäljning blir en sida, "Lägenheterna".

## Pris

| Fråga | Förslag |
| --- | --- |
| Moms | Visa priset med moms först. Föreningar kan oftast inte dra av momsen. |
| Trappsteg | Gör stegen mjukare. I dag kostar 41 lägenheter dubbelt så mycket som 40. Ett pris per lägenhet med lägsta och högsta belopp är ett alternativ. |
| Över 120 lägenheter | Stryk det steget, eller tänk om. De föreningarna har nästan alltid en förvaltare med egen portal. |
| Samfälligheter | Dela in efter antal fastigheter. 1 500 kronor för alla är för lite för de stora. |
| Jämförelse | Styrsam ligger under Boappa, som kostar 3 900–13 900 kronor exklusive moms. Det finns utrymme att ta betalt för kontrollerna. |

## Det starkaste

1. **Idag:** "Tre saker behöver dig", numrerat och lugnt.
2. **Bedrägerivakten och attesten.** Ett nytt bankgiro stoppas tills någon har ringt, två attesterar och Styrsam flyttar aldrig pengar.
3. **Ångra i stället för frågerutor**, med tiden utskriven i ord och möjlighet till 30 sekunder.
4. **Medlemmarnas formulär och exporten.** Ingen inloggning, svar per brev, och "Uppgifterna tillhör föreningen".
5. **Avtalens påminnelse om när man senast måste säga upp.**

## Källor

- SBAB om svårigheten att hitta ledamöter: https://bostadspolitik.se/sbab-tre-av-tio-brfer-har-svart-att-hitta-styrelseledamoter/
- SBC om styrelsens fokus: https://www.sbc.se/om-sbc/press/bostadsrattsrapporten/styrelsens-fokus-i-en-brf/
- Bedrägerier: https://www.svt.se/nyheter/lokalt/vastmanland/ordforande-lurade-sin-bostadsrattsforening-pa-over-14-miljoner och https://www.dagensps.se/privatekonomi/swedbank-varnar-bostadsrattsagare-du-kan-forlora-miljonbelopp/
- Registret 2027: https://www.fastighetsagarna.se/aktuellt/nyheter/2026/sverige/nationellt-bostadsrattsregister-infors-2027/
- K2 och K3 från 2026: https://www.bfn.se/fragor-och-svar/andringar-i-k2-och-k3-fran-2026/
- Boappas priser: https://boappa.se/prisplan
- HSB:s Digitala styrelsestöd: https://www.hsb.se/sodra-norrland/tjanster/ekonomi-och-administration/digitala-tjanster/digitalt-styrelsestod/
- Bostadsrätternas Styrelseportal: https://www.bostadsratterna.se/styrelseportalen
- Lagen om förvaltning av samfälligheter: https://lagen.nu/1973:1150
