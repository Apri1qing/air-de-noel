import { LuxuryChristmasScene } from "/static/scene.js?v=air8";
import { SnowglobeAudioEngine } from "/static/audioEngine.js?v=air19";
import { connectStudio, directAtelier, intro } from "/static/studio/intro.js?v=air1";
import { initShareComposer } from "/static/shareComposer.js?v=air19";
import { createTakeVault } from "/static/atelier/takeVault.js?v=air17";
import { createBgmController } from "/static/studio/bgmController.js?v=air13";
import {
  STAMPS,
  STYLE_PRESET_GLOW,
  STYLE_PRESET_ICONS,
  STYLE_PRESET_ORDER,
  STYLE_PRESET_STAMPS,
  TREE_STYLE_ICONS,
  createDefaultStampLevels,
  getActiveWeights,
} from "/static/studio/presets.js?v=air16";
import {
  BACKDROPS,
  TREE_STYLES,
  createWhisperToast,
  normalizeTreeStyle,
  stampLevelsToWeightsArray,
  syncLangPillUi,
} from "/static/shared.js?v=air17";
import {
  getLang,
  onLangChange,
  t,
  toggleLang,
} from "/static/i18n.js?v=air18";

/**
 * Air de Noël Studio Controller.
 * Connects the 3D particle scene, fal.ai audio engine,
 * IndexedDB take vault, and French silver tray greeting-card composer.
 */

const stampLevels = createDefaultStampLevels();

// DOM references
const stageCanvas = document.getElementById("stageCanvas");
const langSwitchBtn = document.getElementById("langSwitchBtn");
const galleryDock = document.getElementById("galleryDock");
const whisperDrawer = document.getElementById("whisperDrawer");
const drawerToggleBtn = document.getElementById("drawerToggleBtn");
const stampsGroup = document.getElementById("stampsGroup");
const recBtn = document.getElementById("recBtn");
const genBtn = document.getElementById("genBtn");
const drawerRegenBtn = document.getElementById("drawerRegenBtn");
const drawerRawHumBtn = document.getElementById("drawerRawHumBtn");
const playBtn = document.getElementById("playBtn");
const playSvg = document.getElementById("playSvg");
const treeStyleBtn = document.getElementById("treeStyleBtn");
const treeStyleSvg = document.getElementById("treeStyleSvg");
const quickBgBtn = document.getElementById("quickBgBtn");
const stylePresetBtn = document.getElementById("stylePresetBtn");
const stylePresetSvg = document.getElementById("stylePresetSvg");
const stylePresetDots = document.getElementById("stylePresetDots");
const presetPickerIcon = stylePresetSvg.innerHTML;
const volSlider = document.getElementById("volSlider");
const volVal = document.getElementById("volVal");
const quickExportBtn = document.getElementById("quickExportBtn");
const hideUiBtn = document.getElementById("hideUiBtn");
const whisperToast = document.getElementById("whisperToast");
const takeCycleBtn = document.getElementById("takeCycleBtn");
const takeCycleLabel = document.getElementById("takeCycleLabel");
const drawerTakesSection = document.getElementById("drawerTakesSection");
const drawerTakesDivider = document.getElementById("drawerTakesDivider");
const drawerTakesList = document.getElementById("drawerTakesList");

// Hum confirmation bar
const humConfirmBar = document.getElementById("humConfirmBar");
const humConfirmDur = document.getElementById("humConfirmDur");
const humCancelBtn = document.getElementById("humCancelBtn");
const humPreviewBtn = document.getElementById("humPreviewBtn");
const humRerecordBtn = document.getElementById("humRerecordBtn");
const humConfirmGenBtn = document.getElementById("humConfirmGenBtn");

// State
const takeVault = createTakeVault();
let recTimer = null;
let genTimer = null;
let recStartTime = 0;
let beforeRecording = null;
let isGenerating = false;
let hasPendingStyleChanges = false;
let currentStylePreset = null;
let selectedShareTrackId = "";
let marauderOpenedOnce = false;

let currentBgIdx = 0;
try {
  const savedBg = localStorage.getItem("snowglobe_bg_url")?.replace(/\.jpg$/, ".webp");
  const savedIdx = BACKDROPS.findIndex((b) => b.url === savedBg);
  if (savedIdx >= 0) currentBgIdx = savedIdx;
} catch {
  currentBgIdx = 0;
}

let currentTreeStyle = "ribbon";
try {
  const qs = new URLSearchParams(window.location.search);
  const rawTreeParam = qs.get("tree") || qs.get("style");
  currentTreeStyle = normalizeTreeStyle(rawTreeParam || localStorage.getItem("snowglobe_tree_style"));
} catch {
  currentTreeStyle = "ribbon";
}

const showWhisper = createWhisperToast(whisperToast);

