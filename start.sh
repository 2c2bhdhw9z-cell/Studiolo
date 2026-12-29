#!/usr/bin/env sh
# Start Studiolo in the foreground: PORT=<n> ./start.sh  (default port 8080)
set -e
cd "$(dirname "$0")"

if ! command -v node >/dev/null 2>&1; then
  echo "Studiolo needs Node.js 20 or newer (https://nodejs.org). Install it and run ./start.sh again." >&2
  exit 1
fi
NODE_MAJOR=$(node -p 'process.versions.node.split(".")[0]')
if [ "$NODE_MAJOR" -lt 20 ]; then
  echo "Studiolo needs Node.js 20 or newer; this machine has $(node -v)." >&2
  exit 1
fi

# Server dependencies, if any are ever declared, are installed on the first start.
if [ -f package.json ] && grep -q '"dependencies"' package.json && [ ! -d node_modules ]; then
  npm install --omit=dev --no-audit --no-fund
fi

export PORT="${PORT:-8080}"
exec node server/index.js
