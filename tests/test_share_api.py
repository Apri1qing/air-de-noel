"""API and standalone offline HTML regression tests for air_de_noel.

Run with:
    FAL_KEY= PYTHONDONTWRITEBYTECODE=1 .venv/bin/python -m unittest discover -s tests -v
"""

from __future__ import annotations

import base64
import json
import logging
import re
import sys
import tempfile
import unittest
import urllib.error
from contextlib import ExitStack
from io import BytesIO
from pathlib import Path
from typing import Any
from unittest.mock import MagicMock, patch

PROJECT_ROOT = Path(__file__).resolve().parents[1]
if str(PROJECT_ROOT) not in sys.path:
    sys.path.insert(0, str(PROJECT_ROOT))

from fastapi.testclient import TestClient  # noqa: E402

from air_de_noel import envelope_config, fal_client, standalone_bundler  # noqa: E402
from air_de_noel.fal_client import FalAccompanyResult, FalApiError, build_accompaniment_payload  # noqa: E402
from air_de_noel.server import app  # noqa: E402

logger = logging.getLogger("snowglobe.tests.api")

NEW_ENGRAVED_MOTIFS = (
    "with_love_holly",
    "lily_valley",
    "rope_rose",
    "lunar_stars",
    "french_wildflowers",
    "baroque_wheat",
    "laurel_crest",
    "ribbon_bow",
)

LEGACY_WAX_MOTIFS = (
    "wreath",
    "snowflake",
    "bow",
    "star_moon",
    "holly_twig",
    "rose",
    "heart",
)

LEGACY_RIBBON_STYLES = (
    "thin_velvet_cream",
    "thin_velvet_cross",
    "thin_x_cord",
    "wide_silk_cross",
    "wide_satin_fold",
)

ALL_WAX_COLORS = (
    "antique_gold",
    "royal_crimson",
    "british_pine",
    "pearl_ivory",
    "antique_bronze",
    "midnight_navy",
)


