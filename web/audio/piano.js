export function renderPiano(notes, sr = 48000) {
  const frames = Math.floor((notes.at(-1).end + 1.2) * sr);
  const left = new Float32Array(frames);
  const right = new Float32Array(frames);
  const partials = [1, 0.41, 0.225, 0.17, 0.18, 0.11, 0.075, 0.125, 0.019, 0.045, 0.017, 0.012];
  let state = 232209; // Reproducible hammer noise across replays.
  for (const { start, end, midi: key, velocity } of notes) {
    const hz = 440 * 2 ** ((key - 69) / 12);
    const level = (velocity / 85) ** 1.65;
    const begin = Math.round(start * sr);
    const held = end - start;
    const n = Math.min(frames - begin, Math.ceil((held + 0.52) * sr));
    const pan = Math.max(-0.28, Math.min(0.28, (key - 64) * 0.014));
    const stiffness = 0.00022 * (hz / 350) ** 0.85;
    const voice = new Float32Array(n);
    // Detuned unison strings with slightly stretched, independently decaying partials.
    for (let k = 1; k <= partials.length; k++) {
      const freq = k * hz * Math.sqrt(1 + stiffness * (k * k - 1));
      if (freq >= sr * 0.47) break;
      const step = (2 * Math.PI * freq) / sr;
      const spread = step * 0.00185;
      const decay = Math.exp((-(2.25 + 0.28 * k + 0.018 * k * k) * (hz / 350) ** 0.35) / sr);
      let gain = partials[k - 1] * (velocity / 85) ** (0.13 * (k - 1));
      const phase = k * k * 0.43 + 0.08 * key;
      // Advance sine and beat oscillators without evaluating trig for every sample.
      const pitchStep = 2 * Math.cos(step);
      const beatStep = 2 * Math.cos(spread);
      let prev = Math.sin(phase - step);
      let wave = Math.sin(phase);
      let prevBeat = Math.cos(spread);
      let beat = 1;
      for (let i = 0; i < n; i++) {
        voice[i] += gain * wave * (0.6 + 0.4 * beat);
        const nextWave = pitchStep * wave - prev;
        const nextBeat = beatStep * beat - prevBeat;
        prev = wave;
        wave = nextWave;
        prevBeat = beat;
        beat = nextBeat;
        gain *= decay;
      }
    }
    let hammer = 0;
    for (let i = 0; i < n; i++) {
      const t = i / sr;
      state = (Math.imul(state, 1664525) + 1013904223) | 0;
      hammer += 0.24 * (state / 2147483648 - hammer);
      const strike = (0.24 * hammer + 0.12 * Math.sin(2 * Math.PI * 119 * t)) * Math.exp(-100 * t);
      const attack = 1 - Math.exp(-700 * t);
      const release = Math.exp(-21 * Math.max(0, t - held));
      const v = (voice[i] + strike) * level * attack * release;
      left[begin + i] += v * (1 - pan);
      right[begin + i] += v * (1 + pan);
    }
  }
  // Short, diffuse room reflections.
  for (const [channel, delays] of [
    [left, [0.013, 0.031, 0.047, 0.071]],
    [right, [0.017, 0.029, 0.053, 0.067]],
  ]) {
    const dry = channel.slice();
    for (const delay of delays) {
      const d = Math.round(delay * sr);
      const feedback = Math.exp(-delay * 11);
      const ring = new Float32Array(d);
      for (let i = d; i < frames; i++) {
        const j = i % d;
        ring[j] = dry[i - d] + feedback * ring[j];
        channel[i] += 0.058 * ring[j];
      }
    }
  }
  let peak = 0;
  for (let i = 0; i < frames; i++) {
    peak = Math.max(peak, Math.abs(left[i]), Math.abs(right[i]));
  }
  const gain = 0.88 / peak;
  for (let i = 0; i < frames; i++) {
    left[i] *= gain;
    right[i] *= gain;
  }
  return { left, right, sampleRate: sr };
}
