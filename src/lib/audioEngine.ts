export type AmbientSoundType = 'off' | 'brown_noise' | 'rain' | 'binaural';

class FocusAudioEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private activeNodes: AudioNode[] = [];

  public start(type: AmbientSoundType, volume = 0.25): void {
    this.stop();
    if (type === 'off' || typeof window === 'undefined') return;

    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;

    this.ctx = new AudioCtx();
    this.masterGain = this.ctx.createGain();
    this.masterGain.gain.setValueAtTime(0.001, this.ctx.currentTime);
    this.masterGain.gain.exponentialRampToValueAtTime(
      Math.max(0.02, volume),
      this.ctx.currentTime + 0.6
    );
    this.masterGain.connect(this.ctx.destination);

    if (type === 'brown_noise' || type === 'rain') {
      const bufferSize = this.ctx.sampleRate * 3;
      const noiseBuffer = this.ctx.createBuffer(1, bufferSize, this.ctx.sampleRate);
      const output = noiseBuffer.getChannelData(0);
      let lastOut = 0.0;
      for (let i = 0; i < bufferSize; i++) {
        const white = Math.random() * 2 - 1;
        if (type === 'brown_noise') {
          output[i] = (lastOut + 0.02 * white) / 1.02;
          lastOut = output[i];
          output[i] *= 3.2;
        } else {
          output[i] = white * 0.45;
        }
      }

      const source = this.ctx.createBufferSource();
      source.buffer = noiseBuffer;
      source.loop = true;

      const filter = this.ctx.createBiquadFilter();
      filter.type = type === 'rain' ? 'bandpass' : 'lowpass';
      filter.frequency.value = type === 'rain' ? 1100 : 280;
      filter.Q.value = type === 'rain' ? 0.7 : 1.0;

      source.connect(filter);
      filter.connect(this.masterGain);
      source.start();
      this.activeNodes.push(source, filter);
    } else if (type === 'binaural') {
      const leftOsc = this.ctx.createOscillator();
      const rightOsc = this.ctx.createOscillator();
      const merger = this.ctx.createChannelMerger(2);

      leftOsc.type = 'sine';
      rightOsc.type = 'sine';
      leftOsc.frequency.value = 180;
      rightOsc.frequency.value = 194; // 14Hz Beta focus beat

      const subGain = this.ctx.createGain();
      subGain.gain.value = 0.28;

      leftOsc.connect(merger, 0, 0);
      rightOsc.connect(merger, 0, 1);
      merger.connect(subGain);
      subGain.connect(this.masterGain);

      leftOsc.start();
      rightOsc.start();
      this.activeNodes.push(leftOsc, rightOsc, merger, subGain);
    }
  }

  public setVolume(volume: number): void {
    if (this.ctx && this.masterGain) {
      this.masterGain.gain.setTargetAtTime(
        Math.max(0.01, Math.min(1, volume)),
        this.ctx.currentTime,
        0.1
      );
    }
  }

  public stop(): void {
    this.activeNodes.forEach((node) => {
      try {
        if ('stop' in node && typeof (node as AudioScheduledSourceNode).stop === 'function') {
          (node as AudioScheduledSourceNode).stop();
        }
        node.disconnect();
      } catch {
        // Ignore already stopped nodes
      }
    });
    this.activeNodes = [];
    if (this.ctx) {
      this.ctx.close().catch(() => {});
      this.ctx = null;
    }
    this.masterGain = null;
  }
}

export const focusAudioEngine = new FocusAudioEngine();
