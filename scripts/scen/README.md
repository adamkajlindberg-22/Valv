# Huset på hemsidan

Huset, gatan och de sju rummen byggs med Python i Blender, och ljuset räknas ut en gång och sparas i bilder. Webbläsaren behöver därför bara visa färdiga ytor, och sidan går att köra på en vanlig telefon.

| Fil | Vad den gör |
| --- | --- |
| `lib.py` | Byggklossarna: lådor, cylindrar, rör, papper, lampor och kameran. Mått i meter, framsidan mot −y |
| `rum.py` | De sju rummen. Föremål vars namn börjar med `d_` rör sig på hemsidan |
| `hus.py` | Stommen, fasadens två halvor och gatan, och var varje rum sitter |
| `bilder.py` | Papperen och tavlorna: fakturan, bluffakturan, protokollet, rapporten, anslaget och urtavlan |
| `baka.py` | Bakar ljuset i en del och skriver `<del>.hus`, `<del>.webp` och `<del>-liten.webp` |
| `stillbilder.py` | Stillbilder: rummen när huset inte ritas i tre dimensioner, de stora bilderna längre ned och bilden till delningsbilden |
| `prov.py`, `prov_hus.py` | Snabba provbilder av ett rum eller hela huset |

## Göra om huset

Det behövs Python 3.11 med `bpy` 4.5 (Blender som Python-modul), `numpy`, `pillow` och `fonttools`, i en egen miljö utanför repot. Inget av det behövs för att bygga eller köra Styrsam.

1. `python bilder.py <bilder> <jost.ttf> <atkinson.ttf>` ritar papperen. Typsnitten görs om från `@fontsource-variable` till ttf med fonttools.
2. `python baka.py <del> <bilder> <ut> 2048 24` för varje del: `fasadV fasadH stomme gata trapphus kassor sparren styrelserum arkiv revisor vind`. Det tar några minuter per del utan grafikkort.
3. `python stillbilder.py <bilder> <ut> 96` gör stillbilderna.
4. Kopiera `.hus` och `.webp` till `hemsida/hus/`. PNG-filerna behövs inte där. Delningsbilden görs med `scripts/delningsbild.mjs`.

En enda del kan bakas om för sig när bara den har ändrats.
