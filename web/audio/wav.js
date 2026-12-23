const DEFAULT_SR = 48000;

/**
 * Encode stereo Float32Arrays to 16-bit PCM WAV ArrayBuffer.
 */
export function encodeStereoWavBytes(left, right, sampleRate = DEFAULT_SR) {
  const length = Math.min(left.length, right ? right.length : left.length);
  const rArr = right || left;
  const numCh = 2;
  const dataSize = length * numCh * 2;
  const buffer = new ArrayBuffer(44 + dataSize);
  const view = new DataView(buffer);

  const writeStr = (off, str) => {
    for (let i = 0; i < str.length; i++) view.setUint8(off + i, str.charCodeAt(i));
  };
  writeStr(0, "RIFF");
  view.setUint32(4, 36 + dataSize, true);
  writeStr(8, "WAVE");
  writeStr(12, "fmt ");
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, numCh, true);
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * numCh * 2, true);
  view.setUint16(32, numCh * 2, true);
  view.setUint16(34, 16, true);
  writeStr(36, "data");
  view.setUint32(40, dataSize, true);

  let offset = 44;
  for (let i = 0; i < length; i++) {
    const l = Math.max(-1, Math.min(1, left[i]));
    const r = Math.max(-1, Math.min(1, rArr[i]));
    view.setInt16(offset, l < 0 ? l * 0x8000 : l * 0x7fff, true);
    view.setInt16(offset + 2, r < 0 ? r * 0x8000 : r * 0x7fff, true);
    offset += 4;
  }
  return buffer;
}

export function encodeAudioBufferToWavBlob(audioBuffer) {
  const left = audioBuffer.getChannelData(0);
  const right = audioBuffer.numberOfChannels > 1 ? audioBuffer.getChannelData(1) : left;
  return new Blob([encodeStereoWavBytes(left, right, audioBuffer.sampleRate)], { type: "audio/wav" });
}

/**
 * Fold tail onto head with equal-power cosine crossfade + pure linear peak-safe gain (no tanh).
 */
export function finalizeSeamlessLoopStereo(
  leftIn,
  rightIn,
  sampleRate,
  { crossfadeSec = 0.55, targetPeak = 0.85, maxGain = 2.8 } = {}
) {
  const nRaw = Math.min(leftIn.length, rightIn ? rightIn.length : leftIn.length);
  const rSrc = rightIn || leftIn;
  let i0 = 0;
  let i1 = nRaw;

  if (nRaw > 0) {
    let peak = 0;
    for (let i = 0; i < nRaw; i++) {
      const m = Math.max(Math.abs(leftIn[i]), Math.abs(rSrc[i]));
      if (m > peak) peak = m;
    }
    if (peak > 1e-4) {
      const gate = peak * 0.02;
      let first = -1;
      let last = -1;
      for (let i = 0; i < nRaw; i++) {
        if (Math.max(Math.abs(leftIn[i]), Math.abs(rSrc[i])) > gate) {
          first = i;
          break;
        }
      }
      for (let i = nRaw - 1; i >= 0; i--) {
        if (Math.max(Math.abs(leftIn[i]), Math.abs(rSrc[i])) > gate) {
          last = i;
          break;
        }
      }
      if (first >= 0 && last > first) {
        const pad = Math.floor(0.03 * sampleRate);
        const s0 = Math.max(0, first - pad);
        const s1 = Math.min(nRaw, last + pad);
        if (s1 - s0 > Math.floor(2.0 * sampleRate)) {
          i0 = s0;
          i1 = s1;
        }
      }
    }
  }

  const trimmedLen = Math.max(0, i1 - i0);
  let left;
  let right;

  if (trimmedLen > 16) {
    const xf = Math.min(Math.floor(crossfadeSec * sampleRate), Math.floor(trimmedLen / 5));
    if (xf > 16) {
      const bodyLen = trimmedLen - xf;
      left = leftIn.slice(i0, i0 + bodyLen);
      right = rSrc.slice(i0, i0 + bodyLen);
      const tailStart = i0 + bodyLen;
      for (let i = 0; i < xf; i++) {
        const t = i / xf;
        const fadeIn = Math.sin(0.5 * Math.PI * t);
        const fadeOut = Math.cos(0.5 * Math.PI * t);
        left[i] = left[i] * fadeIn + leftIn[tailStart + i] * fadeOut;
        right[i] = right[i] * fadeIn + rSrc[tailStart + i] * fadeOut;
      }
    } else {
      left = leftIn.slice(i0, i1);
      right = rSrc.slice(i0, i1);
    }
  } else {
    left = leftIn.slice(i0, i1);
    right = rSrc.slice(i0, i1);
  }

  if (left.length > 0) {
    let peak = 0;
    for (let i = 0; i < left.length; i++) {
      const al = Math.abs(left[i]);
      const ar = Math.abs(right[i]);
      if (al > peak) peak = al;
      if (ar > peak) peak = ar;
    }
    const gain = peak > 1e-4 ? Math.min(maxGain, targetPeak / peak) : 1.0;
    for (let i = 0; i < left.length; i++) {
      left[i] = Math.max(-0.96, Math.min(0.96, left[i] * gain));
      right[i] = Math.max(-0.96, Math.min(0.96, right[i] * gain));
    }
  }

  return { left, right, sampleRate };
}
