import { getLang, onLangChange, t } from "/static/i18n.js?v=air18";
import { attachLetterScrollController, downloadOfflineCard, normalizeTreeStyle } from "/static/shared.js?v=air17";
import {
  BOTANICAL_OPTIONS,
  DEFAULT_ENVELOPE_CONFIG,
  ENVELOPE_COLORS,
  RIBBON_OPTIONS,
  WAX_COLORS,
  WAX_MOTIFS,
  bustAssetUrl,
} from "/static/atelier/catalog.js?v=air1";
import { renderCustomEnvelopeInto } from "/static/envelopeRenderer.js?v=air1";
import { initGalleryRails } from "/static/atelier/galleryRail.js?v=air1";
import { initWaxDrawPad } from "/static/atelier/waxDrawPad.js?v=air1";

/**
 * Holiday Letter + French Silver Tray Envelope & 3D Wax Seal Atelier Controller
 * Step 1: Write letter on hand-illustrated Christmas stationery
 * Step 2: Craft custom cotton envelope, dried botanicals, thin/wide ribbons,
 *         British holiday irregular wax seal (preset OR live mouse hand-drawn 3D relief)
 * Step 3: Seal & share online H5 link or download standalone offline .html
 */

function blobToBase64(blob) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ""));
    reader.onerror = () => reject(new Error("Failed to encode audio blob"));
    reader.readAsDataURL(blob);
  });
}