const scene = new LuxuryChristmasScene(stageCanvas, {
  treeStyle: currentTreeStyle,
  initialBackdrop: BACKDROPS[currentBgIdx].url,
});

// Preserve window.SnowglobeAudioEngine override hook for automated tests
const EngineCtor =
  typeof window !== "undefined" && window.SnowglobeAudioEngine
    ? window.SnowglobeAudioEngine
    : SnowglobeAudioEngine;

const audioEngine = new EngineCtor({
  onStatus: ({ mode, text }) => {
    console.info(`[Snowglobe] Audio engine status (${mode}): ${text}`);
  },
  onToast: (msg) => showWhisper(msg, 4200),
});

function setPlayVisual(playing) {
  playBtn.classList.toggle("is-active", playing);
  playSvg.innerHTML = playing
    ? `<line x1="8" y1="5" x2="8" y2="19" /><line x1="16" y1="5" x2="16" y2="19" />`
    : `<polygon points="7,4 20,12 7,20" />`;
}

const bgmCtrl = createBgmController({
  audioEngine,
  shouldBlockAutoplay: () => isGenerating,
  onPlayVisual: setPlayVisual,
});

async function playOpeningBgm(fadeInSec) {
  bgmCtrl.setUserPaused(false);
  const started = await audioEngine.startOpeningBgm({ fadeInSec, allowWithAccompaniment: true });
  setPlayVisual(Boolean(started));
  return started;
}

function pauseOpeningBgm(fadeOutSec) {
  bgmCtrl.setUserPaused(true);
  audioEngine.stopOpeningBgm(fadeOutSec);
  setPlayVisual(false);
}

function playAccompaniment() {
  audioEngine.playA2aMix();
  setPlayVisual(true);
}

function toggleAccompaniment() {
  if (audioEngine.a2aPlaying) {
    audioEngine.stopA2aMix();
    setPlayVisual(false);
  } else {
    playAccompaniment();
  }
}

function syncAudioVisualLoop() {
  scene.setEnergy(audioEngine.getEnergy());
  requestAnimationFrame(syncAudioVisualLoop);
}
requestAnimationFrame(syncAudioVisualLoop);

// --- Style Stamps & Presets ---
function syncStyleState() {
  audioEngine.updateWeights(getActiveWeights(stampLevels));
  scene.setStyleWeights(stampLevelsToWeightsArray(stampLevels));
}

function renderStamps() {
  stampsGroup.innerHTML = "";
  for (const s of STAMPS) {
    const on = Boolean(stampLevels[s.id]);
    const label = t(`stamps.${s.id}`);
    const btn = document.createElement("button");
    btn.className = "glyph-btn stamp-btn";
    btn.setAttribute("aria-pressed", String(on));
    btn.setAttribute("aria-label", label);
    btn.style.setProperty("--stamp-color", s.color);
    btn.style.setProperty("--stamp-glow", s.glow);
    btn.dataset.tip = t(on ? "stampOn" : "stampOff", { name: label });
    btn.innerHTML = s.svg;

    btn.addEventListener("click", () => {
      const leftPreset = Boolean(currentStylePreset);
      currentStylePreset = null;
      stampLevels[s.id] = on ? 0 : 1;
      audioEngine.playHangChime(STAMPS.indexOf(s) * 2 - 4);
      renderStamps();
      syncStyleState();
      syncStylePresetBtnUi(false);
      markStyleDirty();
      if (leftPreset) showWhisper(t("toastPresetCleared"), 2200);
      else if (hasPendingStyleChanges) showWhisper(t("toastDirtyStamp"), 2200);
    });

    stampsGroup.appendChild(btn);
  }
}

function syncStylePresetBtnUi(animate = false) {
  stylePresetBtn.classList.toggle("is-active", Boolean(currentStylePreset));
  stylePresetBtn.style.setProperty("--preset-glow", STYLE_PRESET_GLOW[currentStylePreset] || "");
  const index = STYLE_PRESET_ORDER.indexOf(currentStylePreset);
  stylePresetBtn.dataset.tip = currentStylePreset
    ? t("tipStylePresetCycle", { name: t(`stylePresets.${currentStylePreset}`) })
    : t("tipStylePresets");
  stylePresetBtn.setAttribute("aria-label", stylePresetBtn.dataset.tip);
  stylePresetSvg.innerHTML = STYLE_PRESET_ICONS[currentStylePreset] || presetPickerIcon;
  stylePresetDots.querySelectorAll("i").forEach((dot, i) => dot.classList.toggle("on", i === index));
  if (animate) {
    stylePresetBtn.classList.remove("is-popping");
    void stylePresetBtn.offsetWidth;
    stylePresetBtn.classList.add("is-popping");
  }
}

