#!/usr/bin/env bash
# Hammasini bitta buyruq bilan ishga tushiradi: Postgres + backend + frontend.
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/.." && pwd)"

"$ROOT/scripts/db.sh"
sleep 2

cd "$ROOT/backend"
[ -f .env ] || cp .env.example .env
uv sync -q
uv run python manage.py migrate -v 0
uv run python manage.py runserver 127.0.0.1:8010 &
BACK=$!
trap 'kill $BACK 2>/dev/null' EXIT

cd "$ROOT/frontend"
[ -d node_modules ] || npm install
npm run dev
