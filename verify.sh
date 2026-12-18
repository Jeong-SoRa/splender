#!/usr/bin/env bash
set -u
cd "$(dirname "$0")"

echo "[verify] lint: npm run lint"
npm run lint || { echo "[verify] FAIL: lint"; exit 1; }

echo "[verify] test: npm test"
npm test || { echo "[verify] FAIL: test"; exit 1; }

echo "[verify] build: npm run build"
npm run build || { echo "[verify] FAIL: build"; exit 1; }

echo "[verify] OK"
