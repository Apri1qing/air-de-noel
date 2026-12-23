import { computeAnalyserEnergy } from "/static/shared.js?v=air16";

function decodeBase64DataUriToArrayBuffer(dataUri) {
  const commaIdx = dataUri.indexOf(",");
  if (commaIdx < 0) return null;
  const b64 = dataUri.slice(commaIdx + 1);
  const binStr = atob(b64);
  const len = binStr.length;
  const bytes = new Uint8Array(len);
  for (let i = 0; i < len; i++) {
    bytes[i] = binStr.charCodeAt(i);
  }
  return bytes.buffer;
}

export class ShareAudioPlayer {
  constructor(audioUrl) {
    this.audioUrl = audioUrl || "";
    this.isDataUri = this.audioUrl.startsWith("data:");
    this.ctx = null;
    this.gainNode = null;
    this.analyser = null;
    this.freqData = null;

    // HTTP streaming mode
    this.audioEl = null;
    this.mediaSource = null;

    // Offline playback keeps the decoded buffer for pause/resume.
    this.decodedBuffer = null;
    this.bufferSource = null;
    this.bufferStartTime = 0;
    this.bufferOffset = 0;

    this.isPlaying = false;
    this.baseVolume = 0.78;
    this._starting = null;
  }

  ensureContext() {
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      this.ctx = new AudioCtx();
      this.gainNode = this.ctx.createGain();
      this.gainNode.gain.value = 0.0001;

      this.analyser = this.ctx.createAnalyser();
      this.analyser.fftSize = 256;
      this.analyser.smoothingTimeConstant = 0.78;
      this.freqData = new Uint8Array(this.analyser.frequencyBinCount);

      this.gainNode.connect(this.analyser);
      this.analyser.connect(this.ctx.destination);
    }
    return this.ctx;
  }

  async _ensureDecodedBuffer() {
    if (this.decodedBuffer) return this.decodedBuffer;
    const bytes = decodeBase64DataUriToArrayBuffer(this.audioUrl);
    if (!bytes) return null;
    try {
      this.decodedBuffer = await this.ctx.decodeAudioData(bytes);
      return this.decodedBuffer;
    } catch (err) {
      console.warn("[ShareAudio] Falling back to HTMLAudio:", err);
      this.isDataUri = false;
      return null;
    }
  }

  _fadeIn(duration) {
    const now = this.ctx.currentTime;
    const gain = this.gainNode.gain;
    gain.cancelScheduledValues(now);
    gain.setValueAtTime(0.0001, now);
    gain.linearRampToValueAtTime(this.baseVolume, now + Math.max(0.05, duration));
  }

  _ensureMediaElement() {
    if (!this.audioEl) {
      const el = new Audio(this.audioUrl);
      el.loop = true;
      el.preload = "auto";
      el.playsInline = true;
      el.crossOrigin = "anonymous";
      this.audioEl = el;
    }
    if (!this.mediaSource) {
      try {
        this.mediaSource = this.ctx.createMediaElementSource(this.audioEl);
        this.mediaSource.connect(this.gainNode);
      } catch (err) {
        console.warn("[ShareAudio] MediaElementSource unavailable, using direct element output:", err);
      }
    }
  }

  async play(fadeInSec = 0.7) {
    if (!this.audioUrl || this.isPlaying) return this.isPlaying;
    // Autoplay may leave resume() pending until a fresh user gesture.
    if (this._starting) {
      if (this.ctx.state === "suspended") this.ctx.resume().catch(() => {});
      return this._starting;
    }
    this._starting = this._startPlayback(fadeInSec);
    try {
      return await this._starting;
    } finally {
      this._starting = null;
    }
  }

  async _startPlayback(fadeInSec) {
    try {
      this.ensureContext();
      if (this.ctx.state === "suspended") await this.ctx.resume();

      if (this.isDataUri) {
        const buf = await this._ensureDecodedBuffer();
        if (buf && this.ctx.state === "running") {
          const src = this.ctx.createBufferSource();
          src.buffer = buf;
          src.loop = true;
          src.connect(this.gainNode);

          const offset = buf.duration > 0.01 ? this.bufferOffset % buf.duration : 0;
          const now = this.ctx.currentTime;
          this._fadeIn(fadeInSec);
          src.start(now, offset);
          this.bufferSource = src;
          this.bufferStartTime = now - offset;
          this.isPlaying = true;
          console.info("[ShareAudio] Offline decoded holiday audio started");
          return true;
        }
        if (this.isDataUri) {
          return false;
        }
      }

      // HTTP streaming (or HTMLAudio fallback)
      this._ensureMediaElement();
      const now = this.ctx.currentTime;
      if (this.mediaSource) {
        this.gainNode.gain.cancelScheduledValues(now);
        this.gainNode.gain.setValueAtTime(0.0001, now);
      } else {
        this.audioEl.volume = this.baseVolume;
      }

      await this.audioEl.play();
      if (this.mediaSource && this.ctx.state !== "running") {
        this.audioEl.pause();
        return false;
      }
      if (this.mediaSource) this._fadeIn(fadeInSec);
      this.isPlaying = true;
      console.info("[ShareAudio] Shared holiday audio started");
      return true;
    } catch (err) {
      console.info(`[ShareAudio] Waiting for user gesture to unlock audio (${err?.name || err})`);
      this.isPlaying = false;
      return false;
    }
  }

  pause() {
    if (!this.isPlaying) return;
    this.isPlaying = false;

    if (this.bufferSource && this.ctx) {
      const elapsed = Math.max(0, this.ctx.currentTime - this.bufferStartTime);
      if (this.decodedBuffer && this.decodedBuffer.duration > 0.01) {
        this.bufferOffset = elapsed % this.decodedBuffer.duration;
      }
      try {
        this.bufferSource.stop();
        this.bufferSource.disconnect();
      } catch {
        // ignore
      }
      this.bufferSource = null;
    }

    if (this.audioEl) {
      this.audioEl.pause();
    }
    console.info("[ShareAudio] Shared holiday audio paused");
  }

  _playEffect(schedule) {
    try {
      const ctx = this.ensureContext();
      if (ctx.state === "suspended") ctx.resume().catch(() => {});
      schedule(ctx, ctx.currentTime);
    } catch (err) {
      console.warn("[ShareAudio] Sound effect unavailable:", err);
    }
  }

  playWaxUnsealSfx() {
    this._playEffect((ctx, now) => {
      playPaperNoise(ctx, now, {
        duration: 0.22, volume: 0.13, frequency: 1520, q: 1.2,
        envelope: (p) => Math.exp(-p * 4),
      });
      playChime(ctx, now + 0.03, [659.25, 987.77, 1318.51], {
        interval: 0.05, volume: 0.055, attack: 0.02, decay: 0.42, duration: 0.45,
      });
    });
  }

  playPostboxPrintSfx() {
    this._playEffect((ctx, now) => {
      // Feed pulses match the letter's CSS keyframes.
      const feedOffsets = [0.02, 0.28, 0.60, 0.94, 1.26];
      feedOffsets.forEach((offset, idx) => {
        const t0 = now + offset;
        playPaperNoise(ctx, t0, {
          duration: idx === feedOffsets.length - 1 ? 0.24 : 0.18,
          volume: 0.085, frequency: 1650 + idx * 140, q: 1.6,
          sweep: (freq, end) => freq.linearRampToValueAtTime(2450 + idx * 110, end),
          envelope: (p) => Math.sin(Math.PI * Math.min(1, p * 1.15)) * Math.exp(-p * 1.4),
        });

        // Subtle warm mechanical roller stepper thump
        const osc = ctx.createOscillator();
        const og = ctx.createGain();
        osc.type = "triangle";
        osc.frequency.setValueAtTime(195 + (idx % 2) * 22, t0);
        osc.frequency.exponentialRampToValueAtTime(110, t0 + 0.065);
        og.gain.setValueAtTime(0.042, t0);
        og.gain.exponentialRampToValueAtTime(0.0008, t0 + 0.07);
        osc.connect(og);
        og.connect(ctx.destination);
        osc.start(t0);
        osc.stop(t0 + 0.075);
      });
      playChime(ctx, now + 1.50, [783.99, 987.77, 1174.66, 1567.98], {
        interval: 0.055, volume: 0.068, attack: 0.025, decay: 0.56, duration: 0.60,
      });
    });
  }

  playPostboxRetractSfx() {
    this._playEffect((ctx, now) => {
      playPaperNoise(ctx, now, {
        duration: 0.34, volume: 0.07, frequency: 2600, q: 1.4,
        sweep: (freq, end) => freq.exponentialRampToValueAtTime(1150, end),
        envelope: (p) => Math.sin(Math.PI * p) * 0.85,
      });
    });
  }

  getEnergy() {
    if (!this.isPlaying) {
      return { bass: 0, mid: 0, treble: 0, rms: 0 };
    }
    return computeAnalyserEnergy(this.analyser, this.freqData);
  }
}

