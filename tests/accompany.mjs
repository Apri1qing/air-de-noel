import assert from 'node:assert/strict';
import { test } from 'node:test';
import { SnowglobeAudioEngine } from '../web/audioEngine.js';
import { encodeAudioBufferToWavBlob } from '../web/audio/wav.js';

function createBuffer(numberOfChannels, length, sampleRate) {
  const channels = Array.from({ length: numberOfChannels }, () => new Float32Array(length));
  return { numberOfChannels, length, sampleRate, duration: length / sampleRate, getChannelData: i => channels[i] };
}

function setup(onToast) {
  const engine = new SnowglobeAudioEngine({ onToast });
  const decoded = createBuffer(1, 48000, 48000);
  decoded.getChannelData(0).fill(0.25);
  engine.ctx = { state: 'running', createBuffer, decodeAudioData: async () => decoded };
  const input = createBuffer(2, 4800, 48000);
  engine.setInputRecording(input, encodeAudioBufferToWavBlob(input));
  return { engine, decoded };
}

test('uploads the recorded WAV directly and preserves the server loop byte for byte', async t => {
  const { engine, decoded } = setup();
  const loop = await encodeAudioBufferToWavBlob(decoded).arrayBuffer();
  t.mock.method(globalThis, 'fetch', async (url, request) => {
    assert.equal(url, '/api/accompany?cfg_audio=2&preset=warm_piano');
    assert.equal(request.method, 'POST');
    assert.equal(request.body, engine.inputWavBlob);
    assert.deepEqual(request.headers, {
      'Content-Type': 'audio/wav', 'X-Mix-Weights': '{"piano":1}',
    });
    return new Response(loop, { headers: { 'X-Seamless-Loop': '1' } });
  });
  const result = await engine.generateAccompaniment({
    preset: 'warm_piano', weights: { piano: 1 },
  });
  assert.deepEqual(result.audioBytes, loop);
  assert.equal(engine.accompanimentBuffer, decoded);
});

test('crossfades upstream audio and saves the stereo loop as PCM WAV', async t => {
  const { engine } = setup();
  t.mock.method(globalThis, 'fetch', async () => new Response(new Uint8Array([1, 2, 3])));
  const result = await engine.generateAccompaniment();
  const wav = new DataView(result.audioBytes);
  assert.equal(wav.getUint32(0), 0x52494646);
  assert.equal(wav.getUint16(22, true), 2);
  assert.equal(wav.getUint32(24, true), 48000);
  assert.equal(wav.getUint32(40, true), 38400 * 4);
  assert.equal(result.duration, 0.8);
  assert.deepEqual(engine.accompanimentBuffer.getChannelData(0), engine.accompanimentBuffer.getChannelData(1));
});

test('missing server configuration blocks generation even after restoring a take', async t => {
  const messages = [];
  const { engine } = setup(text => messages.push(text));
  const fetch = t.mock.method(globalThis, 'fetch', async () => Response.json({ a2a_ready: false }));
  await engine.probeBackend();
  assert.match(messages[0], /服务端.*FAL_KEY/);
  await engine.loadAccompanimentFromBytes(new ArrayBuffer(1));
  await assert.rejects(engine.generateAccompaniment(), /服务端.*FAL_KEY/);
  assert.equal(fetch.mock.callCount(), 1);
});
