/**
 * Atelier Material Catalog & Configuration Normalization
 * Single source of truth for cotton envelopes, pressed botanicals, ribbons,
 * molten wax seals, engraved relief motifs, legacy ID migration, and asset versioning.
 * NOTE: Keep all asset `src` values as literal "/static/assets/<name>.webp" strings
 * so the standalone offline bundler can inline them directly as base64 data URIs.
 */

export const ASSET_VERSION = 4;

export function bustAssetUrl(url) {
  return url && !url.startsWith("data:") ? `${url}?v=${ASSET_VERSION}` : url;
}

export const ENVELOPE_COLORS = [
  { id: "burgundy", labelZh: "勃艮第酒红", labelEn: "Burgundy", hex: "#681622", src: "/static/assets/env_cotton_burgundy.webp" },
  { id: "ivory", labelZh: "奶油棉白", labelEn: "Cotton Ivory", hex: "#f1ebe0", src: "/static/assets/env_cotton_ivory.webp" },
  { id: "pine", labelZh: "英伦松绿", labelEn: "British Pine", hex: "#1e3a2c", src: "/static/assets/env_cotton_pine.webp" },
  { id: "oatmeal", labelZh: "暖燕麦棕", labelEn: "Warm Oatmeal", hex: "#cab89d", src: "/static/assets/env_cotton_oatmeal.webp" },
  { id: "navy", labelZh: "午夜藏青", labelEn: "Midnight Navy", hex: "#19263c", src: "/static/assets/env_cotton_navy.webp" },
  { id: "dusty_rose", labelZh: "烟灰玫瑰", labelEn: "Dusty Rose", hex: "#b68e91", src: "/static/assets/env_cotton_dusty_rose.webp" },
  { id: "obsidian", labelZh: "曜石炭黑", labelEn: "Obsidian", hex: "#232022", src: "/static/assets/env_cotton_obsidian.webp" },
];

export const BOTANICAL_OPTIONS = [
  { id: "babys_breath_wheat", labelZh: "满天星·麦穗", labelEn: "Gypsophila & Wheat", src: "/static/assets/botanical_babys_breath_wheat.webp" },
  { id: "babys_breath", labelZh: "纯白满天星", labelEn: "Baby's Breath", src: "/static/assets/botanical_babys_breath.webp" },
  { id: "forget_me_not", labelZh: "蓝色勿忘我", labelEn: "Forget-Me-Not", src: "/static/assets/botanical_forget_me_not.webp" },
  { id: "hydrangea_combo", labelZh: "绣球·满天星", labelEn: "Hydrangea Mix", src: "/static/assets/botanical_hydrangea_combo.webp" },
  { id: "eucalyptus", labelZh: "银叶尤加利", labelEn: "Eucalyptus", src: "/static/assets/botanical_eucalyptus.webp" },
  { id: "fern", labelZh: "压花绿蕨叶", labelEn: "Pressed Fern", src: "/static/assets/botanical_fern.webp" },
  { id: "lavender", labelZh: "干薰衣草", labelEn: "Lavender", src: "/static/assets/botanical_lavender.webp" },
  { id: "holly", labelZh: "英伦冬青枝", labelEn: "English Holly", src: "/static/assets/botanical_holly.webp" },
  { id: "none", labelZh: "无植物", labelEn: "None", src: "" },
];

export const RIBBON_OPTIONS = [
  { id: "gold_twine", group: "thin", labelZh: "多股复古金线", labelEn: "Antique Gold Twine", swatch: "#d4ae64", src: "/static/assets/ribbon_gold_twine.webp" },
  { id: "thin_x_silk", group: "thin", labelZh: "极细黑丝交叉", labelEn: "Noir Silk X-Cord", swatch: "#262123", src: "/static/assets/ribbon_thin_x_silk.webp" },
  { id: "thin_velvet_burgundy", group: "thin", labelZh: "酒红细丝绒结", labelEn: "Burgundy Velvet Bow", swatch: "#6d1722", src: "/static/assets/ribbon_thin_velvet_burgundy.webp" },
  { id: "thin_velvet_forest", group: "thin", labelZh: "松绿细丝绒结", labelEn: "Pine Velvet Bow", swatch: "#1f4532", src: "/static/assets/ribbon_thin_velvet_forest.webp" },
  { id: "wide_silk_cream", group: "wide", labelZh: "奶油轻透真丝", labelEn: "Ivory Silk Organza", swatch: "#efe7d9", src: "/static/assets/ribbon_wide_silk_cream.webp" },
  { id: "wide_silk_burgundy", group: "wide", labelZh: "酒红轻透真丝", labelEn: "Burgundy Silk Organza", swatch: "#731b27", src: "/static/assets/ribbon_wide_silk_burgundy.webp" },
  { id: "wide_satin_champagne", group: "wide", labelZh: "香槟缎带斜折", labelEn: "Champagne Satin Fold", swatch: "#bfa58c", src: "/static/assets/ribbon_wide_satin_champagne.webp" },
  { id: "none", group: "none", labelZh: "无丝带", labelEn: "None", swatch: "transparent", src: "" },
];