function applyStylePresetStamps(presetKey) {
  const mapping = STYLE_PRESET_STAMPS[presetKey];
  if (!mapping) return;
  for (const s of STAMPS) {
    stampLevels[s.id] = mapping[s.id] || 0;
  }
  renderStamps();
  syncStyleState();
  stampsGroup.querySelectorAll(".stamp-btn").forEach((btn, idx) => {
    const s = STAMPS[idx];
    if (s && (stampLevels[s.id] || 0) > 0) {
      btn.classList.add("stamp-linked-pulse");
      setTimeout(() => btn.classList.remove("stamp-linked-pulse"), 440);
    }
  });
}

function syncReadouts() {
  volVal.textContent = `${Math.round(parseFloat(volSlider.value) * 100)}%`;
}

function syncInitialParamsToEngine() {
  audioEngine.setVolume(parseFloat(volSlider.value));
}

function syncActionStates() {
  const hasInput = Boolean(audioEngine.inputWavBlob);
  const hasAcc = Boolean(audioEngine.accompanimentBuffer);
  const canPreview = hasInput && !isGenerating && !audioEngine.isRecording;
  const canGen = canPreview && audioEngine.a2aReady !== false;
  humConfirmGenBtn?.setAttribute("aria-disabled", String(!canGen));

  genBtn.classList.toggle("is-disabled", !canGen);
  genBtn.setAttribute("aria-disabled", String(!canGen));
  genBtn.classList.toggle("needs-regen", canGen && hasPendingStyleChanges);

  drawerRegenBtn.classList.toggle("is-disabled", !canGen);
  drawerRegenBtn.setAttribute("aria-disabled", String(!canGen));
  drawerRegenBtn.classList.toggle("needs-regen", canGen && hasPendingStyleChanges);

  if (drawerRawHumBtn) {
    drawerRawHumBtn.classList.toggle("is-disabled", !canPreview);
    drawerRawHumBtn.setAttribute("aria-disabled", String(!canPreview));
    drawerRawHumBtn.title = !hasInput
      ? t("tipGenNeedMicShort")
      : isGenerating
        ? t("tipGenerating")
        : t("tipPreviewRawReady");
  }
  syncHumPreviewUi();

  if (!audioEngine.isRecording) {
    recBtn.dataset.tip = hasInput ? t("tipRecAgain") : t("tipRecStart");
  }

  drawerRegenBtn.textContent = t(hasAcc ? "drawerRegenBtn" : "humConfirmGen");
  if (audioEngine.a2aReady === false) {
    genBtn.dataset.tip = drawerRegenBtn.title = t("audioFalKeyMissing");
  } else if (!hasInput) {
    genBtn.dataset.tip = t("tipGenNeedMic");
    drawerRegenBtn.title = t("tipGenNeedMicShort");
  } else if (isGenerating) {
    genBtn.dataset.tip = t("tipGenerating");
    drawerRegenBtn.title = t("tipGenerating");
  } else if (!hasAcc) {
    genBtn.dataset.tip = drawerRegenBtn.title = t("humConfirmGen");
  } else if (hasPendingStyleChanges) {
    genBtn.dataset.tip = t("tipGenDirty");
    drawerRegenBtn.title = t("tipGenDirtyDrawer");
  } else {
    genBtn.dataset.tip = t("tipGenReady");
    drawerRegenBtn.title = t("tipGenReadyDrawer");
  }

  playBtn.dataset.tip = t("tipPlayPause");
  quickExportBtn.style.display = hasAcc ? "inline-flex" : "none";
  quickExportBtn.dataset.tip = t("tipExportAcc");
}

function markStyleDirty() {
  if (!audioEngine.accompanimentBuffer) return;
  hasPendingStyleChanges = true;
  syncActionStates();
}

function setNebulaState(scattered) {
  scene.toggleScatter(Boolean(scattered));
}

// --- Take History & Selector ---
function styleLabelForTake(take) {
  return take?.preset ? t(`stylePresets.${take.preset}`) : t("takeTitle");
}

