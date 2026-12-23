"""End-to-end Playwright smoke & visual regression script for air_de_noel.

Run against the open-source server started with an empty FAL_KEY:
    FAL_KEY= PYTHONDONTWRITEBYTECODE=1 python3 tests/e2e_smoke.py --screenshot log/atelier.png
"""

from __future__ import annotations

import argparse
import base64
import logging
import os
import re
import shutil
import sys
import tempfile
from pathlib import Path
from urllib.parse import urlparse

from playwright.sync_api import sync_playwright

logging.basicConfig(
    level=logging.INFO,
    format="%(asctime)s [%(levelname)s] %(name)s: %(message)s",
)
logger = logging.getLogger("snowglobe.tests.e2e")

APP_DIR = Path(__file__).resolve().parents[1]
DEFAULT_SHARES_DIR = APP_DIR / "shares"

ALL_WAX_COLORS = (
    "antique_gold",
    "royal_crimson",
    "british_pine",
    "pearl_ivory",
    "antique_bronze",
    "midnight_navy",
)

ALL_ATELIER_TABS = (
    ("paper", "atelierPanePaper"),
    ("botanical", "atelierPaneBotanical"),
    ("ribbon", "atelierPaneRibbon"),
    ("wax", "atelierPaneWax"),
    ("draw", "atelierPaneDraw"),
)


def _assert(cond: bool, message: str) -> None:
    if not cond:
        raise AssertionError(message)


def _sample_regions(page, points: list[list[int]]) -> list[list[int]]:
    png_bytes = page.screenshot(full_page=False)
    b64 = base64.b64encode(png_bytes).decode("ascii")
    return page.evaluate(
        """async ({ b64, pts }) => {
            const img = new Image();
            img.src = 'data:image/png;base64,' + b64;
            await img.decode();
            const c = document.createElement('canvas');
            c.width = img.width;
            c.height = img.height;
            const ctx = c.getContext('2d', { willReadFrequently: true });
            ctx.drawImage(img, 0, 0);
            return pts.map(([x, y]) => {
                const d = ctx.getImageData(x, y, 1, 1).data;
                return [d[0], d[1], d[2]];
            });
        }""",
        {"b64": b64, "pts": points},
    )


def _max_channel_diff(a: list[list[int]], b: list[list[int]]) -> int:
    return max(abs(x - y) for pa, pb in zip(a, b) for x, y in zip(pa, pb))


def _mean_channel_diff(a: list[list[int]], b: list[list[int]]) -> float:
    vals = [abs(x - y) for pa, pb in zip(a, b) for x, y in zip(pa, pb)]
    return sum(vals) / max(1, len(vals))


def _check_letter_delivery(page) -> None:
    page.mouse.move(100, 360)
    page.mouse.move(1150, 360, steps=8)
    page.wait_for_selector("#marauderOverlay.ready-to-open", timeout=5000)
    # The map ignores clicks immediately following the reveal gesture.
    page.wait_for_timeout(160)
    page.mouse.click(640, 360)
    page.wait_for_selector("#sharePlayBtn.is-active", state="attached", timeout=10000)
    page.locator("#shareUnsealWaxBtn").click(timeout=10000)
    page.wait_for_selector("#postboxStage.is-printed", timeout=8000)
    page.locator("#kraftLetterResealBtn").click()
    page.wait_for_selector("#postboxStage.is-sealed", timeout=5000)
    page.locator("#postboxEjectBtn").click()
    page.wait_for_selector("#postboxStage.is-printing", timeout=5000)
    page.keyboard.press("Escape")
    page.locator("#shareLetterBtn").click()
    page.wait_for_selector("#postboxStage.is-printed", timeout=5000)
    page.locator("#kraftLetterBackToEnvBtn").click()
    page.wait_for_selector("#silverTrayEnvelopeStage", timeout=5000)


