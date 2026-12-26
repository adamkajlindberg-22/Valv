# Huset på hemsidan

Huset, gatan och de sju rummen byggs med Python i Blender, och ljuset räknas ut en gång och sparas i bilder. Webbläsaren behöver därför bara visa färdiga ytor, och sidan går att köra på en vanlig telefon.

| Fil | Vad den gör |
| --- | --- |
| `bib.py` | Biblioteket med fotograferade material, inskannade möbler och himlar: hur de läggs på, i vilken storlek och ton |
| `lib.py` | Byggklossarna: lådor, cylindrar, rör, papper, lampor och kameran. Mått i meter, framsidan mot −y |
| `rum.py` | De sju rummen. Föremål vars namn börjar med `d_` rör sig på hemsidan |
| `hus.py` | Stommen, fasadens två halvor och gatan, och var varje rum sitter |
| `bilder.py` | Papperen och tavlorna: fakturan, bluffakturan, protokollet, rapporten, anslaget, urtavlan, fyra tavlor, mattorna och fiskbensmönstret till golven |
| `malningar.py`, `kvistar.py` | Två oljemålningar, och bilden med kvistar som träden på gatan är gjorda av |
| `baka.py` | Bakar ljuset i en del och skriver `<del>.hus` och tre bilder av samma yta: `<del>-stor.webp`, `<del>.webp` och `<del>-liten.webp`. För rummen också `<rum>-yta.webp`: hur ytan lutar och hur blank den är |
| `laga.py` | Lagar prickar på små ytor efter bakningen. De blev för små för att få eget ljus och lånar färgen från ytan bredvid |
| `husfil.py` | Packar `.hus`-filerna till ungefär halva storleken, utan att något går förlorat. Hemsidan läser bara packade filer |
| `dubbla.py` | Letar efter ytor som ligger exakt i varandra. De flimrar på hemsidan. Kör den när något har byggts om |
| `fonster.py` | Det man ser genom fönstren från gatan (`fonster.webp`), gardiner och saker på fönsterbrädan (`karm.webp`), rundbilder av rummen till blänket (`runt.webp`) och de två himlarna |
| `platsbilder.mjs <mapp>` | Fotograferar varje rum i hemsidans egen 3D-scen, från där besökaren står på dator och på telefon. Ger `plats.png` och `plats-liten.png`, som sparas som webp (kvalitet 72) i `hemsida/hus/`. Bilden visas i rummets öppning medan rummet hämtas. Kör om den när ett rum har bakats om. |
| `stillbilder.py` | Stillbilder: rummen när huset inte ritas i tre dimensioner, de stora bilderna längre ned och bilden till delningsbilden |
| `kvarter.py` | Kvarteret vid priset: fem hus med trettio fönster var, en bild med alla släckta och en med alla tända, och `pris-fonster.json` med fönstrens plats |
| `lampfri.py` | Klistrar in ytan där taklampan satt, i bilder där den annars skärs av i överkanten |
| `opal.py` | Ger taklampans glob samma opalglas och sken som i 3D-resan. Körs på stillbilderna av rummen, före export till webp |
| `prov.py`, `prov_hus.py` | Snabba provbilder av ett rum eller hela huset |

## Var materialen kommer ifrån

