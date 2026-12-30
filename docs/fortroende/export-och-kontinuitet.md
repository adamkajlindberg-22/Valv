# Export och kontinuitet

**Utkast.**

Föreningens uppgifter tillhör föreningen. Det ska alltid gå att ta ut dem, gratis och utan att fråga någon.

## Det som går att ta ut i dag

I appen, under Meny och Föreningen, finns två knappar:

- **Ladda ner attestlistan.** Varje faktura med leverantör, belopp, bankgiro, OCR-nummer, status, vem som attesterade och när, vem som bekräftade ett nytt bankgiro, och vem som markerade fakturan som betald och när. Filen öppnas direkt i ett kalkylprogram och kan skickas till revisorn.
- **Ladda ner allt om föreningen.** En zip-fil, som öppnas med ett dubbelklick på både Windows och Mac. I den finns:
  - alla dokument som filer, i en mapp per sort (protokoll, stadgar, avtal och så vidare), och det som ligger i papperskorgen i en egen mapp;
  - bilden eller pdf:en av varje faktura som styrelsen har lagt in;
  - attestlistan;
  - en fil som ett annat system kan läsa in, med styrelsen, attestordningen, leverantörerna med bankgirohistorik, kontrollerna av bankgiron (vad som bekräftades i telefon och när), fakturorna, attesterna, ärendena, avtalen, besluten, årets uppgifter och loggen;
  - LÄS MIG, som förklarar filerna. Om en fil inte gick att hämta står den där, och beskedet i appen säger det också.

Under Meny finns dessutom **Kontrollrapporten**, en sida att skriva ut till revisorn och stämman. Den visar hur fakturorna i Styrsam har kontrollerats under en period och om något avviker från attestreglerna. Den ersätter inte attestlistan, som har varje faktura för sig.

Attesterna och loggen är räkenskapsinformation när de är föreningens attestunderlag. De ska sparas i sju år, även om föreningen slutar använda Styrsam. Spara därför filerna på ett säkert ställe.

## Inget försvinner av misstag

- Ett dokument läggs i papperskorgen, inte bort. Där kan det läggas tillbaka när som helst.
- Att radera för gott kräver att två i styrelsen säger ja. Ett ja gäller i 30 dagar.
- Protokoll, stadgar och årsredovisningar sparas för gott. Ett som lades in av misstag kan läggas i papperskorgen det första dygnet, men inte senare.
- Bilden av en faktura kan inte tas bort så länge fakturan finns.
- När föreningen har slutat med Styrsam finns allt kvar i tolv månader. Begär styrelsen att allt raderas tidigare väntar Styrsam ändå en månad. Alla i styrelsen får besked, och en ordinarie ledamot kan stoppa det.

Skyddet sitter i databasen, så det gäller även om någon försöker gå runt appen.

## Det som kommer

- Protokoll och beslut som PDF/A, ett format som är gjort för att sparas länge.
- Ett paket per räkenskapsår till revisorn, med attestlogg, spärrar, protokoll och beslut.
- En kopia av databasen och filerna varje natt hos Hetzner i Helsingfors, låst i 90 dagar. Den är byggd och börjar när kontot finns, se [Säkerhetskopian](../drift/sakerhetskopia.md). Den är Styrsams kopia, för att kunna återställa efter en olycka. Föreningens egen kopia är zip-filen, som bör laddas ner minst en gång om året och sparas utanför Styrsam.

## Om Styrsam upphör

- Föreningen får besked minst sex månader i förväg.
- Varje förening får automatiskt en fullständig export.
- Föreningen kan läsa sina uppgifter i Styrsam i minst tolv månader efter beskedet.
- Styrsam använder vanlig Postgres, så uppgifterna kan läsas av vilket system som helst.

[Hur detta säkras avtalsmässigt, till exempel med en deponerad kopia, bestäms med jurist.]
