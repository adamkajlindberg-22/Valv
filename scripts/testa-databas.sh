#!/usr/bin/env bash
# Kör databasens test av radnivåskyddet mot en tom Postgres 15+.
# Användning: DATABASE_URL=postgres://... scripts/testa-databas.sh
# Mot en lokal Postgres utan Supabase läggs först en shim med auth.uid() och rollerna anon/authenticated.
set -euo pipefail
: "${DATABASE_URL:?Sätt DATABASE_URL till en tom testdatabas}"
cd "$(dirname "$0")/.."
psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -q -f supabase/tests/lokal_supabase_shim.sql
for f in supabase/migrations/*.sql; do psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -q -f "$f"; done
psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -q -f supabase/tests/rls_test.sql
psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -q -f supabase/tests/live_flode_test.sql
# Allt appen, hemsidan och funktionerna frågar efter ska finnas i databasen, med rätt namn och rätt rättigheter.
node scripts/appens-fragor.mjs | psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -q
