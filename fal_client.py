"""Server-side fal.ai client for `fal-ai/ace-step/audio-to-audio` (stdlib only).

Schema source: https://fal.ai/api/openapi/queue/openapi.json?endpoint_id=fal-ai/ace-step/audio-to-audio
- Reads `FAL_KEY` strictly from the server environment; never logs or returns it.
- Enforces instrumental output (`lyrics: "[inst]"`, `original_lyrics: ""`).
- Uses the fal Queue API and validates status/result/audio URL origins.
- Never retries HTTP 403 billing/account lock errors.
"""

from __future__ import annotations

import json
import logging
import os
import time
import urllib.error
import urllib.parse
import urllib.request
from dataclasses import dataclass
from typing import Any

logger = logging.getLogger("snowglobe.fal")

FAL_ACE_STEP_ENDPOINT = "fal-ai/ace-step/audio-to-audio"
FAL_QUEUE_SUBMIT_URL = f"https://queue.fal.run/{FAL_ACE_STEP_ENDPOINT}"
FAL_UPLOAD_INIT_URL = "https://rest.alpha.fal.ai/storage/upload/initiate?storage_type=fal-cdn-v3"

_ALLOWED_SUFFIXES = (".fal.run", ".fal.ai", ".fal.media")

_STAMP_TAG_MAP: dict[str, str] = {
    "sleigh_bells": "soft sleigh bells",
    "piano": "warm acoustic piano",
    "celesta": "delicate bell-like celesta",
    "strings": "lush legato orchestral strings",
    "flute": "airy concert flute",
    "harp": "gentle plucked harp",
    "double_bass": "warm plucked double bass",
    "saxophone": "mellow tenor saxophone",
}


class FalApiError(RuntimeError):
    """Structured error raised on fal.ai API failure."""

    def __init__(self, status: int, detail: str) -> None:
        super().__init__(f"fal.ai API error ({status}): {detail}")
        self.status = status
        self.detail = detail
        self.is_billing_or_lock = status == 403


@dataclass(frozen=True)
class FalAccompanyResult:
    audio_bytes: bytes
    content_type: str
    request_id: str
    elapsed_ms: float
    tags: str
    lyrics: str = "[inst]"
    seed: int | None = None


def has_fal_key() -> bool:
    return bool(os.environ.get("FAL_KEY", "").strip())


def is_allowed_fal_url(raw_url: str) -> bool:
    try:
        parsed = urllib.parse.urlparse(raw_url)
        if parsed.scheme != "https":
            return False
        host = (parsed.hostname or "").lower()
        return any(host == s[1:] or host.endswith(s) for s in _ALLOWED_SUFFIXES)
    except Exception:  # noqa: BLE001
        return False


_STYLE_PRESETS: dict[str, dict[str, Any]] = {
    "warm_piano": {
        "tags": "intimate Christmas ballad, tender phrasing, slow and warm",
        "base_guidance": 8.0,
    },
    "jazz_lounge": {
        "tags": "cozy Christmas jazz lounge, relaxed swing, vintage acoustics",
        "base_guidance": 9.5,
    },
    "dreamy_orch": {
        "tags": "dreamy orchestral Christmas waltz, sweeping dynamics, magical winter atmosphere",
        "base_guidance": 9.5,
    },
    "cozy_lofi": {
        "tags": "warm Christmas lo-fi chillhop, soft vinyl warmth, gentle groove",
        "base_guidance": 10.0,
    },
}



def build_christmas_tags(weights: dict[str, Any], preset: str | None = None) -> str:
    """Combine the selected style with every active stamp in catalog order."""
    style = _STYLE_PRESETS.get(preset or "", {})
    extras = [tags for key, tags in _STAMP_TAG_MAP.items() if float(weights.get(key) or 0) > 0]
    return ", ".join([style.get("tags", "christmas"), *extras, "warm major key, traditional festive harmony", "rich studio mix", "instrumental"])


