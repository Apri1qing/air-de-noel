"""Audio selection and MP3 transcoding shared by playback and offline export."""

import logging
import shutil
import subprocess
from pathlib import Path
from typing import Any

logger = logging.getLogger("snowglobe.share")
BGM_FILE = "opening_jingle_bells_jazz.mp3"


def generated_audio(share_dir: Path, meta: dict[str, Any]) -> tuple[Path, str] | None:
    filename = meta.get("audio_filename")
    if meta.get("music_source") != "generated" or not filename:
        return None
    path = share_dir / filename
    if not path.is_file():
        return None
    return path, str(meta.get("audio_mime") or "audio/mpeg")


def run_ffmpeg_mp3(src_path: Path, dst_path: Path, *, bitrate: str, timeout: int = 25) -> bool:
    """Transcode audio to MP3 via ffmpeg if available; return True on valid output."""
    ffmpeg = shutil.which("ffmpeg")
    if not ffmpeg:
        logger.warning("[Share] ffmpeg not found in PATH; skipping MP3 transcode for %s", src_path.name)
        return False
    try:
        proc = subprocess.run(
            [
                ffmpeg,
                "-y",
                "-i",
                str(src_path),
                "-codec:a",
                "libmp3lame",
                "-b:a",
                bitrate,
                "-ar",
                "44100",
                str(dst_path),
            ],
            stdout=subprocess.DEVNULL,
            stderr=subprocess.DEVNULL,
            timeout=timeout,
            check=False,
        )
        ok = proc.returncode == 0 and dst_path.exists() and dst_path.stat().st_size > 1024
        if not ok:
            dst_path.unlink(missing_ok=True)
            logger.warning(
                "[Share] ffmpeg exited rc=%s for %s; falling back to source audio",
                proc.returncode,
                src_path.name,
            )
        return ok
    except Exception:  # noqa: BLE001
        dst_path.unlink(missing_ok=True)
        logger.warning("[Share] ffmpeg transcode failed for %s, falling back to source audio", src_path.name)
        return False
