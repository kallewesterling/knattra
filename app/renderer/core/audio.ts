// Every sound in the toy. Notes and effects are made here; voices and animal sounds are files.

export type Instrument = 'speldosa' | 'klockspel' | 'kalimba' | 'klocka';
export type Effect =
  | 'tick' | 'pop' | 'bubble' | 'whoosh' | 'munch' | 'yawn' | 'boing' | 'splash' | 'val' | 'delfin' | 'klick'
  | 'bil' | 'buss' | 'tag' | 'brandbil' | 'bat' | 'traktor' | 'flygplan' | 'ballong'
  | 'rain' | 'hail' | 'thunder';

const C5 = 523.25;
const PENTATONIC = [0, 2, 4, 7, 9];
export const NOTES = 10;
/** C5 to A6, notes that all fit together. */
export const pitch = (step: number): number => C5 * 2 ** ((Math.floor(step / 5) * 12 + PENTATONIC[step % 5]!) / 12);
export const semitone = (n: number): number => C5 * 2 ** (n / 12);

/** Overtones as [multiple, loudness, how much shorter it rings], and the ring in seconds. */
const INSTRUMENTS: Record<Instrument, { parts: [number, number, number][]; ring: number }> = {
  speldosa: { parts: [[1, 1, 1], [2, 0.25, 0.6], [5.4, 0.1, 0.15]], ring: 1.7 },
  klockspel: { parts: [[1, 0.9, 1], [2.76, 0.28, 0.4], [5.4, 0.12, 0.2]], ring: 1.5 },
  kalimba: { parts: [[0.5, 0.95, 1], [1, 0.35, 0.5], [2.9, 0.12, 0.08]], ring: 1.1 },
  klocka: { parts: [[0.5, 0.7, 1], [1, 0.6, 0.8], [1.5, 0.22, 0.5], [2, 0.18, 0.4]], ring: 2.1 },
};
const MAX_VOICES = 4;
const LEVEL = 0.2;

export class AudioEngine {
  private ctx = new AudioContext({ latencyHint: 'interactive' });
  private master = new GainNode(this.ctx, { gain: 1 });
  /** After the limiter, which would otherwise turn a quieter evening up again. */
  private evening = new GainNode(this.ctx, { gain: 1 });
  private limiter = new DynamicsCompressorNode(this.ctx, { threshold: -14, knee: 4, ratio: 20, attack: 0.002, release: 0.2 });
  private noise: AudioBuffer;
  private voices: GainNode[] = [];
  private clips = new Map<string, AudioBuffer | null>();
  private speech: { sources: AudioBufferSourceNode[]; gain: GainNode } | null = null;

  constructor(private load: (id: string, builtIn?: boolean) => Promise<ArrayBuffer | null>) {
    this.master.connect(this.limiter).connect(this.evening).connect(this.ctx.destination);
    this.noise = new AudioBuffer({ length: this.ctx.sampleRate, sampleRate: this.ctx.sampleRate });
    const data = this.noise.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
  }

  resume(): void {
    void this.ctx.resume();
  }
  /** 1 is full, lower as the evening comes. */
  loudness(level: number): void {
    this.evening.gain.setTargetAtTime(level, this.ctx.currentTime, 0.5);
  }

  async prepare(ids: string[]): Promise<void> {
    await Promise.all(ids.map(async (id) => {
      if (this.clips.has(id)) return;
      // A recording that has been damaged must not take the built-in voice with it.
      const bytes = await this.load(id);
      const sound = (await this.decode(bytes)) ?? (bytes && (await this.decode(await this.load(id, true))));
      this.clips.set(id, sound && this.trim(sound));
    }));
  }
  private async decode(bytes: ArrayBuffer | null): Promise<AudioBuffer | null> {
    if (!bytes) return null;
    return this.ctx.decodeAudioData(new Uint8Array(bytes).slice().buffer).catch(() => null);
  }
  /** Whether there is anything to hear in a recording. */
  async audible(bytes: ArrayBuffer): Promise<boolean> {
    const sound = await this.decode(bytes);
    return sound !== null && sound.duration >= 0.2 && sound.getChannelData(0).some((x) => Math.abs(x) >= 0.01);
  }
  /** Cuts the silence at both ends, which a home recording always has, and evens out the loudness. */
  private trim(sound: AudioBuffer): AudioBuffer {
    const data = sound.getChannelData(0);
    let peak = 0;
    for (const x of data) peak = Math.max(peak, Math.abs(x));
    if (peak < 0.01) return sound;
    const limit = peak * 0.04;
    let from = 0, to = data.length - 1;
    while (from < to && Math.abs(data[from]!) < limit) from++;
    while (to > from && Math.abs(data[to]!) < limit) to--;
    from = Math.max(0, from - Math.round(sound.sampleRate * 0.02));
    to = Math.min(data.length, to + Math.round(sound.sampleRate * 0.08));
    const cut = new AudioBuffer({ length: to - from, sampleRate: sound.sampleRate });
    cut.copyToChannel(data.slice(from, to).map((x) => (x * 0.65) / peak), 0);
    return cut;
  }
  /** After the parent has recorded or deleted something. */
  forget(id: string): void {
    this.clips.delete(id);
  }

