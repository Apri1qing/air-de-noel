// Regression using a synthesized recording; no personal recordings or reference files.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { extractHumNotesFromMono } from '../web/audio/humNotes.js';
import { encodeAudioBufferToWavBlob } from '../web/audio/wav.js';

function syntheticRecording(pitches, sampleRate = 48000) {
  const noteSeconds = 0.4;
  const gapSeconds = 0.12;
  const length = Math.round(pitches.length * (noteSeconds + gapSeconds) * sampleRate);
  const channel = new Float32Array(length);
  for (const [index, pitch] of pitches.entries()) {
    const start = Math.round(index * (noteSeconds + gapSeconds) * sampleRate);
    const frequency = 440 * 2 ** ((pitch - 69) / 12);
    for (let frame = 0; frame < noteSeconds * sampleRate; frame++) {
      const time = frame / sampleRate;
      const envelope = Math.min(1, time / 0.02, (noteSeconds - time) / 0.04);
      channel[start + frame] = 0.6 * envelope * Math.sin(2 * Math.PI * frequency * time);
    }
  }
  return { numberOfChannels: 2, length, sampleRate, getChannelData: () => channel };
}

test('extracts the melody from a synthesized stereo recording encoded as PCM WAV', async () => {
  const pitches = [60, 64, 67];
  const recording = syntheticRecording(pitches);
  const wav = new DataView(await encodeAudioBufferToWavBlob(recording).arrayBuffer());
  assert.equal(wav.getUint16(22, true), 2);
  assert.equal(wav.getUint32(24, true), recording.sampleRate);
  assert.equal(wav.getUint16(34, true), 16);
  assert.equal(wav.getUint32(40, true), recording.length * 4);
  const mono = Float32Array.from(
    { length: recording.length }, (_, index) => wav.getInt16(44 + index * 4, true) / 32768,
  );
  const notes = extractHumNotesFromMono(mono, recording.sampleRate);
  assert.deepEqual(notes.map(note => note.midi), pitches);
  for (const [index, note] of notes.entries()) {
    assert.ok(Math.abs(note.start - index * 0.52) < 0.05, `Mistimed note ${index + 1}`);
    assert.ok(Number.isFinite(note.velocity) && note.velocity > 0);
  }
});
