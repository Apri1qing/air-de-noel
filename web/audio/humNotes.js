const ANALYSIS_SR = 16000;

function hzToMidi(hz) {
  return 69.0 + 12.0 * Math.log2(hz / 440.0);
}

function percentile(values, pct) {
  if (!values || values.length === 0) return 0;
  const sorted = Array.from(values).sort((a, b) => a - b);
  const idx = Math.min(sorted.length - 1, Math.max(0, Math.floor((pct / 100) * sorted.length)));
  return sorted[idx];
}

function resampleLinearMono(samples, fromSr, toSr) {
  if (fromSr === toSr || samples.length === 0) return samples;
  const outLen = Math.max(1, Math.round((samples.length * toSr) / fromSr));
  const out = new Float32Array(outLen);
  const step = (samples.length - 1) / Math.max(1, outLen - 1);
  for (let i = 0; i < outLen; i++) {
    const pos = i * step;
    const i0 = Math.floor(pos);
    const i1 = Math.min(samples.length - 1, i0 + 1);
    const frac = pos - i0;
    out[i] = samples[i0] * (1.0 - frac) + samples[i1] * frac;
  }
  return out;
}

// Estimate tuning on a circle: +49 and -49 cents are nearly the same
// offset. Give each pitch group one vote, even in repeated-note phrases.
function tuneNotes(notes) {
  const groups = [];
  for (const note of [...notes].sort((a, b) => a.midi - b.midi)) {
    if (!groups.length || note.midi - groups.at(-1)[0].midi > 0.95) groups.push([]);
    groups.at(-1).push(note);
  }
  const centers = groups.map(group => {
    const mid = Math.floor(group.length / 2);
    return (group[mid].midi + group[group.length - 1 - mid].midi) / 2;
  });
  let x = 0, y = 0;
  for (const pitch of centers) {
    x += Math.cos(2 * Math.PI * pitch);
    y += Math.sin(2 * Math.PI * pitch);
  }
  const offset = Math.atan2(y, x) / (2 * Math.PI);
  groups.forEach((group, i) => {
    for (const note of group) note.midi = Math.round(centers[i] - offset);
  });
}

/**
 * Extract discrete notes for piano preview from a mono Float32Array via YIN pitch tracking.
 */
