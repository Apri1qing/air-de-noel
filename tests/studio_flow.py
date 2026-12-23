"""Local browser regression for recording, mocked generation, and direct HTML download.

Start the server with FAL_KEY= and run:
    python tests/studio_flow.py --base-url http://127.0.0.1:8765
"""
from __future__ import annotations

import argparse
import io
import json
import math
import os
from pathlib import Path
import re
import shutil
import struct
from urllib.parse import urlparse
import wave

from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parents[1]


def generated_wav() -> bytes:
    output = io.BytesIO()
    with wave.open(output, "wb") as audio:
        audio.setnchannels(2)
        audio.setsampwidth(2)
        audio.setframerate(48000)
        frames = bytearray()
        for i in range(48000 * 3):
            value = int(4500 * math.sin(2 * math.pi * 330 * i / 48000))
            frames.extend(struct.pack("<hh", value, value))
        audio.writeframes(frames)
    return output.getvalue()


def run(base_url: str) -> None:
    assert urlparse(base_url).hostname in {"localhost", "127.0.0.1", "::1"}
    log_dir = ROOT / "log"
    log_dir.mkdir(exist_ok=True)
    os.environ["FAL_KEY"] = ""
    os.environ["TMPDIR"] = str(log_dir)
    requests = []
    errors = []
    share_ids = []
    wav = generated_wav()
    try:
        with sync_playwright() as p:
            browser = p.chromium.launch(headless=True)
            context = browser.new_context(viewport={"width": 1280, "height": 860}, accept_downloads=True)
            page = context.new_page()
            status = page.request.get(base_url + "/api/status").json()
            assert status["fal_configured"] is False, "Start the server with FAL_KEY cleared"
            assert not any(key.startswith("pass_") for key in status)

            def mocked_status(route):
                route.fulfill(json={**status, "fal_configured": True, "a2a_ready": True,
                                    "a2a_available": True, "a2a_backend": "fal", "a2a_error": None})

            def mocked_generation(route):
                request = route.request
                body = request.post_data_buffer
                assert body and body.startswith(b"RIFF") and len(body) > 1000
                assert "x-mix-weights" in request.headers
                requests.append({"bytes": len(body), "url": request.url})
                route.fulfill(body=wav, content_type="audio/wav",
                              headers={"X-Seamless-Loop": "1", "X-Gen-Ms": "12"})

            context.route("**/api/status", mocked_status)
            context.route("**/api/accompany**", mocked_generation)
            page.on("pageerror", lambda error: errors.append(str(error)))
            page.add_init_script("""
                navigator.mediaDevices.getUserMedia = async () => {
                    const ctx = new AudioContext();
                    const destination = ctx.createMediaStreamDestination();
                    const tone = ctx.createOscillator();
                    tone.frequency.value = 317;
                    const gain = ctx.createGain();
                    gain.gain.value = 0.2;
                    tone.connect(gain).connect(destination);
                    tone.start();
                    await ctx.resume();
                    window.__testMic = {ctx, tone};
                    return destination.stream;
                };
            """)
            page.goto(base_url + "/?lang=en", wait_until="domcontentloaded")
            page.wait_for_function("document.querySelectorAll('#stampsGroup button').length === 8")
            # Map gestures and animations are covered by e2e_smoke; focus this test on the recording flow.
            page.evaluate("document.querySelector('#marauderOverlay').style.display='none';document.body.classList.remove('pure-canvas')")
            page.locator("#recBtn").click()
            page.wait_for_selector("#recBtn.recording")
            page.wait_for_timeout(1400)
            page.locator("#recBtn").click()
            page.wait_for_selector("#humConfirmBar", state="visible")
            duration = float(page.locator("#humConfirmDur").get_attribute("data-seconds"))
            assert duration >= 1.0
            page.locator("#humConfirmGenBtn").click()
            page.wait_for_selector("#takeCycleBtn", state="visible", timeout=15000)
            page.wait_for_selector("#playBtn.is-active", timeout=15000)
            assert len(requests) == 1
            assert page.locator("#humConfirmBar").is_hidden()
            page.locator("#shareCardBtn").click()
            page.locator("#shareRecipientInput").fill("Local test")
            page.locator("#shareMessageInput").fill("A melody recorded and saved without a purchase step.")
            page.locator("#shareSenderInput").fill("Test")
            page.locator("#shareNextAtelierBtn").click()
            page.wait_for_selector("#shareAtelierView", state="visible")

            def collect_share(response):
                if urlparse(response.url).path == "/api/shares" and response.request.method == "POST" and response.status == 200:
                    share_id = response.json()["id"]
                    assert re.fullmatch(r"[A-Za-z0-9_-]{6,32}", share_id)
                    share_ids.append(share_id)

            page.on("response", collect_share)
            with page.expect_download(timeout=30000) as download:
                page.locator("#shareDirectOfflineBtn").click()
            result = log_dir / "studio-flow-card.html"
            download.value.save_as(result)
            html = result.read_text()
            assert "data:audio/" in html
            assert len(html) > 100000
            assert share_ids
            assert not errors, errors
            report = {"recordedSeconds": duration, "generationCallsMocked": len(requests),
                      "uploadedWavBytes": requests[0]["bytes"], "directHtmlDownloadBytes": result.stat().st_size,
                      "pageErrors": errors}
            (log_dir / "studio-flow-result.json").write_text(json.dumps(report, indent=2) + "\n")
            print(json.dumps(report, indent=2))
            context.close()
            browser.close()
    finally:
        for share_id in share_ids:
            target = ROOT / "shares" / share_id
            if target.is_dir():
                shutil.rmtree(target)


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--base-url", default="http://127.0.0.1:8765")
    run(parser.parse_args().base_url.rstrip("/"))