Trä, puts, tyg, marmor, möbler, lampor och himlar kommer från [Poly Haven](https://polyhaven.com). De är fotograferade eller inskannade och släppta med CC0, så de får användas fritt även i en tjänst som säljs, utan att källan anges. Filerna ligger inte i repot. De läggs i en egen mapp som pekas ut med miljövariabeln `BIB`:

- `t/<yta>/diff.jpg`, `nor.jpg` och `rough.jpg` för material
- `m/<föremål>/` med `.gltf`, `.bin` och `textures/` för föremål
- `h/<himmel>_2k.hdr` för himlar

Vilka som behövs står i anropen till `foto(`, `modell(` och `himmel(` i `rum.py`, `hus.py` och `bib.py`. Papperen, mattorna, tavlorna och kvistarna ritar vi själva.

## Göra om huset

Det behövs Python 3.11 med `bpy` 4.5 (Blender som Python-modul), `numpy`, `pillow` och `fonttools`, i en egen miljö utanför repot. Inget av det behövs för att bygga eller köra Styrsam.

Sätt `BIB` först, se ovan.

1. `python bilder.py <bilder> <jost.ttf> <atkinson.ttf>` ritar papperen och mattorna, `python malningar.py $BIB <bilder>` målningarna och `python kvistar.py $BIB <bilder>/kvistar.png .026` kvistarna. Siffran är hur stor bit av grenen varje kvist tas ur, som radie i meter. En stor bit blir tät, och på håll ser den då ut som ett enda stort löv. Spara också kvistarna som `kvistar.webp`, med genomskinligheten kvar. Typsnitten görs om från `@fontsource-variable` till ttf med fonttools.
2. `python baka.py <del> <bilder> <ut> 2048 32` för varje del: `fasadV fasadH stomme gata trapphus kassor sparren styrelserum arkiv revisor vind`. Ett rum tar 20 till 30 minuter utan grafikkort när två delar räknas samtidigt på fyra kärnor. Ljuset räknas i 2 048 punkter och färgerna i 4 096, så att trä, tapet och tavlor är skarpa även nära.
   Kör sedan `python laga.py <ut> <del> ...` för rummen och `python husfil.py <ut> <del> ...` för de fyra andra delarna. Båda packar filerna, och det tar några sekunder.
3. `python fonster.py <bilder> <ut> 48 <del>` för `karm`, `himmel` och `rum-<rum>` och `runt-<rum>` för varje rum samt `runt-ute`. Sist `samla`, som sätter ihop bilderna. Ändras ett rum behöver båda dess bilder göras om.
4. `python stillbilder.py <bilder> <ut> 44` gör stillbilderna. Med namn efter siffran görs bara de bilderna, till exempel `40 bild-fore bild-efter` för jämförelsen av bordet på startsidan. De två behöver också `jost.ttf` (lapparna) och `skarm-idag.png` (en skärmbild av sidan Idag, 390×800 i tre gångers skärpa) i mappen med bilder. `SKALA=25` ger små provbilder. Bilderna bild-fore, bild-efter och rummen i appens band görs en gång till med `UTAN_TAKLAMPA=1` i en egen mapp, med utskriften sparad som `<namn>.log` bredvid bilden. `python lampfri.py <hela> <bitar> <ut> namn...` klistrar sedan in dem. `BIT=0.2,0.8` ritar bara den delen av höjden, räknat nedifrån, när en bild behöver bli skarpare utan att allt ritas om.
5. Kopiera `.hus` och `.webp` till `hemsida/hus/`. PNG-filerna behövs inte där. Delningsbilden görs med `scripts/delningsbild.mjs`.
6. `node scripts/scen/startbilder.mjs <mapp>` gör den första vyn, `hem-bred.webp` och `hem-hog.webp` (kvalitet 78) i `hemsida/hus/`. Huset i dem ska stå exakt där 3D-huset står, annars ser sidan ut att zooma när de byts. Reglerna finns vid `.resa-bild` i `hemsida.css`, och `kontroller/stilla.cjs` prövar det. Bilden i appen, `src/live/rum/kvall.webp`, tas med `scripts/hus-stillbild.mjs`. Har fasaden ändrats måste fönstrens läge i `src/live/Kvallshus.tsx` mätas om.

En enda del kan bakas om för sig när bara den har ändrats.

Kvällsljuset ute kommer från `kvall()` i `bib.py`. `LYFT` säger hur mycket ljusare himlen lyser på huset än den ser ut i bild. Så syns fasadens färg och detaljer medan himlen ändå är i skymning. Rummen har eget ljus och påverkas inte.

## Så visas det i webbläsaren

`hemsida/hus3d.ts` bygger scenen och styr kameran. `hemsida/ljus3d.ts` lägger på skenet runt lamporna, filmtonen och speglingen i golven och på den våta gatan.

- En telefon visar den minsta bilden av hela huset och `<del>.webp` av det rum man är i. En dator visar `<del>.webp`, och `<del>-stor.webp` av rummet man är i om skärmen är tillräckligt skarp och datorn har minne nog.
- Fönstren mot gatan visar husets riktiga rum. Bilden av rummet räknas om efter var man tittar ifrån, så att det får djup, och gardinen och det som står på brädan hänger framför. Under advent tänds ljusstakar.
- Himlen är två fotograferade himlar, en kväll och en morgon. Stjärnorna och månen ritas ovanpå.
- Lack, marmor och porslin blänker när man rör sig, efter `<rum>-yta.webp` och rummets rundbild.
- Går det trögt tas speglingen bort först. Sedan ritas huset med färre bildpunkter. I vila ritas bara varannan bild, och då mäts inget, så att skärpan inte sänks i onödan.
- Allt skickas till grafiken i små steg, ett per bildruta, innan man kommer dit: bilderna i remsor, formerna några åt gången och programmen i bakgrunden. Den som lägger till något i ett rum lägger det i gruppen från `tillbehor()`, så att det görs klart i förväg. `kontroller/liv.cjs` stannar om något skickas medan man rullar.
- Går ett rum inte att hämta försöker sidan tre gånger. Sedan står stillbilden av rummet kvar, och resten av huset fungerar.
