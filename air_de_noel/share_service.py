"""Kraft-paper holiday share card persistence and FastAPI share endpoints."""

from __future__ import annotations

import asyncio
import base64
import json
import logging
import re
import secrets
import urllib.parse
from datetime import datetime, timezone
from pathlib import Path
from typing import Any

from fastapi import APIRouter, Request
from fastapi.responses import FileResponse, HTMLResponse, JSONResponse, Response

from .envelope_config import (
    BOTANICAL_OPTIONS,
    ENVELOPE_COLORS,
    LEGACY_RIBBON_STYLES,
    LEGACY_WAX_MOTIFS,
    PROP_WEBP_FILES,
    RIBBON_COLORS,
    RIBBON_STYLES,
    SHARE_BACKDROP_FILES,
    SHARE_VALID_STAMPS,
    VALID_BOTANICALS,
    VALID_ENVELOPE_COLORS,
    VALID_RIBBON_COLORS,
    VALID_RIBBON_STYLES,
    VALID_WAX_COLORS,
    VALID_WAX_MOTIFS,
    WAX_COLORS,
    WAX_MOTIFS,
    sanitize_envelope_config,
)
from .share_audio import BGM_FILE, generated_audio, run_ffmpeg_mp3
from .standalone_bundler import (
    STANDALONE_JS_MODULES,
    STYLE_FILES,
    VENDOR_FONT_FILES,
    build_standalone_share_html,
    inject_share_head_meta,
    json_for_script_tag,
    render_share_html,
)

logger = logging.getLogger("snowglobe.share")

APP_DIR = Path(__file__).resolve().parents[1]
WEB_DIR = APP_DIR / "web"
SHARES_DIR = APP_DIR / "shares"

SHARE_ID_RE = re.compile(r"^[A-Za-z0-9_-]{6,32}$")
MAX_SHARE_AUDIO_BYTES = 25 * 1024 * 1024  # 25 MB safety cap

router = APIRouter()

__all__ = [
    "APP_DIR",
    "BOTANICAL_OPTIONS",
    "ENVELOPE_COLORS",
    "LEGACY_RIBBON_STYLES",
    "LEGACY_WAX_MOTIFS",
    "MAX_SHARE_AUDIO_BYTES",
    "PROP_WEBP_FILES",
    "RIBBON_COLORS",
    "RIBBON_STYLES",
    "SHARES_DIR",
    "SHARE_BACKDROP_FILES",
    "SHARE_ID_RE",
    "SHARE_VALID_STAMPS",
    "STANDALONE_JS_MODULES",
    "STYLE_FILES",
    "VALID_BOTANICALS",
    "VALID_ENVELOPE_COLORS",
    "VALID_RIBBON_COLORS",
    "VALID_RIBBON_STYLES",
    "VALID_WAX_COLORS",
    "VALID_WAX_MOTIFS",
    "VENDOR_FONT_FILES",
    "WAX_COLORS",
    "WAX_MOTIFS",
    "WEB_DIR",
    "build_standalone_share_html",
    "inject_share_head_meta",
    "json_for_script_tag",
    "load_share_meta",
    "render_share_html",
    "router",
    "run_ffmpeg_mp3",
    "sanitize_envelope_config",
]


def _validate_share_id(share_id: str) -> str | None:
    if not share_id or not SHARE_ID_RE.match(share_id):
        return None
    return share_id


def load_share_meta(share_id: str) -> dict[str, Any] | None:
    """Load persisted card metadata by share_id, or return None if invalid/missing."""
    safe_id = _validate_share_id(share_id)
    if not safe_id:
        return None
    meta_path = SHARES_DIR / safe_id / "meta.json"
    if not meta_path.is_file():
        return None
    try:
        data = json.loads(meta_path.read_text(encoding="utf-8"))
        return data if isinstance(data, dict) else None
    except Exception:  # noqa: BLE001
        logger.exception("[Share] Failed to read meta.json for %s", safe_id)
        return None


