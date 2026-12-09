# Lanseringsmaterialet

Det här är materialet för planen till lansering: samtalen i december och januari, piloten i februari och mars, och de första fakturorna i mars. Planen med grindar och veckolistor finns i dokumentet ”Styrsam: plan till lansering”.

**Allt är utkast.** Villkor, pilotavtal och brev ska granskas av en jurist innan de används. Där det står [inom hakparentes] saknas uppgifter som bestäms senare, till exempel bolagets namn och telefonnummer.

| Material | Används när |
| --- | --- |
| [Samtalsguide](samtalsguide.md) | De 20 samtalen i fas 1, före grind G1 |
| [Brev till föreningar](brev-till-foreningar.md) | Första kontakten med en förening |
| [Pilotavtal](pilotavtal.md) | När en förening tackar ja till att prova |
| [Förslag till beslut](forslag-till-beslut.md) | Inför styrelsemötet där föreningen bestämmer sig |
| [Allmänna villkor](allmanna-villkor.md) | Vid beställningen i appen |
| [Fakturarutin](fakturarutin.md) | Från mars: upplägg, fakturor, påminnelser och pilotens måndagslista |

Villkoren och biträdesavtalet visas också i appen vid beställningen, som `public/villkor.txt` och `public/bitradesavtal.txt`. När ett av dem ändras: kör `scripts/villkor-txt.sh` och byt `VILLKOR_VERSION` i `src/pris.ts`, så att Styrsam sparar vilken version varje förening godkände.
