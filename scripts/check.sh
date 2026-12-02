#!/usr/bin/env bash
# Runs every check the project has: types, lint, unit tests. Use before each commit.
set -euo pipefail
cd "$(dirname "$0")/.."

echo "== typecheck =="
npx tsc --noEmit

echo "== lint =="
npm run lint --silent

echo "== test =="
npx vitest run
