import { extractHumNotesFromMono } from '../web/audio/humNotes.js';
import { renderPiano } from '../web/audio/piano.js';

function check(pitches, scoop, { legato = false, beats = [], vibrato = 0, gap = 0, target = pitches } = {}) {
  const sr = 16000;
  let phase = 0;
  const samples = [];
  const starts = [];
  for (const [index, pitch] of pitches.entries()) {
    starts.push(samples.length / sr);
    const duration = 0.32 * (beats[index] ?? 1);
    for (let i = 0; i < duration * sr; i++) {
      const t = i / sr;
      const midi = pitch - scoop * Math.max(0, 1 - t / 0.12) + vibrato * Math.sin(10 * Math.PI * t);
      phase += 2 * Math.PI * 440 * 2 ** ((midi - 69) / 12) / sr;
      const gain = legato ? 1 : Math.min(1, t / 0.04, (duration - t) / 0.06);
      samples.push((0.36 + 0.64 * gain) * Math.sin(phase));
    }
    for (let i = 0; i < gap * sr; i++) samples.push(0);
  }
  const mono = new Float32Array(samples);
  const notes = extractHumNotesFromMono(mono, 16000);
  const expected = target.map(p => p - target[0]);
  const actual = notes.map(n => n.midi - notes[0].midi);
  if (actual.join() !== expected.join()) {
    throw new Error(`Expected ${expected}, got ${actual}`);
  }
  for (const [i, note] of notes.entries()) {
    if (Math.abs(note.start - starts[i]) > 0.05) throw new Error(`Mistimed onset ${i}: ${note.start}`);
  }
  const { left, right, sampleRate } = renderPiano(notes);
  for (const channel of [left, right]) {
    if (!channel.every(v => Number.isFinite(v) && Math.abs(v) <= 0.89)) throw new Error('Invalid PCM');
    for (const { start, end } of notes) {
      const segment = channel.subarray(Math.ceil(start * sampleRate), Math.floor(end * sampleRate));
      if (!segment.some(v => Math.abs(v) > 0.01)) throw new Error(`Silent piano note at ${start}`);
    }
  }
}

const bells = [65, 65, 65, 65, 65, 65, 65, 68, 61, 63, 65];
check(bells, 2, { beats: [1, 1, 2, 1, 1, 2, 1, 1, 1, 1, 4] });
check([65, 65], 2);
check(bells.map(p => p - 7), 0);
check([60, 61, 64, 62, 60], 0, { legato: true });
check([62, 62, 64, 67], 0, { beats: [0.5, 0.5, 0.5, 1], gap: 0.1 });
check([62], 0, { beats: [4], vibrato: 0.6 });

// Near-unisons straddling a rounding boundary should not alternate between keys.
check([64.2, 64.6, 64.8, 67.6, 60.5, 62.6, 64.4], 0, { gap: 0.08, target: [65, 65, 65, 68, 61, 63, 65] });