function playPaperNoise(ctx, start, { duration, volume, frequency, q, envelope, sweep }) {
  const buffer = ctx.createBuffer(1, Math.floor(ctx.sampleRate * duration), ctx.sampleRate);
  const samples = buffer.getChannelData(0);
  for (let i = 0; i < samples.length; i++) {
    samples[i] = (Math.random() * 2 - 1) * envelope(i / samples.length);
  }
  const noise = ctx.createBufferSource();
  noise.buffer = buffer;
  const filter = ctx.createBiquadFilter();
  filter.type = "bandpass";
  filter.frequency.setValueAtTime(frequency, start);
  sweep?.(filter.frequency, start + duration);
  filter.Q.value = q;
  const gain = ctx.createGain();
  gain.gain.setValueAtTime(volume, start);
  gain.gain.exponentialRampToValueAtTime(0.001, start + duration);
  noise.connect(filter);
  filter.connect(gain);
  gain.connect(ctx.destination);
  noise.start(start);
}

function playChime(ctx, start, notes, { interval, volume, attack, decay, duration }) {
  notes.forEach((frequency, i) => {
    const time = start + i * interval;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = "sine";
    osc.frequency.setValueAtTime(frequency, time);
    gain.gain.setValueAtTime(0.0008, time);
    gain.gain.exponentialRampToValueAtTime(volume, time + attack);
    gain.gain.exponentialRampToValueAtTime(0.0006, time + decay);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(time);
    osc.stop(time + duration);
  });
}