// Backward-compatible legacy mapping for earlier saved cards
export const LEGACY_RIBBON_MAP = {
  thin_velvet_cream: { gold: "wide_silk_cream", cream: "wide_silk_cream" },
  thin_velvet_cross: {
    burgundy: "thin_velvet_burgundy",
    forest: "thin_velvet_forest",
    cream: "wide_silk_cream",
    gold: "gold_twine",
    noir: "thin_x_silk",
  },
  thin_x_cord: {
    gold: "gold_twine",
    burgundy: "thin_velvet_burgundy",
    forest: "thin_velvet_forest",
    cream: "thin_x_silk",
    noir: "thin_x_silk",
  },
  wide_silk_cross: {
    burgundy: "wide_silk_burgundy",
    cream: "wide_silk_cream",
    gold: "wide_silk_cream",
    forest: "wide_silk_cream",
    noir: "wide_silk_burgundy",
  },
  wide_satin_fold: {
    gold: "wide_satin_champagne",
    cream: "wide_silk_cream",
    burgundy: "wide_silk_burgundy",
    forest: "wide_satin_champagne",
    noir: "wide_satin_champagne",
  },
};

export const WAX_COLORS = [
  {
    id: "antique_gold",
    labelZh: "古铜流金",
    labelEn: "Antique Gold",
    hex: "#c49849",
    src: "/static/assets/wax_antique_gold.webp",
    shadowRgb: [78, 46, 8],
    hiRgb: [255, 244, 198],
    shadowStrength: 0.72,
    hiStrength: 0.78,
  },
  {
    id: "royal_crimson",
    labelZh: "皇室绯红",
    labelEn: "Royal Crimson",
    hex: "#7e1620",
    src: "/static/assets/wax_royal_crimson.webp",
    shadowRgb: [38, 3, 8],
    hiRgb: [255, 196, 194],
    shadowStrength: 0.78,
    hiStrength: 0.56,
  },
  {
    id: "british_pine",
    labelZh: "英伦松绿",
    labelEn: "British Pine",
    hex: "#1f4734",
    src: "/static/assets/wax_british_pine.webp",
    shadowRgb: [5, 20, 12],
    hiRgb: [194, 236, 212],
    shadowStrength: 0.78,
    hiStrength: 0.54,
  },
  {
    id: "pearl_ivory",
    labelZh: "珍珠象牙",
    labelEn: "Pearl Ivory",
    hex: "#ebe2d1",
    src: "/static/assets/wax_pearl_ivory.webp",
    shadowRgb: [132, 114, 92],
    hiRgb: [255, 254, 250],
    shadowStrength: 0.62,
    hiStrength: 0.72,
  },
  {
    id: "antique_bronze",
    labelZh: "古董青铜",
    labelEn: "Antique Bronze",
    hex: "#7c5539",
    src: "/static/assets/wax_antique_bronze.webp",
    shadowRgb: [36, 18, 8],
    hiRgb: [252, 220, 178],
    shadowStrength: 0.76,
    hiStrength: 0.72,
  },
  {
    id: "midnight_navy",
    labelZh: "午夜藏蓝",
    labelEn: "Midnight Navy",
    hex: "#1c2c46",
    src: "/static/assets/wax_midnight_navy.webp",
    shadowRgb: [5, 10, 24],
    hiRgb: [192, 212, 248],
    shadowStrength: 0.78,
    hiStrength: 0.56,
  },
];

