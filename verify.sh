#!/usr/bin/env bash
set -u
cd "$(dirname "$0")"

echo "[verify] typecheck: npm run typecheck"
npm run typecheck || { echo "[verify] FAIL: typecheck"; exit 1; }

echo "[verify] test: npm test"
npm test || { echo "[verify] FAIL: test"; exit 1; }

echo "[verify] build: npm run build"
npm run build || { echo "[verify] FAIL: build"; exit 1; }

echo "[verify] OK"
