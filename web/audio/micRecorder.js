// Keep the entire short take on the audio thread, independent of animation frames.
class MicRecorder extends AudioWorkletProcessor {
  constructor() {
    super();
    this.samples = new Float32Array(sampleRate * 10);
    this.length = 0;
    this.port.onmessage = () => this.finish();
  }

  finish() {
    if (!this.samples) return;
    const take = this.samples.subarray(0, this.length);
    this.port.postMessage(take, [take.buffer]);
    this.samples = null;
  }

  process(inputs) {
    if (!this.samples) return false;
    const channel = inputs[0][0];
    if (!channel) return true;
    const remaining = this.samples.length - this.length;
    this.samples.set(channel.length <= remaining ? channel : channel.subarray(0, remaining), this.length);
    this.length += Math.min(channel.length, remaining);
    if (this.length === this.samples.length) this.finish();
    return this.samples !== null;
  }
}

registerProcessor('mic-recorder', MicRecorder);