  /** Plays a sound file and returns its length in seconds, or 0 if there is none. */
  sample(id: string, level = 0.75): number {
    const buffer = this.clips.get(id);
    if (!buffer) return 0;
    const source = new AudioBufferSourceNode(this.ctx, { buffer });
    source.connect(this.voice(level, buffer.duration));
    source.start();
    return buffer.duration;
  }
  /** Speech has a channel of its own: a new line ends the one before, so it never talks over itself. */
  say(...ids: string[]): number {
    this.hush();
    const gain = new GainNode(this.ctx, { gain: 1 }), sources: AudioBufferSourceNode[] = [];
    gain.connect(this.master);
    let at = this.ctx.currentTime + 0.02, total = 0;
    for (const id of ids) {
      const buffer = this.clips.get(id);
      if (!buffer) continue;
      const source = new AudioBufferSourceNode(this.ctx, { buffer });
      source.connect(gain);
      source.start(at);
      sources.push(source);
      at += buffer.duration + 0.25;
      total += buffer.duration + 0.25;
    }
    this.speech = { sources, gain };
    return total;
  }
  hush(): void {
    if (!this.speech) return;
    const { sources, gain } = this.speech;
    gain.gain.setTargetAtTime(0, this.ctx.currentTime, 0.03);
    for (const source of sources) source.stop(this.ctx.currentTime + 0.15);
    this.speech = null;
  }

  note(frequency: number, instrument: Instrument = 'speldosa', level = 1): void {
    const { parts, ring } = INSTRUMENTS[instrument];
    const out = this.voice(LEVEL * level, ring);
    for (const [multiple, loud, long] of parts) this.tone(out, 'sine', frequency * multiple, frequency * multiple, 0, ring * long, loud, 0.004);
  }

  effect(name: Effect, level = 1): void {
    const out = (seconds: number, loud = 1): GainNode => this.voice(LEVEL * level * loud, seconds);
    switch (name) {
      case 'tick': return this.tone(out(0.1, 0.3), 'sine', 300, 260, 0, 0.08, 1);
      case 'pop': return this.tone(out(0.2, 0.8), 'sine', 320, 720, 0, 0.12, 1);
      case 'boing': return this.tone(out(0.4, 0.8), 'triangle', 240, 420, 0, 0.3, 1);
      case 'yawn': return this.tone(out(1.4, 0.5), 'sine', 330, 175, 0, 1.2, 1, 0.3);
      case 'klick': { const o = out(0.5); for (const t of [0, 0.16]) this.hiss(o, 2400, 2000, t, 0.05, 1.6, 3); return; }
      case 'munch': { const o = out(1.2); for (const t of [0, 0.3, 0.6]) this.hiss(o, 1500, 700, t, 0.12, 1.1, 1.2); return; }
      case 'whoosh': return this.hiss(out(2.6, 0.55), 350, 1100, 0, 2.4, 1, 0.8, 0.8);
      case 'bubble': { const o = out(0.7); [420, 560, 760].forEach((f, i) => this.tone(o, 'sine', f, f * 1.7, i * 0.1, 0.11, 0.8)); return; }
      case 'splash': { const o = out(1); this.hiss(o, 2600, 600, 0, 0.7, 0.8, 0.7, 0.02); this.tone(o, 'sine', 500, 900, 0.12, 0.12, 0.6); return; }
      case 'val': { const o = out(2.2); this.tone(o, 'sine', 210, 330, 0, 1.1, 1, 0.25); this.tone(o, 'sine', 330, 180, 0.95, 1.2, 0.9, 0.2); return; }
      case 'delfin': { const o = out(1, 0.6); [0, 0.17, 0.34].forEach((t, i) => this.tone(o, 'sine', 1100 + i * 180, 1900 + i * 200, t, 0.13, 0.8)); return; }
      case 'bil': { const o = out(1.3, 0.9); this.motor(o, 62, 118, 0, 0.6); this.motor(o, 70, 135, 0.6, 0.65); return; }
      case 'traktor': { const o = out(1.4); for (let i = 0; i < 6; i++) { this.tone(o, 'triangle', 125, 62, i * 0.2, 0.13, 1.3); this.hiss(o, 420, 200, i * 0.2, 0.08, 0.5, 1); } return; }
      case 'buss': { const o = out(1, 0.55); for (const t of [0, 0.34]) for (const f of [392, 494]) this.tone(o, 'triangle', f, f, t, 0.24, 0.8, 0.02, true); return; }
      case 'brandbil': { const o = out(1.8, 0.5); [587, 440, 587, 440].forEach((f, i) => this.tone(o, 'triangle', f, f, i * 0.4, 0.38, 0.9, 0.04, true)); return; }
      case 'bat': { const o = out(1.6, 0.8); for (const f of [147, 220, 294]) this.tone(o, 'triangle', f, f * 0.99, 0, 1.3, 0.6, 0.12, true); return; }
      case 'tag': { const o = out(1.9); [0, 0.24, 0.48, 0.72].forEach((t, i) => this.hiss(o, 1300, 500, t, 0.16, i % 2 ? 0.6 : 1, 0.8, 0.01)); for (const f of [660, 784]) this.tone(o, 'sine', f, f * 1.02, 1, 0.65, 0.4, 0.06, true); return; }
      case 'flygplan': { const o = out(2, 0.8); this.motor(o, 95, 150, 0, 1); this.motor(o, 150, 105, 0.95, 1); return; }
      // Weather is heard as it begins and then no more: a steady sound would cover the words (rule A1).
      case 'rain': { const o = out(6, 0.3); this.hiss(o, 1500, 1900, 0, 5.5, 0.8, 0.5, 1.8); for (let i = 0; i < 14; i++) this.tone(o, 'sine', 900 + ((i * 7) % 5) * 130, 700, i * 0.3 + (i % 3) * 0.07, 0.06, 0.35); return; }
      case 'hail': { const o = out(4, 0.4); for (let i = 0; i < 18; i++) this.tone(o, 'sine', 1250 + ((i * 7) % 5) * 170, 1000, i * 0.19 + (i % 3) * 0.05, 0.05, 0.25 + Math.sin((i / 17) * Math.PI) * 0.5); return; }
      case 'thunder': { const o = out(3.6, 0.8); this.hiss(o, 240, 130, 0, 3, 0.9, 0.8, 0.5); this.hiss(o, 170, 110, 0.9, 2.4, 0.7, 0.9, 0.4); return; }
      case 'ballong': return this.hiss(out(1.6, 0.7), 500, 380, 0, 1.4, 1, 0.6, 0.25);
    }
  }