def _check_mobile_bgm(browser, base_url: str) -> None:
    page = browser.new_page(is_mobile=True, has_touch=True, viewport={"width": 390, "height": 844})
    page.route("**/api/accompany**", lambda route: route.abort())
    # The media element can buffer while Web Audio waits for a trusted gesture.
    page.add_init_script("""
        let unlocked = false;
        for (const type of ['touchend', 'click']) {
            window.addEventListener(type, () => { unlocked = true; }, true);
        }
        window.AudioContext = class extends AudioContext {
            constructor(...args) {
                super(...args);
                this.suspend();
            }
            resume() {
                if (unlocked) return super.resume();
                return new Promise(resolve => this.addEventListener('statechange', () => {
                    if (this.state === 'running') resolve();
                }));
            }
            createMediaElementSource(el) {
                window.bgm = el;
                return super.createMediaElementSource(el);
            }
        };
    """)
    for gesture in ('play', 'map'):
        # Routed media range requests can outlive document loading; check audio readiness directly.
        page.goto(base_url, wait_until="domcontentloaded")
        page.wait_for_function('window.bgm && bgm.readyState >= 3')
        if gesture == 'map':
            page.touchscreen.tap(190, 390)
        else:
            page.evaluate("document.querySelector('#marauderOverlay').style.display = 'none'; document.body.classList.remove('pure-canvas')")
            page.tap('#playBtn')
        page.wait_for_function("bgm.currentTime > 0 && document.querySelector('#playBtn.is-active')", timeout=5000)
    page.close()


