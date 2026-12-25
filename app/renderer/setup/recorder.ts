import { LETTER_SOUNDS, LINES } from '../../shared/content';
import type { Bridge } from '../../shared/messages';
import type { AudioEngine } from '../core/audio';
import { el } from './setup';

const ALL = [...LINES, ...LETTER_SOUNDS];
const LONGEST_MS = 8000;

/** Goes through every line so a parent can say it. Each recording replaces the built-in voice at once. */
export class Recorder {
  private at = 0;
  private done = new Set<string>();
  private active: MediaRecorder | null = null;
  private dialog = el('dialog', { className: 'recorder' });
  private text = el('p', { className: 'line' });
  private count = el('p', { className: 'count' });
  private message = el('p', { className: 'message' });
  private button = el('button', { type: 'button', className: 'start' });
  private listen = this.small('Lyssna', () => void this.play());
  private remove = this.small('Ta bort min', () => void this.delete());

  constructor(private bridge: Bridge, private audio: AudioEngine) {
    this.button.addEventListener('click', () => void (this.active ? this.active.stop() : this.record()));
    this.dialog.append(
      el('h2', {}, 'Spela in egna röster'),
      el('p', {}, 'Säg raden långsamt och glatt, som till barnet. Det ni inte spelar in läses av den inbyggda rösten. Inspelningarna stannar på den här datorn.'),
      this.count, this.text, this.button, this.message,
      el('div', { className: 'links' }, this.small('Föregående', () => this.go(-1)), this.listen, this.remove, this.small('Nästa', () => this.go(1))),
      el('div', { className: 'links' }, this.small('Klar', () => this.dialog.close())),
    );
    this.dialog.addEventListener('close', () => this.active?.stop());
    document.body.append(this.dialog);
  }
  async open(): Promise<void> {
    this.done = new Set(await this.bridge.recorded());
    this.at = Math.max(0, ALL.findIndex(({ id }) => !this.done.has(id)));
    this.dialog.showModal();
    this.show();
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
    if (this.active) return;
    this.at = (this.at + step + ALL.length) % ALL.length;
    this.message.textContent = '';
    this.show();
  }
  private show(): void {
    const mine = this.done.has(this.line.id);
    this.count.textContent = `Rad ${this.at + 1} av ${ALL.length}. Inspelade: ${this.done.size}.`;
    this.text.textContent = this.line.text;
    this.button.textContent = this.active ? 'Stoppa' : mine ? 'Spela in igen' : 'Spela in';
    this.button.classList.toggle('recording', this.active !== null);
    this.remove.disabled = !mine;
  }
  private async record(): Promise<void> {
    const { id } = this.line;
    let microphone: MediaStream;
    try {
      microphone = await navigator.mediaDevices.getUserMedia({ audio: { noiseSuppression: true, echoCancellation: false } });
    } catch {
      this.message.textContent = 'Mikrofonen gick inte att öppna. Kontrollera att den är inkopplad och påslagen.';
      return;
    }
    const parts: Blob[] = [];
    this.active = new MediaRecorder(microphone, { mimeType: 'audio/webm;codecs=opus' });
    this.active.ondataavailable = (event) => parts.push(event.data);
    this.active.onstop = async () => {
      microphone.getTracks().forEach((track) => track.stop());
      this.active = null;
      await this.bridge.record(id, await new Blob(parts).arrayBuffer());
      this.done.add(id);
      this.audio.forget(id);
      this.message.textContent = 'Sparad.';
      this.show();
      await this.play();
    };
    this.active.start();
    this.message.textContent = '';
    setTimeout(() => this.active?.state === 'recording' && this.active.stop(), LONGEST_MS);
    this.show();
  }
  private async play(): Promise<void> {
    await this.audio.prepare([this.line.id]);
    if (!this.audio.say(this.line.id)) this.message.textContent = 'Det finns inget ljud för den här raden än.';
  }
  private async delete(): Promise<void> {
    await this.bridge.record(this.line.id, null);
    this.done.delete(this.line.id);
    this.audio.forget(this.line.id);
    this.message.textContent = 'Borttagen. Den inbyggda rösten används igen.';
    this.show();
  }
}
