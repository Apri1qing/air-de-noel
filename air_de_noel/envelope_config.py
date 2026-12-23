"""Envelope & wax-seal atelier configuration constants, asset derivation, and payload sanitization."""

from __future__ import annotations

from typing import Any

SHARE_BACKDROP_FILES: tuple[str, ...] = (
    "hogwarts_hall_bg.jpg",
    "hp_astronomy_tower_bg.jpg",
    "hp_gryffindor_common_bg.jpg",
    "hp_duke_library_bg.jpg",
    "eu_prague_baroque_gallery_bg.jpg",
    "eu_vienna_opera_bg.jpg",
    "eu_alpine_conservatory_bg.jpg",
    "eu_nordic_manor_bg.jpg",
)

ORNAMENT_CATALOG: tuple[dict[str, str], ...] = (
    {"id": "sleigh_bells", "name": "金色雪橇铃", "en": "Sleigh Bells", "emoji": "🔔", "color": "#dfd1b4", "vibe": "cozy"},
    {"id": "piano", "name": "壁炉钢琴", "en": "Fireside Piano", "emoji": "🎹", "color": "#d9b782", "vibe": "cozy"},
    {"id": "celesta", "name": "雪夜钢片琴", "en": "Celesta", "emoji": "❄️", "color": "#dde3e1", "vibe": "dreamy"},
    {"id": "strings", "name": "丝绒弦乐", "en": "Velvet Strings", "emoji": "🎻", "color": "#fff3d6", "vibe": "dreamy"},
    {"id": "flute", "name": "林间长笛", "en": "Woodland Flute", "emoji": "🪈", "color": "#b9c2be", "vibe": "dreamy"},
    {"id": "harp", "name": "月光竖琴", "en": "Moonlit Harp", "emoji": "🪉", "color": "#d6dbd7", "vibe": "dreamy"},
    {"id": "double_bass", "name": "暖木低音提琴", "en": "Double Bass", "emoji": "🎻", "color": "#c5ccd2", "vibe": "cozy"},
    {"id": "saxophone", "name": "微醺萨克斯", "en": "Mellow Saxophone", "emoji": "🎷", "color": "#cfb584", "vibe": "cozy"},
)

SHARE_VALID_STAMPS: frozenset[str] = frozenset(item["id"] for item in ORNAMENT_CATALOG)

# Active atelier material IDs (single source of truth for both validation and offline WebP bundling)
ENVELOPE_COLORS: tuple[str, ...] = (
    "burgundy",
    "ivory",
    "pine",
    "oatmeal",
    "navy",
    "dusty_rose",
    "obsidian",
)

BOTANICAL_OPTIONS: tuple[str, ...] = (
    "babys_breath_wheat",
    "babys_breath",
    "forget_me_not",
    "hydrangea_combo",
    "eucalyptus",
    "fern",
    "lavender",
    "holly",
)

RIBBON_STYLES: tuple[str, ...] = (
    "gold_twine",
    "thin_x_silk",
    "thin_velvet_burgundy",
    "thin_velvet_forest",
    "wide_silk_cream",
    "wide_silk_burgundy",
    "wide_satin_champagne",
)

RIBBON_COLORS: tuple[str, ...] = (
    "gold",
    "burgundy",
    "forest",
    "cream",
    "noir",
)

WAX_COLORS: tuple[str, ...] = (
    "antique_gold",
    "royal_crimson",
    "british_pine",
    "pearl_ivory",
    "antique_bronze",
    "midnight_navy",
)

WAX_MOTIFS: tuple[str, ...] = (
    "with_love_holly",
    "lily_valley",
    "rope_rose",
    "lunar_stars",
    "french_wildflowers",
    "baroque_wheat",
    "laurel_crest",
    "ribbon_bow",
)

# Backward-compatible legacy IDs persisted in older share cards (mapped on the frontend)
LEGACY_RIBBON_STYLES: frozenset[str] = frozenset(
    {
        "thin_velvet_cream",
        "thin_velvet_cross",
        "thin_x_cord",
        "wide_silk_cross",
        "wide_satin_fold",
    }
)

LEGACY_WAX_MOTIFS: frozenset[str] = frozenset(
    {
        "wreath",
        "snowflake",
        "bow",
        "star_moon",
        "holly_twig",
        "rose",
        "heart",
    }
)

