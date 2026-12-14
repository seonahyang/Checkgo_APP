#!/bin/sh
set -eu
CHECKGO_TEST_DIR=$(mktemp -d /tmp/checkgo-db.XXXXXXXX)
export CHECKGO_TEST_DIR
D=$CHECKGO_TEST_DIR
initdb -D "$D/pg" -A trust -E UTF8 --locale=C >"$D/init.log"
pg_ctl -D "$D/pg" -l "$D/pg.log" -o "-h '' -p 55439 -k $D" -w start
trap 'pg_ctl -D "$D/pg" -m fast -w stop' EXIT
sh scripts/test-policy-db.sh
node scripts/test-policy-adapter-db.mjs
python3 scripts/test-policy-concurrency.py