export const WAX_MOTIFS = [
  { id: "with_love_holly", labelZh: "冬青 with love", labelEn: "Holly “with love”", src: "/static/assets/motif_with_love_holly.webp" },
  { id: "lily_valley", labelZh: "英伦铃兰", labelEn: "Lily of the Valley", src: "/static/assets/motif_lily_valley.webp" },
  { id: "rope_rose", labelZh: "绳边玫瑰", labelEn: "Braided Rose", src: "/static/assets/motif_rope_rose.webp" },
  { id: "lunar_stars", labelZh: "月相星图", labelEn: "Lunar & Stars", src: "/static/assets/motif_lunar_stars.webp" },
  { id: "french_wildflowers", labelZh: "法式野花", labelEn: "Wildflowers", src: "/static/assets/motif_french_wildflowers.webp" },
  { id: "baroque_wheat", labelZh: "古典麦浪", labelEn: "Wheat Plumes", src: "/static/assets/motif_baroque_wheat.webp" },
  { id: "laurel_crest", labelZh: "月桂花环", labelEn: "Laurel Crest", src: "/static/assets/motif_laurel_crest.webp" },
  { id: "ribbon_bow", labelZh: "典雅蝴蝶结", labelEn: "Ribbon Bow", src: "/static/assets/motif_ribbon_bow.webp" },
  { id: "blank", labelZh: "光面无纹", labelEn: "Blank", src: "" },
  { id: "custom", labelZh: "鼠标手绘", labelEn: "Hand-Drawn", src: "" },
];

export const LEGACY_WAX_MOTIF_MAP = {
  wreath: "laurel_crest",
  rose: "rope_rose",
  bow: "ribbon_bow",
  star_moon: "lunar_stars",
  holly_twig: "with_love_holly",
  snowflake: "with_love_holly",
  heart: "with_love_holly",
};

export const DEFAULT_ENVELOPE_CONFIG = {
  envelope_color: "burgundy",
  botanical: "babys_breath_wheat",
  ribbon_style: "gold_twine",
  ribbon_color: "gold",
  wax_color: "antique_gold",
  wax_shape: 0,
  wax_motif: "with_love_holly",
  wax_gold_brush: false,
  wax_drawing: [],
};

const VALID_ENV_COLORS = new Set(ENVELOPE_COLORS.map((x) => x.id));
const VALID_BOTANICALS = new Set(BOTANICAL_OPTIONS.map((x) => x.id));
const VALID_RIBBONS = new Set(RIBBON_OPTIONS.map((x) => x.id));
const VALID_WAX_COLORS = new Set(WAX_COLORS.map((x) => x.id));
const VALID_WAX_MOTIFS = new Set(WAX_MOTIFS.map((x) => x.id));

export function normalizeEnvelopeConfig(raw) {
  const src = raw && typeof raw === "object" ? raw : {};
  const drawing = Array.isArray(src.wax_drawing)
    ? src.wax_drawing
        .slice(0, 60)
        .map((st) => {
          if (!st || !Array.isArray(st.pts)) return null;
          const pts = st.pts
            .slice(0, 260)
            .filter((p) => Array.isArray(p) && p.length >= 2 && Number.isFinite(p[0]) && Number.isFinite(p[1]))
            .map((p) => [
              Math.max(-1, Math.min(1, Math.round(p[0] * 1000) / 1000)),
              Math.max(-1, Math.min(1, Math.round(p[1] * 1000) / 1000)),
            ]);
          if (pts.length < 1) return null;
          return {
            w: Math.max(0.02, Math.min(0.16, Number(st.w) || 0.055)),
            pts,
          };
        })
        .filter(Boolean)
    : [];

  let ribbonId = String(src.ribbon_style || DEFAULT_ENVELOPE_CONFIG.ribbon_style);
  if (!VALID_RIBBONS.has(ribbonId)) {
    const legacy = LEGACY_RIBBON_MAP[ribbonId];
    ribbonId = (legacy && legacy[src.ribbon_color]) || (legacy && Object.values(legacy)[0]) || DEFAULT_ENVELOPE_CONFIG.ribbon_style;
  }

  let motifId = String(src.wax_motif || DEFAULT_ENVELOPE_CONFIG.wax_motif);
  if (!VALID_WAX_MOTIFS.has(motifId)) {
    motifId = LEGACY_WAX_MOTIF_MAP[motifId] || DEFAULT_ENVELOPE_CONFIG.wax_motif;
  }

  return {
    envelope_color: VALID_ENV_COLORS.has(src.envelope_color) ? src.envelope_color : DEFAULT_ENVELOPE_CONFIG.envelope_color,
    botanical: VALID_BOTANICALS.has(src.botanical) ? src.botanical : DEFAULT_ENVELOPE_CONFIG.botanical,
    ribbon_style: ribbonId,
    ribbon_color: String(src.ribbon_color || "gold"),
    wax_color: VALID_WAX_COLORS.has(src.wax_color) ? src.wax_color : DEFAULT_ENVELOPE_CONFIG.wax_color,
    wax_shape: Number.isFinite(Number(src.wax_shape)) ? Math.abs(Math.floor(Number(src.wax_shape))) % 3 : 0,
    wax_motif: motifId,
    wax_gold_brush: Boolean(src.wax_gold_brush),
    wax_drawing: drawing,
  };
}
