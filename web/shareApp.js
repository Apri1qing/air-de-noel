import { ShareAudioPlayer } from "/static/audio/sharePlayer.js";
import { initMarauderIntro } from "/static/marauder.js?v=air1";
import {
  attachLetterScrollController,
  BACKDROPS,
  createWhisperToast,
  downloadOfflineCard,
  normalizeTreeStyle,
  stampLevelsToWeightsArray,
  syncLangPillUi,
} from "/static/shared.js?v=air17";
import { normalizeEnvelopeConfig } from "/static/atelier/catalog.js?v=air1";
import { renderCustomEnvelopeInto } from "/static/envelopeRenderer.js?v=air1";
import {
  detectInitialLang,
  getLang,
  onLangChange,
  setLang,
  t,
  toggleLang,
} from "/static/i18n.js?v=air16";

async function resolveShareData() {
  if (window.__SHARE_DATA__ && typeof window.__SHARE_DATA__ === "object") {
    return window.__SHARE_DATA__;
  }
  const pathMatch = window.location.pathname.match(/\/s\/([A-Za-z0-9_-]+)/);
  const queryId = new URLSearchParams(window.location.search).get("id");
  const shareId = (pathMatch && pathMatch[1]) || queryId;
  if (!shareId) return null;

  try {
    const res = await fetch(`/api/shares/${encodeURIComponent(shareId)}`);
    if (!res.ok) return null;
    return await res.json();
  } catch (err) {
    console.error("[ShareH5] Failed to fetch share card:", err);
    return null;
  }
}

