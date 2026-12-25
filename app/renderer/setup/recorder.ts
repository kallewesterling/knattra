import { LETTER_SOUNDS, LINES } from '../../shared/content';
import type { Bridge } from '../../shared/messages';
import type { AudioEngine } from '../core/audio';
import { el } from './setup';

const ALL = [...LINES, ...LETTER_SOUNDS];
const LONGEST_MS = 8000;

/** One thing at a time: the microphone takes a while to open and a recording a while to save. */
type Phase = { is: 'idle' | 'opening' | 'saving' } | { is: 'recording'; recorder: MediaRecorder };

/** Goes through every line so a parent can say it. Each recording replaces the built-in voice at once. */
export class Recorder {
  private at = 0;
  private done = new Set<string>();
  private phase: Phase = { is: 'idle' };
  /** Play has begun, so what is being recorded is thrown away. */
  private unwanted = false;
  private dialog = el('dialog', { className: 'recorder' });
  private text = el('p', { className: 'line' });
  private count = el('p', { className: 'count' });
  private message = el('p', { className: 'message' });
  private button = el('button', { type: 'button', className: 'start' });
  private back = this.small('Föregående', () => this.go(-1));
  private forward = this.small('Nästa', () => this.go(1));
  private listen = this.small('Lyssna', () => void this.play());
  private remove = this.small('Ta bort min', () => void this.delete());

  constructor(private bridge: Bridge, private audio: AudioEngine) {
    this.button.addEventListener('click', () => (this.phase.is === 'recording' ? this.stop() : void this.record()));
    this.dialog.append(
      el('h2', {}, 'Spela in egna röster'),
      el('p', {}, 'Säg raden långsamt och glatt, som till barnet. Det ni inte spelar in läses av den inbyggda rösten. Inspelningarna stannar på den här datorn.'),
      this.count, this.text, this.button, this.message,
      el('div', { className: 'links' }, this.back, this.listen, this.remove, this.forward),
      el('div', { className: 'links' }, this.small('Klar', () => this.dialog.close())),
    );
    this.dialog.addEventListener('close', () => this.stop());
    document.body.append(this.dialog);
  }
  async open(): Promise<void> {
    if (this.dialog.open) return;
    this.unwanted = false;
    this.message.textContent = '';
    try {
      this.done = new Set(await this.bridge.recorded());
    } catch {
      this.message.textContent = 'Mappen med era inspelningar gick inte att läsa.';
    }
    this.at = Math.max(0, ALL.findIndex(({ id }) => !this.done.has(id)));
    if (!this.dialog.open) this.dialog.showModal();
    this.show();
  }
  /** Play begins: no microphone is on then, and half a line is worth nothing. */
  leave(): void {
    this.unwanted = true;
    this.dialog.close();
  }
  private small(name: string, act: () => void): HTMLButtonElement {
    const made = el('button', { type: 'button', className: 'plain', textContent: name });
    made.addEventListener('click', act);
    return made;
  }
  private get line(): (typeof ALL)[number] {
    return ALL[this.at]!;
  }
  private go(step: number): void {
    if (this.phase.is !== 'idle') return;
    this.at = (this.at + step + ALL.length) % ALL.length;
    this.message.textContent = '';
    this.show();
  }
  private enter(phase: Phase): void {
    this.phase = phase;
    this.show();
  }
  private show(): void {
    const mine = this.done.has(this.line.id), { is } = this.phase;
    this.count.textContent = `Rad ${this.at + 1} av ${ALL.length}. Inspelade: ${this.done.size}.`;
    this.text.textContent = this.line.text;
    this.button.textContent = is === 'recording' ? 'Stoppa' : mine ? 'Spela in igen' : 'Spela in';
    this.button.classList.toggle('recording', is === 'recording');
    this.button.disabled = is === 'opening' || is === 'saving';
    this.back.disabled = this.forward.disabled = this.listen.disabled = is !== 'idle';
    this.remove.disabled = !mine || is !== 'idle';
  }
  private stop(): void {
    if (this.phase.is === 'recording' && this.phase.recorder.state === 'recording') this.phase.recorder.stop();
  }
  private async record(): Promise<void> {
    if (this.phase.is !== 'idle') return;
    this.enter({ is: 'opening' });
    this.message.textContent = '';
    this.audio.hush();
    const { id } = this.line;
    let microphone: MediaStream | undefined;
    const close = (): void => microphone?.getTracks().forEach((track) => track.stop());
    try {
      microphone = await navigator.mediaDevices.getUserMedia({ audio: { noiseSuppression: true, echoCancellation: false } });
      if (!this.dialog.open) { // closed while the microphone was opening
        close();
        return this.enter({ is: 'idle' });
      }
      const recorder = new MediaRecorder(microphone, { mimeType: 'audio/webm;codecs=opus' });
      const parts: Blob[] = [];
      const limit = setTimeout(() => recorder.state === 'recording' && recorder.stop(), LONGEST_MS);
      recorder.ondataavailable = (event) => parts.push(event.data);
      recorder.onstop = () => {
        clearTimeout(limit);
        close();
        void this.keep(id, new Blob(parts));
      };
      recorder.start();
      this.enter({ is: 'recording', recorder });
    } catch {
      close();
      this.message.textContent = 'Mikrofonen gick inte att öppna. Kontrollera att den är inkopplad och påslagen.';
      this.enter({ is: 'idle' });
    }
  }
  private async keep(id: string, sound: Blob): Promise<void> {
    if (this.unwanted) return this.enter({ is: 'idle' });
    this.enter({ is: 'saving' });
    let saved = false;
    try {
      const bytes = await sound.arrayBuffer();
      // A double click or a microphone that is switched off must not take the place of a voice that works.
      if (!(await this.audio.audible(bytes))) this.message.textContent = 'Det hördes ingenting. Försök igen.';
      else if (!(saved = await this.bridge.record(id, bytes))) this.message.textContent = 'Inspelningen gick inte att spara.';
    } catch {
      this.message.textContent = 'Inspelningen gick inte att spara. Är disken full?';
    }
    if (saved) {
      this.done.add(id);
      this.audio.forget(id);
      this.message.textContent = 'Sparad.';
    }
    this.enter({ is: 'idle' });
    if (saved && this.dialog.open) await this.play();
  }
  private async play(): Promise<void> {
    const { id } = this.line;
    await this.audio.prepare([id]);
    if (this.phase.is !== 'idle' || !this.dialog.open || id !== this.line.id) return;
    if (!this.audio.say(id)) this.message.textContent = 'Det finns inget ljud för den här raden än.';
  }
  private async delete(): Promise<void> {
    if (this.phase.is !== 'idle') return;
    const { id } = this.line;
    this.enter({ is: 'saving' });
    let gone = false;
    try {
      gone = await this.bridge.record(id, null);
    } catch {}
    if (gone) {
      this.done.delete(id);
      this.audio.forget(id);
    }
    this.message.textContent = gone ? 'Borttagen. Den inbyggda rösten används igen.' : 'Inspelningen gick inte att ta bort.';
    this.enter({ is: 'idle' });
  }
}
