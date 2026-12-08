#!/bin/sh
# Runs the whole e2e as CI does (DEC-099): the stub ADO (:8090), the relay (:8788) and the built web app (:5175),
# then the Playwright checks against them. Needs `npm ci`, `npm run build` and `npx playwright install chromium` first.
# Usage: sh tools/e2e/ci-run.sh [out-dir]
set -eu
out="${1:-e2e-out}"
cd "$(dirname "$0")/../.."
mkdir -p "$out"

for port in 8090 8788 5175; do
  if command -v nc >/dev/null && nc -z 127.0.0.1 $port 2>/dev/null; then
    echo "Port $port is already in use: stop what runs there first." >&2
    exit 1
  fi
done

pids=""
stop() { [ -n "$pids" ] && kill $pids 2>/dev/null || true; }
trap stop EXIT INT TERM

node tools/stub-ado/server.mjs > "$out/stub.log" 2>&1 &
pids="$pids $!"
PORT=8788 RELAY_PUBLIC_URL=http://localhost:8788 RELAY_ALLOWED_OPENERS=http://localhost:5175 \
  ADO_ALLOWED_ORG_URLS=http://localhost:8090/DefaultCollection OPENWEBUI_BASE_URL=http://localhost:8090 \
  node relay/dist/server.js > "$out/relay.log" 2>&1 &
pids="$pids $!"
(cd web && exec npx vite preview --port 5175 --strictPort) > "$out/web.log" 2>&1 &
pids="$pids $!"

wait_for() {
  i=0
  until curl -s -o /dev/null "$1"; do
    i=$((i + 1))
    if [ "$i" -gt 60 ]; then echo "$1 did not answer in 60 s" >&2; exit 1; fi
    sleep 1
  done
}
wait_for http://localhost:8090/_stub/history/0
wait_for http://localhost:8788/health
wait_for http://localhost:5175/

E2E_RELAY=http://localhost:8788 node tools/e2e/workspace-fixture.cjs "$out"
