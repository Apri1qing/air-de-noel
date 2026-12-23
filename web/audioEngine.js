import { computeAnalyserEnergy } from "./shared.js?v=air17";
import {
  encodeAudioBufferToWavBlob,
  encodeStereoWavBytes,
  finalizeSeamlessLoopStereo,
} from "./audio/wav.js";
import { extractHumNotesFromMono } from "./audio/humNotes.js";
import { renderPiano } from "./audio/piano.js?v=air12";

/**
 * Air de Noël Studio Audio Engine.
 * Pure instrumental loop playback & lossless 48kHz seamless WAV export.
 */

function isRiffWavBytes(buffer) {
  if (!buffer || buffer.byteLength < 12) return false;
  const view = new Uint8Array(buffer, 0, 12);
  return (
    view[0] === 0x52 && // R
    view[1] === 0x49 && // I
    view[2] === 0x46 && // F
    view[3] === 0x46 && // F
    view[8] === 0x57 && // W
    view[9] === 0x41 && // A
    view[10] === 0x56 && // V
    view[11] === 0x45 // E
  );
}

export class SnowglobeAudioEngine {
  constructor({ onStatus, onToast } = {}) {
    this.onStatus = onStatus || (() => {});
    this.onToast = onToast || (() => {});

    this.ctx = null;
    this.masterGain = null;
    this.analyser = null;
    this.freqData = null;

    this.volume = 0.82;
    this.cfgAudio = 2.0;
    this.weights = {};

    this.a2aReady = null;

    // Hum recording & preview state
    this.isRecording = false;
    this.micNode = null;
    this.recorderLoaded = false;
    this.inputBuffer = null;
    this.inputWavBlob = null;
    this.previewInputSource = null;
    this.previewMode = "";
    this._previewOnEnded = null;
    this._previewSeq = 0;
    this._pianoPreview = null;

    // Generated accompaniment loop state
    this.accompanimentBuffer = null;
    this.a2aPlaying = false;
    this.accSource = null;
    this.a2aBusNode = null;

    // Opening vintage jazz BGM state
    this.bgmUrl = "/static/assets/opening_jingle_bells_jazz.mp3";
    this.bgmAudioEl = null;
    this.bgmSourceNode = null;
    this.bgmGain = null;
    this.bgmPlaying = false;
    this.bgmLevel = 0.56;
    this.bgmFadeTimer = null;
    this._bgmStarting = null;
  }

