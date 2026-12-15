#!/bin/bash
# Lägger felsidan, sidan om bluffakturor, robots.txt och sitemap.xml i den byggda sajten, med rätt adress.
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