class ShareApiRegressionTest(unittest.TestCase):
    """Baseline & post-refactor contract tests for Share API & standalone offline H5."""

    @classmethod
    def setUpClass(cls) -> None:
        cls.client = TestClient(app)
        cls.addClassCleanup(cls.client.close)

    def setUp(self) -> None:
        resources = ExitStack()
        self.addCleanup(resources.close)
        resources.enter_context(patch.dict("os.environ", FAL_KEY=""))
        network = resources.enter_context(
            patch("air_de_noel.fal_client.urllib.request.urlopen", side_effect=AssertionError("Real fal requests are forbidden in tests"))
        )
        self.addCleanup(network.assert_not_called)
        log_dir = PROJECT_ROOT / "log"
        log_dir.mkdir(exist_ok=True)
        self.shares_dir = Path(resources.enter_context(tempfile.TemporaryDirectory(prefix="api_test_", dir=log_dir)))
        for module in ("server", "share_service", "standalone_bundler"):
            resources.enter_context(patch(f"air_de_noel.{module}.SHARES_DIR", self.shares_dir))
        resources.enter_context(patch("air_de_noel.standalone_bundler.run_ffmpeg_mp3", return_value=False))

    def _create_share(self, payload: dict[str, Any]) -> dict[str, Any]:
        resp = self.client.post("/api/shares", json=payload)
        self.assertEqual(resp.status_code, 200, f"POST /api/shares failed: {resp.text}")
        data = resp.json()
        share_id = data.get("id")
        self.assertIsInstance(share_id, str)
        self.assertGreaterEqual(len(share_id), 6)
        self.assertTrue((self.shares_dir / share_id / "meta.json").is_file())
        return data

    def test_index_and_metadata_endpoints(self) -> None:
        idx = self.client.get("/")
        self.assertEqual(idx.status_code, 200)
        self.assertIn("text/html", idx.headers.get("content-type", ""))
        self.assertIn("Air de Noël", idx.text)
        self.assertIn('id="stageCanvas"', idx.text)

        status = self.client.get("/api/status")
        self.assertEqual(status.status_code, 200)
        self.assertIsInstance(status.json(), dict)

        ornaments = self.client.get("/api/ornaments")
        self.assertEqual(ornaments.status_code, 200)
        self.assertIn("ornaments", ornaments.json())

    def test_status_contains_only_local_capabilities_and_never_the_key(self) -> None:
        expected_fields = {
            "sample_rate", "channels", "a2a_ready", "a2a_available", "a2a_loading",
            "a2a_error", "a2a_backend", "a2a_model", "fal_configured",
        }
        for key in ("", "fake-key-for-status-privacy-test"):
            with self.subTest(configured=bool(key)), patch.dict("os.environ", FAL_KEY=key):
                response = self.client.get("/api/status")
                self.assertEqual(response.status_code, 200)
                status = response.json()
                self.assertEqual(set(status), expected_fields)
                self.assertEqual(status["fal_configured"], bool(key))
                self.assertEqual(status["a2a_ready"], bool(key))
                self.assertEqual(status["a2a_available"], bool(key))
                self.assertEqual(status["a2a_backend"], "fal" if key else "none")
                self.assertEqual(status["a2a_error"], None if key else "Missing FAL_KEY")
                if key:
                    self.assertNotIn(key, response.text)
                    self.assertNotIn(key, str(response.headers))

    def test_accompaniment_requires_key(self) -> None:
        with patch.dict("os.environ", FAL_KEY=""), patch("air_de_noel.server.generate_accompaniment_with_fal") as fal:
            status = self.client.get("/api/status").json()
            self.assertFalse(status["a2a_ready"])
            self.assertFalse(status["a2a_available"])
            response = self.client.post("/api/accompany", content=b"hum")
            self.assertEqual(response.status_code, 503)
            self.assertIn("FAL_KEY", response.json()["error"])
            fal.assert_not_called()

    def test_accompaniment_remixes_original_recording(self) -> None:
        remote = FalAccompanyResult(b"remote", "audio/wav", "req", 30, "tags")
        with (
            patch("air_de_noel.server.has_fal_key", return_value=True),
            patch("air_de_noel.server.generate_accompaniment_with_fal", return_value=remote) as fal,
            patch("air_de_noel.server.prepare_loop_wav", return_value=b"loop") as normalize,
        ):
            self.assertTrue(self.client.get("/api/status").json()["a2a_ready"])
            response = self.client.post(
                "/api/accompany?preset=dreamy_orch&cfg_audio=1.5",
                content=b"original recording", headers={"X-Mix-Weights": '{"harp":1}'},
            )
            fal.assert_called_once_with(b"original recording", {"harp": 1}, cfg_audio=1.5, preset="dreamy_orch")
            normalize.assert_called_once_with(b"remote")
            self.assertEqual(response.status_code, 200)
            self.assertEqual(response.content, b"loop")
            self.assertEqual(response.headers["X-Provider"], "fal")
            self.assertEqual(response.headers["X-Seamless-Loop"], "1")
            self.assertEqual(response.headers["X-Fal-Request-Id"], "req")
            self.assertEqual(response.headers["X-Gen-Ms"], "30.0")

    def test_fal_input_and_output_tags(self) -> None:
        payload = build_accompaniment_payload("https://example.test/humming.wav", {"harp": 1})
        self.assertIn("humming", payload["original_tags"])
        self.assertIn("harp", payload["tags"])
        self.assertEqual(payload["lyrics"], "[inst]")

    def test_accompaniment_fal_errors(self) -> None:
        for status, expected in ((403, 403), (503, 502)):
            with (
                self.subTest(status=status),
                self.assertLogs("snowglobe.server", level="WARNING"),
                patch("air_de_noel.server.has_fal_key", return_value=True),
                patch("air_de_noel.server.generate_accompaniment_with_fal", side_effect=FalApiError(status, "failed")),
                patch("air_de_noel.server.prepare_loop_wav") as normalize,
            ):
                response = self.client.post("/api/accompany", content=b"hum")
                self.assertEqual(response.status_code, expected)
                self.assertEqual(response.json(), {"error": "failed", "provider": "fal"})
                normalize.assert_not_called()

    def test_fal_billing_error_stops_polling_without_retry(self) -> None:
        submit = MagicMock()
        submit.__enter__.return_value.read.return_value = json.dumps({
            "request_id": "mock-request",
            "status_url": "https://queue.fal.run/mock/status",
            "response_url": "https://queue.fal.run/mock/result",
        }).encode()
        billing_error = urllib.error.HTTPError(
            "https://queue.fal.run/mock/status", 403, "Forbidden", {},
            BytesIO(b'{"detail":"Insufficient balance"}'),
        )
        with (
            patch.dict("os.environ", FAL_KEY="fake-key-for-mocked-provider"),
            patch("air_de_noel.fal_client._upload_wav", return_value="https://fal.media/mock.wav"),
            patch("air_de_noel.fal_client.urllib.request.urlopen", side_effect=[submit, billing_error]) as request,
            patch("air_de_noel.fal_client.time.sleep") as sleep,
        ):
            with self.assertRaises(FalApiError) as raised:
                fal_client.generate_accompaniment_with_fal(b"synthetic recording", {"piano": 1})
            self.assertEqual(raised.exception.status, 403)
            self.assertTrue(raised.exception.is_billing_or_lock)
            self.assertEqual(raised.exception.detail, "Insufficient balance")
            self.assertEqual(request.call_count, 2)
            sleep.assert_called_once_with(1.5)

    def test_accompaniment_rejects_empty_recording_before_generation(self) -> None:
        with patch("air_de_noel.server.has_fal_key", return_value=True), patch("air_de_noel.server.generate_accompaniment_with_fal") as fal:
            response = self.client.post("/api/accompany", content=b"")
            self.assertEqual(response.status_code, 400)
            fal.assert_not_called()

    def test_create_share_validation_errors(self) -> None:
        bad_json = self.client.post(
            "/api/shares",
            content=b"{invalid json",
            headers={"Content-Type": "application/json"},
        )
        self.assertEqual(bad_json.status_code, 400)

        missing_name = self.client.post("/api/shares", json={"message": "Merry Christmas!"})
        self.assertEqual(missing_name.status_code, 400)

        missing_msg = self.client.post("/api/shares", json={"recipient_name": "Clara"})
        self.assertEqual(missing_msg.status_code, 400)

    def test_create_share_all_8_new_engraved_motifs_and_gold_brush(self) -> None:
        for i, motif in enumerate(NEW_ENGRAVED_MOTIFS):
            wax_color = ALL_WAX_COLORS[i % len(ALL_WAX_COLORS)]
            gold_brush = (i % 2) == 0
            created = self._create_share(
                {
                    "recipient_name": f"Guest_{i}",
                    "sender_name": "Robin",
                    "message": f"Warm winter wishes ({motif})",
                    "backdrop_idx": i,
                    "lang": "en" if i % 2 else "zh",
                    "envelope_config": {
                        "envelope_color": "pine",
                        "botanical": "holly",
                        "ribbon_style": "wide_silk_cream",
                        "ribbon_color": "cream",
                        "wax_color": wax_color,
                        "wax_shape": i % 3,
                        "wax_motif": motif,
                        "wax_gold_brush": gold_brush,
                    },
                }
            )
            share_id = created["id"]
            self.assertEqual(created["share_url"], f"/s/{share_id}")
            self.assertEqual(created["standalone_url"], f"/api/shares/{share_id}/standalone")

            fetched = self.client.get(f"/api/shares/{share_id}")
            self.assertEqual(fetched.status_code, 200)
            meta = fetched.json()
            self.assertEqual(meta["id"], share_id)
            self.assertEqual(meta["audio_url"], f"/api/shares/{share_id}/audio")
            env = meta["envelope_config"]
            self.assertEqual(env["wax_motif"], motif)
            self.assertEqual(env["wax_color"], wax_color)
            self.assertEqual(env["wax_gold_brush"], gold_brush)
            self.assertEqual(env["wax_shape"], i % 3)

    def test_create_share_hand_drawn_wax_and_clamping(self) -> None:
        created = self._create_share(
            {
                "recipient_name": "小鹿",
                "sender_name": "Robin",
                "message": "手绘火漆测试祝福",
                "envelope_config": {
                    "envelope_color": "navy",
                    "botanical": "forget_me_not",
                    "ribbon_style": "gold_twine",
                    "wax_color": "midnight_navy",
                    "wax_motif": "custom",
                    "wax_gold_brush": True,
                    "wax_drawing": [
                        {
                            "w": 0.005,  # clamped to 0.02
                            "pts": [[-2.5, 3.0], [0.12345, -0.54321]],
                        },
                        {
                            "w": 0.5,  # clamped to 0.16
                            "pts": [[0.0, 0.0], [0.4, 0.4]],
                        },
                    ],
                },
            }
        )
        share_id = created["id"]
        meta = self.client.get(f"/api/shares/{share_id}").json()
        env = meta["envelope_config"]
        self.assertEqual(env["wax_motif"], "custom")
        self.assertTrue(env["wax_gold_brush"])
        self.assertEqual(len(env["wax_drawing"]), 2)
        self.assertEqual(env["wax_drawing"][0]["w"], 0.02)
        self.assertEqual(env["wax_drawing"][0]["pts"][0], [-1.0, 1.0])
        self.assertEqual(env["wax_drawing"][0]["pts"][1], [0.123, -0.543])
        self.assertEqual(env["wax_drawing"][1]["w"], 0.16)

    def test_create_share_legacy_compat_and_fallbacks(self) -> None:
        for idx, legacy_ribbon in enumerate(LEGACY_RIBBON_STYLES):
            legacy_motif = LEGACY_WAX_MOTIFS[idx % len(LEGACY_WAX_MOTIFS)]
            created = self._create_share(
                {
                    "recipient_name": f"Legacy_{idx}",
                    "message": "Backward compatibility check",
                    "envelope_config": {
                        "ribbon_style": legacy_ribbon,
                        "wax_motif": legacy_motif,
                    },
                }
            )
            env = created["meta"]["envelope_config"]
            self.assertEqual(env["ribbon_style"], legacy_ribbon)
            self.assertEqual(env["wax_motif"], legacy_motif)

        # Remaining legacy motifs
        for legacy_motif in LEGACY_WAX_MOTIFS[len(LEGACY_RIBBON_STYLES) :]:
            created = self._create_share(
                {
                    "recipient_name": "LegacyMotif",
                    "message": "Backward compatibility check",
                    "envelope_config": {"wax_motif": legacy_motif},
                }
            )
            self.assertEqual(created["meta"]["envelope_config"]["wax_motif"], legacy_motif)

        # Unknown values should safely fall back to defaults
        fallback = self._create_share(
            {
                "recipient_name": "Fallback",
                "message": "Fallback check",
                "envelope_config": {
                    "envelope_color": "unknown_color",
                    "botanical": "unknown_plant",
                    "ribbon_style": "unknown_ribbon",
                    "ribbon_color": "unknown_rcolor",
                    "wax_color": "unknown_wax",
                    "wax_motif": "unknown_motif",
                    "wax_shape": "not-an-int",
                },
            }
        )
        env = fallback["meta"]["envelope_config"]
        self.assertEqual(env["envelope_color"], "burgundy")
        self.assertEqual(env["botanical"], "babys_breath_wheat")
        self.assertEqual(env["ribbon_style"], "gold_twine")
        self.assertEqual(env["ribbon_color"], "gold")
        self.assertEqual(env["wax_color"], "antique_gold")
        self.assertEqual(env["wax_motif"], "with_love_holly")
        self.assertEqual(env["wax_shape"], 0)

    def test_generated_audio_playback_and_export(self) -> None:
        payload = {
            "recipient_name": "Robin",
            "message": "Hello",
            "music_source": "generated",
            "audio_base64": "data:audio/wav;base64,V0FW",
        }

        def transcode(src: Path, dst: Path, **kwargs: Any) -> bool:
            self.assertEqual(src.read_bytes(), b"WAV")
            dst.write_bytes(b"MP3")
            return True

        for success, filename, mime, content, encoded in (
            (True, "audio.mp3", "audio/mpeg", b"MP3", "TVAz"),
            (False, "audio.wav", "audio/wav", b"WAV", "V0FW"),
        ):
            with self.subTest(success=success), patch("air_de_noel.share_service.run_ffmpeg_mp3", return_value=False) as ffmpeg:
                if success:
                    ffmpeg.side_effect = transcode
                card = self._create_share(payload)
                self.assertEqual(card["meta"]["audio_filename"], filename)
                self.assertEqual(card["meta"]["audio_mime"], mime)
                audio = self.client.get(f"/api/shares/{card['id']}/audio")
                self.assertEqual(audio.headers["content-type"], mime)
                self.assertEqual(audio.content, content)
                export = self.client.get(card["standalone_url"])
                self.assertEqual(export.status_code, 200)
                self.assertIn(f"data:{mime};base64,{encoded}", export.text)

    def test_invalid_audio_rejected_before_persistence(self) -> None:
        payload = {"recipient_name": "Robin", "message": "Hello", "music_source": "generated"}
        with patch("air_de_noel.share_service.MAX_SHARE_AUDIO_BYTES", 2), patch("air_de_noel.share_service._create_share_dir") as create:
            for encoded, status in (("a", 400), ("V0FW", 413)):
                response = self.client.post("/api/shares", json={**payload, "audio_base64": encoded})
                self.assertEqual(response.status_code, status)
            create.assert_not_called()

    def test_share_h5_page_audio_and_404s(self) -> None:
        created = self._create_share(
            {
                "recipient_name": "Alice & Bob",
                "sender_name": "Robin",
                "message": "Snowy night melody for you.",
                "lang": "en",
            }
        )
        share_id = created["id"]

        page = self.client.get(f"/s/{share_id}")
        self.assertEqual(page.status_code, 200)
        self.assertIn("window.__SHARE_DATA__", page.text)
        self.assertIn("Alice &amp; Bob", page.text)
        self.assertIn(f"/api/shares/{share_id}/audio", page.text)

        audio = self.client.get(f"/api/shares/{share_id}/audio")
        self.assertEqual(audio.status_code, 200)
        self.assertIn("audio/mpeg", audio.headers.get("content-type", ""))
        self.assertGreater(len(audio.content), 1024)

        self.assertEqual(self.client.get("/api/shares/NoSuchCard99").status_code, 404)
        self.assertEqual(self.client.get("/api/shares/NoSuchCard99/standalone").status_code, 404)
        missing_page = self.client.get("/s/NoSuchCard99")
        self.assertEqual(missing_page.status_code, 404)
        self.assertIn('"not_found": true', missing_page.text)

    def test_standalone_export_uses_only_local_assets_without_a_key(self) -> None:
        web_dir = self.shares_dir / "synthetic_web"
        for name in ("assets", "styles", "vendor"):
            (web_dir / name).mkdir(parents=True)
        (web_dir / "share.html").write_text(
            '<html><head><title>Air de Noël</title>'
            '<link rel="stylesheet" href="/static/styles/tokens.css" />'
            '</head><body><!--__SHARE_BOOTSTRAP__-->'
            '<img src="/static/assets/marauders_blank_parchment.webp">'
            '<script type="module" src="/static/shareApp.js"></script></body></html>',
            encoding="utf-8",
        )
        for name in standalone_bundler.STYLE_FILES:
            (web_dir / "styles" / name).write_text(
                '@font-face {src: url("/static/vendor/cinzel-decorative.woff2");}', encoding="utf-8",
            )
        for name in standalone_bundler.VENDOR_FONT_FILES:
            (web_dir / "vendor" / name).write_bytes(b"synthetic-font")
        (web_dir / "vendor" / "three.module.min.js").write_text(
            "const scene = {}; export {scene as Scene};", encoding="utf-8",
        )
        for name in standalone_bundler.STANDALONE_JS_MODULES:
            path = web_dir / name
            path.parent.mkdir(parents=True, exist_ok=True)
            path.write_text(f"// synthetic {name}\n", encoding="utf-8")
        for name in (*envelope_config.PROP_WEBP_FILES, *envelope_config.SHARE_BACKDROP_FILES,
                     "marauders_blank_parchment.webp", "marauders_ink_artwork.webp"):
            (web_dir / "assets" / name).write_bytes(b"synthetic-image")
        (web_dir / "assets" / standalone_bundler.BGM_FILE).write_bytes(b"synthetic-bgm")
        share_id = "OfflineTest"
        (self.shares_dir / share_id).mkdir()
        (self.shares_dir / share_id / "audio.wav").write_bytes(b"synthetic-recording")

        for source, expected_audio in (("generated", b"synthetic-recording"), ("bgm", b"synthetic-bgm")):
            with self.subTest(source=source), patch("air_de_noel.standalone_bundler.WEB_DIR", web_dir):
                meta = {
                    "id": share_id, "recipient_name": "Robin", "message": "Hello </script>",
                    "music_source": source, "audio_filename": "audio.wav", "audio_mime": "audio/wav",
                }
                html_doc = standalone_bundler.build_standalone_share_html(share_id, meta)
                match = re.search(r"window\.__SHARE_DATA__ = (.*?);</script>", html_doc)
                self.assertIsNotNone(match)
                data = json.loads(match.group(1))
                self.assertTrue(data["standalone"])
                self.assertEqual(data["message"], meta["message"])
                self.assertEqual(base64.b64decode(data["audio_data_uri"].split(",", 1)[1]), expected_audio)
                self.assertIn("data:font/woff2;base64,", html_doc)
                self.assertIn("data:image/webp;base64,", html_doc)
                self.assertNotRegex(html_doc, r'(?:src|href)=["\'](?:/|https?:)')
                self.assertNotIn("/static/", html_doc)
                self.assertNotIn("/api/", html_doc)

    def test_standalone_offline_html_is_fully_self_contained(self) -> None:
        created = self._create_share(
            {
                "recipient_name": "小鹿",
                "sender_name": "Robin",
                "message": "离线单文件贺卡自包含验证。",
                "backdrop_idx": 2,
                "envelope_config": {
                    "envelope_color": "burgundy",
                    "botanical": "babys_breath_wheat",
                    "ribbon_style": "gold_twine",
                    "wax_color": "royal_crimson",
                    "wax_motif": "lunar_stars",
                    "wax_gold_brush": True,
                    "wax_drawing": [{"w": 0.06, "pts": [[-0.2, -0.2], [0.2, 0.2]]}],
                },
            }
        )
        share_id = created["id"]
        resp = self.client.get(f"/api/shares/{share_id}/standalone")
        self.assertEqual(resp.status_code, 200)
        self.assertIn("text/html", resp.headers.get("content-type", ""))
        self.assertIn("attachment;", resp.headers.get("content-disposition", ""))

        html_doc = resp.text
        logger.info("Standalone HTML size: %.2f MB", len(resp.content) / (1024 * 1024))

        # Must inline styles, fonts, scripts, bootstrap payload, and media data URIs
        self.assertIn("<style>", html_doc)
        self.assertIn("</style>", html_doc)
        self.assertIn("window.__SHARE_DATA__", html_doc)
        self.assertIn('"standalone": true', html_doc)
        self.assertIn("data:font/woff2;base64,", html_doc)
        self.assertIn("data:image/jpeg;base64,", html_doc)
        self.assertIn("data:audio/mpeg;base64,", html_doc)
        self.assertIn("data:image/webp;base64,", html_doc)
        self.assertIn("(function(){", html_doc)
        self.assertNotIn('import("/static/scene.js', html_doc)

        # Must contain ZERO un-inlined static assets/styles/fonts/module entrypoints
        # Use [A-Za-z0-9._/-]+ to match real asset filenames (ignoring JSDoc placeholders like <name>.webp)
        unlined_webp = sorted(set(re.findall(r"/static/assets/[A-Za-z0-9._/-]+\.webp(?:\?[^\"'\s)]*)?", html_doc)))
        unlined_css = sorted(set(re.findall(r"/static/(?:styles/)?[^\"'\s)]+\.css(?:\?[^\"'\s)]*)?", html_doc)))
        unlined_woff2 = sorted(set(re.findall(r"/static/vendor/[^\"'\s)]+\.woff2(?:\?[^\"'\s)]*)?", html_doc)))
        unlined_parchment = sorted(
            set(
                re.findall(
                    r"/static/assets/marauders_(?:blank_parchment|ink_artwork)\.jpg",
                    html_doc,
                )
            )
        )

        self.assertEqual(unlined_webp, [], f"Found un-inlined WebP assets in standalone HTML: {unlined_webp}")
        self.assertEqual(unlined_css, [], f"Found un-inlined CSS links in standalone HTML: {unlined_css}")
        self.assertEqual(unlined_woff2, [], f"Found un-inlined WOFF2 fonts in standalone HTML: {unlined_woff2}")
        self.assertEqual(
            unlined_parchment,
            [],
            f"Found un-inlined Marauder parchment images in standalone HTML: {unlined_parchment}",
        )
        self.assertNotIn('<script type="module" src="/static/shareApp.js', html_doc)
        # Exactly one <style> block containing all 5 modular stylesheets
        self.assertEqual(html_doc.count("<style>"), 1)

    def test_modular_config_and_bundler_contracts(self) -> None:
        # 1. PROP_WEBP_FILES auto-derivation covers all active materials + 3 fixed props and exists on disk
        expected_count = (
            3
            + len(envelope_config.ENVELOPE_COLORS)
            + len(envelope_config.RIBBON_STYLES)
            + len(envelope_config.WAX_COLORS)
            + len(envelope_config.BOTANICAL_OPTIONS)
            + len(envelope_config.WAX_MOTIFS)
        )
        self.assertEqual(len(envelope_config.PROP_WEBP_FILES), expected_count)
        assets_dir = standalone_bundler.WEB_DIR / "assets"
        missing_assets = [f for f in envelope_config.PROP_WEBP_FILES if not (assets_dir / f).is_file()]
        self.assertEqual(missing_assets, [], f"Missing PROP_WEBP_FILES on disk: {missing_assets}")

        # 2. All 5 modular CSS files exist and old monolithic styles.css is removed
        self.assertEqual(
            standalone_bundler.STYLE_FILES,
            ("tokens.css", "studio.css", "marauder.css", "letter-postbox.css", "atelier.css"),
        )
        styles_dir = standalone_bundler.WEB_DIR / "styles"
        for css_name in standalone_bundler.STYLE_FILES:
            self.assertTrue((styles_dir / css_name).is_file(), f"Missing modular stylesheet: {css_name}")
        self.assertFalse((standalone_bundler.WEB_DIR / "styles.css").exists())

        # 3. All standalone JS modules exist on disk
        for js_rel in standalone_bundler.STANDALONE_JS_MODULES:
            self.assertTrue((standalone_bundler.WEB_DIR / js_rel).is_file(), f"Missing standalone JS module: {js_rel}")


if __name__ == "__main__":
    logging.basicConfig(level=logging.INFO, format="%(asctime)s [%(levelname)s] %(name)s: %(message)s")
    unittest.main(verbosity=2)
