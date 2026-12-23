#!/bin/bash
# Lägger felsidan, sidan om bluffakturor, villkoren och de andra avtalstexterna, robots.txt och sitemap.xml i den byggda sajten, med rätt adress.
# Användning: scripts/sajt/lagg-till.sh <sajtens mapp>   (adressen tas ur VITE_SIDANS_ADRESS)
set -euo pipefail
ut="$1"
adress="${VITE_SIDANS_ADRESS:-}"
adress="${adress:-https://adamkajlindberg-22.github.io/Valv/}"
adress="${adress%/}/"
# Sökvägen efter domänen: /Valv/ på GitHub Pages, / på en egen domän.
bas="/$(printf '%s' "$adress" | sed -E 's#^https?://[^/]+/?##')"
mapp="$(dirname "$0")"
for f in 404.html robots.txt sitemap.xml; do
  sed -e "s#%BAS%#${bas}#g" -e "s#%ADRESS%#${adress}#g" "$mapp/$f" > "$ut/$f"
done
# Den öppna sidan om bluffakturor, för alla styrelser.
mkdir -p "$ut/bedrageri"
sed -e "s#%BAS%#${bas}#g" -e "s#%ADRESS%#${adress}#g" "$mapp/bedrageri.html" > "$ut/bedrageri/index.html"
# Villkoren, biträdesavtalet, integritetspolicyn och de texter de hänvisar till, ur docs/.
node "$mapp/juridik.mjs" "$ut" "$adress"
# Samma typsnitt som resten av Styrsam, från den egna adressen. Inget hämtas från någon annan.
mkdir -p "$ut/typsnitt"
rot="$mapp/../../node_modules/@fontsource-variable"
cp "$rot/jost/files/jost-latin-wght-normal.woff2" "$ut/typsnitt/jost.woff2"
cp "$rot/atkinson-hyperlegible-next/files/atkinson-hyperlegible-next-latin-wght-normal.woff2" "$ut/typsnitt/atkinson.woff2"
# Två bilder ur huset, till felsidan och sidan om bluffakturor.
mkdir -p "$ut/bilder"
cp "$mapp/../../hemsida/hus/bild-port.webp" "$ut/bilder/port.webp"
cp "$mapp/../../hemsida/hus/bild-kupa.webp" "$ut/bilder/kupa.webp"
