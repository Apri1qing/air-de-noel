"""Online H5 share-page renderer and self-contained offline HTML bundler."""

from __future__ import annotations

import base64
import html
import json
import logging
import re
from pathlib import Path
from typing import Any, Callable

from .envelope_config import PROP_WEBP_FILES, SHARE_BACKDROP_FILES
from .share_audio import BGM_FILE, generated_audio, run_ffmpeg_mp3

logger = logging.getLogger("snowglobe.bundler")

APP_DIR = Path(__file__).resolve().parents[1]
WEB_DIR = APP_DIR / "web"
SHARES_DIR = APP_DIR / "shares"

STYLE_FILES: tuple[str, ...] = (
    "tokens.css",
    "studio.css",
    "marauder.css",
    "letter-postbox.css",
    "atelier.css",
)

STANDALONE_JS_MODULES: tuple[str, ...] = (
    "i18n.js",
    "shared.js",
    "atelier/catalog.js",
    "atelier/waxEmboss.js",
    "envelopeRenderer.js",
    "scene.js",
    "marauder.js",
    "audio/sharePlayer.js",
    "shareApp.js",
)

VENDOR_FONT_FILES: tuple[str, ...] = (
    "cinzel-decorative.woff2",
    "im-fell-english-sc.woff2",
    "im-fell-english-italic.woff2",
)

_STYLESHEET_LINK_RE = r'<link\s+rel="stylesheet"\s+href="/static/styles/[^"]+\.css(?:\?[^"]*)?"\s*/?>'
_STYLESHEET_BLOCK_RE = rf"(?:{_STYLESHEET_LINK_RE})(?:\s*{_STYLESHEET_LINK_RE})*"

__all__ = [
    "STANDALONE_JS_MODULES",
    "STYLE_FILES",
    "VENDOR_FONT_FILES",
    "_build_three_classic_script",
    "_get_standalone_bgm_bytes",
    "_strip_es_module_syntax",
    "build_standalone_share_html",
    "inject_share_head_meta",
    "json_for_script_tag",
    "render_share_html",
]


def json_for_script_tag(payload: Any) -> str:
    """Serialize payload as JSON safe for embedding directly inside an HTML <script> tag."""
    raw = json.dumps(payload, ensure_ascii=False)
    return (
        raw.replace("</", "<\\/")
        .replace("<!--", "<\\!--")
        .replace("\u2028", "\\u2028")
        .replace("\u2029", "\\u2029")
    )


def inject_share_head_meta(template: str, meta: dict[str, Any]) -> str:
    """Populate <title> and OpenGraph metadata in share.html from card metadata."""
    recipient = str(meta.get("recipient_name") or "").strip() or "Friend"
    lang = meta.get("lang", "zh")
    title = f"致 {recipient} · 冬日咏叹" if lang == "zh" else f"For {recipient} · Air de Noël"
    escaped_title = html.escape(title, quote=True)
    desc = str(meta.get("message") or "").strip().replace("\n", " ")[:120]
    escaped_desc = html.escape(desc or "Air de Noël", quote=True)

    rendered = template.replace("<title>Air de Noël</title>", f"<title>{escaped_title}</title>", 1)
    rendered = rendered.replace(
        '<meta property="og:title" content="Air de Noël" />',
        f'<meta property="og:title" content="{escaped_title}" />',
        1,
    )
    rendered = rendered.replace(
        '<meta property="og:description" content="A musical Marauder\'s Map winter postcard sealed just for you." />',
        f'<meta property="og:description" content="{escaped_desc}" />',
        1,
    )
    return rendered


def _build_three_classic_script() -> str:
    """Wrap vendor three.module.min.js into a classic IIFE assigning `const THREE`."""
    src = (WEB_DIR / "vendor" / "three.module.min.js").read_text(encoding="utf-8")
    m = re.search(r"\bexport\s*\{([^}]+)\}\s*;?\s*$", src)
    if not m:
        raise RuntimeError("Could not locate export block in three.module.min.js")
    pairs: list[str] = []
    for item in m.group(1).split(","):
        it = item.strip()
        if not it:
            continue
        if " as " in it:
            local_name, exported_name = [p.strip() for p in it.split(" as ", 1)]
            pairs.append(f"{exported_name}:{local_name}")
        else:
            pairs.append(f"{it}:{it}")
    body = src[: m.start()]
    return f"const THREE = (function(){{\n{body}\nreturn {{{','.join(pairs)}}};\n}})();"


