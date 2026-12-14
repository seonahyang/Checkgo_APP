#!/bin/sh
set -eu
VITE_SUPABASE_URL=http://127.0.0.1:54321 VITE_SUPABASE_ANON_KEY=test-only \
  node_modules/.bin/vite --host 127.0.0.1 --port 5177 --strictPort &
server=$!
trap 'kill "$server" 2>/dev/null || true' EXIT
for attempt in $(seq 1 50); do
  kill -0 "$server" || exit 1
  if curl -fsS http://127.0.0.1:5177/ >/dev/null 2>&1; then
    kill -0 "$server" || exit 1
    node scripts/test-browser.cjs
    exit
  fi
  sleep 0.2
done
exit 1
