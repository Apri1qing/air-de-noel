"""Prepare generated audio for seamless stereo playback."""

import subprocess
import wave
from io import BytesIO

import numpy as np

DEFAULT_SR = 48000


def _encode_stereo_wav(stereo: np.ndarray, sr: int) -> bytes:
    pcm = np.clip(stereo * 32767.0, -32768, 32767).astype(np.int16)
    buf = BytesIO()
    with wave.open(buf, "wb") as wf:
        wf.setnchannels(2)
        wf.setsampwidth(2)
        wf.setframerate(sr)
        wf.writeframes(pcm.tobytes())
    return buf.getvalue()


def _apply_seamless_crossfade(stereo: np.ndarray, sr: int, crossfade_sec: float = 0.55) -> np.ndarray:
    """Fold tail onto head with equal-power cosine crossfade so loop=true is click-free."""
    n = len(stereo)
    # Trim extreme leading/trailing dead silence while leaving a small breath margin
    mono_env = np.max(np.abs(stereo), axis=1)
    peak = float(np.max(mono_env)) if n else 0.0
    if peak > 1e-4:
        active = np.flatnonzero(mono_env > peak * 0.02)
        if len(active) > 0:
            pad = int(0.03 * sr)
            i0 = max(0, int(active[0]) - pad)
            i1 = min(n, int(active[-1]) + pad)
            if i1 - i0 > int(2.0 * sr):
                stereo = stereo[i0:i1]
                n = len(stereo)

    xf = min(int(crossfade_sec * sr), n // 5)
    if xf <= 16:
        return stereo

    # Move the final `xf` samples to overlap with the opening `xf` samples using equal-power weights.
    body = stereo[: n - xf].copy()
    tail = stereo[n - xf :]
    t = np.linspace(0.0, 1.0, xf, endpoint=False, dtype=np.float32)[:, None]
    fade_in = np.sin(0.5 * np.pi * t)
    fade_out = np.cos(0.5 * np.pi * t)
    body[:xf] = body[:xf] * fade_in + tail * fade_out
    return body


def prepare_loop_wav(
    audio_bytes: bytes,
    *,
    target_peak: float = 0.85,
    max_gain: float = 2.8,
    sr: int = DEFAULT_SR,
    crossfade_sec: float = 0.55,
) -> bytes:
    """Linear peak-safe gain normalization at 48kHz (no tanh saturation, preserves dynamics)."""
    cmd = [
        "ffmpeg",
        "-v",
        "error",
        "-i",
        "pipe:0",
        "-ac",
        "2",
        "-ar",
        str(sr),
        "-f",
        "f32le",
        "pipe:1",
    ]
    proc = subprocess.run(cmd, input=audio_bytes, capture_output=True, check=False)
    if proc.returncode != 0 or not proc.stdout:
        raise RuntimeError("Could not decode the generated audio")
    stereo = np.frombuffer(proc.stdout, dtype=np.float32).reshape(-1, 2).copy()
    stereo = _apply_seamless_crossfade(stereo, sr, crossfade_sec=crossfade_sec)
    peak = float(np.max(np.abs(stereo))) if len(stereo) else 0.0
    if peak > 1e-4:
        gain = min(max_gain, target_peak / peak)
        stereo *= gain
    stereo = np.clip(stereo, -0.96, 0.96)
    return _encode_stereo_wav(stereo, sr)