export function extractHumNotesFromMono(monoSamples, sampleRate) {
  const y = resampleLinearMono(monoSamples, sampleRate, ANALYSIS_SR);
  const win = 512;
  const hop = 160; // 10ms
  const tauMin = 15; // ~1066 Hz (C6)
  const tauMax = 164; // ~97.5 Hz (G2)
  const diffLen = tauMax + 1;

  if (y.length < win + tauMax) {
    throw new Error("NO_PITCH_DETECTED");
  }

  const nFrames = Math.floor((y.length - win - tauMax) / hop) + 1;
  const f0 = new Float32Array(nFrames);
  const rms = new Float32Array(nFrames);
  const times = new Float32Array(nFrames);
  const diff = new Float32Array(diffLen);
  const cmndf = new Float32Array(diffLen);

  for (let f = 0; f < nFrames; f++) {
    const start = f * hop;
    times[f] = (start + win * 0.5) / ANALYSIS_SR;

    let sumSq = 0;
    for (let j = 0; j < win; j++) {
      const s = y[start + j];
      sumSq += s * s;
    }
    rms[f] = Math.sqrt(sumSq / win);

    diff[0] = 0;
    for (let tau = 1; tau <= tauMax; tau++) {
      let acc = 0;
      for (let j = 0; j < win; j++) {
        const d = y[start + j] - y[start + j + tau];
        acc += d * d;
      }
      diff[tau] = acc;
    }

    cmndf[0] = 1;
    let runningSum = 0;
    for (let tau = 1; tau <= tauMax; tau++) {
      runningSum += diff[tau];
      cmndf[tau] = runningSum > 1e-12 ? (diff[tau] * tau) / runningSum : 1;
    }

    let bestTau = -1;
    for (let tau = tauMin; tau <= tauMax; tau++) {
      if (cmndf[tau] < 0.22) {
        while (tau + 1 <= tauMax && cmndf[tau + 1] < cmndf[tau]) {
          tau++;
        }
        bestTau = tau;
        break;
      }
    }
    if (bestTau < 0) {
      let minVal = 0.35;
      for (let tau = tauMin; tau <= tauMax; tau++) {
        if (cmndf[tau] < minVal) {
          minVal = cmndf[tau];
          bestTau = tau;
        }
      }
    }

    if (bestTau >= tauMin && bestTau <= tauMax) {
      let refined = bestTau;
      if (bestTau > 1 && bestTau < tauMax) {
        const x0 = cmndf[bestTau - 1];
        const x1 = cmndf[bestTau];
        const x2 = cmndf[bestTau + 1];
        const denom = 2 * (x0 - 2 * x1 + x2);
        if (Math.abs(denom) > 1e-9) {
          const shift = (x0 - x2) / denom;
          if (Math.abs(shift) < 1) refined = bestTau + shift;
        }
      }
      f0[f] = ANALYSIS_SR / refined;
    } else {
      f0[f] = NaN;
    }
  }

  // 1. Adaptive voiced gate (blocks breath noise & room floor)
  const p30 = percentile(rms, 30);
  const p95 = percentile(rms, 95);
  const thresh = Math.max(1e-4, p30 * 0.8, p95 * 0.14);
  const rawMidi = new Float32Array(nFrames);
  const validMidi = [];
  for (let f = 0; f < nFrames; f++) {
    if (Number.isFinite(f0[f]) && rms[f] > thresh) {
      const m = hzToMidi(f0[f]);
      rawMidi[f] = m;
      validMidi.push(m);
    } else {
      rawMidi[f] = NaN;
    }
  }
  if (validMidi.length === 0) {
    throw new Error("NO_PITCH_DETECTED");
  }

  const globalMed = percentile(validMidi, 50);
  for (let f = 0; f < nFrames; f++) {
    if (!Number.isFinite(rawMidi[f]) || Math.abs(rawMidi[f] - globalMed) > 10.0) {
      rawMidi[f] = NaN;
    }
  }

  // 2. 5-frame median filter (suppresses 1-2 frame consonant & octave spikes)
  const medMidi = new Float32Array(nFrames);
  for (let f = 0; f < nFrames; f++) {
    if (!Number.isFinite(rawMidi[f])) {
      medMidi[f] = NaN;
      continue;
    }
    const vals = [];
    for (let k = Math.max(0, f - 2); k <= Math.min(nFrames - 1, f + 2); k++) {
      if (Number.isFinite(rawMidi[k])) vals.push(rawMidi[k]);
    }
    vals.sort((a, b) => a - b);
    medMidi[f] = vals[Math.floor(vals.length / 2)];
  }

  // 3. 9-frame (~90ms ≈ half vibrato cycle) conditional moving average
  const smoothMidi = new Float32Array(nFrames);
  for (let f = 0; f < nFrames; f++) {
    if (!Number.isFinite(medMidi[f])) {
      smoothMidi[f] = NaN;
      continue;
    }
    let sum = 0;
    let cnt = 0;
    for (let k = Math.max(0, f - 4); k <= Math.min(nFrames - 1, f + 4); k++) {
      if (Number.isFinite(medMidi[k]) && Math.abs(medMidi[k] - medMidi[f]) <= 1.4) {
        sum += medMidi[k];
        cnt++;
      }
    }
    smoothMidi[f] = cnt > 0 ? sum / cnt : medMidi[f];
  }

  // Use the settled portion of each syllable, away from scoops and releases.
  const notes = [];
  const emit = (start, end) => {
    const length = end - start;
    if (!length) return;
    if (length < 6) {
      // A short voiced tail after a dropout can belong to the preceding note.
      const prev = notes.at(-1);
      if (
        prev && times[start] - prev.end <= 0.09 &&
        Math.abs(prev.midi - percentile(smoothMidi.subarray(start, end), 50)) < 0.75
      ) {
        prev.end = times[end - 1] + 0.01;
      }
      return;
    }
    const core = smoothMidi.subarray(start + Math.floor(length * 0.35), start + Math.ceil(length * 0.84));
    const peak = Math.max(...rms.subarray(start, end));
    notes.push({
      start: times[start],
      end: times[end - 1] + 0.01,
      midi: percentile(core, 50),
      velocity: Math.floor(58 + 35 * Math.min(1, peak / p95)),
    });
  };

  const splitLegato = (start, end) => {
    // Require settled pitches on both sides of a step. Sliding through a
    // semitone boundary alone is not a new attack.
    const window = 10; // 100 ms on each side, allowing 20 ms of transition
    for (let i = start + window; i <= end - window; i++) {
      const before = smoothMidi.subarray(i - window, i);
      const after = smoothMidi.subarray(i, i + window);
      const from = percentile(before, 50);
      const to = percentile(after, 50);
      const step = Math.abs(to - from);
      if (step < 0.8) continue;
      // Small steps need a sustained first pitch to distinguish a note from an onset glide.
      if (step < 1.5 && i - start < 20) continue;
      if (Math.abs(smoothMidi[i] - to) > Math.abs(smoothMidi[i] - from)) continue;
      const settled = (frames, pitch) => frames.filter(p => Math.abs(p - pitch) < 0.4).length >= 8;
      if (!settled(before, from) || !settled(after, to)) continue;
      emit(start, i);
      start = i;
      i += window - 1;
    }
    emit(start, end);
  };

  // A renewed attack can be quieter than the first one. Locate the rise
  // relative to the local valley rather than the peak of the entire phrase.
  const splitSyllables = (start, end) => {
    for (let i = start + 10; i <= end - 6; i++) {
      if (rms[i] > rms[i - 1] || rms[i] >= rms[i + 1]) continue;
      const before = Math.max(...rms.subarray(Math.max(start, i - 20), i));
      const peak = Math.max(...rms.subarray(i, Math.min(end, i + 11)));
      if (peak < 1.6 * rms[i] || before < 1.15 * rms[i]) continue;
      let onset = i;
      while (rms[onset + 1] < rms[i] + 0.25 * (peak - rms[i])) onset++;
      splitLegato(start, onset);
      start = onset;
      i = start + 9;
    }
    splitLegato(start, end);
  };

  let start = 0;
  for (let i = 0; i < nFrames; i++) {
    if (Number.isFinite(smoothMidi[i])) continue;
    const left = smoothMidi[i - 1];
    const right = smoothMidi[i + 1];
    if (Math.abs(left - right) < 0.75) {
      smoothMidi[i] = (left + right) / 2;
      continue;
    }
    splitSyllables(start, i);
    start = i + 1;
  }
  splitSyllables(start, nFrames);
  if (!notes.length) throw new Error("NO_PITCH_DETECTED");

  tuneNotes(notes);
  for (let i = 1; i < notes.length; i++) {
    const prev = notes[i - 1];
    prev.end = Math.min(prev.end, notes[i].start - 0.022);
  }
  return notes;
}