function renderTakeSelectors() {
  const takes = takeVault.getTakes();
  const activeId = takeVault.getActiveTakeId();
  if (takes.length === 0) {
    if (takeCycleBtn) takeCycleBtn.hidden = true;
    if (drawerTakesSection) drawerTakesSection.hidden = true;
    if (drawerTakesDivider) drawerTakesDivider.hidden = true;
    if (drawerTakesList) drawerTakesList.innerHTML = "";
    return;
  }

  const activePos = Math.max(0, takes.findIndex((item) => item.id === activeId));
  const activeTake = takes[activePos];
  const styleName = styleLabelForTake(activeTake);

  if (takeCycleBtn) {
    takeCycleBtn.hidden = false;
    takeCycleBtn.dataset.tip =
      takes.length === 1
        ? t("tipTakeSingle", { idx: activeTake.index, style: styleName })
        : t("tipTakeCycle", { cur: activePos + 1, total: takes.length, style: styleName });
  }
  if (takeCycleLabel) {
    takeCycleLabel.textContent = `#${activePos + 1}/${takes.length}`;
  }

  if (drawerTakesSection) drawerTakesSection.hidden = false;
  if (drawerTakesDivider) drawerTakesDivider.hidden = false;
  if (drawerTakesList) {
    drawerTakesList.innerHTML = "";
    for (const item of takes) {
      const chip = document.createElement("button");
      chip.type = "button";
      chip.className = `drawer-chip mini${item.id === activeId ? " is-active" : ""}`;
      chip.dataset.takeId = item.id;
      chip.textContent = `#${item.index} · ${styleLabelForTake(item)}`;
      chip.addEventListener("click", () => {
        audioEngine.playHangChime(1);
        activateTakeById(item.id, { autoPlay: true, toast: true });
      });
      drawerTakesList.appendChild(chip);
    }
  }
}

async function activateTakeById(takeId, { autoPlay = false, toast = false } = {}) {
  const take = takeVault.getTakeById(takeId);
  if (!take || !take.audioBytes) return false;

  for (const s of STAMPS) {
    stampLevels[s.id] = take.stampLevels[s.id] ? 1 : 0;
  }
  currentStylePreset = take.preset;
  renderStamps();
  syncStyleState();
  syncStylePresetBtnUi(false);

  await audioEngine.loadAccompanimentFromBytes(take.audioBytes);
  await takeVault.setActiveTake(take.id);
  selectedShareTrackId = take.id;
  hasPendingStyleChanges = false;

  if (autoPlay) bgmCtrl.setUserPaused(true);
  if (autoPlay || audioEngine.a2aPlaying) playAccompaniment();

  renderTakeSelectors();
  syncActionStates();
  shareComposer.syncPreview();

  if (toast) {
    showWhisper(
      t("toastTakeSwitched", { idx: take.index, style: styleLabelForTake(take) }),
      2200
    );
  }
  return true;
}

// --- Generation Pipeline ---
async function runAccompanyAndMerge() {
  await backendStatus;
  if (audioEngine.a2aReady === false) {
    showWhisper(t("audioFalKeyMissing"), 5200);
    return;
  }
  if (!audioEngine.inputWavBlob) {
    showWhisper(t("toastNeedMic"));
    return;
  }
  if (isGenerating || audioEngine.isRecording) return;
  audioEngine.stopInputPreview();
  hideHumConfirmBar();
  beforeRecording = null;

  isGenerating = true;
  hasPendingStyleChanges = false;
  genBtn.classList.add("generating");
  galleryDock.classList.add("active-focus");
  setNebulaState(true);
  syncActionStates();

  const genStart = performance.now();
  clearInterval(genTimer);
  showWhisper(t("toastGenerating", { sec: "0.0" }), 45000);
  genTimer = setInterval(() => {
    const sec = ((performance.now() - genStart) / 1000).toFixed(1);
    showWhisper(t("toastGenerating", { sec }), 45000);
  }, 200);

  try {
    takeVault.saveInputWavBlob(audioEngine.inputWavBlob, audioEngine.inputBuffer?.duration || 0);
    const style = { preset: currentStylePreset, stampLevels: { ...stampLevels } };
    const weights = getActiveWeights(style.stampLevels);
    console.info("[Snowglobe] Composing", style.preset, Object.keys(weights));
    const res = await audioEngine.generateAccompaniment({
      weights,
      preset: style.preset,
    });
    if (res && res.audioBytes) {
      try {
        const savedTake = await takeVault.addTake({
          ...style,
          audioBytes: res.audioBytes,
          contentType: res.contentType || "audio/wav",
          durationSec: res.duration || 0,
        });
        selectedShareTrackId = savedTake.id;
      } catch (vaultErr) {
        console.warn("[Snowglobe] Failed to persist generated take:", vaultErr);
      }
    }

    clearInterval(genTimer);
    setNebulaState(false);
    playAccompaniment();
    renderTakeSelectors();
    syncActionStates();
    shareComposer.syncPreview();

    console.info(
      `[Snowglobe] Accompaniment ready: ${res.genMs}ms, dur=${res.duration.toFixed(1)}s`
    );
    showWhisper(t("toastGenerated"), 2600);
  } catch (err) {
    clearInterval(genTimer);
    setNebulaState(false);
    showWhisper(err.message || t("toastGenFailed"), 5200);
  } finally {
    clearInterval(genTimer);
    isGenerating = false;
    genBtn.classList.remove("generating");
    galleryDock.classList.remove("active-focus");
    syncActionStates();
  }
}

