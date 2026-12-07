#!/usr/bin/env bash
# Production entrypoint for PaaS (Railway / Render / Fly.io).
# Runs DB migrations, idempotent demo seed, then serves the API.
set -euo pipefail

cd "$(dirname "$0")"

echo "[db] running migrations ..."
alembic upgrade head

echo "[db] seeding demo data (idempotent) ..."
python scripts/seed_demo.py || echo "[db] seed skipped (non-fatal)"

PORT="${PORT:-8000}"
echo "[api] starting uvicorn on 0.0.0.0:${PORT}"
exec uvicorn app.main:app --host 0.0.0.0 --port "$PORT"
