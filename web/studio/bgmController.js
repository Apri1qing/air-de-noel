/**
 * Opening vintage jazz BGM autoplay, first-gesture unlock, and focus resume controller.
 */

export function createBgmController({ audioEngine, shouldBlockAutoplay, onPlayVisual }) {
  let userPaused = false;
  let unlockAttached = false;

  function isBlocked() {
    return (
      userPaused ||
      audioEngine.isRecording ||
      audioEngine.previewInputSource ||
      audioEngine.accompanimentBuffer ||
      (typeof shouldBlockAutoplay === "function" && shouldBlockAutoplay())
    );
  }

  async function tryAutoStart(reason = "gesture") {
    if (audioEngine.bgmPlaying || isBlocked()) return false;
    const ok = await audioEngine.startOpeningBgm({
      fadeInSec: reason === "page_load" ? 0.9 : 0.7,
    });
    if (ok) {
      console.info(`[Snowglobe] Opening BGM started (source: ${reason})`);
      if (onPlayVisual) onPlayVisual(true);
      detachUnlockListeners();
    }
    return ok;
  }

  function onFirstGesture(e) {
    if (
      e &&
      e.target &&
      e.target.closest &&
      e.target.closest("#playBtn, #recBtn, #langSwitchBtn, #humPreviewBtn, #drawerRawHumBtn")
    ) {
      return;
    }
    tryAutoStart("first_gesture");
  }

  function attachUnlockListeners() {
    if (unlockAttached) return;
    unlockAttached = true;
    window.addEventListener("pointerdown", onFirstGesture, { passive: true, capture: true });
    window.addEventListener("keydown", onFirstGesture, { passive: true, capture: true });
    window.addEventListener("touchend", onFirstGesture, { passive: true, capture: true });
  }

  function detachUnlockListeners() {
    if (!unlockAttached) return;
    unlockAttached = false;
    window.removeEventListener("pointerdown", onFirstGesture, { capture: true });
    window.removeEventListener("keydown", onFirstGesture, { capture: true });
    window.removeEventListener("touchend", onFirstGesture, { capture: true });
  }

  function resumeAfterFocus() {
    if (isBlocked()) return;
    if (audioEngine.ctx && audioEngine.ctx.state === "suspended") {
      audioEngine.ctx.resume().catch(() => {});
    }
    if (audioEngine.bgmPlaying && audioEngine.bgmAudioEl && audioEngine.bgmAudioEl.paused) {
      audioEngine.bgmAudioEl.play().catch(() => {});
    }
  }

  window.addEventListener("focus", resumeAfterFocus);
  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "visible") resumeAfterFocus();
  });

  return {
    init(bgmUrl) {
      audioEngine.initOpeningBgm(bgmUrl);
      attachUnlockListeners();
    },
    tryAutoStart,
    setUserPaused(paused) {
      userPaused = Boolean(paused);
    },
    isUserPaused: () => userPaused,
  };
}