// --- Hum Recording & Confirm Bar ---
function syncHumPreviewUi() {
  const previewingHum = Boolean(audioEngine.previewInputSource);
  if (humPreviewBtn) {
    humPreviewBtn.textContent = previewingHum ? t("humStopPreview") : t("humPreview");
    humPreviewBtn.classList.toggle("is-active", previewingHum);
  }
  if (drawerRawHumBtn) {
    drawerRawHumBtn.textContent = previewingHum ? t("drawerRawHumStop") : t("drawerRawHumBtn");
    drawerRawHumBtn.classList.toggle("is-active", previewingHum);
  }
}

async function toggleHumPreview() {
  if (!audioEngine.inputWavBlob) {
    showWhisper(t("toastNeedMic"));
    return;
  }
  if (isGenerating || audioEngine.isRecording) return;
  if (audioEngine.previewInputSource) {
    audioEngine.stopInputPreview();
    return;
  }
  bgmCtrl.setUserPaused(true);
  setPlayVisual(false);
  try {
    await audioEngine.playInputPreview(syncHumPreviewUi);
  } catch (err) {
    showWhisper(err.message === "NO_PITCH_DETECTED" ? t("audioNoPitchDetected") : err.message, 4200);
  } finally {
    syncHumPreviewUi();
  }
}

function showHumConfirmBar(durationSec) {
  if (!humConfirmBar) return;
  humConfirmDur.dataset.seconds = durationSec.toFixed(1);
  humConfirmDur.textContent = t("humRecordedDur", { sec: humConfirmDur.dataset.seconds });
  humConfirmBar.hidden = false;
  galleryDock.classList.add("active-focus");
}

function hideHumConfirmBar() {
  if (!humConfirmBar) return;
  audioEngine.stopInputPreview();
  humConfirmBar.hidden = true;
}

function cancelHumRecording() {
  if (!beforeRecording || audioEngine.isRecording) return;
  const { buffer, blob, playback } = beforeRecording;
  beforeRecording = null;
  hideHumConfirmBar();
  audioEngine.setInputRecording(buffer, blob);
  galleryDock.classList.remove("active-focus");
  setNebulaState(false);
  syncActionStates();
  if (playback === "bgm") void playOpeningBgm(0.35);
  if (playback === "mix") playAccompaniment();
  console.info("[Snowglobe] Cancelled hum recording");
}

recBtn.addEventListener("click", async () => {
  if (recBtn.disabled) return;
  recBtn.disabled = true;
  if (!audioEngine.isRecording) {
    try {
      beforeRecording ??= {
        buffer: audioEngine.inputBuffer,
        blob: audioEngine.inputWavBlob,
        playback: audioEngine.a2aPlaying ? "mix" : audioEngine.bgmPlaying ? "bgm" : null,
      };
      hideHumConfirmBar();
      bgmCtrl.setUserPaused(true);
      await audioEngine.startMicRecording();
      syncActionStates();
      setPlayVisual(false);
      setNebulaState(true);
      recBtn.classList.add("recording");
      galleryDock.classList.add("active-focus");
      recStartTime = performance.now();
      showWhisper(t("toastRecRunning", { sec: "0.0" }), 25000);
      clearInterval(recTimer);
      recTimer = setInterval(() => {
        const sec = ((performance.now() - recStartTime) / 1000).toFixed(1);
        recBtn.dataset.tip = t("tipRecProgress", { sec });
        showWhisper(t("toastRecRunning", { sec }), 25000);
        if (parseFloat(sec) >= 10) recBtn.click();
      }, 100);
    } catch (err) {
      cancelHumRecording();
      showWhisper(t("toastMicFailed", { msg: err.message || err }));
    } finally {
      recBtn.disabled = false;
    }
  } else {
    clearInterval(recTimer);
    let res;
    try {
      res = await audioEngine.stopMicRecording();
    } catch (err) {
      cancelHumRecording();
      showWhisper(t("toastMicFailed", { msg: err.message || err }));
      return;
    } finally {
      recBtn.disabled = false;
      recBtn.classList.remove("recording");
      syncActionStates();
      galleryDock.classList.remove("active-focus");
    }
    if (res && res.duration > 0.4) {
      shareComposer.syncPreview();
      audioEngine.playHangChime(3);
      whisperToast.classList.remove("show");
      showHumConfirmBar(res.duration);
    } else {
      cancelHumRecording();
      showWhisper(t("toastRecTooShort"));
    }
  }
});

if (humPreviewBtn) {
  humPreviewBtn.addEventListener("click", toggleHumPreview);
}

if (drawerRawHumBtn) {
  drawerRawHumBtn.addEventListener("click", toggleHumPreview);
}

humCancelBtn.addEventListener("click", cancelHumRecording);
humRerecordBtn.addEventListener("click", () => recBtn.click());

