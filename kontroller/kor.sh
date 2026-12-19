#!/usr/bin/env bash
# Webbläsarkontrollerna: bygger appen med påhittad förening, hemsidan och prototypen, startar dem på den här
# datorn och går igenom dem i Chrome som en användare skulle göra. Kräver Node, Python 3 och Playwright med Chromium.
#   kontroller/kor.sh              alla kontroller, ungefär 25 minuter
#   kontroller/kor.sh viktigast    de sju som körs vid varje publicering
#   kontroller/kor.sh moten nytt9  bara de namngivna
# Varje kontroll skriver OK eller FEL per sak. Skriptet slutar med fel om någon kontroll gör det.
# Med KONTROLL_OM=1 körs en kontroll som stannar en gång till innan den räknas som fel. Det används vid
# publiceringen, där en långsam maskin annars kan stoppa en riktig ändring.
set -u
cd "$(dirname "$0")/.."
ALLA="skydd live folj boende bedrageri nytt export granskning visning visning2 nytt3 nytt5 nytt6 abonnemang dokument inbjudan stamma stamma2 valkommen protokoll nytt4 nytt7 hemsida film liv ram anmalan registrering moten nytt8 nytt9 nytt10 meny foreningar tillganglighet inspelning oppning hemskarm drift"
VIKTIGAST="skydd live visning meny foreningar hemsida registrering tillganglighet"
VAL="${*:-$ALLA}"
[ "$VAL" = "viktigast" ] && VAL="$VIKTIGAST"
B="${KONTROLL_BYGGE:-$(mktemp -d)}"
export KONTROLL_UT="${KONTROLL_UT:-$B/ut}"
[ -d node_modules/playwright ] || export NODE_PATH="${NODE_PATH:-$(npm root -g)}"
mkdir -p "$KONTROLL_UT"

if [ -z "${KONTROLL_BYGG_INTE:-}" ]; then
  echo "Bygger appen, hemsidan och prototypen i $B"
  # Adressen finns inte. Kontrollerna och visningsläget svarar själva på det appen frågar databasen om.
  VITE_SUPABASE_URL=https://valv.test VITE_SUPABASE_PUBLISHABLE_KEY=sb_publishable_test npx vite build --mode live --outDir "$B/app" --emptyOutDir > "$B/bygg.log" 2>&1 || { tail -20 "$B/bygg.log"; exit 1; }
  npm run -s build:hemsida >> "$B/bygg.log" 2>&1 || { tail -20 "$B/bygg.log"; exit 1; }
  rm -rf "$B/sajt"; mkdir -p "$B/sajt"; cp -r dist-hemsida/. "$B/sajt/"; cp -r "$B/app" "$B/sajt/app"; mkdir -p "$B/sajt/prototyp"; cp scripts/prototyp-flyttad.html "$B/sajt/prototyp/index.html"; scripts/sajt/lagg-till.sh "$B/sajt" >> "$B/bygg.log" 2>&1
  npx vite build --outDir "$B/prototyp" --emptyOutDir >> "$B/bygg.log" 2>&1 || { tail -20 "$B/bygg.log"; exit 1; }
fi

# En port som redan svarar hör till något annat, till exempel ett äldre bygge. Då skulle kontrollerna pröva fel sidor.
for port in 4180 4174 4190; do
  if curl -s -o /dev/null "http://127.0.0.1:$port/"; then echo "Port $port är upptagen av något annat. Stäng det och kör igen."; exit 1; fi
done

PIDS=""
stang() { for p in $PIDS; do kill "$p" 2>/dev/null; done; }
trap stang EXIT
servera() { (cd "$1" && exec python3 -m http.server "$2" --bind 127.0.0.1 > "$B/p$2.log" 2>&1) & PIDS="$PIDS $!"; }
servera "$B/app" 4180
servera "$B/prototyp" 4174
servera "$B/sajt" 4190
for port in 4180 4174 4190; do
  for _ in $(seq 1 40); do curl -s -o /dev/null "http://127.0.0.1:$port/" && break; sleep 0.5; done
  curl -s -o /dev/null "http://127.0.0.1:$port/" || { echo "Port $port svarar inte. Är den upptagen?"; exit 1; }
done

fel=0
for c in $VAL; do
  [ -f "kontroller/$c.cjs" ] || { echo "$c: finns ingen sådan kontroll"; fel=1; continue; }
  (cd kontroller && timeout 600 node "$c.cjs") > "$KONTROLL_UT/$c.log" 2>&1; kod=$?
  n=$(grep -c '^FEL  ' "$KONTROLL_UT/$c.log"); ok=$(grep -c '^OK' "$KONTROLL_UT/$c.log")
  if [ -n "${KONTROLL_OM:-}" ] && { [ "$kod" -ne 0 ] || [ "$n" -gt 0 ]; }; then
    echo "$c: stannade ($n fel, slutkod $kod), körs en gång till"; grep '^FEL  ' "$KONTROLL_UT/$c.log" | head -4
    cp "$KONTROLL_UT/$c.log" "$KONTROLL_UT/$c-forsta.log"
    (cd kontroller && timeout 600 node "$c.cjs") > "$KONTROLL_UT/$c.log" 2>&1; kod=$?
    n=$(grep -c '^FEL  ' "$KONTROLL_UT/$c.log"); ok=$(grep -c '^OK' "$KONTROLL_UT/$c.log")
  fi
  if [ "$kod" -ne 0 ] || [ "$n" -gt 0 ]; then fel=1; echo "$c: FEL ($n fel, $ok ok, slutkod $kod)"; grep '^FEL  ' "$KONTROLL_UT/$c.log" | head -8; [ "$n" -eq 0 ] && tail -5 "$KONTROLL_UT/$c.log"
  else echo "$c: $ok ok"; fi
done
echo "Loggar och skärmbilder ligger i $KONTROLL_UT"
exit $fel