def _strip_es_module_syntax(src: str, module_name: str = "") -> str:
    """Strip ES module import/export syntax so modules can be concatenated inside a classic IIFE."""
    stripped = re.sub(
        r'^\s*import\s+[\s\S]*?from\s+["\'][^"\']+["\'];?\s*\n?',
        "",
        src,
        flags=re.MULTILINE,
    )
    stripped = re.sub(
        r'^\s*import\s+["\'][^"\']+["\'];?\s*\n?',
        "",
        stripped,
        flags=re.MULTILINE,
    )
    stripped = re.sub(
        r"^\s*export\s+(?=(?:const|let|var|function|class|async\s+function)\b)",
        "",
        stripped,
        flags=re.MULTILINE,
    )
    stripped = re.sub(
        r"^\s*export\s*\{[^}]*\}\s*;?(?!\s*from\b)\s*\n?",
        "",
        stripped,
        flags=re.MULTILINE,
    )

    if module_name == "shareApp.js":
        # scene.js already precedes the viewer in the offline IIFE.
        stripped = re.sub(r'import\("/static/scene\.js[^"\s]*"\)', 'Promise.resolve({ LuxuryChristmasScene })', stripped)

    residual = re.findall(r"^\s*(?:import|export)\b[^\n]*", stripped, flags=re.MULTILINE)
    if residual:
        logger.warning(
            "[Bundler] Residual top-level ES module syntax in %s: %s",
            module_name or "<module>",
            residual[0].strip()[:120],
        )
    return stripped


def _get_standalone_bgm_bytes(
    *,
    transcode_fn: Callable[..., bool] | None = None,
) -> tuple[bytes, str]:
    """Return lightweight 96kbps standalone BGM bytes, caching the transcoded copy in shares/."""
    orig_bgm = WEB_DIR / "assets" / BGM_FILE
    SHARES_DIR.mkdir(parents=True, exist_ok=True)
    lite_bgm = SHARES_DIR / "_bgm_standalone_96k.mp3"
    if not lite_bgm.exists() and orig_bgm.exists():
        if transcode_fn is None:
            transcode_fn = run_ffmpeg_mp3
        transcode_fn(orig_bgm, lite_bgm, bitrate="96k", timeout=30)
    if lite_bgm.exists():
        return lite_bgm.read_bytes(), "audio/mpeg"
    return orig_bgm.read_bytes(), "audio/mpeg"


def _load_combined_styles() -> str:
    """Read the share page styles in cascade order."""
    styles_dir = WEB_DIR / "styles"
    return "\n\n".join((styles_dir / name).read_text(encoding="utf-8") for name in STYLE_FILES)


def _inline_vendor_fonts(styles_css: str) -> str:
    """Replace /static/vendor/*.woff2 font URLs in CSS with inline base64 data URIs."""
    out = styles_css
    for font_name in VENDOR_FONT_FILES:
        font_path = WEB_DIR / "vendor" / font_name
        if font_path.is_file():
            font_b64 = base64.b64encode(font_path.read_bytes()).decode("ascii")
            out = re.sub(
                rf'url\((["\']?)/static/vendor/{re.escape(font_name)}(?:\?[^"\')\s]*)?\1\)',
                lambda _, b=font_b64: f'url("data:font/woff2;base64,{b}")',
                out,
            )
        else:
            logger.warning("[Bundler] Vendor font missing, skipping inline: %s", font_path)
    return out


def _replace_stylesheet_links_with_inline(html_doc: str, styles_css: str) -> str:
    """Replace all external /static/styles/*.css <link> tags with one <style>."""
    out, replaced = re.subn(
        _STYLESHEET_BLOCK_RE,
        lambda _: f"<style>\n{styles_css}\n</style>",
        html_doc,
        count=1,
    )
    if replaced == 0:
        logger.warning("[Bundler] No stylesheet <link> tag matched in share.html; injecting <style> before </head>")
        out = out.replace("</head>", f"<style>\n{styles_css}\n</style>\n</head>", 1)
    else:
        # Remove any non-contiguous remaining external stylesheet <link> tags
        out = re.sub(rf"[ \t]*{_STYLESHEET_LINK_RE}[ \t]*\n?", "", out)
    return out


def render_share_html(share_id: str, meta: dict[str, Any] | None) -> str:
    """Render the online H5 /s/{share_id} page with bootstrapped window.__SHARE_DATA__."""
    template = (WEB_DIR / "share.html").read_text(encoding="utf-8")
    if meta is None:
        bootstrap = f"<script>window.__SHARE_DATA__ = {json_for_script_tag({'not_found': True, 'id': share_id})};</script>"
        return template.replace("<!--__SHARE_BOOTSTRAP__-->", bootstrap, 1)

    payload = {**meta, "audio_url": f"/api/shares/{meta['id']}/audio"}
    rendered = inject_share_head_meta(template, meta)
    bootstrap = f"<script>window.__SHARE_DATA__ = {json_for_script_tag(payload)};</script>"
    return rendered.replace("<!--__SHARE_BOOTSTRAP__-->", bootstrap, 1)