if (humConfirmGenBtn) {
  humConfirmGenBtn.addEventListener("click", runAccompanyAndMerge);
}

genBtn.addEventListener("click", runAccompanyAndMerge);
drawerRegenBtn.addEventListener("click", runAccompanyAndMerge);

playBtn.addEventListener("click", async () => {
  if (audioEngine.previewInputSource) {
    audioEngine.stopInputPreview();
  }
  if (audioEngine.bgmPlaying && audioEngine.ctx.state === "running" && !audioEngine.bgmAudioEl.paused) {
    pauseOpeningBgm(0.22);
    showWhisper(t("toastPaused"), 1600);
    return;
  }

  if (audioEngine.accompanimentBuffer && selectedShareTrackId !== "bgm") {
    toggleAccompaniment();
    return;
  }

  const started = await playOpeningBgm(0.35);
  if (started) showWhisper(t("toastPlaying"), 1800);
});

if (takeCycleBtn) {
  takeCycleBtn.addEventListener("click", () => {
    const takes = takeVault.getTakes();
    if (takes.length === 0) return;
    if (takes.length === 1) {
      activateTakeById(takes[0].id, { autoPlay: true, toast: true });
      return;
    }
    const curId = takeVault.getActiveTakeId();
    const curIdx = Math.max(0, takes.findIndex((item) => item.id === curId));
    const nextTake = takes[(curIdx + 1) % takes.length];
    audioEngine.playHangChime(2);
    activateTakeById(nextTake.id, { autoPlay: true, toast: true });
  });
}

drawerToggleBtn.addEventListener("click", () => {
  const open = whisperDrawer.classList.toggle("open");
  drawerToggleBtn.classList.toggle("is-active", open);
  galleryDock.classList.toggle("active-focus", open);
});

stylePresetBtn.addEventListener("click", () => {
  const next = (STYLE_PRESET_ORDER.indexOf(currentStylePreset) + 1) % STYLE_PRESET_ORDER.length;
  currentStylePreset = STYLE_PRESET_ORDER[next];
  applyStylePresetStamps(currentStylePreset);
  syncStylePresetBtnUi(true);
  audioEngine.playHangChime(next * 2 - 2);
  markStyleDirty();
  showWhisper(t(`stylePresets.${currentStylePreset}`), 2200);
});

volSlider.addEventListener("input", () => {
  const val = parseFloat(volSlider.value);
  volVal.textContent = `${Math.round(val * 100)}%`;
  audioEngine.setVolume(val);
});

quickExportBtn.addEventListener("click", async () => {
  const blob = await audioEngine.exportA2aMixWavAsync();
  if (!blob) {
    showWhisper(t("toastNeedAccForDownload"));
    return;
  }
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `winter_resonance_${Date.now()}.wav`;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 5000);
  showWhisper(t("toastExportedAcc"));
});

hideUiBtn.addEventListener("click", () => {
  document.body.classList.add("pure-canvas");
  whisperDrawer.classList.remove("open");
  drawerToggleBtn.classList.remove("is-active");
  galleryDock.classList.remove("active-focus");
  showWhisper(t("toastPureCanvas"), 2400);
});

// --- Tree Style & Backdrop ---
function syncTreeStyleUi() {
  const idx = Math.max(0, TREE_STYLES.indexOf(currentTreeStyle));
  const label = t(`treeStyles.${currentTreeStyle}`);
  if (treeStyleBtn) {
    treeStyleBtn.dataset.tip = t("tipTreeStyleCycle", { cur: idx + 1, name: label });
    treeStyleBtn.classList.toggle("is-active", currentTreeStyle === "stardust");
  }
  if (treeStyleSvg && TREE_STYLE_ICONS[currentTreeStyle]) {
    treeStyleSvg.innerHTML = TREE_STYLE_ICONS[currentTreeStyle];
  }
}

function applyTreeStyle(nextStyle, { silent = false } = {}) {
  const normalized = normalizeTreeStyle(nextStyle);
  const changed = normalized !== currentTreeStyle;
  currentTreeStyle = scene.setTreeStyle(normalized);
  syncTreeStyleUi();
  syncStylePresetBtnUi(false);
  try {
    localStorage.setItem("snowglobe_tree_style", currentTreeStyle);
  } catch {
    // ignore
  }
  if (typeof shareComposer !== "undefined" && shareComposer) {
    shareComposer.syncPreview();
  }
  if (!silent && changed) {
    audioEngine.playHangChime(currentTreeStyle === "stardust" ? 4 : 2);
    showWhisper(t("toastTreeStyleSwitched", { name: t(`treeStyles.${currentTreeStyle}`) }), 2200);
  }
}

if (treeStyleBtn) {
  treeStyleBtn.addEventListener("click", () => {
    applyTreeStyle(currentTreeStyle === "ribbon" ? "stardust" : "ribbon", { silent: false });
  });
}

