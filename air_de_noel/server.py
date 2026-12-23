"""Air de Noël — local FastAPI server for fal.ai remixing and interactive cards."""

from __future__ import annotations

import asyncio
import json
import logging
import os
from pathlib import Path
from typing import Any

from fastapi import FastAPI, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse, JSONResponse, Response
from fastapi.staticfiles import StaticFiles

from .audio_loop import DEFAULT_SR, prepare_loop_wav
from .envelope_config import ORNAMENT_CATALOG
from .fal_client import (
    FAL_ACE_STEP_ENDPOINT,
    FalApiError,
    generate_accompaniment_with_fal,
    has_fal_key,
)
from .share_service import SHARES_DIR, router as share_router

logging.basicConfig(
    level=logging.INFO,
    format="%(asctime)s [%(levelname)s] %(name)s: %(message)s",
)
logger = logging.getLogger("snowglobe.server")

APP_DIR = Path(__file__).resolve().parents[1]
WEB_DIR = APP_DIR / "web"

__all__ = [
    "SHARES_DIR",
    "app",
]

app = FastAPI(title="Air de Noël")
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


@app.middleware("http")
async def revalidate_frontend_assets(request: Request, call_next):
    response = await call_next(request)
    path = request.url.path
    if path in ("/", "") or path.startswith("/s/") or path.endswith((".js", ".css", ".html")):
        response.headers["Cache-Control"] = "no-store, no-cache, must-revalidate"
    elif path.endswith(".webp"):
        response.headers["Cache-Control"] = "no-cache, must-revalidate"
    return response


app.include_router(share_router)


def _parse_weights_header(raw_header: str) -> dict[str, Any]:
    try:
        parsed = json.loads(raw_header)
        return parsed if isinstance(parsed, dict) else {}
    except json.JSONDecodeError:
        logger.warning("[API] /api/accompany ignored malformed X-Mix-Weights header")
        return {}


@app.get("/api/status")
async def get_status() -> JSONResponse:
    fal_ready = has_fal_key()
    return JSONResponse(
        {
            "sample_rate": DEFAULT_SR,
            "channels": 2,
            "a2a_ready": fal_ready,
            "a2a_available": fal_ready,
            "a2a_loading": False,
            "a2a_error": None if fal_ready else "Missing FAL_KEY",
            "a2a_backend": "fal" if fal_ready else "none",
            "a2a_model": FAL_ACE_STEP_ENDPOINT if fal_ready else None,
            "fal_configured": fal_ready,
        }
    )


@app.get("/api/ornaments")
async def get_ornaments() -> JSONResponse:
    return JSONResponse({"ornaments": list(ORNAMENT_CATALOG)})


@app.post("/api/accompany")
async def generate_accompaniment(
    request: Request,
    cfg_audio: float = 2.0,
    preset: str | None = None,
) -> Response:
    """Send the recording to fal.ai and prepare the returned audio for looping."""
    if not has_fal_key():
        logger.warning("[API] /api/accompany missing FAL_KEY")
        return JSONResponse({"error": "Missing FAL_KEY", "provider": "fal"}, status_code=503)

    raw_audio = await request.body()
    if not raw_audio:
        logger.warning("[API] /api/accompany rejected empty audio payload")
        return JSONResponse({"error": "未收到音频数据"}, status_code=400)

    weights = _parse_weights_header(request.headers.get("X-Mix-Weights", "{}"))
    logger.info("[API] /api/accompany preset=%s cfg=%.2f bytes=%d", preset, cfg_audio, len(raw_audio))
    try:
        result = await asyncio.to_thread(
            generate_accompaniment_with_fal, raw_audio, weights, cfg_audio=cfg_audio, preset=preset
        )
        wav = await asyncio.to_thread(prepare_loop_wav, result.audio_bytes)
        return Response(content=wav, media_type="audio/wav", headers={
            "X-Provider": "fal",
            "X-Seamless-Loop": "1",
            "X-Gen-Ms": f"{result.elapsed_ms:.1f}",
            "X-Fal-Request-Id": result.request_id,
        })
    except ValueError as exc:
        logger.warning("[API] /api/accompany rejected input: %s", exc)
        return JSONResponse({"error": str(exc)}, status_code=400)
    except FalApiError as exc:
        logger.warning("[API] /api/accompany fal error status=%d", exc.status)
        return JSONResponse(
            {"error": exc.detail, "provider": "fal"}, status_code=403 if exc.is_billing_or_lock else 502
        )
    except Exception:  # noqa: BLE001
        logger.exception("[API] /api/accompany generation failed")
        return JSONResponse({"error": "fal.ai 伴奏生成失败", "provider": "fal"}, status_code=502)


if WEB_DIR.exists():
    app.mount("/static", StaticFiles(directory=str(WEB_DIR)), name="static")


@app.get("/")
async def index() -> FileResponse:
    return FileResponse(WEB_DIR / "index.html")


if __name__ == "__main__":
    import uvicorn

    port = int(os.environ.get("PORT", "8765"))
    logger.info("Starting Air de Noël server at http://127.0.0.1:%d", port)
    uvicorn.run(app, host="127.0.0.1", port=port)