def build_standalone_share_html(
    share_id: str,
    meta: dict[str, Any],
    *,
    transcode_fn: Callable[..., bool] | None = None,
) -> str:
    """Build a 100% self-contained offline H5 HTML file (works directly via file:// double-click)."""
    template = (WEB_DIR / "share.html").read_text(encoding="utf-8")

    # 1. Load modular CSS and inline vendor fonts
    styles_css = _inline_vendor_fonts(_load_combined_styles())

    # 2. Inline Marauder's Map parchment & ink artwork
    blank_b64 = base64.b64encode((WEB_DIR / "assets" / "marauders_blank_parchment.webp").read_bytes()).decode("ascii")
    ink_b64 = base64.b64encode((WEB_DIR / "assets" / "marauders_ink_artwork.webp").read_bytes()).decode("ascii")

    # 3. Inline chosen scene backdrop
    backdrop_idx = int(meta.get("backdrop_idx", 0)) % len(SHARE_BACKDROP_FILES)
    backdrop_path = WEB_DIR / "assets" / SHARE_BACKDROP_FILES[backdrop_idx]
    backdrop_data_uri = f"data:image/jpeg;base64,{base64.b64encode(backdrop_path.read_bytes()).decode('ascii')}"

    # 4. Inline audio (custom generated track or lightweight standalone BGM)
    audio = generated_audio(SHARES_DIR / share_id, meta)
    if audio is None:
        audio_bytes, audio_mime = _get_standalone_bgm_bytes(transcode_fn=transcode_fn)
    else:
        audio_path, audio_mime = audio
        audio_bytes = audio_path.read_bytes()
    audio_data_uri = f"data:{audio_mime};base64,{base64.b64encode(audio_bytes).decode('ascii')}"

    # 5. Build classic single-script bundle (Three.js + ES modules stripped into a single IIFE)
    js_parts = [_build_three_classic_script()]
    for module_name in STANDALONE_JS_MODULES:
        module_path = WEB_DIR / module_name
        js_parts.append(_strip_es_module_syntax(module_path.read_text(encoding="utf-8"), module_name=module_name))
    bundle_js = "\n;\n".join(js_parts).replace("</script", "<\\/script")

    payload = {
        **meta,
        "standalone": True,
        "backdrop_data_uri": backdrop_data_uri,
        "audio_data_uri": audio_data_uri,
    }

    out = inject_share_head_meta(template, meta)
    out = _replace_stylesheet_links_with_inline(out, styles_css)
    out = out.replace(
        "<!--__SHARE_BOOTSTRAP__-->",
        f"<script>window.__SHARE_DATA__ = {json_for_script_tag(payload)};</script>",
        1,
    )
    out = re.sub(
        r'/static/assets/marauders_blank_parchment\.webp(?:\?[^"\'\s)]*)?',
        lambda _: f"data:image/webp;base64,{blank_b64}",
        out,
    )
    out = re.sub(
        r'/static/assets/marauders_ink_artwork\.webp(?:\?[^"\'\s)]*)?',
        lambda _: f"data:image/webp;base64,{ink_b64}",
        out,
    )
    out = re.sub(
        r'<script\s+type="module"\s+src="/static/shareApp\.js(?:\?[^"]*)?"\s*></script>',
        lambda _: f"<script>\n(function(){{\n\"use strict\";\n{bundle_js}\n}})();\n</script>",
        out,
        count=1,
    )

    # 6. Inline all WebP prop assets (including inside the injected JS bundle and with ?v= query strings)
    inlined_props = 0
    for prop_name in PROP_WEBP_FILES:
        prop_path = WEB_DIR / "assets" / prop_name
        if prop_path.is_file():
            prop_b64 = base64.b64encode(prop_path.read_bytes()).decode("ascii")
            out = re.sub(
                rf"/static/assets/{re.escape(prop_name)}(?:\?[^\"'\s)]*)?",
                lambda _, b=prop_b64: f"data:image/webp;base64,{b}",
                out,
            )
            inlined_props += 1
        else:
            logger.warning("[Bundler] Prop WebP asset missing, skipping inline: %s", prop_path)

    logger.info(
        "[Bundler] Built standalone offline H5 id=%s modules=%d props=%d/%d size=%.2f MB",
        share_id,
        len(STANDALONE_JS_MODULES),
        inlined_props,
        len(PROP_WEBP_FILES),
        len(out.encode("utf-8")) / (1024 * 1024),
    )
    return out