  ensureContext({ resume = true } = {}) {
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      this.ctx = new AudioCtx({ sampleRate: 48000 });
      this.masterGain = this.ctx.createGain();
      this.masterGain.gain.value = this.volume;

      this.analyser = this.ctx.createAnalyser();
      this.analyser.fftSize = 256;
      this.analyser.smoothingTimeConstant = 0.78;
      this.freqData = new Uint8Array(this.analyser.frequencyBinCount);

      this.masterGain.connect(this.analyser);
      this.analyser.connect(this.ctx.destination);
    }
    if (resume && (this.ctx.state === "suspended" || this.ctx.state === "interrupted")) {
      this.ctx.resume().catch(() => {});
    }
  }

  _tr(key, vars, fallback) {
    if (typeof window !== "undefined" && window.SnowglobeI18n && typeof window.SnowglobeI18n.t === "function") {
      return window.SnowglobeI18n.t(key, vars);
    }
    return fallback || key;
  }

  setVolume(v) {
    this.volume = Math.max(0, Math.min(1, v));
    if (this.masterGain && this.ctx) {
      this.masterGain.gain.setTargetAtTime(this.volume, this.ctx.currentTime, 0.04);
    }
  }

  setCfgAudio(val) {
    this.cfgAudio = Math.max(0.4, Math.min(2.0, val));
  }

  updateWeights(weights) {
    this.weights = { ...(weights || {}) };
  }

  async probeBackend() {
    try {
      const res = await fetch("/api/status");
      if (!res.ok) return null;
      const data = await res.json();
      this.a2aReady = data.a2a_ready;
      if (this.a2aReady === false) {
        this.onToast(this._tr("audioFalKeyMissing", null, "请在服务端配置 FAL_KEY"));
      }
      this.onStatus({ mode: this.a2aReady ? "ready" : "offline", text: data.a2a_backend });
      return data;
    } catch {
      this.onStatus({ mode: "offline", text: "offline" });
      return null;
    }
  }

  getEnergy() {
    if (!this.analyser || !this.freqData || (!this.a2aPlaying && !this.bgmPlaying && !this.previewInputSource)) {
      return { bass: 0, mid: 0, treble: 0, rms: 0 };
    }
    return computeAnalyserEnergy(this.analyser, this.freqData);
  }

  // --- Opening Vintage Jazz BGM ---
  initOpeningBgm(url) {
    if (url) this.bgmUrl = url;
    if (!this.bgmAudioEl) {
      const el = new Audio();
      el.loop = true;
      el.preload = "metadata";
      el.crossOrigin = "anonymous";
      el.src = this.bgmUrl;
      this.bgmAudioEl = el;
    }
    return this.bgmAudioEl;
  }

  _ensureBgmGraph() {
    this.ensureContext({ resume: false });
    this.initOpeningBgm();
    if (!this.bgmSourceNode && this.bgmAudioEl && this.ctx) {
      this.bgmSourceNode = this.ctx.createMediaElementSource(this.bgmAudioEl);
      this.bgmGain = this.ctx.createGain();
      this.bgmGain.gain.value = 0.0;
      this.bgmSourceNode.connect(this.bgmGain);
      this.bgmGain.connect(this.masterGain);
    }
  }

  async startOpeningBgm({ fadeInSec = 0.75, allowWithAccompaniment = false } = {}) {
    if (this.isRecording || this.a2aPlaying || this.previewInputSource) return false;
    if (!allowWithAccompaniment && this.accompanimentBuffer) return false;
    // A mobile browser can leave the first resume() pending until a later gesture.
    if ((this.bgmPlaying || this._bgmStarting) && this.ctx.state === "running" && !this.bgmAudioEl.paused) {
      return this.bgmPlaying;
    }
    const attempt = Symbol();
    this._bgmStarting = attempt;
    try {
      this._ensureBgmGraph();
      if (this.bgmFadeTimer) {
        clearTimeout(this.bgmFadeTimer);
        this.bgmFadeTimer = null;
      }
      const now = this.ctx.currentTime;
      if (this.bgmGain) {
        this.bgmGain.gain.cancelScheduledValues(now);
        this.bgmGain.gain.setValueAtTime(Math.max(0.0001, this.bgmGain.gain.value), now);
      }

      const resumePromise = this.ctx.state === "running" ? undefined : this.ctx.resume();
      await Promise.all([resumePromise, this.bgmAudioEl.play()]);
      if (this._bgmStarting !== attempt) return false;

      if (this.ctx.state !== "running" || this.isRecording || this.a2aPlaying || this.previewInputSource) {
        this.bgmAudioEl.pause();
        if (this.bgmGain) this.bgmGain.gain.setValueAtTime(0, this.ctx.currentTime);
        this.bgmPlaying = false;
        return false;
      }

      const t = this.ctx.currentTime;
      if (this.bgmGain) {
        this.bgmGain.gain.cancelScheduledValues(t);
        this.bgmGain.gain.setValueAtTime(Math.max(0.0001, this.bgmGain.gain.value), t);
        this.bgmGain.gain.linearRampToValueAtTime(this.bgmLevel, t + Math.max(0.05, fadeInSec));
      }
      this.bgmPlaying = true;
      return true;
    } catch (err) {
      if (this._bgmStarting !== attempt) return false;
      console.info("[SnowglobeAudio] Opening BGM not started", err.name, this.ctx?.state);
      this.bgmPlaying = false;
      return false;
    } finally {
      if (this._bgmStarting === attempt) this._bgmStarting = null;
    }
  }

  stopOpeningBgm(fadeOutSec = 0.25, { resetTime = false } = {}) {
    this._bgmStarting = null;
    if (this.bgmFadeTimer) {
      clearTimeout(this.bgmFadeTimer);
      this.bgmFadeTimer = null;
    }
    this.bgmPlaying = false;
    if (!this.bgmAudioEl) return;

    if (this.bgmGain && this.ctx && fadeOutSec > 0.01 && !this.bgmAudioEl.paused) {
      const now = this.ctx.currentTime;
      this.bgmGain.gain.cancelScheduledValues(now);
      this.bgmGain.gain.setValueAtTime(Math.max(0.0001, this.bgmGain.gain.value), now);
      this.bgmGain.gain.linearRampToValueAtTime(0.0001, now + fadeOutSec);
      this.bgmFadeTimer = setTimeout(() => {
        this.bgmFadeTimer = null;
        if (!this.bgmPlaying && this.bgmAudioEl) {
          this.bgmAudioEl.pause();
          if (resetTime) this.bgmAudioEl.currentTime = 0;
          if (this.bgmGain && this.ctx) {
            this.bgmGain.gain.setValueAtTime(0, this.ctx.currentTime);
          }
        }
      }, Math.round(fadeOutSec * 1000) + 30);
    } else {
      this.bgmAudioEl.pause();
      if (resetTime) this.bgmAudioEl.currentTime = 0;
      if (this.bgmGain && this.ctx) {
        this.bgmGain.gain.cancelScheduledValues(this.ctx.currentTime);
        this.bgmGain.gain.setValueAtTime(0, this.ctx.currentTime);
      }
    }
  }

  // --- Interactive SFX ---
  playHangChime(pitchShift = 0) {
    this.ensureContext();
    const now = this.ctx.currentTime;
    const base = 880 * Math.pow(2, pitchShift / 12);
    [base, base * 1.25, base * 1.5].forEach((freq, idx) => {
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = "sine";
      osc.frequency.setValueAtTime(freq, now + idx * 0.045);
      gain.gain.setValueAtTime(0.001, now + idx * 0.045);
      gain.gain.exponentialRampToValueAtTime(0.11, now + idx * 0.045 + 0.015);
      gain.gain.exponentialRampToValueAtTime(0.0008, now + idx * 0.045 + 0.42);
      osc.connect(gain);
      gain.connect(this.masterGain);
      osc.start(now + idx * 0.045);
      osc.stop(now + idx * 0.045 + 0.45);
    });
  }

  playShakeWhoosh() {
    this.ensureContext();
    const now = this.ctx.currentTime;
    const dur = 0.55;
    const bufferSize = Math.floor(this.ctx.sampleRate * dur);
    const buffer = this.ctx.createBuffer(1, bufferSize, this.ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < bufferSize; i++) {
      data[i] = (Math.random() * 2 - 1) * Math.sin((i / bufferSize) * Math.PI);
    }
    const noise = this.ctx.createBufferSource();
    noise.buffer = buffer;

    const filter = this.ctx.createBiquadFilter();
    filter.type = "bandpass";
    filter.frequency.setValueAtTime(600, now);
    filter.frequency.exponentialRampToValueAtTime(3600, now + 0.25);
    filter.frequency.exponentialRampToValueAtTime(900, now + dur);
    filter.Q.value = 1.6;

    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0.18, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + dur);

    noise.connect(filter);
    filter.connect(gain);
    gain.connect(this.masterGain);
    noise.start(now);
  }

  triggerShake() {
    this.playShakeWhoosh();
  }

  // --- Hum Recording & Preview ---
  async startMicRecording() {
    this.ensureContext();
    this.stopOpeningBgm(0.04);
    this.stopA2aMix();
    this.stopInputPreview();
    if (!this.recorderLoaded) {
      await this.ctx.audioWorklet.addModule("/static/audio/micRecorder.js");
      this.recorderLoaded = true;
    }
    const stream = await navigator.mediaDevices.getUserMedia({
      audio: {
        echoCancellation: false,
        noiseSuppression: false,
        autoGainControl: false,
      },
    });
    try {
      const source = this.ctx.createMediaStreamSource(stream);
      const proc = new AudioWorkletNode(this.ctx, "mic-recorder", {
        channelCount: 1,
        channelCountMode: "explicit",
        numberOfOutputs: 0,
      });
      const take = new Promise(resolve => {
        proc.port.onmessage = event => resolve(event.data);
        proc.onprocessorerror = () => {
          console.error("[SnowglobeAudio] Microphone capture failed");
          resolve(null);
        };
      });
      source.connect(proc);
      this.micNode = { source, proc, stream, take };
      this.isRecording = true;
    } catch (err) {
      stream.getTracks().forEach(track => track.stop());
      throw err;
    }
  }

  async stopMicRecording() {
    if (!this.micNode) return null;
    const { source, proc, stream, take } = this.micNode;
    this.micNode = null;
    let merged;
    try {
      proc.port.postMessage("stop");
      merged = await take;
    } finally {
      stream.getTracks().forEach(track => track.stop());
      source.disconnect();
      proc.port.close();
      this.isRecording = false;
    }
    if (!merged) throw new Error("AudioWorklet processor error");
    if (!merged.length) return null;
    const sampleRate = this.ctx.sampleRate;
    console.info(`[SnowglobeAudio] Captured ${merged.length} frames at ${sampleRate} Hz`);

    // Smooth start/end edges to remove click transients
    const fadeIn = Math.min(Math.floor(sampleRate * 0.05), Math.floor(merged.length / 4));
    for (let i = 0; i < fadeIn; i++) {
      merged[i] *= 0.5 * (1.0 - Math.cos((Math.PI * i) / Math.max(1, fadeIn)));
    }
    const fadeOut = Math.min(Math.floor(sampleRate * 0.06), Math.floor(merged.length / 4));
    for (let i = 0; i < fadeOut; i++) {
      const idx = merged.length - 1 - i;
      merged[idx] *= 0.5 * (1.0 - Math.cos((Math.PI * i) / Math.max(1, fadeOut)));
    }

    // Normalize by 80th-percentile 40ms frame RMS toward ~0.14
    const frameSize = Math.max(256, Math.round(sampleRate * 0.04));
    const nFrames = Math.floor(merged.length / frameSize);
    let activeRms = 0;
    if (nFrames >= 1) {
      const frameRmsList = [];
      for (let f = 0; f < nFrames; f++) {
        let sumSq = 0;
        const start = f * frameSize;
        for (let k = 0; k < frameSize; k++) {
          const s = merged[start + k];
          sumSq += s * s;
        }
        frameRmsList.push(Math.sqrt(sumSq / frameSize));
      }
      frameRmsList.sort((a, b) => a - b);
      activeRms = frameRmsList[Math.min(frameRmsList.length - 1, Math.floor(frameRmsList.length * 0.8))];
    } else {
      let sumSq = 0;
      for (let i = 0; i < merged.length; i++) sumSq += merged[i] * merged[i];
      activeRms = Math.sqrt(sumSq / merged.length);
    }

    if (activeRms > 0.0015) {
      let peak = 0;
      for (let i = 0; i < merged.length; i++) {
        const a = Math.abs(merged[i]);
        if (a > peak) peak = a;
      }
      const desiredGain = Math.min(8.0, Math.max(0.5, 0.14 / activeRms));
      const peakCap = 0.96 / Math.max(peak, 1e-6);
      const gain = Math.min(desiredGain, peakCap);
      for (let i = 0; i < merged.length; i++) {
        merged[i] = Math.max(-0.98, Math.min(0.98, merged[i] * gain));
      }
    }

    const buf = this.ctx.createBuffer(2, merged.length, sampleRate);
    buf.getChannelData(0).set(merged);
    buf.getChannelData(1).set(merged);
    this.setInputRecording(buf, encodeAudioBufferToWavBlob(buf));
    return { duration: buf.duration };
  }

  async _ensureInputBuffer() {
    if (!this.inputBuffer && this.inputWavBlob) {
      this.ensureContext();
      const raw = await this.inputWavBlob.arrayBuffer();
      this.inputBuffer = await this.ctx.decodeAudioData(raw.slice(0));
    }
    return this.inputBuffer;
  }

  async playInputPreview(onEnded, mode = "raw") {
    this.stopInputPreview();
    const seq = this._previewSeq;
    const input = await this._ensureInputBuffer();
    if (!input || seq !== this._previewSeq) return { ok: false };
    this.ensureContext();
    let buf = input;
    if (mode === "piano") {
      if (!this._pianoPreview) {
        const left = input.getChannelData(0);
        const right = input.numberOfChannels > 1 ? input.getChannelData(1) : left;
        const mono = left.map((sample, i) => (sample + right[i]) * 0.5);
        const notes = extractHumNotesFromMono(mono, input.sampleRate);
        const piano = renderPiano(notes);
        const buffer = this.ctx.createBuffer(2, piano.left.length, piano.sampleRate);
        buffer.getChannelData(0).set(piano.left);
        buffer.getChannelData(1).set(piano.right);
        this._pianoPreview = buffer;
        console.info(`[SnowglobeAudio] Piano preview: ${notes.length} notes, ${buffer.duration.toFixed(2)}s`);
      }
      buf = this._pianoPreview;
    }
    this.stopA2aMix();
    this.stopOpeningBgm(0.06);
    const src = this.ctx.createBufferSource();
    src.buffer = buf;
    src.connect(this.masterGain);
    this.previewInputSource = src;
    this.previewMode = mode;
    this._previewOnEnded = typeof onEnded === "function" ? onEnded : null;
    src.onended = () => {
      if (this.previewInputSource === src) this._finishInputPreview();
    };
    src.start(0);
    return { ok: true, mode, duration: buf.duration };
  }

  _finishInputPreview() {
    this.previewInputSource = null;
    this.previewMode = "";
    const cb = this._previewOnEnded;
    this._previewOnEnded = null;
    if (cb) cb();
  }

  stopInputPreview() {
    this._previewSeq++;
    const src = this.previewInputSource;
    if (!src) return;
    src.onended = null;
    try {
      src.stop();
      src.disconnect();
    } catch {
      // ignore
    }
    this._finishInputPreview();
  }

  setInputRecording(buffer, blob) {
    this.stopInputPreview();
    this.inputBuffer = buffer;
    this.inputWavBlob = blob;
    this._pianoPreview = null;
  }

  async loadAudioFile(file) {
    this.ensureContext();
    this.stopA2aMix();
    const arrayBuf = await file.arrayBuffer();
    const decoded = await this.ctx.decodeAudioData(arrayBuf);
    const maxFrames = Math.min(decoded.length, Math.floor(decoded.sampleRate * 10));
    const trimmed = this.ctx.createBuffer(
      Math.min(2, decoded.numberOfChannels),
      maxFrames,
      decoded.sampleRate
    );
    for (let ch = 0; ch < trimmed.numberOfChannels; ch++) {
      trimmed.getChannelData(ch).set(decoded.getChannelData(ch).subarray(0, maxFrames));
    }
    this.setInputRecording(trimmed, encodeAudioBufferToWavBlob(trimmed));
    return { duration: trimmed.duration, name: file.name };
  }

  async loadAccompanimentFromBytes(arrayBuffer) {
    if (!arrayBuffer) return null;
    this.ensureContext();
    const decoded = await this.ctx.decodeAudioData(arrayBuffer.slice(0));
    this.accompanimentBuffer = decoded;
    return { duration: decoded.duration };
  }

  async restoreInputFromWavBytes(arrayBuffer, meta = {}) {
    if (!arrayBuffer) return null;
    const bytesCopy = arrayBuffer.slice(0);
    this.inputWavBlob = new Blob([bytesCopy], { type: meta.contentType || "audio/wav" });
    this._pianoPreview = null;
    try {
      this.ensureContext();
      const decoded = await this.ctx.decodeAudioData(bytesCopy.slice(0));
      this.inputBuffer = decoded;
      return { duration: decoded.duration };
    } catch (err) {
      console.warn("[SnowglobeAudio] Failed to restore input WAV bytes:", err);
      return null;
    }
  }

  async generateAccompaniment({ weights, cfgAudio, preset } = {}) {
    if (this.a2aReady === false) {
      throw new Error(this._tr("audioFalKeyMissing", null, "请在服务端配置 FAL_KEY"));
    }
    if (!this.inputWavBlob) {
      throw new Error(this._tr("audioNeedInput", null, "请先麦克风哼唱或上传一段音频"));
    }
    this.ensureContext();
    const ca = cfgAudio !== undefined ? cfgAudio : this.cfgAudio;
    const params = new URLSearchParams({ cfg_audio: String(ca) });
    if (preset) params.set("preset", preset);
    const url = `/api/accompany?${params}`;
    const reqHeaders = {
      "Content-Type": "audio/wav",
      "X-Mix-Weights": JSON.stringify(weights || this.weights || {}),
    };

    const res = await fetch(url, {
      method: "POST",
      headers: reqHeaders,
      body: this.inputWavBlob,
    });
    if (!res.ok) {
      let msg = this._tr("audioGenHttpFail", { status: res.status }, `生成失败 (${res.status})`);
      try {
        const err = await res.json();
        if (err.error) msg = err.error;
      } catch {
        // ignore
      }
      throw new Error(msg);
    }

    const genMs = res.headers.get("X-Gen-Ms") || "?";
    const rawBytes = await res.arrayBuffer();
    const decoded = await this.ctx.decodeAudioData(rawBytes.slice(0));
    let savedBytes = rawBytes;
    let finalBuf = decoded;
    if (res.headers.get("X-Seamless-Loop") !== "1") {
      const left = decoded.getChannelData(0);
      const right = decoded.numberOfChannels > 1 ? decoded.getChannelData(1) : left;
      const fin = finalizeSeamlessLoopStereo(left, right, decoded.sampleRate);
      finalBuf = this.ctx.createBuffer(2, fin.left.length, fin.sampleRate);
      finalBuf.getChannelData(0).set(fin.left);
      finalBuf.getChannelData(1).set(fin.right);
      savedBytes = encodeStereoWavBytes(fin.left, fin.right, fin.sampleRate);
    }
    this.accompanimentBuffer = finalBuf;
    return {
      genMs,
      duration: finalBuf.duration,
      audioBytes: savedBytes,
      contentType: "audio/wav",
    };
  }

  // --- Pure Instrumental Loop Playback & Lossless Export ---
  playA2aMix() {
    if (!this.accompanimentBuffer) return false;
    this.ensureContext();
    this.stopOpeningBgm(0.15);
    this.stopInputPreview();
    this.stopA2aMix();

    const busComp = this.ctx.createDynamicsCompressor();
    busComp.threshold.value = -14;
    busComp.knee.value = 12;
    busComp.ratio.value = 2.5;
    busComp.attack.value = 0.015;
    busComp.release.value = 0.18;
    busComp.connect(this.masterGain);

    const srcAcc = this.ctx.createBufferSource();
    srcAcc.buffer = this.accompanimentBuffer;
    srcAcc.loop = true;
    srcAcc.connect(busComp);
    srcAcc.start(this.ctx.currentTime + 0.03, 0);

    this.a2aBusNode = busComp;
    this.accSource = srcAcc;
    this.a2aPlaying = true;
    return true;
  }

  stopA2aMix() {
    this.a2aPlaying = false;
    if (this.accSource) {
      try {
        this.accSource.stop();
        this.accSource.disconnect();
      } catch {
        // ignore
      }
      this.accSource = null;
    }
    if (this.a2aBusNode) {
      try {
        this.a2aBusNode.disconnect();
      } catch {
        // ignore
      }
      this.a2aBusNode = null;
    }
  }

  async exportWavFromRawBytesAsync(arrayBuffer, contentType = "audio/wav") {
    if (!arrayBuffer) return null;
    if (isRiffWavBytes(arrayBuffer)) {
      return new Blob([arrayBuffer.slice(0)], { type: "audio/wav" });
    }
    try {
      this.ensureContext();
      const decoded = await this.ctx.decodeAudioData(arrayBuffer.slice(0));
      return encodeAudioBufferToWavBlob(decoded);
    } catch (err) {
      console.warn("[SnowglobeAudio] Failed to decode raw take bytes, falling back to original blob:", err);
      return new Blob([arrayBuffer.slice(0)], { type: contentType || "audio/wav" });
    }
  }

  async exportA2aMixWavAsync(overrideBuffer = null) {
    const targetBuf = overrideBuffer || this.accompanimentBuffer;
    if (!targetBuf) return null;
    return encodeAudioBufferToWavBlob(targetBuf);
  }

  exportA2aMixWav(overrideBuffer = null) {
    const targetBuf = overrideBuffer || this.accompanimentBuffer;
    if (!targetBuf) return null;
    return encodeAudioBufferToWavBlob(targetBuf);
  }
}

if (typeof window !== "undefined") {
  window.SnowglobeAudioEngine = SnowglobeAudioEngine;
}