def run_e2e(base_url: str, screenshot_path: Path | None, shares_dir: Path) -> None:
    base_url = base_url.rstrip("/")
    parsed_base = urlparse(base_url)
    _assert(parsed_base.hostname in {"127.0.0.1", "localhost", "::1"}, "E2E tests require a local server")
    origin = f"{parsed_base.scheme}://{parsed_base.netloc}"
    shares_dir = shares_dir.resolve()
    _assert(shares_dir.is_relative_to(APP_DIR), "Share cleanup must stay inside this project")
    if screenshot_path is not None:
        screenshot_path = screenshot_path.resolve()
        _assert(screenshot_path.is_relative_to(APP_DIR), "Screenshots must stay inside this project")
    log_dir = APP_DIR / "log"
    log_dir.mkdir(exist_ok=True)
    os.environ["FAL_KEY"] = ""
    os.environ["TMPDIR"] = str(log_dir)

    created_share_ids: list[str] = []
    console_errors: list[str] = []
    page_errors: list[str] = []
    http_errors: list[str] = []

    try:
        with sync_playwright() as p:
            browser = p.chromium.launch(headless=True)
            context = browser.new_context(viewport={"width": 1280, "height": 860})
            context.route("**/api/accompany**", lambda route: route.abort())
            page = context.new_page()
            status_response = page.request.get(f"{base_url}/api/status")
            _assert(status_response.status == 200, "Local status endpoint must be available")
            status = status_response.json()
            _assert(not status.get("fal_configured"), "Start the E2E server with FAL_KEY cleared")
            _assert(set(status) == {
                "sample_rate", "channels", "a2a_ready", "a2a_available", "a2a_loading",
                "a2a_error", "a2a_backend", "a2a_model", "fal_configured",
            }, "E2E tests require the open-source local server")
            _check_mobile_bgm(browser, base_url)

            def on_console(msg) -> None:
                if msg.type == "error":
                    console_errors.append(f"[{page.url}] {msg.text}")

            def on_pageerror(err) -> None:
                page_errors.append(f"[{page.url}] {err}")

            def on_response(resp) -> None:
                if resp.url.startswith(origin) and resp.status >= 400:
                    http_errors.append(f"{resp.status} {resp.url}")

            page.on("console", on_console)
            page.on("pageerror", on_pageerror)
            page.on("response", on_response)

            # 1. Main stage `/`
            logger.info("Step 1: Checking main page %s/", base_url)
            resp = page.goto(f"{base_url}/", wait_until="domcontentloaded", timeout=30000)
            _assert(resp is not None and resp.status == 200, f"GET / returned {resp.status if resp else None}")
            page.wait_for_selector("#stageCanvas", state="visible", timeout=10000)
            page.wait_for_selector("#marauderOverlay", state="attached", timeout=10000)
            page.wait_for_timeout(300)

            # 1b. Verify backdrop decoupling, cross-style parity & 3D orbit/zoom
            logger.info("Step 1b: Checking backdrop decoupling and 3D tree orbit/zoom")
            page.evaluate(
                "() => { const m = document.getElementById('marauderOverlay'); if (m) m.style.display = 'none'; document.body.classList.add('pure-canvas'); }"
            )
            page.wait_for_timeout(2000)

            bg_pts = [[90, 120], [160, 260], [1160, 120], [1120, 260], [120, 620]]
            tree_pts = [
                [600 + ix * 20, 260 + iy * 60]
                for iy in range(6)
                for ix in range(5)
            ]

            t1_bg0 = _sample_regions(page, bg_pts)
            page.evaluate("() => document.getElementById('treeStyleBtn').click()")
            page.wait_for_timeout(1200)
            t2_bg0 = _sample_regions(page, bg_pts)
            diff_same_bg0 = _max_channel_diff(t1_bg0, t2_bg0)
            logger.info("  Same backdrop (bg0) max channel diff ribbon vs stardust: %d", diff_same_bg0)
            _assert(
                diff_same_bg0 <= 2,
                f"Backdrop size/color mismatch between tree styles on bg0 (max diff={diff_same_bg0}): {t1_bg0} vs {t2_bg0}",
            )

            # Switch to bg2 while in Tree 2, then switch back to Tree 1
            page.evaluate("() => { document.getElementById('quickBgBtn').click(); document.getElementById('quickBgBtn').click(); }")
            page.wait_for_timeout(1600)
            t2_bg2 = _sample_regions(page, bg_pts)
            diff_bg0_vs_bg2 = _mean_channel_diff(t2_bg0, t2_bg2)
            _assert(
                diff_bg0_vs_bg2 > 4.0,
                f"Backdrop switch to bg2 had no visible effect (mean diff={diff_bg0_vs_bg2:.2f})",
            )

            page.evaluate("() => document.getElementById('treeStyleBtn').click()")
            page.wait_for_timeout(1200)
            t1_bg2 = _sample_regions(page, bg_pts)
            diff_same_bg2 = _max_channel_diff(t2_bg2, t1_bg2)
            diff_reverted = _mean_channel_diff(t1_bg0, t1_bg2)
            logger.info(
                "  After switching back to ribbon on bg2: max diff vs stardust=%d, mean diff vs bg0=%.2f",
                diff_same_bg2,
                diff_reverted,
            )
            _assert(
                diff_same_bg2 <= 2 and diff_reverted > 4.0,
                f"Backdrop reverted or drifted after switching back to ribbon: t1_bg0={t1_bg0}, t2_bg2={t2_bg2}, t1_bg2={t1_bg2}",
            )

            # Drag to rotate + wheel to zoom (tree must change; corners must stay locked)
            bg_before_orbit = _sample_regions(page, bg_pts)
            tree_before_orbit = _sample_regions(page, tree_pts)
            page.mouse.move(640, 430)
            page.mouse.down()
            page.mouse.move(800, 380, steps=8)
            page.mouse.up()
            page.mouse.wheel(0, -360)
            page.wait_for_timeout(900)
            bg_after_orbit = _sample_regions(page, bg_pts)
            tree_after_orbit = _sample_regions(page, tree_pts)
            orbit_bg_diff = _max_channel_diff(bg_before_orbit, bg_after_orbit)
            orbit_tree_diff = _mean_channel_diff(tree_before_orbit, tree_after_orbit)
            logger.info(
                "  After drag-rotate + wheel-zoom: tree mean diff=%.2f, bg corner max diff=%d",
                orbit_tree_diff,
                orbit_bg_diff,
            )
            _assert(
                orbit_tree_diff > 1.5,
                f"Tree did not visually respond to drag-rotate/wheel-zoom (mean diff={orbit_tree_diff:.2f})",
            )
            _assert(
                orbit_bg_diff <= 2,
                f"Background shifted/zoomed unexpectedly during tree orbit/zoom (max diff={orbit_bg_diff})",
            )

            # Double-click resets view cleanly with zero errors
            page.mouse.dblclick(640, 430)
            page.wait_for_timeout(600)

            # The preview should already be loading while the sender writes the letter.
            page.evaluate("() => document.getElementById('shareCardBtn').click()")
            page.wait_for_selector("#shareFormView", state="visible")
            page.wait_for_function(
                """() => {
                    const images = document.querySelectorAll('#atelierSilverTrayStage img');
                    return images.length > 0 && [...images].every(img => img.complete && img.naturalWidth > 0);
                }""",
                timeout=10000,
            )
            _assert(not page.locator("#shareAtelierView").is_visible(), "Expected preview to load before crafting")

            # 2. Direct French Silver Tray Atelier `/?atelier=1`
            logger.info("Step 2: Checking French Silver Tray Atelier %s/?atelier=1", base_url)
            resp = page.goto(f"{base_url}/?atelier=1", wait_until="domcontentloaded", timeout=30000)
            _assert(resp is not None and resp.status == 200, f"GET /?atelier=1 returned {resp.status if resp else None}")
            page.wait_for_selector("#shareModalOverlay.open", state="visible", timeout=10000)
            page.wait_for_selector("#shareAtelierView", state="visible", timeout=10000)

            # Wait for all visible images inside atelier to finish loading cleanly
            page.wait_for_function(
                """() => {
                    const imgs = Array.from(document.querySelectorAll('#shareAtelierView img'));
                    const visible = imgs.filter((img) => img.getAttribute('src') && img.offsetParent !== null);
                    return visible.length > 0 && visible.every((img) => img.complete && img.naturalWidth > 0);
                }""",
                timeout=15000,
            )
            page.wait_for_timeout(450)

            # Capture 1280x860 full-window baseline/regression screenshot
            if screenshot_path is not None:
                screenshot_path.parent.mkdir(parents=True, exist_ok=True)
                page.screenshot(path=str(screenshot_path), full_page=False)
                _assert(
                    screenshot_path.is_file() and screenshot_path.stat().st_size > 10_000,
                    f"Screenshot missing or too small: {screenshot_path}",
                )
                logger.info("Saved atelier screenshot (%d bytes): %s", screenshot_path.stat().st_size, screenshot_path)

            # 3. Switch through all 5 Atelier tabs
            logger.info("Step 3: Exercising all 5 Atelier tabs (paper / botanical / ribbon / wax / draw)")
            for tab_name, pane_id in ALL_ATELIER_TABS:
                tab_btn = page.locator(f'[data-atelier-tab="{tab_name}"]')
                tab_btn.click()
                page.wait_for_selector(f"#{pane_id}.is-active", state="visible", timeout=5000)
                logger.info("  Tab '%s' active (#%s)", tab_name, pane_id)

                if tab_name == "paper":
                    cards = page.locator("#atelierPaperSwatches [data-val]")
                    _assert(cards.count() == 7, f"Expected 7 paper swatches, got {cards.count()}")
                    page.locator('#atelierPaperSwatches [data-val="pine"]').click()
                    _assert(
                        "is-active" in (page.locator('#atelierPaperSwatches [data-val="pine"]').get_attribute("class") or ""),
                        "Paper swatch 'pine' did not activate",
                    )

                elif tab_name == "botanical":
                    cards = page.locator("#atelierBotanicalGrid [data-val]")
                    _assert(cards.count() == 9, f"Expected 9 botanical options, got {cards.count()}")
                    page.locator('#atelierBotanicalGrid [data-val="holly"]').click()
                    _assert(
                        "is-active" in (page.locator('#atelierBotanicalGrid [data-val="holly"]').get_attribute("class") or ""),
                        "Botanical 'holly' did not activate",
                    )

                elif tab_name == "ribbon":
                    cards = page.locator("#atelierRibbonStyles [data-val]")
                    _assert(cards.count() == 8, f"Expected 8 ribbon options, got {cards.count()}")
                    page.locator('#atelierRibbonStyles [data-val="wide_silk_cream"]').click()
                    _assert(
                        "is-active"
                        in (page.locator('#atelierRibbonStyles [data-val="wide_silk_cream"]').get_attribute("class") or ""),
                        "Ribbon 'wide_silk_cream' did not activate",
                    )

                elif tab_name == "wax":
                    wax_cards = page.locator("#atelierWaxColors [data-val]")
                    _assert(wax_cards.count() == 6, f"Expected 6 wax colors, got {wax_cards.count()}")
                    motif_cards = page.locator("#atelierWaxMotifs [data-val]")
                    _assert(motif_cards.count() >= 10, f"Expected >=10 wax motifs, got {motif_cards.count()}")

                    gold_btn = page.locator("#atelierGoldBrushBtn")
                    for wax_color in ALL_WAX_COLORS:
                        color_btn = page.locator(f'#atelierWaxColors [data-val="{wax_color}"]')
                        color_btn.click()
                        _assert(
                            "is-active" in (color_btn.get_attribute("class") or ""),
                            f"Wax color '{wax_color}' did not activate",
                        )
                        _assert(not gold_btn.is_disabled(), f"Gold Brush disabled for wax color '{wax_color}'")

                        # Toggle ON -> OFF to confirm Gold Brush works on every single wax color
                        before = "is-active" in (gold_btn.get_attribute("class") or "")
                        gold_btn.click()
                        after_on = "is-active" in (gold_btn.get_attribute("class") or "")
                        _assert(
                            after_on != before,
                            f"Gold Brush did not toggle (1st click) on wax color '{wax_color}'",
                        )
                        gold_btn.click()
                        after_off = "is-active" in (gold_btn.get_attribute("class") or "")
                        _assert(
                            after_off == before,
                            f"Gold Brush did not toggle back (2nd click) on wax color '{wax_color}'",
                        )

                    # Pick an engraved motif & enable Gold Brush
                    page.locator('#atelierWaxMotifs [data-val="lunar_stars"]').click()
                    _assert(
                        "is-active" in (page.locator('#atelierWaxMotifs [data-val="lunar_stars"]').get_attribute("class") or ""),
                        "Engraved motif 'lunar_stars' did not activate",
                    )
                    if "is-active" not in (gold_btn.get_attribute("class") or ""):
                        gold_btn.click()
                    logger.info("  Verified Gold Brush toggle across all 6 wax colors")

                elif tab_name == "draw":
                    draw_canvas = page.locator("#waxDrawCanvas")
                    box = draw_canvas.bounding_box()
                    _assert(box is not None and box["width"] > 50, "waxDrawCanvas bounding box unavailable")
                    cx = box["x"] + box["width"] * 0.5
                    cy = box["y"] + box["height"] * 0.5
                    page.mouse.move(cx - 28, cy - 16)
                    page.mouse.down()
                    page.mouse.move(cx + 26, cy + 18, steps=6)
                    page.mouse.up()
                    page.wait_for_timeout(120)

                    draw_gold_btn = page.locator("#atelierDrawGoldBtn")
                    _assert(not draw_gold_btn.is_disabled(), "Draw Gold Brush button disabled")
                    prev_active = "is-active" in (draw_gold_btn.get_attribute("class") or "")
                    draw_gold_btn.click()
                    _assert(
                        ("is-active" in (draw_gold_btn.get_attribute("class") or "")) != prev_active,
                        "Draw Gold Brush button failed to toggle",
                    )
                    draw_gold_btn.click()

            # 4. Create holiday card and navigate to /s/{id}
            logger.info("Step 4: Creating holiday card from Atelier")
            page.locator("#shareCreateBtn").click()
            page.wait_for_selector("#shareResultView", state="visible", timeout=15000)

            share_url = page.locator("#shareUrlInput").input_value()
            m = re.search(r"/s/([A-Za-z0-9_-]{6,32})$", share_url)
            _assert(m is not None, f"Unexpected share URL in #shareUrlInput: {share_url!r}")
            share_id = m.group(1)
            created_share_ids.append(share_id)
            logger.info("  Created temporary share card id=%s (%s)", share_id, share_url)

            # 5. Open recipient page /s/{id} and verify zero errors
            logger.info("Step 5: Visiting recipient page %s/s/%s", base_url, share_id)
            resp = page.goto(f"{base_url}/s/{share_id}", wait_until="domcontentloaded", timeout=30000)
            _assert(resp is not None and resp.status == 200, f"GET /s/{share_id} returned {resp.status if resp else None}")
            page.wait_for_selector("#stageCanvas", state="visible", timeout=10000)
            page.wait_for_selector("#marauderOverlay", state="attached", timeout=10000)
            page.wait_for_timeout(350)

            boot_data = page.evaluate("() => window.__SHARE_DATA__")
            _assert(
                isinstance(boot_data, dict) and boot_data.get("id") == share_id,
                f"window.__SHARE_DATA__ mismatch: {boot_data}",
            )
            error_visible = page.locator("#shareErrorScreen").is_visible()
            _assert(not error_visible, "Share error screen unexpectedly visible on valid card")

            _check_letter_delivery(page)

            # 6. Export standalone offline HTML and open via file:// to prove zero runtime errors
            logger.info("Step 6: Exporting standalone offline HTML and verifying file:// playback")
            dl_resp = page.request.get(f"{base_url}/api/shares/{share_id}/standalone", timeout=30000)
            _assert(dl_resp.status == 200, f"GET /api/shares/{share_id}/standalone returned {dl_resp.status}")
            standalone_bytes = dl_resp.body()
            _assert(len(standalone_bytes) > 100_000, f"Standalone HTML unexpectedly small: {len(standalone_bytes)} bytes")

            with tempfile.TemporaryDirectory(prefix="snowglobe_offline_", dir=log_dir) as tmp_dir:
                offline_html = Path(tmp_dir) / f"air_de_noel_{share_id}.html"
                offline_html.write_bytes(standalone_bytes)
                offline_context = browser.new_context(viewport={"width": 1280, "height": 860})
                offline_requests: list[str] = []

                def block_offline_network(route) -> None:
                    offline_requests.append(route.request.url)
                    route.abort()

                offline_context.route(re.compile(r"^https?://"), block_offline_network)
                offline_context.set_offline(True)
                offline_page = offline_context.new_page()
                offline_page.on(
                    "console",
                    lambda msg: console_errors.append(f"[file://] {msg.text}") if msg.type == "error" else None,
                )
                offline_page.on("pageerror", lambda err: page_errors.append(f"[file://] {err}"))

                offline_page.goto(offline_html.as_uri(), wait_until="load", timeout=30000)
                offline_page.wait_for_selector("#stageCanvas", state="visible", timeout=10000)
                offline_page.wait_for_selector("#marauderOverlay", state="attached", timeout=10000)
                offline_page.wait_for_timeout(450)

                offline_boot = offline_page.evaluate(
                    "() => { const { id, standalone } = window.__SHARE_DATA__; return { id, standalone }; }"
                )
                _assert(
                    isinstance(offline_boot, dict)
                    and offline_boot.get("standalone") is True
                    and offline_boot.get("id") == share_id,
                    f"Offline file:// window.__SHARE_DATA__ invalid: {offline_boot}",
                )
                _assert(
                    not offline_page.locator("#shareErrorScreen").is_visible(),
                    "Offline file:// share error screen unexpectedly visible",
                )
                _check_letter_delivery(offline_page)
                # Verify inline CSS actually applied (tokens + atelier + marauder)
                body_bg = offline_page.evaluate("() => getComputedStyle(document.body).backgroundColor")
                _assert(body_bg not in ("", "rgba(0, 0, 0, 0)"), f"Offline CSS failed to apply: {body_bg}")
                logger.info(
                    "  Verified standalone offline file:// HTML (%.2f MB, 0 errors)",
                    len(standalone_bytes) / (1024 * 1024),
                )
                _assert(not offline_requests, f"Offline HTML attempted network requests: {offline_requests}")
                offline_context.close()

            browser.close()

        _assert(not console_errors, f"Console errors detected: {console_errors}")
        _assert(not page_errors, f"Page errors detected: {page_errors}")
        _assert(not http_errors, f"HTTP >=400 responses detected: {http_errors}")
        logger.info("ALL E2E SMOKE CHECKS PASSED!")
    finally:
        for share_id in created_share_ids:
            target = shares_dir / share_id
            if target.exists():
                shutil.rmtree(target, ignore_errors=True)
                logger.info("Cleaned up temporary E2E share directory: %s", target)


def main() -> int:
    parser = argparse.ArgumentParser(description="Playwright E2E smoke test for air_de_noel")
    parser.add_argument(
        "--base-url",
        default=os.environ.get("SNOWGLOBE_BASE_URL", "http://127.0.0.1:8765"),
        help="Running server base URL (default: http://127.0.0.1:8765)",
    )
    parser.add_argument(
        "--screenshot",
        default="",
        help="Optional path to save 1280x860 French Silver Tray Atelier screenshot",
    )
    parser.add_argument(
        "--shares-dir",
        default=str(DEFAULT_SHARES_DIR),
        help="Path to shares directory for temporary card cleanup",
    )
    args = parser.parse_args()
    screenshot_path = Path(args.screenshot).expanduser().resolve() if args.screenshot else None
    run_e2e(args.base_url, screenshot_path, Path(args.shares_dir).expanduser().resolve())
    return 0


if __name__ == "__main__":
    sys.exit(main())
