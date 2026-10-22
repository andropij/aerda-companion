#!/usr/bin/env sh
set -eu
cd "$(dirname "$0")"
if [ ! -f node_modules/pg/package.json ]; then npm ci; fi
exec node server.mjs
