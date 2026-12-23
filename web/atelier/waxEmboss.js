import {
  WAX_COLORS,
  WAX_MOTIFS,
  bustAssetUrl,
  normalizeEnvelopeConfig,
} from "/static/atelier/catalog.js?v=air1";

/**
 * 3D Wax Seal Relief Embossing Engine
 * Renders directional highlight/shadow embossing and optional brushed metallic gold foil
 * from either studio-sculpted brass-die heightmaps or user freehand mouse strokes.
 */

const motifImageCache = new Map();

export function getOrLoadMotifReliefImage(src, onReady) {
  if (!src) return null;
  const cached = motifImageCache.get(src);
  if (cached) {
    if (cached.loaded) return cached.img;
    if (!cached.failed && onReady) cached.waiters.push(onReady);
    return null;
  }
  const img = new Image();
  const entry = { img, loaded: false, failed: false, waiters: onReady ? [onReady] : [] };
  motifImageCache.set(src, entry);
  img.onload = () => {
    entry.loaded = true;
    const list = entry.waiters.splice(0);
    for (const fn of list) fn(img);
  };
  img.onerror = () => {
    entry.failed = true;
    entry.waiters.length = 0;
    console.warn("[AirDeNoel:Wax] Failed to load engraved relief map:", src.slice(0, 80));
  };
  img.src = bustAssetUrl(src);
  if (img.complete && img.naturalWidth > 0) {
    entry.loaded = true;
    entry.waiters.length = 0;
    return img;
  }
  return null;
}

export function drawCustomStrokesOnCtx(ctx, size, strokes) {
  const cx = size * 0.5;
  const cy = size * 0.5;
  const radius = size * 0.27;

  ctx.save();
  ctx.beginPath();
  ctx.arc(cx, cy, radius * 0.96, 0, Math.PI * 2);
  ctx.clip();
  ctx.strokeStyle = "#ffffff";
  ctx.fillStyle = "#ffffff";
  ctx.lineCap = "round";
  ctx.lineJoin = "round";

  for (const st of strokes) {
    if (!st || !Array.isArray(st.pts) || st.pts.length === 0) continue;
    const lw = Math.max(2.2, (st.w || 0.055) * radius * 1.65);
    ctx.lineWidth = lw;
    if (st.pts.length === 1) {
      const [x, y] = st.pts[0];
      ctx.beginPath();
      ctx.arc(cx + x * radius, cy + y * radius, lw * 0.5, 0, Math.PI * 2);
      ctx.fill();
      continue;
    }
    ctx.beginPath();
    ctx.moveTo(cx + st.pts[0][0] * radius, cy + st.pts[0][1] * radius);
    for (let i = 1; i < st.pts.length - 1; i++) {
      const x0 = cx + st.pts[i][0] * radius;
      const y0 = cy + st.pts[i][1] * radius;
      const x1 = cx + st.pts[i + 1][0] * radius;
      const y1 = cy + st.pts[i + 1][1] * radius;
      ctx.quadraticCurveTo(x0, y0, (x0 + x1) * 0.5, (y0 + y1) * 0.5);
    }
    const last = st.pts[st.pts.length - 1];
    ctx.lineTo(cx + last[0] * radius, cy + last[1] * radius);
    ctx.stroke();
  }
  ctx.restore();
}

export function boxBlurFloat(src, w, h, radius) {
  const tmp = new Float32Array(w * h);
  const dst = new Float32Array(w * h);
  const diam = radius * 2 + 1;
  for (let y = 0; y < h; y++) {
    const row = y * w;
    let sum = 0;
    for (let x = -radius; x <= radius; x++) {
      sum += src[row + Math.max(0, Math.min(w - 1, x))];
    }
    for (let x = 0; x < w; x++) {
      tmp[row + x] = sum / diam;
      const outX = Math.max(0, Math.min(w - 1, x - radius));
      const inX = Math.max(0, Math.min(w - 1, x + radius + 1));
      sum += src[row + inX] - src[row + outX];
    }
  }
  for (let x = 0; x < w; x++) {
    let sum = 0;
    for (let y = -radius; y <= radius; y++) {
      sum += tmp[Math.max(0, Math.min(h - 1, y)) * w + x];
    }
    for (let y = 0; y < h; y++) {
      dst[y * w + x] = sum / diam;
      const outY = Math.max(0, Math.min(h - 1, y - radius));
      const inY = Math.max(0, Math.min(h - 1, y + radius + 1));
      sum += tmp[inY * w + x] - tmp[outY * w + x];
    }
  }
  return dst;
}

/**
 * Render ONLY the translucent 3D relief emboss lighting (plus optional metallic gold foil)
 * onto the transparent overlay canvas positioned over the photographed wax seal.
 * Uses sculpted brass-die heightmaps for presets and freehand strokes for custom drawings.
 */
