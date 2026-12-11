#!/usr/bin/env bash
set -euo pipefail

echo "Starting Curion Backend (FastAPI + Relate via uv)..."
uv run --project backend uvicorn main:app --app-dir backend --host 127.0.0.1 --port 8000 --workers 1 --reload &
BACKEND_PID=$!

cleanup() {
  kill "$BACKEND_PID" 2>/dev/null || true
}
trap cleanup EXIT

echo "Starting Curion Frontend (Next.js)..."
cd frontend && npm run dev