function syncBackdropTooltip() {
  const item = BACKDROPS[currentBgIdx];
  quickBgBtn.dataset.tip = t("tipBgCycle", {
    cur: currentBgIdx + 1,
    total: BACKDROPS.length,
    name: t(`backdrops.${item.key}`),
  });
  if (typeof shareComposer !== "undefined" && shareComposer) {
    shareComposer.syncPreview();
  }
}

function preloadNextBackdrop() {
  if (navigator.connection?.saveData) return;
  scene.preloadBackdrop(BACKDROPS[(currentBgIdx + 1) % BACKDROPS.length].url);
}

function applyBackdropByIdx(idx, silent = false) {
  currentBgIdx = ((idx % BACKDROPS.length) + BACKDROPS.length) % BACKDROPS.length;
  const item = BACKDROPS[currentBgIdx];
  scene.setBackdrop(item.url);
  preloadNextBackdrop();
  syncBackdropTooltip();
  try {
    localStorage.setItem("snowglobe_bg_url", item.url);
  } catch {
    // ignore
  }
  if (!silent) {
    showWhisper(
      t("toastBgSwitched", {
        cur: currentBgIdx + 1,
        total: BACKDROPS.length,
        name: t(`backdrops.${item.key}`),
      }),
      2400
    );
  }
}

quickBgBtn.addEventListener("click", () => applyBackdropByIdx(currentBgIdx + 1, false));

// --- Share Card Composer ---
function resolveSelectedShareTrackId() {
  if (selectedShareTrackId === "bgm") return "bgm";
  const takes = takeVault.getTakes();
  if (selectedShareTrackId && takes.some((item) => item.id === selectedShareTrackId)) {
    return selectedShareTrackId;
  }
  const activeId = takeVault.getActiveTakeId();
  if (activeId && takes.some((item) => item.id === activeId)) {
    return activeId;
  }
  return audioEngine.accompanimentBuffer ? "" : "bgm";
}

const shareComposer = initShareComposer({
  getShareContext: () => {
    const takes = takeVault.getTakes();
    const resolvedTrackId = resolveSelectedShareTrackId();
    const selectedTake =
      resolvedTrackId && resolvedTrackId !== "bgm"
        ? takes.find((item) => item.id === resolvedTrackId) || null
        : null;
    const hasCustomAudio =
      resolvedTrackId !== "bgm" && Boolean(selectedTake || audioEngine.accompanimentBuffer);

    return {
      backdropIdx: currentBgIdx,
      backdropKey: BACKDROPS[currentBgIdx].key,
      treeStyle: currentTreeStyle,
      stampLevels: selectedTake ? { ...selectedTake.stampLevels } : { ...stampLevels },
      hasCustomAudio,
      includeVocal: false,
      takes: takes.map((item) => ({
        id: item.id,
        index: item.index,
        preset: item.preset,
        durationSec: item.durationSec,
      })),
      selectedTrackId: resolvedTrackId,
      selectTrack: async (trackId, opts = {}) => {
        selectedShareTrackId = trackId || "bgm";
        if (selectedShareTrackId === "bgm") {
          if (opts.play) {
            audioEngine.stopA2aMix();
            await playOpeningBgm(0.25);
          }
        } else {
          await activateTakeById(selectedShareTrackId, { autoPlay: Boolean(opts.play), toast: false });
        }
        shareComposer.syncPreview();
      },
      isAuditionPlaying: () => {
        const cur = resolveSelectedShareTrackId();
        return cur === "bgm" ? Boolean(audioEngine.bgmPlaying) : Boolean(audioEngine.a2aPlaying);
      },
      toggleAudition: async () => {
        const cur = resolveSelectedShareTrackId();
        if (cur === "bgm") {
          audioEngine.stopA2aMix();
          if (audioEngine.bgmPlaying) pauseOpeningBgm(0.18);
          else await playOpeningBgm(0.25);
          return;
        }
        if (takeVault.getActiveTakeId() !== cur) {
          await activateTakeById(cur, { autoPlay: true, toast: false });
          return;
        }
        if (!audioEngine.a2aPlaying) bgmCtrl.setUserPaused(true);
        toggleAccompaniment();
      },
      exportAudioBlob: async () => {
        const cur = resolveSelectedShareTrackId();
        if (cur === "bgm") return null;
        const tRec = cur ? takeVault.getTakeById(cur) : null;
        if (tRec && tRec.audioBytes) {
          return audioEngine.exportWavFromRawBytesAsync(tRec.audioBytes, tRec.contentType);
        }
        return audioEngine.exportA2aMixWavAsync();
      },
    };
  },
  onBeforeOpen: () => {
    whisperDrawer.classList.remove("open");
    drawerToggleBtn.classList.remove("is-active");
    galleryDock.classList.remove("active-focus");
  },
  onToast: showWhisper,
  onChime: (shift) => audioEngine.playHangChime(shift),
});