export function renderWaxEmbossOverlayCanvas(canvas, rawConfig) {
  if (!canvas) return;
  const cfg = normalizeEnvelopeConfig(rawConfig);
  const wax = WAX_COLORS.find((w) => w.id === cfg.wax_color) || WAX_COLORS[0];

  const S = 280;
  if (canvas.width !== S || canvas.height !== S) {
    canvas.width = S;
    canvas.height = S;
  }
  const ctx = canvas.getContext("2d");
  if (!ctx) return;

  const seq = (canvas.__waxRenderSeq || 0) + 1;
  canvas.__waxRenderSeq = seq;

  if (cfg.wax_motif === "blank" || (cfg.wax_motif === "custom" && cfg.wax_drawing.length === 0)) {
    ctx.clearRect(0, 0, S, S);
    return;
  }

  const isCustom = cfg.wax_motif === "custom";
  let reliefImg = null;
  if (!isCustom) {
    const motifObj = WAX_MOTIFS.find((m) => m.id === cfg.wax_motif);
    if (!motifObj || !motifObj.src) {
      ctx.clearRect(0, 0, S, S);
      return;
    }
    reliefImg = getOrLoadMotifReliefImage(motifObj.src, () => {
      if (canvas.__waxRenderSeq === seq) {
        renderWaxEmbossOverlayCanvas(canvas, cfg);
      }
    });
    if (!reliefImg) {
      ctx.clearRect(0, 0, S, S);
      return;
    }
  }

  ctx.clearRect(0, 0, S, S);

  const maskCanvas = document.createElement("canvas");
  maskCanvas.width = S;
  maskCanvas.height = S;
  const mctx = maskCanvas.getContext("2d");
  if (isCustom) {
    drawCustomStrokesOnCtx(mctx, S, cfg.wax_drawing);
  } else {
    mctx.imageSmoothingEnabled = true;
    mctx.imageSmoothingQuality = "high";
    mctx.drawImage(reliefImg, 0, 0, S, S);
  }
  const maskBytes = mctx.getImageData(0, 0, S, S).data;
  const rawRelief = new Float32Array(S * S);
  for (let i = 0; i < S * S; i++) {
    rawRelief[i] = maskBytes[i * 4 + 3] / 255;
  }
  // Keep engraved brass-die heightmaps razor sharp; gently round freehand mouse strokes into molten wax
  const relief = isCustom ? boxBlurFloat(boxBlurFloat(rawRelief, S, S, 1), S, S, 1) : rawRelief;

  const imgData = ctx.createImageData(S, S);
  const out = imgData.data;
  const [sr, sg, sb] = wax.shadowRgb;
  const [hr, hg, hb] = wax.hiRgb;
  const useGoldBrush = Boolean(cfg.wax_gold_brush);
  const isGoldBase = cfg.wax_color === "antique_gold";
  const slopeGain = isCustom ? 2.8 : 2.55;
  const hiMul = isCustom ? 1.0 : 1.08;
  const shMul = isCustom ? 1.0 : 1.08;

  for (let y = 1; y < S - 1; y++) {
    for (let x = 1; x < S - 1; x++) {
      const idx = y * S + x;
      const h = relief[idx];
      const dhdx = relief[idx + 1] - relief[idx - 1];
      const dhdy = relief[idx + S] - relief[idx - S];
      // Top-left studio key light direction: (-0.65, -0.76) -> facing light when gradient points bottom-right (+dx, +dy)
      const slope = (dhdx * 0.65 + dhdy * 0.76) * slopeGain;
      const p = idx * 4;

      if (useGoldBrush && h > 0.20) {
        // Metallic brushed gold foil resting on the raised brass-die relief crest!
        // On Antique Gold wax, lift to luminous 24K champagne-gold burnished leaf for crisp separation.
        const gt = Math.min(1, (h - 0.20) / 0.34);
        const glint = Math.max(-0.35, Math.min(0.65, slope * 0.52));
        const r = isGoldBase ? 245 + 10 * glint : 218 + 37 * glint;
        const g = isGoldBase ? 222 + 28 * glint : 178 + 50 * glint;
        const b = isGoldBase ? 148 + 56 * glint : 94 + 52 * glint;
        out[p] = Math.max(0, Math.min(255, Math.round(r)));
        out[p + 1] = Math.max(0, Math.min(255, Math.round(g)));
        out[p + 2] = Math.max(0, Math.min(255, Math.round(b)));
        out[p + 3] = Math.max(0, Math.min(255, Math.round(gt * (isGoldBase ? 232 : 240))));
        continue;
      }

      if (Math.abs(slope) < 0.025 && h < 0.12) continue;

      if (slope > 0) {
        // Sunlit raised molten shoulder
        const a = Math.min(0.90, slope * wax.hiStrength * hiMul + h * 0.16);
        out[p] = hr;
        out[p + 1] = hg;
        out[p + 2] = hb;
        out[p + 3] = Math.round(a * 255);
      } else {
        // Deep recessed cast shadow on the opposite bevel
        const a = Math.min(0.90, (-slope) * wax.shadowStrength * shMul + (h > 0.12 ? 0.06 : 0));
        out[p] = sr;
        out[p + 1] = sg;
        out[p + 2] = sb;
        out[p + 3] = Math.round(a * 255);
      }
    }
  }
  ctx.putImageData(imgData, 0, 0);
}
