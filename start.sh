#!/usr/bin/env bash
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
cd "$ROOT_DIR"

if ! command -v uv >/dev/null 2>&1; then
  echo ">>> Install uv before starting: https://docs.astral.sh/uv/getting-started/installation/" >&2
  exit 1
fi

if ! command -v ffmpeg >/dev/null 2>&1; then
  echo ">>> Install FFmpeg and make sure ffmpeg is on PATH." >&2
  exit 1
fi

uv sync --locked --python 3.12

if [[ -z "${FAL_KEY:-}" ]]; then
  echo ">>> FAL_KEY is not set. You can explore the card editor; music generation needs a server-side key from https://fal.ai/dashboard/keys." >&2
fi

PORT="${PORT:-8765}"
echo ">>> Air de Noël: http://127.0.0.1:${PORT}"
exec .venv/bin/python -m uvicorn air_de_noel.server:app --host 127.0.0.1 --port "$PORT"
