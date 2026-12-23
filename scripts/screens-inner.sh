#!/usr/bin/env bash
# Runs under the API's with-worker runner (BASE_URL = the API). Not for direct
# use: see scripts/screens.sh.
set -euo pipefail
cd "$(dirname "$0")/.."
# The API runner exports a TypeScript loader for its own steps; the web app
# and Playwright must not inherit it.
unset NODE_OPTIONS

BEARER="test:walker-demo"
WEB_URL="http://localhost:${WEB_PORT:-5199}"
JOURNEYS_PORT=$((${WEB_PORT:-5199} + 1))
JOURNEYS_URL="http://localhost:$JOURNEYS_PORT"
OFFLINE_PORT=$((${WEB_PORT:-5199} + 2))
OFFLINE_URL="http://localhost:$OFFLINE_PORT"
export WEB_URL JOURNEYS_URL OFFLINE_URL

API_URL="$BASE_URL" SEED_BEARER="$BEARER" node scripts/seed-demo.mjs

# One dev server per walker: the bearer is the server's, not the browser's, so
# the journeys get their own walker and never disturb the screenshot data.
pids=()
trap 'for pid in "${pids[@]}"; do kill -- -"$pid" 2>/dev/null || true; done' EXIT
serve() { # <port> <bearer> <log> [dev|preview]
	# setsid gives each server its own process group so the trap stops all of it.
	API_BASE_URL="$BASE_URL" API_DEV_BEARER="$2" VITE_CACHE_DIR="node_modules/.vite-$1" \
		setsid npx vite "${4:-dev}" --port "$1" --strictPort > "$3" 2>&1 &
	pids+=($!)
	for _ in $(seq 1 90); do
		curl -fsS -o /dev/null "http://localhost:$1/" 2>/dev/null && return
		sleep 1
	done
	echo "web app did not start on port $1; see $3" >&2
	exit 1
}
# The offline test needs the built app: there is no service worker in dev.
npx vite build > e2e/web-build.log 2>&1 || { cat e2e/web-build.log >&2; exit 1; }
serve "$OFFLINE_PORT" "test:walker-offline" e2e/web-preview.log preview
serve "${WEB_PORT:-5199}" "$BEARER" e2e/web-dev.log
serve "$JOURNEYS_PORT" "test:walker-journeys" e2e/web-dev-journeys.log

# shellcheck disable=SC2086
# Chromium formats native date and time inputs in the operating system's
# locale, not the page's lang, so run it as a British machine would.
LANG=en_GB.UTF-8 LC_ALL=en_GB.UTF-8 LANGUAGE=en_GB npx playwright test ${PW_ARGS:-}
