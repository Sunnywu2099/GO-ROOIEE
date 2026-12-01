#!/usr/bin/env bash
# ROOIEE local preview — one command to bring up backend + frontend.
# Usage:  ./start.sh          (from any directory)
# Stop:   Ctrl-C              (both processes are cleaned up)
set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
BACKEND="$ROOT/backend"
FRONTEND="$ROOT/frontend"
LOG_DIR="$ROOT/.local-preview"
mkdir -p "$LOG_DIR"

# ---- 1. dependencies -------------------------------------------------------
if [ ! -x "$BACKEND/.venv/bin/python" ]; then
  echo "[setup] creating Python venv + installing backend deps ..."
  python3 -m venv "$BACKEND/.venv"
  "$BACKEND/.venv/bin/pip" install -q --disable-pip-version-check -r "$BACKEND/requirements.txt"
fi
if [ ! -d "$FRONTEND/node_modules" ]; then
  echo "[setup] installing frontend deps ..."
  (cd "$FRONTEND" && npm install)
fi

# ---- 2. database + demo data ----------------------------------------------
echo "[db] applying migrations ..."
(cd "$BACKEND" && .venv/bin/alembic upgrade head)
echo "[db] seeding demo data (idempotent) ..."
(cd "$BACKEND" && .venv/bin/python scripts/seed_demo.py)

# ---- 3. backend ------------------------------------------------------------
echo "[api] FastAPI  ->  http://localhost:8000  (docs: /docs)"
(
  cd "$BACKEND"
  exec env ROOIEE_LOCAL_AUTO_VERIFY=1 .venv/bin/uvicorn app.main:app --reload --port 8000
) >"$LOG_DIR/backend.log" 2>&1 &
API_PID=$!

WEB_PID=""
cleanup() {
  [ -n "${API_PID:-}" ] && kill "$API_PID" 2>/dev/null || true
  [ -n "${WEB_PID:-}" ] && kill "$WEB_PID" 2>/dev/null || true
}
trap cleanup EXIT INT TERM

for _ in $(seq 1 40); do
  if curl -fsS http://127.0.0.1:8000/health >/dev/null 2>&1; then break; fi
  sleep 0.5
done
if ! curl -fsS http://127.0.0.1:8000/health >/dev/null 2>&1; then
  echo "[error] backend failed to start; see $LOG_DIR/backend.log"
  exit 1
fi

# ---- 4. frontend -----------------------------------------------------------
echo "[web] Next.js  ->  http://localhost:3000"
(
  cd "$FRONTEND"
  exec ./node_modules/.bin/next dev -p 3000
) >"$LOG_DIR/frontend.log" 2>&1 &
WEB_PID=$!

echo
echo "  ROOIEE local preview is up:"
echo "    Web      http://localhost:3000"
echo "    API      http://localhost:8000/docs"
echo "    Demo     demo@rooiee.com  / Rooiee2026!!   (blindbox, points)"
echo "    Admin    admin@rooiee.com / Rooiee2026!!   (admin console)"
echo "    Logs     $LOG_DIR/{backend,frontend}.log"
echo "  Press Ctrl-C to stop both."
echo
wait
