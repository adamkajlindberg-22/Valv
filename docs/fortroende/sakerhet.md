# Säkerhet i Styrsam, på en sida

**Utkast.**

- **Var och en ser bara sin egen förening.** Databasen kontrollerar vid varje fråga vem som frågar och vilken förening personen hör till (radnivåskydd i Postgres). Skyddet sitter i databasen, inte i appen.
- **Rätt person gör rätt sak.** Bara ordinarie ledamöter med pågående uppdrag attesterar. Över attestgränsen krävs två olika personer. Bara ordföranden och firmatecknarna bjuder in nya ledamöter.
- **Nya bankgiron spärras.** En faktura till ett annat bankgiro än det kända stoppas tills någon har ringt leverantören på ett nummer föreningen redan har. Styrsam flyttar aldrig pengar.
- **Dokument raderas inte av en person.** Ett dokument läggs i papperskorgen och kan läggas tillbaka. Att radera för gott kräver två i styrelsen, och protokoll, stadgar och årsredovisningar sparas för gott. Filen kan bara tas bort ur lagringen när raden är raderad.
- **Kända leverantörer godkänns av två.** Den som lägger in en leverantör med bankgiro kan inte själv godkänna bankgirot. Det gör en annan ledamot som får attestera.
- **Fakturor läses av i webbläsaren.** När någon lägger in en faktura läser Styrsam av bankgiro, belopp och övriga uppgifter ur bilden eller pdf:en i ledamotens egen telefon eller dator. Fakturan skickas inte till någon annan tjänst för det. Bankgiro, OCR-nummer och organisationsnummer fylls bara i när kontrollsiffran stämmer, osäkert lästa siffror lämnas tomma, och ledamoten kontrollerar allt mot fakturan. Spärren av nya bankgiron gäller oavsett hur bankgirot kom in.
- **Påminnelser utan innehåll.** Mejlen om att något väntar säger bara hur mycket, aldrig vad. De ber aldrig om koder eller betalningar, och var och en stänger av dem själv.
- **Allt viktigt loggas.** Varje ändring sparas med vem och när. Ingen användare kan ändra eller radera loggen.
- **Inga lösenord.** Inloggning med kod till e-posten, och senare BankID och Freja eID. Appen skapar konton bara via en inbjudan, och öppen registrering stängs i Supabase före lansering.
- **Den som slutar kommer inte in.** Behörigheten upphör samma dag som uppdraget, och kontot tas bort automatiskt tolv månader senare.
- **Kryptering.** All trafik går över HTTPS. Databasen är krypterad där den lagras.
- **Uppgifterna finns i Stockholm.** Se [Underbiträden](underbitraden.md) för vad som behandlas var.
- **Testat vid varje ändring.** Databasens skydd, flödet från faktura till attest och språket på varje sida testas automatiskt innan något läggs upp.
- **Ärlig om det som återstår.** Egen domän med SPF, DKIM och DMARC, BankID, och en extern säkerhetsgranskning före lansering. Supabases säkerhetskopior av databasen tar inte med de uppladdade filerna. Därför kopieras databasen och filerna varje natt till Hetzner i Helsingfors, låsta i 90 dagar så att ingen kan radera dem. Kopian är byggd och testad, men börjar först när kontot hos Hetzner finns, se [Säkerhetskopian](../drift/sakerhetskopia.md).