async function bootSharePage() {
  const langSwitchBtn = document.getElementById("langSwitchBtn");
  const whisperToast = document.getElementById("whisperToast");
  const errorScreen = document.getElementById("shareErrorScreen");
  const marauderOverlay = document.getElementById("marauderOverlay");

  const showToast = createWhisperToast(whisperToast);

  const data = await resolveShareData();

  if (!data || data.not_found) {
    const applyErrorCopy = () => {
      const errTitle = document.getElementById("shareErrorTitle");
      const errDesc = document.getElementById("shareErrorDesc");
      if (errTitle) errTitle.textContent = t("shareNotFoundTitle");
      if (errDesc) errDesc.textContent = t("shareNotFoundDesc");
    };
    setLang(detectInitialLang(), { persist: false, silent: true });
    syncLangPillUi(langSwitchBtn, getLang());
    applyErrorCopy();
    if (marauderOverlay) marauderOverlay.style.display = "none";
    if (errorScreen) errorScreen.style.display = "flex";
    if (langSwitchBtn) {
      langSwitchBtn.addEventListener("click", () => {
        const next = toggleLang();
        syncLangPillUi(langSwitchBtn, next);
        applyErrorCopy();
      });
    }
    return;
  }

  const recipientName = String(data.recipient_name || "").trim() || "Friend";
  const senderName = String(data.sender_name || "").trim();
  const message = String(data.message || "").trim();
  const backdropIdx = Number.isInteger(data.backdrop_idx)
    ? ((data.backdrop_idx % BACKDROPS.length) + BACKDROPS.length) % BACKDROPS.length
    : 0;
  const stampLevels = data.stamp_levels && typeof data.stamp_levels === "object"
    ? data.stamp_levels
    : { sleigh_bells: 2, piano: 1, celesta: 1 };
  const envelopeConfig = normalizeEnvelopeConfig(data.envelope_config);
  const treeStyle = normalizeTreeStyle(data.tree_style);

  const initialLang = detectInitialLang(data.lang);
  setLang(initialLang, { persist: false, silent: true });
  syncLangPillUi(langSwitchBtn, getLang());

  console.info("[ShareH5] Loaded shared holiday card:", {
    id: data.id || "standalone",
    recipientName,
    hasSender: Boolean(senderName),
    backdropIdx,
    treeStyle,
    musicSource: data.music_source || "bgm",
    lang: getLang(),
  });

  // Resolve backdrop & audio source (supports both online URL and offline Data URI)
  const backdropUrl = data.backdrop_data_uri || BACKDROPS[backdropIdx].url;
  const audioUrl = data.audio_data_uri || data.audio_url || "/static/assets/opening_jingle_bells_jazz.mp3";

  const player = new ShareAudioPlayer(audioUrl);
  const sceneModule = import("/static/scene.js?v=air8");

  // DOM references
  const shareHeaderBadge = document.getElementById("shareHeaderBadge");
  const shareHeaderName = document.getElementById("shareHeaderName");
  const sharePlayBtn = document.getElementById("sharePlayBtn");
  const sharePlaySvg = document.getElementById("sharePlaySvg");
  const shareLetterBtn = document.getElementById("shareLetterBtn");
  const shareHideUiBtn = document.getElementById("shareHideUiBtn");

  const kraftLetterOverlay = document.getElementById("kraftLetterOverlay");
  const silverTrayEnvelopeStage = document.getElementById("silverTrayEnvelopeStage");
  const shareEnvelopePreview = document.getElementById("shareEnvelopePreview");
  const trayRecipientLine = document.getElementById("trayRecipientLine");
  const trayAddressLine = document.getElementById("trayAddressLine");

  const postboxStage = document.getElementById("postboxStage");
  const postboxMachine = document.getElementById("postboxMachine");
  const postboxLetterTicket = document.getElementById("postboxLetterTicket");
  const envRecipientLine = document.getElementById("envRecipientLine");
  const envAddressLine = document.getElementById("envAddressLine");

  const kraftLetterDear = document.getElementById("kraftLetterDear");
  const kraftLetterBodyWrap = document.getElementById("kraftLetterBodyWrap");
  const kraftLetterBody = document.getElementById("kraftLetterBody");
  const kraftLetterScrollThumb = document.getElementById("kraftLetterScrollThumb");
  const kraftLetterScrollCue = document.getElementById("kraftLetterScrollCue");
  const kraftLetterSignOff = document.getElementById("kraftLetterSignOff");
  const kraftLetterSender = document.getElementById("kraftLetterSender");
  const kraftLetterCloseX = document.getElementById("kraftLetterCloseX");
  const kraftLetterFoldBtn = document.getElementById("kraftLetterFoldBtn");
  const kraftLetterResealBtn = document.getElementById("kraftLetterResealBtn");
  const kraftLetterBackToEnvBtn = document.getElementById("kraftLetterBackToEnvBtn");
  const shareMakeOwnLink = document.getElementById("shareMakeOwnLink");
  const shareKeepsakeBanner = document.getElementById("shareKeepsakeBanner");
  const shareDownloadKeepsakeBtn = document.getElementById("shareDownloadKeepsakeBtn");
  const isOnlineShare = !data.standalone && Boolean(data.id);
  const standaloneDownloadUrl = isOnlineShare ? `/api/shares/${encodeURIComponent(data.id)}/standalone` : "";

  let downloading = false;
  const triggerOfflineKeepsakeDownload = async () => {
    if (!standaloneDownloadUrl || downloading) return;
    downloading = true;
    showToast(t("shareToastSavingOffline"), 60000);
    try {
      await downloadOfflineCard(await fetch(standaloneDownloadUrl), recipientName);
      showToast(t("shareToastDownloaded"), 3400);
    } catch (err) {
      console.error("[Share] Offline download failed", err);
      showToast(t("shareErrDownload"), 5200);
    } finally {
      downloading = false;
    }
  };

  if (shareMakeOwnLink && data.standalone) {
    shareMakeOwnLink.style.display = "none";
  }
  if (shareKeepsakeBanner) {
    shareKeepsakeBanner.style.display = isOnlineShare ? "inline-flex" : "none";
    shareKeepsakeBanner.addEventListener("click", triggerOfflineKeepsakeDownload);
  }
  if (shareDownloadKeepsakeBtn) {
    shareDownloadKeepsakeBtn.style.display = isOnlineShare ? "inline-flex" : "none";
    shareDownloadKeepsakeBtn.addEventListener("click", triggerOfflineKeepsakeDownload);
  }

  // Render the sender's handcrafted cotton envelope + dried botanical + ribbon + 3D wax seal
  renderCustomEnvelopeInto(shareEnvelopePreview, envelopeConfig);

  const letterScrollCtrl = attachLetterScrollController({
    bodyEl: kraftLetterBody,
    wrapEl: kraftLetterBodyWrap,
    thumbEl: kraftLetterScrollThumb,
    cueEl: kraftLetterScrollCue,
    getText: () => message,
  });

  let userPaused = false;
  let letterOpen = false;
  let stage = "envelope";
  let stageTimer = null;

  const setPlayVisual = (playing) => {
    sharePlayBtn.classList.toggle("is-active", playing);
    sharePlaySvg.innerHTML = playing
      ? `<line x1="8" y1="5" x2="8" y2="19" /><line x1="16" y1="5" x2="16" y2="19" />`
      : `<polygon points="7,4 20,12 7,20" />`;
  };

  // Each stage owns at most one pending transition. Manual actions cancel it.
  const setStage = (next) => {
    clearTimeout(stageTimer);
    stageTimer = null;
    stage = next;
    const showTray = stage === "envelope" || stage === "unsealing";
    silverTrayEnvelopeStage.style.display = showTray ? "flex" : "none";
    silverTrayEnvelopeStage.classList.toggle("is-unsealing", stage === "unsealing");
    postboxStage.style.display = showTray ? "none" : "flex";
    postboxStage.classList.toggle("is-sealed", showTray || stage === "sealed");
    postboxStage.classList.toggle("is-printing", stage === "printing");
    postboxStage.classList.toggle("is-printed", stage === "printed" || stage === "focused");
    postboxStage.classList.toggle("is-focused", stage === "focused");
    postboxStage.classList.toggle("is-retracting", stage === "retracting");
    console.info(`[ShareH5] Delivery stage: ${stage}`);
  };

  const triggerPostboxEject = () => {
    if (stage !== "sealed") return;
    setStage("printing");
    tryStartMusic();
    player.playPostboxPrintSfx();
    stageTimer = setTimeout(() => {
      setStage("printed");
      letterScrollCtrl.refresh();
    }, 1880);
  };

  const unsealEnvelopeToPostbox = () => {
    if (stage !== "envelope") return;
    setStage("unsealing");
    tryStartMusic();
    player.playWaxUnsealSfx();
    stageTimer = setTimeout(() => {
      setStage("sealed");
      stageTimer = setTimeout(triggerPostboxEject, 420);
    }, 520);
  };

  const retractLetterIntoPostbox = () => {
    if (stage !== "printed" && stage !== "focused") return;
    setStage("retracting");
    player.playPostboxRetractSfx();
    stageTimer = setTimeout(() => {
      setStage("sealed");
      letterScrollCtrl.resetScroll();
    }, 580);
  };

  const setLetterOpen = (open, { forceEnvelope = false } = {}) => {
    letterOpen = open;
    if (!open) {
      // Reopen at the end of the interrupted animation.
      const settled = { unsealing: "sealed", printing: "printed", retracting: "sealed", focused: "printed" };
      setStage(settled[stage] ?? stage);
    } else if (forceEnvelope) {
      setStage("envelope");
    }
    kraftLetterOverlay.classList.toggle("open", open);
    kraftLetterOverlay.setAttribute("aria-hidden", String(!open));
    shareLetterBtn.classList.toggle("is-active", open);
  };

  const dismissLetter = () => {
    if (stage === "focused") setStage("printed");
    else setLetterOpen(false);
  };

  const refreshLocalizedContent = () => {
    const lang = getLang();
    syncLangPillUi(langSwitchBtn, lang);
    document.title = t("pageTitleShare", { name: recipientName });

    const sceneLabel = t(`backdrops.${BACKDROPS[backdropIdx].key}`);
    const toText = t("shareEnvelopeTo", { name: recipientName });
    const addrText = t("shareAddrLine", { scene: sceneLabel });
    envRecipientLine.textContent = trayRecipientLine.textContent = toText;
    envAddressLine.textContent = trayAddressLine.textContent = addrText;
    kraftLetterDear.textContent = t("shareLetterDear", { name: recipientName });
    kraftLetterBody.textContent = message;
    letterScrollCtrl.refresh();
    kraftLetterSignOff.style.display = senderName ? "inline" : "none";
    kraftLetterSender.textContent = senderName ? t("shareLetterFrom", { sender: senderName }) : "";
    shareHeaderName.textContent = lang === "zh" ? `致 ${recipientName}` : `For ${recipientName}`;
    if (shareKeepsakeBanner && isOnlineShare) {
      shareKeepsakeBanner.textContent = t("shareViewerKeepsakeSave");
    }
    marauderCtrl?.updateCopy();
  };

  const tryStartMusic = async (fadeInSec = 0.55) => {
    if (userPaused || player.isPlaying) return player.isPlaying;
    const ok = await player.play(fadeInSec);
    setPlayVisual(Boolean(ok));
    return ok;
  };

  // Boot Marauder's Map with the recipient's name engraved on footsteps + oath scroll!
  const marauderCtrl = initMarauderIntro({
    recipientName,
    senderName,
    getOathCopy: () => ({
      topWords: t("oathShareTop"),
      bottomPrefix: t("oathShareBottomPrefix"),
      highlightWord: recipientName.length > 18 ? `${recipientName.slice(0, 17)}…` : recipientName,
    }),
    onInteract: () => {
      tryStartMusic();
    },
    onOpening: () => {
      tryStartMusic(0.9);
      return sceneModule;
    },
    onOpened: async () => {
      shareHeaderBadge.style.display = "inline-flex";
      const playback = tryStartMusic();
      setTimeout(() => {
        setLetterOpen(true, { forceEnvelope: true });
      }, 420);
      if (!(await playback)) {
        showToast(t("shareToastAudioTap"), 3400);
      }
    },
  });

  const unlockMusic = () => tryStartMusic();
  window.addEventListener("touchend", unlockMusic, { once: true, capture: true });
  window.addEventListener("keydown", unlockMusic, { once: true, capture: true });
  void tryStartMusic();

  const sceneApi = await sceneModule;
  kraftLetterOverlay.style.display = "";
  // Initialize 3D scene with the sender's exact backdrop, tree style & ornament weights
  const stageCanvas = document.getElementById("stageCanvas");
  const scene = new sceneApi.LuxuryChristmasScene(stageCanvas, {
    initialBackdrop: backdropUrl,
    treeStyle,
  });
  scene.setStyleWeights(stampLevelsToWeightsArray(stampLevels));

  const syncVisualLoop = () => {
    scene.setEnergy(player.getEnergy());
    requestAnimationFrame(syncVisualLoop);
  };
  requestAnimationFrame(syncVisualLoop);

  // Controls
  sharePlayBtn.addEventListener("click", async () => {
    if (player.isPlaying) {
      userPaused = true;
      player.pause();
      setPlayVisual(false);
      showToast(t("toastPaused"), 1600);
    } else {
      userPaused = false;
      const ok = await tryStartMusic(0.35);
      if (ok) showToast(t("toastPlaying"), 1600);
    }
  });

  shareLetterBtn.addEventListener("click", () => setLetterOpen(!letterOpen));
  shareHeaderBadge.addEventListener("click", () => setLetterOpen(true));
  kraftLetterCloseX.addEventListener("click", () => setLetterOpen(false));
  kraftLetterFoldBtn.addEventListener("click", () => {
    setLetterOpen(false);
    showToast(t("shareToastOpened"), 3000);
  });
  shareEnvelopePreview.addEventListener("click", unsealEnvelopeToPostbox);
  kraftLetterResealBtn.addEventListener("click", retractLetterIntoPostbox);
  kraftLetterBackToEnvBtn.addEventListener("click", () => {
    setStage("envelope");
    letterScrollCtrl.resetScroll();
  });
  postboxMachine.addEventListener("click", () => {
    if (stage === "sealed") triggerPostboxEject();
    else if (stage === "focused") setStage("printed");
  });
  const keepLetterScroll = (e) => {
    if (letterScrollCtrl.isScrollable()) e.stopPropagation();
  };
  kraftLetterBodyWrap.addEventListener("wheel", keepLetterScroll, { passive: true });
  kraftLetterBodyWrap.addEventListener("touchmove", keepLetterScroll, { passive: true });
  postboxLetterTicket.addEventListener("click", (e) => {
    e.stopPropagation();
    if (stage !== "printed" && stage !== "focused") return;
    if (window.getSelection()?.toString().trim()) return;
    if (kraftLetterBodyWrap.contains(e.target) && letterScrollCtrl.isScrollable()) return;
    setStage(stage === "focused" ? "printed" : "focused");
    setTimeout(() => letterScrollCtrl.syncScrollVisuals(), 220);
  });
  kraftLetterOverlay.addEventListener("click", (e) => {
    if (
      e.target === kraftLetterOverlay ||
      e.target === postboxStage ||
      e.target === silverTrayEnvelopeStage ||
      e.target.classList.contains("postbox-stage-wrap")
    ) {
      dismissLetter();
    }
  });

  shareHideUiBtn.addEventListener("click", () => {
    setLetterOpen(false);
    document.body.classList.add("pure-canvas");
    showToast(t("toastPureCanvas"), 2400);
  });

  if (langSwitchBtn) {
    langSwitchBtn.addEventListener("click", (e) => {
      e.stopPropagation();
      toggleLang();
      showToast(t("toastLangSwitched"), 1800);
    });
  }

  onLangChange(refreshLocalizedContent);

  window.addEventListener("keydown", (e) => {
    if (e.code === "Escape") {
      if (letterOpen) dismissLetter();
      else document.body.classList.remove("pure-canvas");
    } else if (e.key === "h" || e.key === "H") {
      if (!letterOpen) document.body.classList.toggle("pure-canvas");
    }
  });

  refreshLocalizedContent();
}

bootSharePage();