def build_accompaniment_payload(
    audio_url: str,
    weights: dict[str, Any],
    *,
    cfg_audio: float = 2.0,
    preset: str | None = None,
) -> dict[str, Any]:
    """Remix the original humming into an instrumental Christmas arrangement."""
    base_guidance = float(_STYLE_PRESETS.get(preset or "", {}).get("base_guidance", 8.0))
    tags = build_christmas_tags(weights, preset=preset)
    guidance_scale = round(max(5.0, min(13.0, base_guidance - (float(cfg_audio) - 1.0) * 3.0)), 1)
    return {
        "audio_url": audio_url,
        "edit_mode": "remix",
        "original_tags": "solo humming, wordless vocals, unaccompanied melody",
        "original_lyrics": "",
        "tags": tags,
        "lyrics": "[inst]",
        "enable_safety_checker": True,
        "number_of_steps": 36,
        "scheduler": "heun",
        "guidance_type": "apg",
        "granularity_scale": 20,
        "guidance_interval": 0.5,
        "guidance_interval_decay": 0.0,
        "guidance_scale": guidance_scale,
        "minimum_guidance_scale": 3.0,
        "tag_guidance_scale": 3.5,
        "lyric_guidance_scale": 1.5,
    }


def _extract_error_detail(raw_text: str) -> str:
    try:
        obj = json.loads(raw_text)
        for field in ("detail", "error", "message"):
            val = obj.get(field)
            if isinstance(val, str) and val:
                return val
    except Exception:  # noqa: BLE001
        pass
    return raw_text[:240]


def _upload_wav(fal_key: str, wav_bytes: bytes) -> str:
    init_req = urllib.request.Request(
        FAL_UPLOAD_INIT_URL,
        data=json.dumps(
            {
                "file_name": "humming.wav",
                "content_type": "audio/wav",
            }
        ).encode("utf-8"),
        headers={
            "Authorization": f"Key {fal_key}",
            "Content-Type": "application/json",
            "User-Agent": "air-de-noel-server/1.0",
        },
        method="POST",
    )
    try:
        with urllib.request.urlopen(init_req, timeout=30) as resp:
            init_data = json.loads(resp.read().decode("utf-8"))
    except urllib.error.HTTPError as exc:
        body = exc.read().decode("utf-8", errors="ignore")
        raise FalApiError(exc.code, _extract_error_detail(body)) from exc

    upload_url = init_data.get("upload_url", "")
    file_url = init_data.get("file_url", "")
    if not upload_url or not file_url:
        raise FalApiError(502, "fal upload initiate response missing upload_url/file_url")

    put_req = urllib.request.Request(
        upload_url,
        data=wav_bytes,
        headers={"Content-Type": "audio/wav"},
        method="PUT",
    )
    try:
        with urllib.request.urlopen(put_req, timeout=60) as resp:
            resp.read()
    except urllib.error.HTTPError as exc:
        body = exc.read().decode("utf-8", errors="ignore")
        raise FalApiError(exc.code, _extract_error_detail(body)) from exc
    return str(file_url)