// --- i18n ---
function refreshAllLocalizedUi() {
  document.title = t("pageTitleMain");
  if (!humConfirmBar.hidden) humConfirmDur.textContent = t("humRecordedDur", { sec: humConfirmDur.dataset.seconds });
  syncLangPillUi(langSwitchBtn, getLang());
  renderStamps();
  syncReadouts();
  renderTakeSelectors();
  syncActionStates();
  syncBackdropTooltip();
  syncTreeStyleUi();
  syncStylePresetBtnUi(false);
  shareComposer.syncPreview();
  intro?.updateCopy();
}

langSwitchBtn.addEventListener("click", (e) => {
  e.stopPropagation();
  toggleLang();
  showWhisper(t("toastLangSwitched"), 1800);
});

onLangChange(() => refreshAllLocalizedUi());

// --- Canvas & Keyboard Shortcuts ---
stageCanvas.addEventListener("pointerdown", () => {
  if (whisperDrawer.classList.contains("open")) {
    whisperDrawer.classList.remove("open");
    drawerToggleBtn.classList.remove("is-active");
    galleryDock.classList.remove("active-focus");
  }
});

window.addEventListener("keydown", (e) => {
  if (e.code === "Escape") {
    if (shareComposer.isOpen()) {
      shareComposer.close();
      return;
    }
    if (!humConfirmBar.hidden) {
      cancelHumRecording();
      return;
    }
    document.body.classList.remove("pure-canvas");
    whisperDrawer.classList.remove("open");
    drawerToggleBtn.classList.remove("is-active");
    galleryDock.classList.remove("active-focus");
    return;
  }
  if (shareComposer.isOpen()) return;
  if (e.target.tagName === "INPUT" || e.target.tagName === "SELECT" || e.target.tagName === "TEXTAREA") return;

  if (e.code === "Space" && !e.target.closest("button")) {
    e.preventDefault();
    scene.toggleScatter();
    audioEngine.triggerShake();
  } else if (e.key === "t" || e.key === "T") {
    applyTreeStyle(currentTreeStyle === "ribbon" ? "stardust" : "ribbon", { silent: false });
  } else if (e.key === "h" || e.key === "H") {
    document.body.classList.toggle("pure-canvas");
  }
});

// --- Session Restore & Boot ---
async function restoreSavedSession() {
  try {
    const info = await takeVault.init();
    const savedInput = takeVault.getLastInputWav();
    if (savedInput && savedInput.bytes) {
      await audioEngine.restoreInputFromWavBytes(savedInput.bytes, {
        contentType: savedInput.contentType,
      });
    }
    const activeTake = takeVault.getActiveTake();
    if (activeTake && activeTake.audioBytes) {
      selectedShareTrackId = activeTake.id;
      await activateTakeById(activeTake.id, { autoPlay: false, toast: false });
      if (marauderOpenedOnce && !audioEngine.isRecording && !audioEngine.bgmPlaying) {
        showWhisper(t("toastTakesRestored", { count: info.takes.length }), 3200);
      }
    } else {
      renderTakeSelectors();
      syncActionStates();
    }
  } catch (err) {
    console.warn("[Snowglobe] Failed to restore saved session:", err);
  }
}

syncBackdropTooltip();
syncStyleState();
syncInitialParamsToEngine();
refreshAllLocalizedUi();
bgmCtrl.init("/static/assets/opening_jingle_bells_jazz.mp3");
bgmCtrl.tryAutoStart("page_load");
const backendStatus = audioEngine.probeBackend();
backendStatus.then(syncActionStates);
restoreSavedSession();

if (directAtelier) {
  const mEl = document.getElementById("marauderOverlay");
  if (mEl) mEl.style.display = "none";
  shareComposer.open({ initialView: "atelier", prefillSample: true });
} else {
  connectStudio({
    onInteract: () => bgmCtrl.tryAutoStart("marauder_wand"),
    onOpening: () => {
      bgmCtrl.tryAutoStart("marauder_open");
      preloadNextBackdrop();
    },
    onOpened: () => {
      marauderOpenedOnce = true;
      const activeTake = takeVault.getActiveTake();
      if (activeTake && audioEngine.accompanimentBuffer) {
        bgmCtrl.setUserPaused(true);
        playAccompaniment();
        showWhisper(t("toastTakesRestored", { count: takeVault.getTakes().length }), 3200);
        return;
      }
      bgmCtrl.tryAutoStart("marauder_opened");
      if (!audioEngine.isRecording && !audioEngine.accompanimentBuffer) {
        showWhisper(t("toastWelcomeHum"), 3600);
      }
    },
  });
}
