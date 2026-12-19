#!/usr/bin/env bash
# Kopierar villkoren, biträdesavtalet och integritetspolicyn till public/. Hemsidan och appen länkar till dem.
# Länkar blir vanlig text, eftersom de inte fungerar utanför docs/.
set -euo pipefail
cd "$(dirname "$0")/.."
for par in "docs/lansering/allmanna-villkor.md:public/villkor.txt" "docs/fortroende/personuppgiftsbitradesavtal.md:public/bitradesavtal.txt" "docs/fortroende/integritetspolicy.md:public/integritet.txt"; do
  sed -E 's/\[([^]]+)\]\([^)]+\.md\)/\1/g' "${par%%:*}" > "${par##*:}"
done
echo "Kopierat. Byt VILLKOR_VERSION i src/pris.ts om texten ändrats."
