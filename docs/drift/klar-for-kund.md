# Klar för kund

Listan över allt en kund möter i Styrsam. Varje del bockas av för sig, mot samma sju krav. En del är klar först när alla
sju är uppfyllda och det finns en kontroll som skulle bli röd om den gick sönder.

## Kraven

1. **Från tomt till klart.** Det går att börja utan uppgifter och komma hela vägen till resultatet.
2. **Ändra och ångra.** Det som är fel går att rätta eller ta bort, och det som inte går att ändra säger det innan.
3. **Fel säger vad man gör.** Dåligt nät, dubbla tryck, konstiga värden och läsläge ger ett begripligt besked, och inget skrivet försvinner.
4. **Rätt person.** Varje roll ser och får göra det den ska. Databasen säger nej själv, inte bara knappen.
5. **Sant.** Texten säger bara det som har hänt eller kommer att hända.
6. **Läsbart överallt.** Telefon, dator, kvällsläge, störst text och utskrift.
7. **Räcker i verkligheten.** Den som gör uppgiften på riktigt behöver inte ett annat verktyg vid sidan av för att bli klar.

## Delarna

| Nr | Del | Klar | Kontroll |
|---|---|---|---|
| 1.1 | Startsidan | ja | hemsida, film, liv, stilla, ram |
| 1.2 | Registrera föreningen | ja | anmalan, registrering |
| 1.3 | Övriga hemsidor (bedrägeri, villkor, integritet, felsidan) | ja | hemsida |
| 1.4 | Inbjudan och tacka ja | ja | inbjudan, valkommen, klar |
| 1.5 | Logga in och ut | ja, se nedan | konto, klar |
| 1.6 | Kom igång och hemskärmen | ja | nystart, hemskarm |
| 1.7 | Idag | ja | vardag, liv |
| 1.8 | Menyn, sök och flera föreningar | ja | meny, foreningar, klar |
| 2.1 | Lägga in en faktura | ja | nytt, granskning, klar |
| 2.2 | Attestera och avvisa | ja | granskning, live, klar |
| 2.3 | Att betala | ja | ekonomi |
| 2.4 | Leverantörer och bankgiron | ja | nytt3, nytt4, klar |
| 2.5 | Skydd mot bedrägerier | ja | bedrageri, skydd, klar |
| 2.6 | Budget och årsavgift | ja | ekonomi, klar |
| 2.7 | Föreningens lån | ja | ekonomi |
| 2.8 | Jämför offerter | ja | ekonomi |
| 2.9 | Beställning av arbete | ja | bestall, klar |
| 3.1 | Styrelsemöten och kallelsen | ja | moten, klar |
| 3.2 | Inför mötet | ja | nytt9 |
| 3.3 | Spela in mötet | ja, se nedan | inspelning, klar |
| 3.4 | Protokoll | ja | protokoll, klar |
| 3.5 | Beslut att följa upp | ja | nytt5, klar |
| 3.6 | Beslut mellan möten | ja | nytt8, klar |
| 3.7 | Stämman | ja | stamma, stamma2, klar |
| 4.1 | Ärenden | ja | live, folj, klar |
| 4.2 | Formuläret och medlemmens sida | ja | formular, folj, klar |
| 4.3 | Kommande och kalendern | ja | ekonomi, klar |
| 4.4 | Om något händer | ja | ekonomi, utannat |
| 4.5 | Dokument och avtal | ja | dokument, klar |
| 4.6 | Årets uppgifter | ja | nytt6, klar |
| 4.7 | Underhållsplan | ja | nytt7, klar |
| 4.8 | Besiktningar | ja | nytt8 |
| 5.1 | Stäm av mot banken | ja | nytt8, klar |
| 5.2 | Kontrollrapport | ja | visning2, klar |
| 5.3 | Revisorns frågor | ja | nytt10, klar |
| 5.4 | Underlag till förvaltningsberättelsen | ja | nytt8, klar |
| 5.5 | Rutin mot bedrägerier | ja | skydd |
| 5.6 | Jävsdeklaration | ja | skydd, klar |
| 5.7 | Behörigheter | ja | skydd, klar |
| 6.1 | Styrelsen och Påminn | ja | inbjudan, kollega, klar |
| 6.2 | Ansökningar | ja | ansokningar |
| 6.3 | Platser och kö | ja | platser, klar |
| 6.4 | Från styrelsen och de boendes sida | ja | boende, klar |
| 6.5 | Styrelsens år | ja | vardag |
| 6.6 | Ny i styrelsen | ja | nytt10 |
| 6.7 | Föreningen, abonnemang, överlämning och export | ja, se nedan | abonnemang, export, klar |
| 6.8 | Inställningar och Tyck till | ja | nytt10, konto, klar |
| 7.1 | Databasens regler och rättigheter | ja | databastesterna |
| 7.2 | Nattliga jobb och gallring | ja | databastesterna |
| 7.3 | Mejlen | ja, se nedan | databastesterna |
| 7.4 | Molnfunktionerna | ja | avlas, forvaltarlista |
| 7.5 | Fel, drift och säkerhetskopia | ja, se nedan | drift, test:kopia |
| 7.6 | Avtal, policy och driftdokument | ja, se nedan | test:text |

Alla 53 delarna gicks igenom i december 2026. Kontrollen `klar` använder verktygen som en styrelse gör: lägger in, ändrar,
ångrar, tar bort och skriver ut. De andra kontrollerna prövar varje del för sig.

## Det som väntar på något utanför koden

Delarna nedan är byggda och provade, men börjar fungera skarpt först när det här är gjort.

| Del | Väntar på | Så gör du |
|---|---|---|
| 1.5 Logga in, 7.3 Mejlen | Brevo kopplat till Supabase, med de tre mejlmallarna | [doman-och-epost.md](doman-och-epost.md) |
| 3.3 Spela in mötet | Bergets nyckel bland funktionernas hemligheter | README, Inspelade möten |
| 7.5 Säkerhetskopia | Konto och nycklar hos Hetzner. Ingen kopia tas förrän dess | [sakerhetskopia.md](sakerhetskopia.md) |
| 6.7 Abonnemang, 7.6 Avtal och policy | Bolagets namn och kontaktuppgifter, och en jurists genomläsning | `docs/fortroende` och `docs/lansering` |

Allt är provat i Chrome på dator, också i telefonens storlek. Det här återstår att prova: appen på en riktig iPhone och
Android, och kontoutdrag i den form bankerna själva lämnar ut dem.

## När något ändras

Ändras en del så att den gör något nytt gäller de sju kraven igen för den delen. Lägg till ett steg i `klar`, eller i delens egen
kontroll, innan den bockas av.