  /** One of at most four sounds at a time; the oldest gives way. */
  private voice(level: number, seconds: number): GainNode {
    while (this.voices.length >= MAX_VOICES) {
      this.voices.shift()!.gain.setTargetAtTime(0, this.ctx.currentTime, 0.02);
    }
    const gain = new GainNode(this.ctx, { gain: level });
    gain.connect(this.master);
    this.voices.push(gain);
    setTimeout(() => {
      this.voices = this.voices.filter((v) => v !== gain);
      gain.disconnect();
    }, seconds * 1000 + 400);
    return gain;
  }
  private envelope(at: number, seconds: number, level: number, attack: number, held: boolean): GainNode {
    const gain = new GainNode(this.ctx, { gain: 0 });
    gain.gain.setValueAtTime(0, at);
    gain.gain.linearRampToValueAtTime(level, at + attack);
    if (held) gain.gain.setValueAtTime(level, at + Math.max(attack, seconds - 0.08));
    gain.gain.setTargetAtTime(0, held ? at + Math.max(attack, seconds - 0.08) : at + attack, held ? 0.03 : seconds / 5);
    return gain;
  }
  private tone(out: AudioNode, type: OscillatorType, from: number, to: number, delay: number, seconds: number, level: number, attack = 0.008, held = false): void {
    const at = this.ctx.currentTime + delay;
    const osc = new OscillatorNode(this.ctx, { type, frequency: from });
    osc.frequency.setValueAtTime(from, at);
    osc.frequency.exponentialRampToValueAtTime(to, at + seconds);
    osc.connect(this.envelope(at, seconds, level, attack, held)).connect(out);
    osc.start(at);
    osc.stop(at + seconds + 0.25);
  }
  private hiss(out: AudioNode, from: number, to: number, delay: number, seconds: number, level: number, q: number, attack = 0.005): void {
    const at = this.ctx.currentTime + delay;
    const source = new AudioBufferSourceNode(this.ctx, { buffer: this.noise, loop: true });
    const band = new BiquadFilterNode(this.ctx, { type: 'bandpass', frequency: from, Q: q });
    band.frequency.setValueAtTime(from, at);
    band.frequency.exponentialRampToValueAtTime(to, at + seconds);
    source.connect(band).connect(this.envelope(at, seconds, level * 1.6, attack, false)).connect(out);
    source.start(at);
    source.stop(at + seconds + 0.25);
  }
  private motor(out: AudioNode, from: number, to: number, delay: number, seconds: number): void {
    const soft = new BiquadFilterNode(this.ctx, { type: 'lowpass', frequency: 620 });
    soft.connect(out);
    this.tone(soft, 'sawtooth', from, to, delay, seconds, 0.9, 0.08, true);
    this.tone(soft, 'triangle', from * 2, to * 2, delay, seconds, 0.6, 0.08, true);
  }
}
