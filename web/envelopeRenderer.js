import {
  BOTANICAL_OPTIONS,
  ENVELOPE_COLORS,
  RIBBON_OPTIONS,
  WAX_COLORS,
  bustAssetUrl,
  normalizeEnvelopeConfig,
} from "/static/atelier/catalog.js?v=air1";
import { renderWaxEmbossOverlayCanvas } from "/static/atelier/waxEmboss.js?v=air1";

/**
 * Artisan Envelope & Real-Photo 3D Wax Seal Thin Renderer
 * Composites studio-photographed transparent WebP layers (cotton paper, ribbon,
 * pressed botanical, organic molten wax) and invokes the 3D relief emboss canvas.
 */

export const WAX_ROTATIONS = [0, -14, 16];

/**
 * Render the complete live custom envelope inside a `.custom-envelope-el` container
 * using studio-photographed transparent assets.
 */
export function renderCustomEnvelopeInto(el, rawConfig) {
  if (!el) return;
  const cfg = normalizeEnvelopeConfig(rawConfig);
  const envColor = ENVELOPE_COLORS.find((c) => c.id === cfg.envelope_color) || ENVELOPE_COLORS[0];
  const bot = BOTANICAL_OPTIONS.find((b) => b.id === cfg.botanical) || BOTANICAL_OPTIONS[0];
  const rib = RIBBON_OPTIONS.find((r) => r.id === cfg.ribbon_style) || RIBBON_OPTIONS[0];
  const wax = WAX_COLORS.find((w) => w.id === cfg.wax_color) || WAX_COLORS[0];

  const envImg = el.querySelector("[data-env-paper-img]");
  if (envImg && envColor.src) {
    envImg.src = bustAssetUrl(envColor.src);
  }

  const ribImg = el.querySelector("[data-env-ribbon-img]");
  if (ribImg) {
    if (rib && rib.src) {
      ribImg.src = bustAssetUrl(rib.src);
      ribImg.style.display = "block";
    } else {
      ribImg.removeAttribute("src");
      ribImg.style.display = "none";
    }
  }

  const botImg = el.querySelector("[data-env-botanical]");
  if (botImg) {
    if (bot && bot.src) {
      botImg.src = bustAssetUrl(bot.src);
      botImg.style.display = "block";
    } else {
      botImg.removeAttribute("src");
      botImg.style.display = "none";
    }
  }

  const waxPhotoImg = el.querySelector("[data-env-wax-img]");
  if (waxPhotoImg && wax.src) {
    waxPhotoImg.src = bustAssetUrl(wax.src);
    const deg = WAX_ROTATIONS[cfg.wax_shape % WAX_ROTATIONS.length] || 0;
    waxPhotoImg.style.transform = deg ? `rotate(${deg}deg)` : "";
  }

  const waxEmbossCanvas = el.querySelector("[data-env-wax]");
  if (waxEmbossCanvas) {
    renderWaxEmbossOverlayCanvas(waxEmbossCanvas, cfg);
  }
}