def _create_share_dir() -> Path:
    while True:
        share_id = re.sub(r"[^A-Za-z0-9]", "", secrets.token_urlsafe(9))[:10]
        if len(share_id) < 10:
            continue
        share_dir = SHARES_DIR / share_id
        try:
            share_dir.mkdir(parents=True)
            return share_dir
        except FileExistsError:
            continue


def _save_audio(share_dir: Path, audio: bytes) -> tuple[str, str]:
    wav_path = share_dir / "audio.wav"
    mp3_path = share_dir / "audio.mp3"
    wav_path.write_bytes(audio)
    if run_ffmpeg_mp3(wav_path, mp3_path, bitrate="192k", timeout=25):
        wav_path.unlink(missing_ok=True)
        return mp3_path.name, "audio/mpeg"
    return wav_path.name, "audio/wav"


@router.post("/api/shares")
async def create_share_card(request: Request) -> JSONResponse:
    """Create a sealed kraft-paper holiday card (metadata + optional generated audio)."""
    try:
        body = await request.json()
    except Exception:  # noqa: BLE001
        logger.warning("[Share] Rejected /api/shares request with invalid JSON body")
        return JSONResponse({"error": "无效的 JSON 请求体 / Invalid JSON body"}, status_code=400)

    if not isinstance(body, dict):
        logger.warning("[Share] Rejected /api/shares request with non-object payload")
        return JSONResponse({"error": "请求格式错误 / Invalid payload"}, status_code=400)

    recipient_name = str(body.get("recipient_name") or "").strip()[:40]
    sender_name = str(body.get("sender_name") or "").strip()[:32]
    message = str(body.get("message") or "").strip()[:500]
    if not recipient_name:
        logger.warning("[Share] Rejected /api/shares request missing recipient_name")
        return JSONResponse({"error": "请填写被分享者名字 / Recipient name is required"}, status_code=400)
    if not message:
        logger.warning("[Share] Rejected /api/shares request missing message")
        return JSONResponse({"error": "请填写祝福语 / Blessing message is required"}, status_code=400)

    try:
        backdrop_idx = int(body.get("backdrop_idx", 0)) % len(SHARE_BACKDROP_FILES)
    except (TypeError, ValueError):
        backdrop_idx = 0

    raw_stamps = body.get("stamp_levels")
    stamp_levels: dict[str, int] = {}
    if isinstance(raw_stamps, dict):
        for k, v in raw_stamps.items():
            if k in SHARE_VALID_STAMPS:
                try:
                    stamp_levels[k] = max(0, min(2, int(v)))
                except (TypeError, ValueError):
                    stamp_levels[k] = 0
    if not stamp_levels:
        stamp_levels = {"sleigh_bells": 2, "piano": 1, "celesta": 1}

    lang = "en" if str(body.get("lang") or "zh").lower().startswith("en") else "zh"
    raw_tree_style = str(body.get("tree_style") or "").strip().lower()
    tree_style = "stardust" if raw_tree_style in {"stardust", "b", "3"} else "ribbon"
    include_vocal = bool(body.get("include_vocal", False))
    envelope_config = sanitize_envelope_config(body.get("envelope_config"))
    audio_b64 = body.get("audio_base64")
    audio_bytes = None
    if body.get("music_source") == "generated" and isinstance(audio_b64, str) and audio_b64.strip():
        try:
            audio_bytes = base64.b64decode(audio_b64.split(",", 1)[-1], validate=False)
        except ValueError as exc:
            logger.warning("[Share] Failed to decode base64 audio: %s", exc)
            return JSONResponse({"error": f"音频解码失败: {exc}"}, status_code=400)
        if len(audio_bytes) > MAX_SHARE_AUDIO_BYTES:
            logger.warning(
                "[Share] Rejected oversized audio bytes=%d limit=%d", len(audio_bytes), MAX_SHARE_AUDIO_BYTES
            )
            return JSONResponse({"error": "音频体积超出 25MB 限制"}, status_code=413)

    share_dir = _create_share_dir()
    share_id = share_dir.name
    music_source = "bgm"
    audio_filename = None
    audio_mime = "audio/mpeg"
    if audio_bytes is not None:
        music_source = "generated"
        audio_filename, audio_mime = await asyncio.to_thread(_save_audio, share_dir, audio_bytes)

    meta: dict[str, Any] = {
        "id": share_id,
        "created_at": datetime.now(timezone.utc).isoformat(),
        "recipient_name": recipient_name,
        "sender_name": sender_name,
        "message": message,
        "backdrop_idx": backdrop_idx,
        "tree_style": tree_style,
        "stamp_levels": stamp_levels,
        "lang": lang,
        "music_source": music_source,
        "include_vocal": include_vocal,
        "audio_filename": audio_filename,
        "audio_mime": audio_mime,
        "envelope_config": envelope_config,
    }
    (share_dir / "meta.json").write_text(json.dumps(meta, ensure_ascii=False, indent=2), encoding="utf-8")

    logger.info(
        "[Share] Created holiday card id=%s recipient=%r sender=%r backdrop=%d tree_style=%s music=%s(%s) lang=%s",
        share_id,
        recipient_name,
        sender_name,
        backdrop_idx,
        tree_style,
        music_source,
        audio_filename or "opening_bgm",
        lang,
    )
    return JSONResponse(
        {
            "id": share_id,
            "share_url": f"/s/{share_id}",
            "standalone_url": f"/api/shares/{share_id}/standalone",
            "meta": meta,
        }
    )


