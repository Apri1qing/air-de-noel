/**
 * Shared constants and lightweight UI/audio helpers used by both the studio (app.js)
 * and the read-only shared H5 viewer (shareApp.js / standalone offline HTML).
 */

export const BACKDROPS = [
  "hogwarts_hall",
  "hp_astronomy_tower",
  "hp_gryffindor_common",
  "hp_duke_library",
  "eu_prague_baroque_gallery",
  "eu_vienna_opera",
  "eu_alpine_conservatory",
  "eu_nordic_manor",
].map((key) => ({ key, url: `/static/assets/${key}_bg.webp` }));

export const TREE_STYLES = ["ribbon", "stardust"];

export function normalizeTreeStyle(raw) {
  const s = String(raw || "").trim().toLowerCase();
  if (s === "stardust" || s === "b" || s === "3") return "stardust";
  return "ribbon";
}

export const STAMP_ORDER = [
  "sleigh_bells",
  "piano",
  "celesta",
  "strings",
  "flute",
  "harp",
  "double_bass",
  "saxophone",
];

// Already-issued cards store particle channels under the original ornament IDs.
const LEGACY_STAMP_ORDER = ["sleigh_bells", "gingerbread_jazz", "celesta", "angel_choir", "cyber_orb", "pixel_star", "metal_skull", "lofi_candy"];

export function stampLevelsToWeightsArray(stampLevels) {
  return STAMP_ORDER.map((id, index) => {
    const lv = Number(stampLevels?.[id] ?? stampLevels?.[LEGACY_STAMP_ORDER[index]] ?? 0);
    return lv >= 2 ? 1.25 : lv === 1 ? 0.62 : 0.0;
  });
}

export function createWhisperToast(toastEl) {
  let timer = null;
  return (msg, duration = 3000) => {
    if (!toastEl) return;
    toastEl.textContent = msg;
    toastEl.classList.add("show");
    clearTimeout(timer);
    timer = setTimeout(() => toastEl.classList.remove("show"), duration);
  };
}

export async function downloadOfflineCard(response, recipientName) {
  if (!response.ok || !response.headers.get("Content-Type")?.startsWith("text/html")) {
    throw new Error(`Offline HTML unavailable (HTTP ${response.status})`);
  }
  const blob = await response.blob();
  if (!blob.size) throw new Error("Empty offline HTML");
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = `air_de_noel_${recipientName}.html`;
  document.body.appendChild(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 60000);
}

export function syncLangPillUi(btn, lang) {
  if (!btn) return;
  btn.querySelectorAll(".lang-opt").forEach((el) => {
    el.classList.toggle("is-current", el.dataset.langOpt === lang);
  });
}

export function computeAnalyserEnergy(analyser, freqData) {
  if (!analyser || !freqData) {
    return { bass: 0, mid: 0, treble: 0, rms: 0 };
  }
  analyser.getByteFrequencyData(freqData);
  const avg = (start, end) => {
    let sum = 0;
    for (let i = start; i < end; i++) sum += freqData[i];
    return sum / ((end - start) * 255);
  };
  const bass = avg(0, 10);
  const mid = avg(10, 40);
  const treble = avg(40, 96);
  const rms = bass * 0.5 + mid * 0.35 + treble * 0.15;
  return { bass, mid, treble, rms };
}

/**
 * Compute 3-tier typography density ("short" | "medium" | "long") from message text,
 * accounting for CJK double-width glyphs and explicit line breaks.
 */
export function computeLetterDensity(rawText) {
  const text = String(rawText || "").trim();
  if (!text) return "short";
  let units = 0;
  for (const ch of text) {
    if (ch === "\n") {
      units += 12;
    } else if (/[\u2E80-\u9FFF\uF900-\uFAFF\uFF00-\uFFEF]/.test(ch)) {
      units += 1.0;
    } else {
      units += 0.52;
    }
  }
  if (units <= 46) return "short";
  if (units <= 105) return "medium";
  return "long";
}

/**
 * Wire adaptive typography, CSS mask feathering, hairline ink scroll thumb,
 * and subtle bottom scroll cue onto a letter body container (viewer div or composer textarea).
 */
export function attachLetterScrollController({
  bodyEl,
  wrapEl,
  thumbEl = null,
  cueEl = null,
  getText = null,
}) {
  if (!bodyEl || !wrapEl) {
    return { refresh: () => {}, isScrollable: () => false, resetScroll: () => {} };
  }

  let scrollable = false;

  const syncScrollVisuals = () => {
    const maxScroll = Math.max(0, bodyEl.scrollHeight - bodyEl.clientHeight);
    scrollable = maxScroll > 2;
    const scrollTop = bodyEl.scrollTop;
    const hasTop = scrollable && scrollTop > 4;
    const hasBottom = scrollable && scrollTop < maxScroll - 4;
    const showCue = scrollable && scrollTop < 14 && hasBottom;

    wrapEl.classList.toggle("is-scrollable", scrollable);
    wrapEl.classList.toggle("has-scroll-top", hasTop);
    wrapEl.classList.toggle("has-scroll-bottom", hasBottom);
    wrapEl.classList.toggle("show-scroll-cue", showCue);

    if (thumbEl && scrollable) {
      const ratio = Math.max(0.18, Math.min(1, bodyEl.clientHeight / Math.max(1, bodyEl.scrollHeight)));
      const trackTravel = 1 - ratio;
      const progress = maxScroll > 0 ? scrollTop / maxScroll : 0;
      thumbEl.style.height = `${(ratio * 100).toFixed(2)}%`;
      thumbEl.style.top = `${(progress * trackTravel * 100).toFixed(2)}%`;
    }
  };

  const refresh = () => {
    const text = typeof getText === "function"
      ? getText()
      : ("value" in bodyEl ? bodyEl.value : bodyEl.textContent);
    const density = computeLetterDensity(text);
    wrapEl.dataset.density = density;
    bodyEl.dataset.density = density;
    syncScrollVisuals();
    requestAnimationFrame(syncScrollVisuals);
  };

  bodyEl.addEventListener("scroll", syncScrollVisuals, { passive: true });
  if ("value" in bodyEl) {
    bodyEl.addEventListener("input", refresh);
  }
  if (cueEl) {
    cueEl.addEventListener("click", (e) => {
      e.stopPropagation();
      const step = Math.max(48, Math.round(bodyEl.clientHeight * 0.72));
      bodyEl.scrollBy({ top: step, behavior: "smooth" });
    });
  }
  if (typeof ResizeObserver === "function") {
    const ro = new ResizeObserver(syncScrollVisuals);
    ro.observe(bodyEl);
  }

  return {
    refresh,
    syncScrollVisuals,
    isScrollable: () => scrollable,
    resetScroll: () => {
      bodyEl.scrollTop = 0;
      syncScrollVisuals();
    },
  };
}
