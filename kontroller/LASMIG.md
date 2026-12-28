# Webbläsarkontrollerna

Fyrtionio kontroller som går igenom appen, hemsidan och prototypen i Chrome, på telefonens och datorns bredd, som en
användare skulle göra. De kör mot egna byggen på den här datorn. Appen byggs med en adress som inte finns, och
kontrollerna och visningsläget svarar själva på det appen frågar databasen om. Ingenting rör den riktiga databasen.

```bash
kontroller/kor.sh              # alla, ungefär 25 minuter
kontroller/kor.sh viktigast    # skydd, live, visning, meny, foreningar, hemsida och registrering. Körs vid varje publicering
kontroller/kor.sh moten nytt9  # bara de namngivna
```

Det behövs Node, Python 3 och Playwright med Chromium. Kontrollen `dokument` behöver också `pdfinfo`.
Portarna 4180 (appen), 4190 (hemsidan med appen under /app/) och 4174 (prototypen) ska vara lediga. Svarar någon av dem redan avbryts körningen, så att kontrollerna aldrig prövar ett äldre bygge av misstag.

Kontrollerna kan också köras som om klockan vore en annan tid, både i kontrollen och i webbläsaren:

```bash
KONTROLL_KLOCKA=2026-12-19T23:40:00Z kontroller/kor.sh moten nytt8 nytt9
```

Det är värt att göra före en publicering som rör datum. Strax efter midnatt i Sverige är det fortfarande gårdagen
i UTC, och ett datum som räknas på fel sätt syns bara då. Klockan flyttas i de kontroller som läser in `hela-menyn.cjs`.

Varje kontroll skriver OK eller FEL per sak. Loggar, skärmbilder och nedladdade filer hamnar i mappen som
skriptet skriver ut sist, eller i `KONTROLL_UT` om den är satt.

## Vad de går igenom

| Kontroll | Vad |
| --- | --- |
| `skydd`, `bedrageri` | Skyddet mot bluffakturor: varningstecken, spärrar, jäv, rutin, behörigheter |
| `live`, `nytt`, `nytt3`, `nytt5`, `nytt6` | Den riktiga appen: inloggning, Idag, fakturor, ärenden, avläsning, kontrollrapport |
| `visning`, `visning2`, `granskning` | Visningsläget som varje roll |
| `boende` | Från styrelsen: ordföranden skriver, ändrar och mejlar en nyhet, väljer dokument för de boende, den boende läser och anmäler sig för mejl, revisorn läser men skriver inte, och i det riktiga läget sidan för de boende, en fel länk och länken i nyhetsmejlet |
| `hemskarm` | Rutan Lägg Styrsam på hemskärmen: stegen för iPhone, Android och dator, knappen som installerar där webbläsaren kan, Inte nu, Inställningar, och ingen ruta när Styrsam är öppnad från hemskärmen |
| `drift` | Styrsams drift i det riktiga läget med Supabase simulerat: bara administratören ser sidan, det som saknas, att godkänna och avslå en registrering, felen och synpunkterna, och att felrapporterna är tvättade innan de lämnar webbläsaren |
| `vardag` | Rummen överst på sidorna, sidomenyn på datorn, Kommande med kalenderfilen, föreningens lån och Om något händer, på telefon, surfplatta och dator |
| `nat` | Beskedet när nätet är borta, Hämta igen, att alla sidor går att öppna utan nät, och den största texten på en liten telefon |
| `utannat` | Att appen går att öppna utan täckning, att Om något händer går att läsa då, att nycklarna aldrig sparas, att en ny version alltid visas när nätet är uppe, och att utloggning tömmer det sparade |
| `oppning` | Öppningen på hemsidan och i appen: visas en gång per besök, ett tryck eller en tangent hoppar över, inte med minskade rörelser, inte för länkar som ska öppna något direkt, och appen är färdig bakom |
| `folj` | Medlemmen följer sitt ärende med en egen länk: formuläret med Störning, kvittot med länken, medlemmens sida, styrelsen skriver tillbaka, en trasig länk, och en stor förening med 60 öppna ärenden, filter och sidor |
| `export`, `dokument`, `abonnemang`, `inbjudan` | Uttag av uppgifter, dokument, abonnemang och inbjudan av styrelsen |
| `stamma`, `stamma2`, `moten`, `protokoll` | Stämman, styrelsemöten och protokoll |
| `ekonomi` | Budget och årsavgift från ett tomt år till antagen budget och nyhet till de boende, och Jämför offerter från förfrågan till ett val med skäl, som ordförande, ledamot med jäv och revisor |
| `ansokningar` | Ansökningar om andrahand, ombyggnad och medlemskap: formuläret för de boende, det som ska kollas, frågor till medlemmen, beslutet, beskedet på medlemmens sida och uppföljningen |
| `platser` | Platser och kö: erbjudandet och svaret med den boendes egen länk, den som står på tur, skälet när någon går före, överlämningen, listan från Excel, momsen, att ställa sig i kö, en ny förening och revisorn som bara läser |
| `bestall` | Beställ hjälp från en felanmälan: rätt firma först, texten, att medlemmens uppgifter inte lämnas ut av sig själva, taket, utkastet, händelseloggen, meddelandet till medlemmen och att revisorn inte beställer |
| `kollega` | Nå en kollega: numren under Styrelsen, det egna numret, Påminn på alla åtta ställen med rätt personer, text och länkar, att numren inte skrivs ut eller sparas på enheten och att boende aldrig ser dem |
| `nytt8`, `nytt9`, `nytt10` | Avstämning mot banken, beslut mellan möten, besiktningar, svar på kallelsen, revisorns frågor |
| `hemsida`, `film`, `liv`, `nytt7`, `anmalan`, `registrering` | Hemsidan, filmerna, huset som lever och registreringen |
| `meny` | Menyn efter roll, området i sidhuvudet, avsnitt som fälls ut, Idag och utseendet på fakturakorten |
| `foreningar` | Den som har uppdrag i flera föreningar: byte, rollen i varje förening och att inget från den förra följer med |
| `konto` | Kontot och det man skriver: appen startar om medan koden hämtas, inget nät, inloggningen går ut mitt i en text, utkast som ligger kvar, utloggning här eller överallt, attesten som väntar när man loggar ut, och telefonens egen delning |
| `liggande` | Telefonen på sidan: rubriken, ingressen och knapparna på startsidan, rummen, filmen och banden i appen får plats i en låg bild |
| `tillganglighet` | Tillgängligheten med axe mot WCAG 2.2 nivå AA: appens sidor och hemsidan, på telefon och dator, i dagsläge och kvällsläge. Börjar med att visa att axe hittar fel som läggs in med flit. `TILLG_ALLT=1` går igenom alla sidor i alla fyra kombinationer |
| `valkommen`, `nytt4`, `ram` | Första besöket, länkar mellan hemsidan och appen, inbäddning |

När en text eller en knapp ändras i appen ska kontrollen som läser den ändras i samma ändring.

Vid publiceringen på GitHub körs de åtta viktigaste. Hittar någon av dem ett fel läggs ingenting upp. Där är
`KONTROLL_OM=1` satt: en kontroll som stannar körs en gång till innan den räknas som fel, och loggen från första
försöket sparas som `<namn>-forsta.log`.
