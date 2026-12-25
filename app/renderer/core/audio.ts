const C5 = 523.25;
const PENTATONIC = [0, 2, 4, 7, 9];
const NOTES = 10;
const MAX_VOICES = 4;

interface Voice {
  osc: OscillatorNode;
  gain: GainNode;
}

export class AudioEngine {
  private ctx = new AudioContext({ latencyHint: 'interactive' });
  private out = new DynamicsCompressorNode(this.ctx, {
    threshold: -18, knee: 0, ratio: 20, attack: 0.002, release: 0.2,
  });
  private voices: Voice[] = [];

  constructor() {
    this.out.connect(this.ctx.destination);
  }

  resume(): void {
    void this.ctx.resume();
  }

  /** A soft bell. `x` runs from 0 to 1 over ten notes, C5 to A6, that all fit together. */
  chime(x: number): void {
    const step = Math.min(NOTES - 1, Math.floor(x * NOTES));
    const semitones = Math.floor(step / 5) * 12 + PENTATONIC[step % 5]!;
    this.play(C5 * 2 ** (semitones / 12), 0.22, 1.5);
  }

  tick(): void {
    this.play(C5 / 2, 0.04, 0.08);
  }

  private play(frequency: number, level: number, seconds: number): void {
    if (this.voices.length >= MAX_VOICES) this.release(this.voices[0]!);
    const now = this.ctx.currentTime;
    const osc = new OscillatorNode(this.ctx, { frequency, type: 'sine' });
    const gain = new GainNode(this.ctx, { gain: 0 });
    gain.gain.setValueAtTime(0, now);
    gain.gain.linearRampToValueAtTime(level, now + 0.008);
    gain.gain.setTargetAtTime(0, now + 0.008, seconds / 5);
    osc.connect(gain).connect(this.out);
    osc.start(now);
    osc.stop(now + seconds);
    const voice = { osc, gain };
    this.voices.push(voice);
    osc.onended = () => {
      this.forget(voice);
      gain.disconnect();
    };
  }

  private release(voice: Voice): void {
    this.forget(voice);
    voice.gain.gain.cancelScheduledValues(this.ctx.currentTime);
    voice.gain.gain.setTargetAtTime(0, this.ctx.currentTime, 0.01);
    voice.osc.stop(this.ctx.currentTime + 0.06);
  }

  private forget(voice: Voice): void {
    this.voices = this.voices.filter((v) => v !== voice);
  }
}
