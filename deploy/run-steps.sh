#!/bin/sh
# Runs every non-comment line of deploy/runtime-steps.txt, then hands over to the real command (exec "$@").
# It is the image ENTRYPOINT, so both containers (web + harvester) install their own dependencies before starting:
#   docker compose: web -> node server.js          harvester -> node scripts/harvest/worker.js
# If you start the app with your own script instead, copy the lines of runtime-steps.txt into it (the key one: npm ci --omit=dev).
set -e
cd "$(dirname "$0")/.."

# npm ci is skipped when node_modules already matches package-lock.json (fast restarts of the same container)
npm_current() { [ -f node_modules/.package-lock.json ] && [ -d node_modules/express ] && [ ! package-lock.json -nt node_modules/.package-lock.json ]; }

grep -v '^[[:space:]]*#' deploy/runtime-steps.txt | grep -v '^[[:space:]]*$' | while IFS= read -r step; do
  case "$step" in
    "npm ci"*) if npm_current; then echo "[gitarista] dependencies up to date"; continue; fi ;;
  esac
  echo "[gitarista] $step"
  sh -c "$step"
done
[ "$#" -gt 0 ] && exec "$@"
exit 0
