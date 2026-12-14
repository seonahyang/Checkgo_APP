#!/bin/sh
set -eu
# Only use a local Unix socket or loopback. Never read app credentials.
case "${CHECKGO_TEST_DIR:-}" in ""|/*) ;; *) exit 2 ;; esac
DB_NAME="checkgo_policy_test_$(date +%s)"
export PGHOST="${CHECKGO_TEST_DIR:-127.0.0.1}" PGPORT=55439 PGDATABASE="$DB_NAME"
createdb "$DB_NAME"
printf "%s\n" "$DB_NAME" > "${CHECKGO_TEST_DIR:-/tmp}/checkgo-policy-last-db"
for sql_file in supabase/tests/bootstrap.sql supabase/00_schema.sql supabase/migrations/202611050001_direct_cost_columns.sql supabase/migrations/202611050002_direct_cost_rpcs.sql supabase/tests/local_grants.sql supabase/tests/legacy_fixture.sql supabase/migrations/202612110001_policy_schema.sql supabase/migrations/202612110002_policy_rpcs.sql supabase/migrations/202612110003_merge_profile_cutover.sql supabase/migrations/202612120001_ui_write_rpcs.sql supabase/tests/policy_contract.sql supabase/tests/policy_edge_cases.sql supabase/tests/ui_write_contract.sql; do
  echo "Testing $sql_file"
  psql -X -v ON_ERROR_STOP=1 -f "$sql_file" >/dev/null
done
echo 'All policy SQL contract tests passed (local disposable DB only).'