@router.get("/api/shares/{share_id}")
async def get_share_card(share_id: str) -> JSONResponse:
    meta = load_share_meta(share_id)
    if meta is None:
        logger.warning("[Share] Card metadata not found id=%s", share_id)
        return JSONResponse({"error": "Share card not found"}, status_code=404)
    return JSONResponse({**meta, "audio_url": f"/api/shares/{meta['id']}/audio"})


@router.get("/api/shares/{share_id}/audio")
async def get_share_audio(share_id: str) -> Response:
    meta = load_share_meta(share_id)
    if meta is None:
        logger.warning("[Share] Audio requested for missing card id=%s", share_id)
        return JSONResponse({"error": "Share card not found"}, status_code=404)

    audio = generated_audio(SHARES_DIR / meta["id"], meta)
    if audio is None:
        return FileResponse(WEB_DIR / "assets" / BGM_FILE, media_type="audio/mpeg")
    path, mime = audio
    return FileResponse(path, media_type=mime)


@router.get("/api/shares/{share_id}/standalone")
async def download_standalone_share_html(share_id: str) -> Response:
    meta = load_share_meta(share_id)
    if meta is None:
        logger.warning("[Share] Standalone export requested for missing card id=%s", share_id)
        return JSONResponse({"error": "Share card not found"}, status_code=404)

    html_doc = await asyncio.to_thread(build_standalone_share_html, meta["id"], meta)
    content = html_doc.encode("utf-8")
    raw_name = str(meta.get("recipient_name") or "friend").strip()
    ascii_slug = re.sub(r"[^A-Za-z0-9_-]+", "_", raw_name).strip("_") or meta["id"]
    utf8_name = urllib.parse.quote(f"air_de_noel_{raw_name}.html")
    logger.info(
        "[Share] Exported standalone offline H5 id=%s recipient=%r size=%.2f MB",
        meta["id"],
        raw_name,
        len(content) / (1024 * 1024),
    )
    return Response(
        content=content,
        media_type="text/html; charset=utf-8",
        headers={
            "Content-Disposition": f'attachment; filename="air_de_noel_{ascii_slug}.html"; filename*=UTF-8\'\'{utf8_name}',
        },
    )


@router.get("/s/{share_id}", response_class=HTMLResponse)
async def view_share_card(share_id: str) -> HTMLResponse:
    meta = load_share_meta(share_id)
    status_code = 200 if meta is not None else 404
    html_doc = render_share_html(share_id, meta)
    logger.info("[Share] Serving H5 share page id=%s found=%s", share_id, meta is not None)
    return HTMLResponse(content=html_doc, status_code=status_code)
