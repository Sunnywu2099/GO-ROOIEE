#!/usr/bin/env bash
# ROOIEE local preview — one command, production build, zero external services.
# Usage:  ./start.sh                        (builds only when sources changed)
#         ROOIEE_FORCE_BUILD=1 ./start.sh  (force a rebuild)
# Stop:   Ctrl-C              (both processes started here are cleaned up)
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

# ---- 3. backend (reuse an already-running instance) ------------------------
API_PID=""
if curl -fsS http://127.0.0.1:8000/health >/dev/null 2>&1; then
  echo "[api] already running on :8000 — reusing"
else
  echo "[api] FastAPI  ->  http://localhost:8000  (docs: /docs)"
  (
    cd "$BACKEND"
    exec env ROOIEE_LOCAL_AUTO_VERIFY=1 .venv/bin/uvicorn app.main:app --reload --port 8000
  ) >"$LOG_DIR/backend.log" 2>&1 &
  API_PID=$!
fi

for _ in $(seq 1 40); do
  if curl -fsS http://127.0.0.1:8000/health >/dev/null 2>&1; then break; fi
  sleep 0.5
done
if ! curl -fsS http://127.0.0.1:8000/health >/dev/null 2>&1; then
  echo "[error] backend failed to start; see $LOG_DIR/backend.log"
  exit 1
fi

# ---- 4. frontend: production build when sources are newer ------------------
# next build and next dev must never run at the same time (both own .next).
# This script only ever runs `next start`, so the conflict cannot occur here.
if curl -fsS http://127.0.0.1:3000 >/dev/null 2>&1; then
  echo "[web] already serving on :3000 — nothing to start"
  echo
  echo "  ROOIEE is already up:  http://localhost:3000"
  exit 0
fi

BUILD_ID="$FRONTEND/.next/BUILD_ID"
NEEDS_BUILD=0
if [ "${ROOIEE_FORCE_BUILD:-0}" = "1" ] || [ ! -f "$BUILD_ID" ]; then
  NEEDS_BUILD=1
elif [ -n "$(find "$FRONTEND/app" "$FRONTEND/components" "$FRONTEND/lib" "$FRONTEND/next.config.mjs" -type f -newer "$BUILD_ID" -print -quit 2>/dev/null)" ]; then
  NEEDS_BUILD=1
fi

if [ "$NEEDS_BUILD" = "1" ]; then
  echo "[web] building production bundle (one time, ~10s) ..."
  (cd "$FRONTEND" && npm run build) >"$LOG_DIR/build.log" 2>&1 || {
    echo "[error] build failed; see $LOG_DIR/build.log"
    exit 1
  }
else
  echo "[web] build is up to date — skipping"
fi

echo "[web] Next.js (production) ->  http://localhost:3000"
(
  cd "$FRONTEND"
  exec ./node_modules/.bin/next start -p 3000
) >"$LOG_DIR/frontend.log" 2>&1 &
WEB_PID=$!

cleanup() {
  [ -n "${API_PID:-}" ] && kill "$API_PID" 2>/dev/null || true
  [ -n "${WEB_PID:-}" ] && kill "$WEB_PID" 2>/dev/null || true
}
trap cleanup EXIT INT TERM

echo
echo "  ROOIEE local preview is up (production build):"
echo "    Web      http://localhost:3000"
echo "    API      http://localhost:8000/docs"
echo "    Content  /about · /faq · /tasks · /blindbox · /admin"
echo "    Demo     demo@rooiee.com  / Rooiee2026!!   (blindbox, points)"
echo "    Admin    admin@rooiee.com / Rooiee2026!!   (admin console)"
echo "    Logs     $LOG_DIR/{build,backend,frontend}.log"
echo "    Rebuild  ROOIEE_FORCE_BUILD=1 ./start.sh"
echo "  Press Ctrl-C to stop both."
echo
wait