export function initShareComposer({ getShareContext, onBeforeOpen, onToast, onChime }) {
  const shareCardBtn = document.getElementById("shareCardBtn");
  const overlay = document.getElementById("shareModalOverlay");
  const closeBtn = document.getElementById("shareModalClose");
  const formView = document.getElementById("shareFormView");
  const atelierView = document.getElementById("shareAtelierView");
  const resultView = document.getElementById("shareResultView");

  const recipientInput = document.getElementById("shareRecipientInput");
  const messageWrap = document.getElementById("shareMessageWrap");
  const messageInput = document.getElementById("shareMessageInput");
  const messageScrollThumb = document.getElementById("shareMessageScrollThumb");
  const presetBtn = document.getElementById("sharePresetBtn");
  const senderInput = document.getElementById("shareSenderInput");
  const metaSceneVal = document.getElementById("shareMetaSceneVal");
  const metaMusicVal = document.getElementById("shareMetaMusicVal");
  const takePickerEl = document.getElementById("shareTakePicker");
  const takeChipsEl = document.getElementById("shareTakeChips");
  const takeAuditionBtn = document.getElementById("shareTakeAuditionBtn");
  const takeAuditionSvg = document.getElementById("shareTakeAuditionSvg");
  const nextAtelierBtn = document.getElementById("shareNextAtelierBtn");
  const backToLetterBtn = document.getElementById("shareBackToLetterBtn");

  // Atelier DOM
  const atelierEnvelopePreview = document.getElementById("atelierEnvelopePreview");
  const resultEnvelopePreview = document.getElementById("resultEnvelopePreview");
  const atelierWaxTapBtn = document.getElementById("atelierWaxTapBtn");
  const paperSwatchesEl = document.getElementById("atelierPaperSwatches");
  const botanicalGridEl = document.getElementById("atelierBotanicalGrid");
  const ribbonStylesEl = document.getElementById("atelierRibbonStyles");
  const waxColorsEl = document.getElementById("atelierWaxColors");
  const waxMotifsEl = document.getElementById("atelierWaxMotifs");
  const waxShapeBtn = document.getElementById("atelierWaxShapeBtn");
  const goldBrushBtn = document.getElementById("atelierGoldBrushBtn");
  const drawGoldBtn = document.getElementById("atelierDrawGoldBtn");
  const waxDrawCanvas = document.getElementById("waxDrawCanvas");
  const waxBrushSizesEl = document.getElementById("waxBrushSizes");
  const waxDrawUndoBtn = document.getElementById("waxDrawUndoBtn");
  const waxDrawClearBtn = document.getElementById("waxDrawClearBtn");

  const createBtn = document.getElementById("shareCreateBtn");
  const createBtnText = document.getElementById("shareCreateBtnText");
  const directOfflineBtn = document.getElementById("shareDirectOfflineBtn");
  const urlInput = document.getElementById("shareUrlInput");
  const copyBtn = document.getElementById("shareCopyBtn");
  const openLink = document.getElementById("shareOpenLink");
  const downloadBtn = document.getElementById("shareDownloadBtn");
  const editAgainBtn = document.getElementById("shareEditAgainBtn");

  const miniEnvTo = document.getElementById("miniEnvTo");
  const miniEnvAddr = document.getElementById("miniEnvAddr");

  if (!shareCardBtn || !overlay) {
    return { open: () => {}, close: () => {}, isOpen: () => false, syncPreview: () => {} };
  }

  let modalOpen = false;
  let submitting = false;
  let presetIdx = 0;
  let lastCreatedShare = null;
  let activeTab = "paper";
  let lastTakePickerSig = "";

  const syncAuditionIcon = (ctx = null) => {
    if (!takeAuditionSvg) return;
    const c = ctx || getShareContext();
    const playing = typeof c.isAuditionPlaying === "function" ? Boolean(c.isAuditionPlaying()) : false;
    takeAuditionSvg.innerHTML = playing
      ? `<line x1="8" y1="5" x2="8" y2="19" /><line x1="16" y1="5" x2="16" y2="19" />`
      : `<polygon points="7,4 20,12 7,20" />`;
  };

  const renderTakePicker = (ctx) => {
    if (!takePickerEl || !takeChipsEl) return;
    const takes = Array.isArray(ctx.takes) ? ctx.takes : [];
    if (takes.length === 0) {
      takePickerEl.hidden = true;
      lastTakePickerSig = "";
      return;
    }
    takePickerEl.hidden = false;
    const lang = getLang();
    const selectedId = ctx.selectedTrackId || "";
    const sig = `${lang}|${selectedId}|${takes.map((item) => `${item.id}:${item.index}:${item.preset}`).join(",")}`;
    if (sig !== lastTakePickerSig) {
      lastTakePickerSig = sig;
      takeChipsEl.innerHTML = "";
      takes.forEach((item) => {
        const chip = document.createElement("button");
        chip.type = "button";
        chip.className = `share-take-chip${selectedId === item.id ? " is-active" : ""}`;
        chip.dataset.trackId = item.id;
        const styleName = item.preset ? t(`stylePresets.${item.preset}`) : t("takeTitle");
        chip.textContent = `#${item.index}`;
        chip.title = t("shareMusicSelectedTake", { idx: item.index, style: styleName });
        chip.addEventListener("click", async () => {
          if (typeof ctx.selectTrack === "function") {
            await ctx.selectTrack(item.id, { play: true });
          }
          if (onChime) onChime(2);
          syncAuditionIcon(getShareContext());
        });
        takeChipsEl.appendChild(chip);
      });

      const bgmChip = document.createElement("button");
      bgmChip.type = "button";
      bgmChip.className = `share-take-chip${selectedId === "bgm" ? " is-active" : ""}`;
      bgmChip.dataset.trackId = "bgm";
      bgmChip.textContent = t("shareTakeBgmChip");
      bgmChip.title = t("shareMusicBgm");
      bgmChip.addEventListener("click", async () => {
        if (typeof ctx.selectTrack === "function") {
          await ctx.selectTrack("bgm", { play: true });
        }
        if (onChime) onChime(1);
        syncAuditionIcon(getShareContext());
      });
      takeChipsEl.appendChild(bgmChip);
    }
    syncAuditionIcon(ctx);
  };

  // Live artisan envelope configuration
  const envConfig = {
    ...DEFAULT_ENVELOPE_CONFIG,
    wax_drawing: [],
  };

  const messageScrollCtrl = attachLetterScrollController({
    bodyEl: messageInput,
    wrapEl: messageWrap,
    thumbEl: messageScrollThumb,
  });

  const labelOf = (item) => (getLang() === "zh" ? item.labelZh : item.labelEn);

  const pulseWaxStamp = () => {
    if (!atelierWaxTapBtn) return;
    atelierWaxTapBtn.classList.remove("is-stamping");
    void atelierWaxTapBtn.offsetWidth;
    atelierWaxTapBtn.classList.add("is-stamping");
  };

  const renderLiveEnvelope = ({ stampBounce = false } = {}) => {
    renderCustomEnvelopeInto(atelierEnvelopePreview, envConfig);
    if (stampBounce) pulseWaxStamp();
  };

  const galleries = [
    { rail: paperSwatchesEl, field: "envelope_color", items: ENVELOPE_COLORS, kind: "paper", chime: 1 },
    { rail: botanicalGridEl, field: "botanical", items: BOTANICAL_OPTIONS, kind: "botanical", chime: 2 },
    { rail: ribbonStylesEl, field: "ribbon_style", items: RIBBON_OPTIONS, kind: "ribbon", chime: 1 },
    { rail: waxColorsEl, field: "wax_color", items: WAX_COLORS, kind: "wax-color", chime: 3, stampBounce: true },
    { rail: waxMotifsEl, field: "wax_motif", items: WAX_MOTIFS, kind: "motif", chime: 2, stampBounce: true },
  ];

  const syncAtelierSelectionUi = () => {
    for (const btn of [goldBrushBtn, drawGoldBtn]) {
      btn.classList.toggle("is-active", envConfig.wax_gold_brush);
    }
    for (const { rail, field } of galleries) {
      rail.querySelectorAll("[data-val]").forEach((btn) => {
        btn.classList.toggle("is-active", btn.dataset.val === envConfig[field]);
      });
    }
  };

  const galleryRails = initGalleryRails(overlay);

  const waxDrawPad = initWaxDrawPad({
    canvas: waxDrawCanvas,
    brushSizesEl: waxBrushSizesEl,
    undoBtn: waxDrawUndoBtn,
    clearBtn: waxDrawClearBtn,
    getStrokes: () => envConfig.wax_drawing,
    setStrokes: (next) => {
      envConfig.wax_drawing = next;
    },
    onStrokeStart: () => {
      envConfig.wax_motif = "custom";
      syncAtelierSelectionUi();
    },
    onLiveChange: () => renderLiveEnvelope(),
    onCommitChange: () => renderLiveEnvelope(),
  });

  const setActiveTab = (tabName) => {
    activeTab = tabName;
    overlay.querySelectorAll("[data-atelier-tab]").forEach((btn) => {
      btn.classList.toggle("is-active", btn.dataset.atelierTab === tabName);
    });
    const paneMap = {
      paper: "atelierPanePaper",
      botanical: "atelierPaneBotanical",
      ribbon: "atelierPaneRibbon",
      wax: "atelierPaneWax",
      draw: "atelierPaneDraw",
    };
    Object.entries(paneMap).forEach(([k, id]) => {
      const el = document.getElementById(id);
      if (el) el.classList.toggle("is-active", k === tabName);
    });
    if (tabName === "draw") {
      if (envConfig.wax_drawing.length > 0 && envConfig.wax_motif !== "custom") {
        envConfig.wax_motif = "custom";
        syncAtelierSelectionUi();
        renderLiveEnvelope();
      }
      waxDrawPad.redraw();
    }
    requestAnimationFrame(galleryRails.refreshAll);
  };

  const darkRibbonIds = new Set(["thin_x_silk", "thin_velvet_burgundy", "thin_velvet_forest", "wide_silk_burgundy"]);
  const galleryThumbnail = (kind, item) => {
    if (!item.src) {
      return kind === "motif"
        ? `<span class="gallery-thumb is-motif is-glyph">${item.id === "custom" ? "✎" : "○"}</span>`
        : `<span class="gallery-thumb is-none">∅</span>`;
    }
    const style = kind === "paper" ? ` style="background:${item.hex};"` : "";
    const lightBg = kind === "ribbon" && darkRibbonIds.has(item.id) ? " is-light-bg" : "";
    const badgeKey = kind === "ribbon" && { thin: "shareAtelierRibbonThin", wide: "shareAtelierRibbonWide" }[item.group];
    const badge = badgeKey ? `<em class="gallery-badge">${t(badgeKey)}</em>` : "";
    return `<span class="gallery-thumb is-${kind}${lightBg}"${style}>${badge}<img loading="lazy" src="${bustAssetUrl(item.src)}" alt="" draggable="false" /></span>`;
  };

  const buildAtelierOptionControls = () => {
    for (const { rail, field, items, kind, chime, stampBounce } of galleries) {
      rail.innerHTML = "";
      for (const item of items) {
        const btn = document.createElement("button");
        btn.type = "button";
        btn.className = "atelier-gallery-card";
        if (kind !== "botanical") btn.classList.add(`is-${kind}`);
        btn.dataset.val = item.id;
        btn.innerHTML = `${galleryThumbnail(kind, item)}<span class="gallery-label">${labelOf(item)}</span>`;
        btn.addEventListener("click", () => {
          envConfig[field] = item.id;
          syncAtelierSelectionUi();
          renderLiveEnvelope({ stampBounce });
          galleryRails.centerCard(btn);
          if (kind === "motif" && item.id === "custom") setActiveTab("draw");
          onChime?.(chime);
        });
        rail.appendChild(btn);
      }
    }
    syncAtelierSelectionUi();
    requestAnimationFrame(galleryRails.refreshAll);
  };

  const toggleGoldBrush = () => {
    envConfig.wax_gold_brush = !envConfig.wax_gold_brush;
    syncAtelierSelectionUi();
    renderLiveEnvelope({ stampBounce: true });
    if (onChime) onChime(4);
  };
  if (goldBrushBtn) goldBrushBtn.addEventListener("click", toggleGoldBrush);
  if (drawGoldBtn) drawGoldBtn.addEventListener("click", toggleGoldBrush);

  const cycleWaxShape = () => {
    envConfig.wax_shape = (envConfig.wax_shape + 1) % 3;
    renderLiveEnvelope({ stampBounce: true });
    if (onChime) onChime(2);
  };
  if (waxShapeBtn) waxShapeBtn.addEventListener("click", cycleWaxShape);
  if (atelierWaxTapBtn) atelierWaxTapBtn.addEventListener("click", cycleWaxShape);

  overlay.querySelectorAll("[data-atelier-tab]").forEach((btn) => {
    btn.addEventListener("click", () => setActiveTab(btn.dataset.atelierTab));
  });

  const syncPreview = () => {
    if (!modalOpen) return;
    const ctx = getShareContext();
    const sceneName = t(`backdrops.${ctx.backdropKey}`);
    const treeStyleKey = normalizeTreeStyle(ctx.treeStyle);
    const treeStyleName = t(`treeStyles.${treeStyleKey}`);
    const addrText = t("shareAddrLine", { scene: sceneName });
    if (metaSceneVal) metaSceneVal.textContent = `${sceneName} · ${treeStyleName}`;
    if (miniEnvAddr) miniEnvAddr.textContent = addrText;
    if (miniEnvTo && recipientInput) {
      const rec = recipientInput.value.trim();
      miniEnvTo.textContent = rec ? t("shareEnvelopeTo", { name: rec }) : "";
    }
    renderTakePicker(ctx);
    if (metaMusicVal) {
      const takes = Array.isArray(ctx.takes) ? ctx.takes : [];
      const selectedTake = ctx.selectedTrackId && ctx.selectedTrackId !== "bgm"
        ? takes.find((item) => item.id === ctx.selectedTrackId)
        : null;
      if (selectedTake) {
        const styleName = selectedTake.preset ? t(`stylePresets.${selectedTake.preset}`) : t("takeTitle");
        metaMusicVal.textContent = t("shareMusicSelectedTake", { idx: selectedTake.index, style: styleName });
      } else if (ctx.hasCustomAudio) {
        metaMusicVal.textContent = t("shareMusicGeneratedAcc");
      } else {
        metaMusicVal.textContent = t("shareMusicBgm");
      }
    }
  };

  const showView = (mode) => {
    formView.style.display = mode === "form" ? "flex" : "none";
    if (atelierView) atelierView.style.display = mode === "atelier" ? "flex" : "none";
    resultView.style.display = mode === "result" ? "flex" : "none";
    if (mode === "atelier") {
      syncAtelierSelectionUi();
      waxDrawPad.redraw();
      requestAnimationFrame(galleryRails.refreshAll);
    } else if (mode === "result") {
      renderCustomEnvelopeInto(resultEnvelopePreview, envConfig);
    }
  };

  const validateLetterFields = () => {
    const recipientName = recipientInput.value.trim();
    const message = messageInput.value.trim();
    if (!recipientName) {
      onToast(t("shareErrNeedName"), 3200);
      showView("form");
      recipientInput.focus();
      return null;
    }
    if (!message) {
      onToast(t("shareErrNeedMsg"), 3200);
      showView("form");
      messageInput.focus();
      return null;
    }
    return {
      recipientName,
      message,
      senderName: senderInput.value.trim(),
    };
  };

  const open = ({ initialView = "form", prefillSample = false } = {}) => {
    if (!paperSwatchesEl.childElementCount) {
      // Load the actual preview while the sender writes, before the gallery thumbnails.
      renderLiveEnvelope();
      for (const img of atelierView.querySelectorAll(".silver-tray-stage img[loading='lazy']")) {
        img.loading = "eager";
      }
      buildAtelierOptionControls();
      setActiveTab(activeTab);
    }
    modalOpen = true;
    if (onBeforeOpen) onBeforeOpen();
    if (prefillSample) {
      if (!recipientInput.value.trim()) {
        recipientInput.value = getLang() === "zh" ? "小鹿" : "Clara";
      }
      if (!messageInput.value.trim()) {
        const presets = t("sharePresets");
        messageInput.value = Array.isArray(presets) && presets[0] ? presets[0] : "Merry Christmas!";
      }
      if (!senderInput.value.trim()) {
        senderInput.value = "Robin";
      }
    }
    syncPreview();
    showView(initialView === "atelier" ? "atelier" : "form");

    overlay.classList.add("open");
    overlay.setAttribute("aria-hidden", "false");
    messageScrollCtrl.refresh();
    console.info(`[AirDeNoel:Share] Opened Christmas stationery & French silver tray atelier (${initialView})`);
    if (initialView === "form") {
      setTimeout(() => {
        if (!recipientInput.value.trim()) {
          recipientInput.focus();
        } else if (!messageInput.value.trim()) {
          messageInput.focus();
        }
      }, 120);
    }
  };

  const close = () => {
    modalOpen = false;
    overlay.classList.remove("open");
    overlay.setAttribute("aria-hidden", "true");
    syncAuditionIcon(getShareContext());
  };

  const submit = async ({ offline = false } = {}) => {
    if (submitting) return;
    const fields = validateLetterFields();
    if (!fields) return;

    submitting = true;
    createBtn.disabled = true;
    directOfflineBtn.disabled = true;
    if (offline) onToast(t("shareToastSavingOffline"), 60000);
    else createBtnText.textContent = t("shareCreatingBtn");

    try {
      const ctx = getShareContext();
      let audioBase64 = null;
      if (ctx.hasCustomAudio && typeof ctx.exportAudioBlob === "function") {
        const wavBlob = await ctx.exportAudioBlob();
        if (wavBlob) {
          audioBase64 = await blobToBase64(wavBlob);
        }
      }

      const treeStyle = normalizeTreeStyle(ctx.treeStyle);
      const payload = {
        recipient_name: fields.recipientName,
        sender_name: fields.senderName,
        message: fields.message,
        backdrop_idx: ctx.backdropIdx,
        tree_style: treeStyle,
        stamp_levels: { ...ctx.stampLevels },
        lang: getLang(),
        music_source: audioBase64 ? "generated" : "bgm",
        include_vocal: Boolean(ctx.includeVocal),
        audio_base64: audioBase64,
        envelope_config: {
          ...envConfig,
          wax_drawing: envConfig.wax_drawing.map((st) => ({
            w: st.w,
            pts: st.pts.map(([x, y]) => [Math.round(x * 1000) / 1000, Math.round(y * 1000) / 1000]),
          })),
        },
      };

      const res = await fetch("/api/shares", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || `HTTP ${res.status}`);
      }

      lastCreatedShare = data;
      const absShareUrl = new URL(data.share_url, window.location.origin).href;
      urlInput.value = absShareUrl;
      openLink.href = data.share_url;
      copyBtn.textContent = t("shareCopyBtn");
      syncPreview();

      showView("result");
      if (onChime) onChime(5);
      console.info("[AirDeNoel:Share] Stamped & saved custom envelope card:", {
        id: data.id,
        recipientName: fields.recipientName,
        treeStyle,
        envelope: envConfig.envelope_color,
        botanical: envConfig.botanical,
        ribbon: envConfig.ribbon_style,
        wax: envConfig.wax_color,
        motif: envConfig.wax_motif,
      });
      if (offline && data.standalone_url) {
        await downloadOfflineCard(await fetch(data.standalone_url), fields.recipientName);
        onToast(t("shareToastDownloaded"), 3600);
      } else {
        onToast(t("shareToastCreated", { name: fields.recipientName }), 3600);
      }
    } catch (err) {
      console.error("[AirDeNoel:Share] Failed to create share card:", err);
      onToast(offline ? t("shareErrDownload") : t("shareErrFailed", { msg: err.message || err }), 4200);
    } finally {
      submitting = false;
      createBtn.disabled = false;
      directOfflineBtn.disabled = false;
      createBtnText.textContent = t("shareCreateBtn");
    }
  };

  shareCardBtn.addEventListener("click", open);
  closeBtn.addEventListener("click", close);
  recipientInput.addEventListener("input", syncPreview);
  overlay.addEventListener("click", (e) => {
    if (e.target === overlay || e.target === formView || e.target === atelierView || e.target === resultView) {
      close();
    }
  });

  if (nextAtelierBtn) {
    nextAtelierBtn.addEventListener("click", () => {
      if (!validateLetterFields()) return;
      showView("atelier");
      if (onChime) onChime(3);
    });
  }

  if (backToLetterBtn) {
    backToLetterBtn.addEventListener("click", () => {
      showView("form");
      messageScrollCtrl.refresh();
    });
  }

  presetBtn.addEventListener("click", () => {
    const presets = t("sharePresets");
    if (Array.isArray(presets) && presets.length > 0) {
      messageInput.value = presets[presetIdx % presets.length];
      presetIdx += 1;
      messageScrollCtrl.refresh();
      if (onChime) onChime(2);
    }
  });

  createBtn.addEventListener("click", () => submit({ offline: false }));
  directOfflineBtn.addEventListener("click", () => submit({ offline: true }));

  copyBtn.addEventListener("click", async () => {
    const url = urlInput.value;
    if (!url) return;
    try {
      await navigator.clipboard.writeText(url);
    } catch {
      urlInput.select();
      document.execCommand("copy");
    }
    copyBtn.textContent = t("shareCopiedBtn");
    onToast(t("shareToastCopied"), 3000);
    setTimeout(() => {
      copyBtn.textContent = t("shareCopyBtn");
    }, 2200);
  });

  downloadBtn.addEventListener("click", async () => {
    if (!lastCreatedShare?.standalone_url || downloadBtn.disabled) return;
    downloadBtn.disabled = true;
    onToast(t("shareToastSavingOffline"), 60000);
    try {
      await downloadOfflineCard(await fetch(lastCreatedShare.standalone_url), recipientInput.value.trim());
      onToast(t("shareToastDownloaded"), 3400);
    } catch (err) {
      console.error("[AirDeNoel:Share] Offline download failed", err);
      onToast(t("shareErrDownload"), 5200);
    } finally {
      downloadBtn.disabled = false;
    }
  });

  if (takeAuditionBtn) {
    takeAuditionBtn.addEventListener("click", async () => {
      const ctx = getShareContext();
      if (typeof ctx.toggleAudition === "function") {
        await ctx.toggleAudition();
      }
      syncAuditionIcon(getShareContext());
    });
  }

  editAgainBtn.addEventListener("click", () => {
    syncPreview();
    showView("form");
    messageScrollCtrl.refresh();
  });

  onLangChange(() => {
    if (!paperSwatchesEl.childElementCount) return;
    buildAtelierOptionControls();
    setActiveTab(activeTab);
  });

  return {
    open,
    close,
    isOpen: () => modalOpen,
    syncPreview,
  };
}
