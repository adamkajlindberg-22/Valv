# Underbiträden

**Utkast. Senast ändrad 23 december 2026.**

Föreningen får ett meddelande minst 30 dagar innan ett nytt underbiträde anlitas. Den som provar utan konto lämnar inga uppgifter till någon av dem, utom att GitHub ser IP-adressen när sidan laddas.

| Underbiträde | Vad det gör | Var uppgifterna finns | Grund för överföring utanför EU |
| --- | --- | --- | --- |
| Supabase Inc. (USA) | Databas, inloggning och serverfunktioner | Databasen i Stockholm (AWS eu-north-1). Tekniska loggar och telemetri kan behandlas utanför regionen. | Standardavtalsklausuler i Supabases personuppgiftsbiträdesavtal |
| Amazon Web Services EMEA SARL (underbiträde till Supabase) | Datahallen där databasen ligger | Stockholm | Standardavtalsklausuler |
| Hetzner Online GmbH (Tyskland) | Säkerhetskopia av databasen och de uppladdade filerna, låst i 90 dagar och sedan raderad | Helsingfors | Behövs inte |
| GitHub Inc. (USA) | Värd för appens sidor, som ser besökarens IP-adress när sidan laddas. Kör också säkerhetskopian varje natt: uppgifterna passerar GitHubs servrar medan kopian görs och tas bort efteråt. | USA och globalt | Standardavtalsklausuler, EU–USA-ramverket |
| Sendinblue SAS, Brevo (Frankrike) | Skickar inloggningskoder och påminnelser från inloggning@styrsam.se. Ser mottagarens e-postadress och namn och mejlets innehåll. En kod, eller föreningens namn och hur många saker som väntar. Inga belopp och inga leverantörer. Till en medlem som har bett om mejl om sitt ärende: medlemmens e-post och förnamn, föreningens namn, ärendenumret och länken till ärendet, aldrig det som skrevs i ärendet. Till en boende som har bett om nyheter från styrelsen: den boendes e-post, föreningens namn, nyhetens rubrik och text, och länkar till sidan och till att sluta få mejl. | EU | Behövs inte |
| Berget AI AB (Sverige) | Skriver ut inspelade styrelsemöten med KB-Whisper och gör förslag till protokoll. Ser ljudet och texten från mötet, dagordningen och styrelsens namn och roller. Enligt Bergets villkor sparas inget efter svaret och inget används för träning. Det ska stå i ett biträdesavtal med Berget innan den första föreningen spelar in. | Stockholm | Behövs inte |
| [AI-leverantör för Fråga Styrsam, väljs när den byggs] | Svar med källa ur föreningens dokument | [Ska vara inom EU, utan lagring och utan träning på kunddata] | [Ska inte behövas] |
| [BankID-förmedlare, till exempel Idura] | Inloggning med BankID och Freja eID | [EU] | [Ska inte behövas] |

## Det vi vill vara ärliga med

Databasen ligger i Stockholm, men Supabase och GitHub är amerikanska bolag. Det betyder att amerikanska myndigheter i vissa fall kan begära ut uppgifter från dem, oavsett var datahallen ligger. Därför:

- väljer vi leverantörer inom EU för e-post, AI och BankID,
- ligger hemsidan och appens sidor tills vidare kvar hos GitHub Pages. Sidorna innehåller inga uppgifter om föreningen. GitHub ser besökarens IP-adress när en sida laddas, men föreningens uppgifter hämtas direkt från databasen i Stockholm och passerar inte GitHub. Säkerhetskopian körs också hos GitHub varje natt, och då passerar uppgifterna GitHubs servrar medan kopian görs. Flyttar vi sidorna eller kopian till en värd inom EU står det här,
- utreder vi en EU-ägd Postgres-värd för databasen. Styrsam använder vanlig Postgres, så en flytt kräver ingen ombyggnad.