def generate_accompaniment_with_fal(
    wav_bytes: bytes,
    weights: dict[str, Any],
    *,
    cfg_audio: float = 2.0,
    preset: str | None = None,
    max_poll_sec: float = 90.0,
) -> FalAccompanyResult:
    """Upload hum WAV, submit to fal Queue API, poll until complete, and download audio."""
    fal_key = os.environ.get("FAL_KEY", "").strip()
    if not fal_key:
        raise FalApiError(500, "Missing FAL_KEY environment variable")

    t0 = time.perf_counter()
    audio_url = _upload_wav(fal_key, wav_bytes)
    payload = build_accompaniment_payload(audio_url, weights, cfg_audio=cfg_audio, preset=preset)
    tags = str(payload["tags"])
    submit_req = urllib.request.Request(
        FAL_QUEUE_SUBMIT_URL,
        data=json.dumps(payload).encode("utf-8"),
        headers={
            "Authorization": f"Key {fal_key}",
            "Content-Type": "application/json",
            "User-Agent": "air-de-noel-server/1.0",
        },
        method="POST",
    )
    try:
        with urllib.request.urlopen(submit_req, timeout=30) as resp:
            submit_data = json.loads(resp.read().decode("utf-8"))
    except urllib.error.HTTPError as exc:
        body = exc.read().decode("utf-8", errors="ignore")
        raise FalApiError(exc.code, _extract_error_detail(body)) from exc

    request_id = str(submit_data.get("request_id") or "")
    status_url = str(submit_data.get("status_url") or "")
    response_url = str(submit_data.get("response_url") or "")
    if not request_id or not is_allowed_fal_url(status_url) or not is_allowed_fal_url(response_url):
        raise FalApiError(502, "Invalid fal queue response URLs")

    logger.info(
        "[fal] Submitted %s request_id=%s guidance_scale=%s lyrics=%r tags=%r",
        FAL_ACE_STEP_ENDPOINT,
        request_id,
        payload["guidance_scale"],
        payload["lyrics"],
        tags,
    )

    completed = False
    deadline = time.monotonic() + max_poll_sec
    while time.monotonic() < deadline:
        time.sleep(1.5)
        st_req = urllib.request.Request(
            status_url,
            headers={"Authorization": f"Key {fal_key}", "User-Agent": "air-de-noel-server/1.0"},
            method="GET",
        )
        try:
            with urllib.request.urlopen(st_req, timeout=20) as resp:
                st_data = json.loads(resp.read().decode("utf-8"))
        except urllib.error.HTTPError as exc:
            if exc.code == 403:
                body = exc.read().decode("utf-8", errors="ignore")
                raise FalApiError(403, _extract_error_detail(body)) from exc
            logger.warning("[fal] Transient status poll HTTP %s for request_id=%s", exc.code, request_id)
            continue

        status = str(st_data.get("status") or "")
        if status == "COMPLETED":
            if st_data.get("error"):
                raise FalApiError(502, f"{st_data.get('error_type') or 'error'}: {st_data['error']}")
            completed = True
            break
        if status in ("FAILED", "CANCELLED"):
            raise FalApiError(502, str(st_data.get("error") or f"fal job {status}"))

    if not completed:
        raise FalApiError(504, f"fal job {request_id} timed out after {max_poll_sec:.0f}s")

    res_req = urllib.request.Request(
        response_url,
        headers={"Authorization": f"Key {fal_key}", "User-Agent": "air-de-noel-server/1.0"},
        method="GET",
    )
    try:
        with urllib.request.urlopen(res_req, timeout=30) as resp:
            res_data = json.loads(resp.read().decode("utf-8"))
    except urllib.error.HTTPError as exc:
        body = exc.read().decode("utf-8", errors="ignore")
        raise FalApiError(exc.code, _extract_error_detail(body)) from exc

    raw_audio = res_data.get("audio")
    if isinstance(raw_audio, str):
        out_url = raw_audio
        fallback_content_type = "audio/wav"
    elif isinstance(raw_audio, dict):
        out_url = str(raw_audio.get("url") or "")
        fallback_content_type = str(raw_audio.get("content_type") or "audio/wav")
    else:
        out_url = ""
        fallback_content_type = "audio/wav"
    if not out_url or not is_allowed_fal_url(out_url):
        raise FalApiError(502, "Missing or invalid output audio URL from fal.ai")

    out_lyrics = str(payload["lyrics"])
    out_seed_raw = res_data.get("seed")
    out_seed = int(out_seed_raw) if isinstance(out_seed_raw, int) else None

    try:
        with urllib.request.urlopen(out_url, timeout=60) as resp:
            audio_bytes = resp.read()
            content_type = resp.headers.get("Content-Type") or fallback_content_type
    except urllib.error.HTTPError as exc:
        body = exc.read().decode("utf-8", errors="ignore")
        raise FalApiError(exc.code, _extract_error_detail(body)) from exc

    elapsed_ms = (time.perf_counter() - t0) * 1000.0
    logger.info(
        "[fal] Completed request_id=%s elapsed_ms=%.1f bytes=%d lyrics=%r seed=%s",
        request_id,
        elapsed_ms,
        len(audio_bytes),
        out_lyrics,
        out_seed,
    )
    return FalAccompanyResult(
        audio_bytes=audio_bytes,
        content_type=content_type,
        request_id=request_id,
        elapsed_ms=elapsed_ms,
        tags=str(res_data.get("tags") or tags),
        lyrics=str(res_data.get("lyrics") if res_data.get("lyrics") is not None else out_lyrics),
        seed=out_seed,
    )