VALID_ENVELOPE_COLORS: frozenset[str] = frozenset(ENVELOPE_COLORS)
VALID_BOTANICALS: frozenset[str] = frozenset((*BOTANICAL_OPTIONS, "none"))
VALID_RIBBON_STYLES: frozenset[str] = frozenset((*RIBBON_STYLES, *LEGACY_RIBBON_STYLES, "none"))
VALID_RIBBON_COLORS: frozenset[str] = frozenset(RIBBON_COLORS)
VALID_WAX_COLORS: frozenset[str] = frozenset(WAX_COLORS)
VALID_WAX_MOTIFS: frozenset[str] = frozenset((*WAX_MOTIFS, "blank", "custom", *LEGACY_WAX_MOTIFS))

FIXED_PROP_WEBP_FILES: tuple[str, ...] = (
    "christmas_postbox.webp",
    "christmas_letter.webp",
    "french_silver_tray.webp",
)

# Auto-derived WebP prop manifest for standalone offline HTML inlining
PROP_WEBP_FILES: tuple[str, ...] = (
    *FIXED_PROP_WEBP_FILES,
    *(f"env_cotton_{color}.webp" for color in ENVELOPE_COLORS),
    *(f"ribbon_{style}.webp" for style in RIBBON_STYLES),
    *(f"wax_{color}.webp" for color in WAX_COLORS),
    *(f"botanical_{item}.webp" for item in BOTANICAL_OPTIONS),
    *(f"motif_{motif}.webp" for motif in WAX_MOTIFS),
)

__all__ = [
    "BOTANICAL_OPTIONS",
    "ENVELOPE_COLORS",
    "FIXED_PROP_WEBP_FILES",
    "LEGACY_RIBBON_STYLES",
    "LEGACY_WAX_MOTIFS",
    "ORNAMENT_CATALOG",
    "PROP_WEBP_FILES",
    "RIBBON_COLORS",
    "RIBBON_STYLES",
    "SHARE_BACKDROP_FILES",
    "SHARE_VALID_STAMPS",
    "VALID_BOTANICALS",
    "VALID_ENVELOPE_COLORS",
    "VALID_RIBBON_COLORS",
    "VALID_RIBBON_STYLES",
    "VALID_WAX_COLORS",
    "VALID_WAX_MOTIFS",
    "WAX_COLORS",
    "WAX_MOTIFS",
    "sanitize_envelope_config",
]


def sanitize_envelope_config(raw: Any) -> dict[str, Any]:
    """Validate and normalize an incoming atelier envelope_config dictionary."""
    src = raw if isinstance(raw, dict) else {}

    def choice(field: str, valid: frozenset[str], default: str) -> str:
        value = str(src.get(field) or default)
        return value if value in valid else default

    try:
        wax_shape = abs(int(src.get("wax_shape", 0))) % 3
    except (TypeError, ValueError):
        wax_shape = 0

    wax_gold_brush = bool(src.get("wax_gold_brush", False))

    drawing: list[dict[str, Any]] = []
    raw_drawing = src.get("wax_drawing")
    if isinstance(raw_drawing, list):
        for st in raw_drawing[:60]:
            if not isinstance(st, dict) or not isinstance(st.get("pts"), list):
                continue
            pts: list[list[float]] = []
            for pt in st["pts"][:260]:
                if isinstance(pt, (list, tuple)) and len(pt) >= 2:
                    try:
                        x = max(-1.0, min(1.0, round(float(pt[0]), 3)))
                        y = max(-1.0, min(1.0, round(float(pt[1]), 3)))
                        pts.append([x, y])
                    except (TypeError, ValueError):
                        continue
            if pts:
                try:
                    w = max(0.02, min(0.16, round(float(st.get("w", 0.055)), 4)))
                except (TypeError, ValueError):
                    w = 0.055
                drawing.append({"w": w, "pts": pts})

    return {
        "envelope_color": choice("envelope_color", VALID_ENVELOPE_COLORS, "burgundy"),
        "botanical": choice("botanical", VALID_BOTANICALS, "babys_breath_wheat"),
        "ribbon_style": choice("ribbon_style", VALID_RIBBON_STYLES, "gold_twine"),
        "ribbon_color": choice("ribbon_color", VALID_RIBBON_COLORS, "gold"),
        "wax_color": choice("wax_color", VALID_WAX_COLORS, "antique_gold"),
        "wax_shape": wax_shape,
        "wax_motif": choice("wax_motif", VALID_WAX_MOTIFS, "with_love_holly"),
        "wax_gold_brush": wax_gold_brush,
        "wax_drawing": drawing,
    }
