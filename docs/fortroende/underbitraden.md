# Underbiträden

**Utkast. Senast ändrad 8 december 2026.**

Föreningen får ett meddelande minst 30 dagar innan ett nytt underbiträde anlitas. Listan gäller den riktiga appen. Prototypen behandlar inga personuppgifter.

| Underbiträde | Vad det gör | Var uppgifterna finns | Grund för överföring utanför EU |
| --- | --- | --- | --- |
| Supabase Inc. (USA) | Databas, inloggning och serverfunktioner | Databasen i Stockholm (AWS eu-north-1). Tekniska loggar och telemetri kan behandlas utanför regionen. | Standardavtalsklausuler i Supabases personuppgiftsbiträdesavtal |
| Amazon Web Services EMEA SARL (underbiträde till Supabase) | Datahallen där databasen ligger | Stockholm | Standardavtalsklausuler |
| GitHub Inc. (USA) | Värd för appens sidor. Lagrar inga uppgifter om föreningen, men ser besökarens IP-adress när sidan laddas. | USA och globalt | Standardavtalsklausuler, EU–USA-ramverket |
| [E-postleverantör, väljs] | Skickar inloggningskoder och inbjudningar | [Väljs inom EU] | [Ska vara inom EU] |
| [AI-leverantör, väljs när protokoll och Fråga Valv byggs] | Utkast till protokoll och svar med källa | [Ska vara inom EU, utan lagring och utan träning på kunddata] | [Ska inte behövas] |
| [BankID-förmedlare, till exempel Idura] | Inloggning med BankID och Freja eID | [EU] | [Ska inte behövas] |

## Det vi vill vara ärliga med

Databasen ligger i Stockholm, men Supabase och GitHub är amerikanska bolag. Det betyder att amerikanska myndigheter i vissa fall kan begära ut uppgifter från dem, oavsett var datahallen ligger. Därför:

- väljer vi leverantörer inom EU för e-post, AI och BankID,
- flyttar vi appens sidor från GitHub Pages till en värd inom EU när egen domän finns,
- utreder vi en EU-ägd Postgres-värd för databasen. Valv använder vanlig Postgres, så en flytt kräver ingen ombyggnad.
