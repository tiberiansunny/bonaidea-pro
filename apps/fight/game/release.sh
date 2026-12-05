#!/usr/bin/env bash
# Build client + worker bundle into ../ (apps/fight/public, apps/fight/worker) for Workers Builds.
set -euo pipefail
cd "$(dirname "$0")"
OUT="${1:-..}"
npm test --silent
(cd packages/server && npx vitest run --silent)
(cd packages/client && npx vite build)
(cd packages/server && npx esbuild src/worker.ts --bundle --format=esm --platform=neutral --target=es2022 --main-fields=module,main --outfile="$OUT/worker/index.js" --log-level=warning)
rm -rf "$OUT/public" && cp -r packages/client/dist "$OUT/public"
echo "release → $OUT"
