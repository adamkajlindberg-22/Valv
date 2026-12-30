#!/usr/bin/env bash
# Lägger tillbaka databasen ur säkerhetskopian i ett nytt projekt där migreringarna redan är körda.
#   scripts/aterstall-databas.sh kopia/databas/2027-03-14.dump "<adressen till det nya projektet>"
# Allt läggs in i en enda omgång: går något fel ändras ingenting. Ett projekt som redan har föreningar rörs aldrig.
set -euo pipefail
[ $# -eq 2 ] || { echo 'Så här: scripts/aterstall-databas.sh <filen.dump> "<adressen till det nya projektet>"'; exit 1; }
dump="$1"; adress="$2"
[ -f "$dump" ] || { echo "Filen $dump finns inte."; exit 1; }
finns=$(psql "$adress" -v ON_ERROR_STOP=1 -qAt -c "select count(*) from public.foreningar") || { echo "Databasen svarar inte, eller så är migreringarna inte körda."; exit 1; }
[ "$finns" = 0 ] || { echo "Projektet har redan $finns föreningar. Kopian läggs bara i ett nytt projekt."; exit 1; }

tmp=$(mktemp -d); trap 'rm -rf "$tmp"' EXIT; umask 077
pg_restore --data-only --schema=public -f "$tmp/public.sql" "$dump"
# Ur inloggningsdelen behövs bara konton. Resten hör till det gamla projektet och finns redan i det nya.
pg_restore --data-only --schema=auth --table=users --table=identities -f "$tmp/auth.sql" "$dump"
# Migreringarna lägger in några egna rader, bland annat hemligheten bakom de privata länkarna. Kopians ska gälla.
cat > "$tmp/tom.sql" <<'SQL'
do $$ declare t text; begin
  select string_agg(format('%I.%I', schemaname, tablename), ', ') into t from pg_tables where schemaname = 'public';
  execute 'truncate ' || t;
end $$;
SQL
# "replica" stänger av triggrarna under inläsningen, så att loggen och reglerna inte körs en gång till.
psql "$adress" -q --single-transaction -v ON_ERROR_STOP=1 -c "set session_replication_role = replica" \
  -f "$tmp/tom.sql" -f "$tmp/auth.sql" -f "$tmp/public.sql" > /dev/null
psql "$adress" -qAt -c "select format('Klart. %s föreningar, %s personer, %s dokument och %s fakturor är tillbaka.',
  (select count(*) from public.foreningar), (select count(*) from public.personer), (select count(*) from public.dokument), (select count(*) from public.fakturor))"
