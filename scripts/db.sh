#!/usr/bin/env bash
# PostgreSQL'ni Docker konteynerda ishga tushiradi (docker compose'siz).
set -euo pipefail
if docker ps -a --format '{{.Names}}' | grep -qx maxzan-postgres; then
  docker start maxzan-postgres >/dev/null
else
  docker run -d --name maxzan-postgres \
    -e POSTGRES_DB=maxzan -e POSTGRES_USER=maxzan -e POSTGRES_PASSWORD=maxzan \
    -p 5432:5432 -v maxzan_pgdata:/var/lib/postgresql/data postgres:17-alpine >/dev/null
fi
echo "Postgres: postgres://maxzan:maxzan@localhost:5432/maxzan"
