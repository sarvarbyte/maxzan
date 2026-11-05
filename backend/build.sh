#!/usr/bin/env bash
# Render build: bog'liqliklar, statik fayllar, migratsiyalar.
set -o errexit

command -v uv >/dev/null 2>&1 || pip install uv
uv sync --frozen --no-dev
uv run --no-sync python manage.py collectstatic --noinput
uv run --no-sync python manage.py migrate --noinput
