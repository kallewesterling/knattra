import { MINUTES, type Settings } from '../../shared/settings';
import { SCENES, SEASONS } from '../../shared/content';
import type { Bridge, LockStatus } from '../../shared/messages';
import type { AudioEngine } from '../core/audio';
import { Recorder } from './recorder';

type Child = Node | string;
export function el<K extends keyof HTMLElementTagNameMap>(tag: K, props: Partial<HTMLElementTagNameMap[K]> = {}, ...children: Child[]): HTMLElementTagNameMap[K] {
  const made = Object.assign(document.createElement(tag), props);
  made.append(...children);
  return made;
}

/** The adult's panel. Every choice is saved at once and shows in the world behind it. */
export class Setup {
  private notice = el('p', { className: 'notice', hidden: true });

  constructor(private bridge: Bridge, audio: AudioEngine, private settings: Settings, private changed: () => void) {
    const start = el('button', { type: 'button', className: 'start', textContent: 'Starta' });
    start.addEventListener('click', () => {
      audio.resume(); // a browser allows sound only after a click
      bridge.start();
    });
    const quit = el('button', { type: 'button', className: 'plain', textContent: 'Avsluta' });
    quit.addEventListener('click', () => bridge.quit());
    const record = el('button', { type: 'button', className: 'plain', textContent: 'Spela in egna röster' });
    const recorder = new Recorder(bridge, audio);
    record.addEventListener('click', () => recorder.open());

    const volume = el('input', { type: 'range', min: '10', max: '60', step: '5', value: String(settings.volume) });
    const volumeText = el('output', { textContent: `${settings.volume} %` });
    volume.addEventListener('input', () => {
      volumeText.textContent = `${volume.value} %`;
      this.set('volume', Number(volume.value));
    });

    document.querySelector('#setup')!.append(
      el('h1', {}, 'Knattra'),
      this.notice,
      this.choice('scene', 'Vad ska vi leka?', Object.entries(SCENES).map(([value, { name, about }]) => ({ value, name, about })), 'cards'),
      el('div', { className: 'pair' },
        this.choice('season', 'Årstid', Object.entries(SEASONS).map(([value, name]) => ({ value, name }))),
        this.choice('minutes', 'Solen går ner efter', MINUTES.map((value) => ({ value, name: value ? `${value} min` : 'Aldrig' })))),
      el('div', { className: 'pair' },
        el('label', { className: 'slider' }, el('span', {}, 'Ljudstyrka när det är låst'), volume, volumeText),
        el('div', { className: 'switches' }, this.toggle('voice', 'Rösten säger orden'), this.toggle('letterSounds', 'Bokstavsljud i Ord (från tre år)'), this.toggle('lively', 'Häng med när många tangenter trycks'), this.toggle('calm', 'Enklare bild för långsam dator'))),
      start,
      el('p', { className: 'exits' }, 'Lås och lås upp: håll ', el('b', {}, 'Q'), ' och ', el('b', {}, 'P'), ' i två sekunder. Avsluta: skriv ', el('b', {}, 'vuxen'), ', sedan ', el('b', {}, 'Esc'), '.'),
      el('div', { className: 'links' }, record, quit),
    );
  }

  lock(status: LockStatus): void {
    this.notice.hidden = status === 'ready';
    this.notice.textContent = status === 'missing'
      ? 'Datorns egna kortkommandon kan inte stängas av här. Lämna inte barnet ensamt med datorn.'
      : 'Låset slutade fungera, så leken stoppades. Starta om Knattra innan ni leker vidare.';
  }

  private set<K extends keyof Settings>(key: K, value: Settings[K]): void {
    this.settings[key] = value;
    this.bridge.save({ ...this.settings });
    this.changed();
  }
  private choice(key: 'scene' | 'season' | 'minutes', title: string, options: { value: string | number; name: string; about?: string }[], look = 'row'): HTMLElement {
    return el('fieldset', { className: look }, el('legend', {}, title), ...options.map(({ value, name, about }) => {
      const input = el('input', { type: 'radio', name: key, checked: this.settings[key] === value });
      input.addEventListener('change', () => this.set(key, value as never));
      return el('label', {}, input, el('span', {}, el('b', {}, name), ...(about ? [el('small', {}, about)] : [])));
    }));
  }
  private toggle(key: 'voice' | 'letterSounds' | 'calm' | 'lively', name: string): HTMLElement {
    const input = el('input', { type: 'checkbox', checked: this.settings[key] });
    input.addEventListener('change', () => this.set(key, input.checked));
    return el('label', {}, input, el('span', {}, name));
  }
}
