#!/usr/bin/env bash
# Build and run a local preview using Next's standalone output.
set -euo pipefail

cd "$(dirname "${BASH_SOURCE[0]}")/.."
# A local preview has no wrangler session, and needs none: the build uses local
# bindings instead of the remote `WEB` service.
export ORLON_LOCAL_PREVIEW=1
npm run build
# Replace, don't merge. A plain copy leaves every chunk from every previous
# build in place, so a stale bundle can still be served and a fix appears not to
# have applied.
rm -rf .next/standalone/.next/static .next/standalone/public
mkdir -p .next/standalone/.next/static .next/standalone/public
cp -R .next/static/. .next/standalone/.next/static/
cp -R public/. .next/standalone/public/
PORT="${1:-3000}"

# Free the port first: a previous preview keeps running under its own process
# name, and a second server silently fails to bind while the old build keeps
# serving. Match whatever actually holds the port.
for pid in $(ss -tlnp 2>/dev/null | grep ":$PORT " | grep -o 'pid=[0-9]*' | cut -d= -f2 | sort -u); do
  kill -9 "$pid" 2>/dev/null || true
done
sleep 1

HOSTNAME=127.0.0.1 PORT="$PORT" exec node .next/standalone/server.js
