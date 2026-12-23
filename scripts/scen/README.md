# Huset på hemsidan

Huset, gatan och de sju rummen byggs med Python i Blender, och ljuset räknas ut en gång och sparas i bilder. Webbläsaren behöver därför bara visa färdiga ytor, och sidan går att köra på en vanlig telefon.

| Fil | Vad den gör |
| --- | --- |
| `lib.py` | Byggklossarna: lådor, cylindrar, rör, papper, lampor och kameran. Mått i meter, framsidan mot −y |
| `rum.py` | De sju rummen. Föremål vars namn börjar med `d_` rör sig på hemsidan |
| `hus.py` | Stommen, fasadens två halvor och gatan, och var varje rum sitter |
| `bilder.py` | Papperen och tavlorna: fakturan, bluffakturan, protokollet, rapporten, anslaget, urtavlan, fyra tavlor och fiskbensmönstret till golven |
| `baka.py` | Bakar ljuset i en del och skriver `<del>.hus` och tre bilder av samma yta: `<del>-stor.webp`, `<del>.webp` och `<del>-liten.webp` |
| `stillbilder.py` | Stillbilder: rummen när huset inte ritas i tre dimensioner, de stora bilderna längre ned och bilden till delningsbilden |
| `prov.py`, `prov_hus.py` | Snabba provbilder av ett rum eller hela huset |

## Göra om huset

Det behövs Python 3.11 med `bpy` 4.5 (Blender som Python-modul), `numpy`, `pillow` och `fonttools`, i en egen miljö utanför repot. Inget av det behövs för att bygga eller köra Styrsam.

1. `python bilder.py <bilder> <jost.ttf> <atkinson.ttf>` ritar papperen. Typsnitten görs om från `@fontsource-variable` till ttf med fonttools.
2. `python baka.py <del> <bilder> <ut> 2048 32` för varje del: `fasadV fasadH stomme gata trapphus kassor sparren styrelserum arkiv revisor vind`. Det tar fem till sex minuter per del utan grafikkort. Ljuset räknas i 2 048 punkter och färgerna i 4 096, så att trä, tapet och tavlor är skarpa även nära.
3. `python stillbilder.py <bilder> <ut> 44` gör stillbilderna. Med namn efter siffran görs bara de bilderna, till exempel `40 bild-fore bild-efter` för jämförelsen av bordet på startsidan. De två behöver också `jost.ttf` (lapparna) och `skarm-idag.png` (en skärmbild av sidan Idag, 390×800 i tre gångers skärpa) i mappen med bilder. `SKALA=25` ger små provbilder.
4. Kopiera `.hus` och `.webp` till `hemsida/hus/`. PNG-filerna behövs inte där. Delningsbilden görs med `scripts/delningsbild.mjs`.
5. Fotografera den första vyn med `scripts/hus-stillbild.mjs` och lägg bilderna i `hemsida/hus/hem-bred.webp`, `hemsida/hus/hem-hog.webp` och `src/live/rum/kvall.webp`. Har fasaden ändrats måste fönstrens läge i `src/live/Kvallshus.tsx` mätas om.

En enda del kan bakas om för sig när bara den har ändrats.

## Så visas det i webbläsaren

`hemsida/hus3d.ts` bygger scenen och styr kameran. `hemsida/ljus3d.ts` lägger på skenet runt lamporna, filmtonen och speglingen i golven och på den våta gatan.

- En telefon visar den minsta bilden av hela huset och `<del>.webp` av det rum man är i. En dator visar `<del>.webp`, och `<del>-stor.webp` av rummet man är i om skärmen är tillräckligt skarp och datorn har minne nog.
- Fönstren mot gatan är inte bakade. Rummet bakom rutan räknas ut medan man tittar, och under advent tänds ljusstakar.
- Går det trögt tas speglingen bort först. Sedan ritas huset med färre bildpunkter.
