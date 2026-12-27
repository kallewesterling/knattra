import { MINUTES, type Settings } from '../../shared/settings';
import { LOOKS, SCENES, SEASONS, SKIES } from '../../shared/content';
import type { Bridge, LockStatus, UpdateStatus } from '../../shared/messages';
import type { AudioEngine } from '../core/audio';
import { Recorder } from './recorder';

type Child = Node | string;
export function el<K extends keyof HTMLElementTagNameMap>(tag: K, props: Partial<HTMLElementTagNameMap[K]> = {}, ...children: Child[]): HTMLElementTagNameMap[K] {
  const made = Object.assign(document.createElement(tag), props);
  made.append(...children);
  return made;
}

const PICTURES: Record<string, string> = {
  hagen: '🐮', havet: '🐠', vagen: '🚗', speldosan: '🎵', ord: '🔤',
  vaxlande: '🌦️', sol: '☀️', moln: '☁️', regn: '🌧️', hagel: '🧊', aska: '⛈️', sno: '❄️',
};
const NOTICES: Record<LockStatus, string> = {
  ready: '',
  partial: 'Låset fungerar, men volymen eller aviseringarna kan inte styras på den här datorn.',
  missing: 'Datorns egna kortkommandon kan inte stängas av här. Lämna inte barnet ensamt med datorn.',
  failed: 'Låset fungerar inte, så leken stoppas. Starta om Knattra innan ni leker vidare.',
  permission: 'Låset behöver ditt tillstånd. Slå på Knattra under Integritet och säkerhet, Hjälpmedel. Utan det kan barnet nå resten av datorn.',
  web: 'Det här är en smakbit för webben. Hela Knattra är en app för datorn: den är gjord för tangentbordet, och bara den kan hålla resten av datorn låst. Lämna inte barnet ensamt här.',
};
type Choice = 'scene' | 'season' | 'look' | 'weather' | 'minutes';
type Switch = 'voice' | 'letterSounds' | 'calm' | 'lively' | 'trackpad';

/** The adult's panel, beside the world. Every choice is saved at once and shows in the world. */
export class Setup {
  private panel = document.querySelector<HTMLElement>('#setup')!;
  private notice = el('p', { className: 'notice', hidden: true });
  private start = el('button', { type: 'button', className: 'start', textContent: 'Starta' });
  private news = el('p', { className: 'news', hidden: true });
  private recorder: Recorder | null = null;
  private about = el('p', { className: 'about' });
  /** What a scene under water has no use for. */
  private above: HTMLFieldSetElement[];

  constructor(private bridge: Bridge, audio: AudioEngine, private settings: Settings, private changed: () => void) {
    this.start.addEventListener('click', () => {
      audio.resume(); // a browser allows sound only after a click
      bridge.start();
    });
    const quit = el('button', { type: 'button', className: 'plain', textContent: 'Avsluta', hidden: bridge.web ?? false }); // a page cannot close itself
    quit.addEventListener('click', () => bridge.quit());
    const record = el('button', { type: 'button', className: 'plain', textContent: 'Spela in egna röster', hidden: bridge.web ?? false });
    if (!bridge.web) this.recorder = new Recorder(bridge, audio);
    record.addEventListener('click', () => this.recorder?.open());

    const volume = el('input', { type: 'range', min: '10', max: '100', step: '5', value: String(settings.volume) });
    const volumeText = el('output', { textContent: `${settings.volume} %` });
    const loud = el('small', { textContent: 'Högt för små öron. Lyssna själv först, där barnet sitter.', hidden: settings.volume <= 60 });
    volume.addEventListener('input', () => {
      loud.hidden = Number(volume.value) <= 60;
      volumeText.textContent = `${volume.value} %`;
      this.set('volume', Number(volume.value));
    });
    const names = (from: Record<string, string>) => Object.entries(from).map(([value, name]) => ({ value, name }));
    this.above = [this.choice('season', 'Årstid', names(SEASONS)), this.choice('weather', 'Väder', names(SKIES))];

    this.panel.append(
      el('div', { className: 'choices' },
        el('h1', {}, 'Knattra'),
        this.notice, this.news,
        el('section', {}, this.choice('scene', 'Vad ska vi leka?', Object.entries(SCENES).map(([value, { name }]) => ({ value, name })), 'cards'), this.about),
        el('section', {}, el('h2', {}, 'Världen'), this.choice('look', 'Stil', names(LOOKS)), ...this.above,
          this.toggle('trackpad', 'Vrid världen med styrplattan', 'Åt sidan snurrar, neråt visar ovanifrån. Prova här bredvid: klicka och dra.')),
        el('section', {}, el('h2', {}, 'Leken'),
          this.choice('minutes', 'Solen går ner efter', MINUTES.map((value) => ({ value, name: value ? `${value} min` : 'Aldrig' }))),
          el('label', { className: 'slider', hidden: bridge.web ?? false }, el('span', {}, 'Ljudstyrka när det är låst'), volume, volumeText, loud),
          this.toggle('voice', 'Rösten säger orden')),
        el('details', {}, el('summary', {}, 'Fler val'),
          this.toggle('lively', 'Häng med när många tangenter trycks'),
          ...(bridge.web ? [] : [this.toggle('letterSounds', 'Bokstavsljud i Ord', 'Från tre år.')]), // they are recorded
          this.toggle('calm', 'Enklare bild', 'För en långsam dator.'),
          record)),
      el('footer', {},
        el('div', { className: 'go' }, this.start, quit),
        el('p', { className: 'exits keys' }, 'Avsluta leken: skriv ', el('b', {}, 'vuxen'), ', sedan ', el('b', {}, 'Esc'), '. Till menyn: håll ', el('b', {}, 'Q'), ' och ', el('b', {}, 'P'), ' i två sekunder.'),
        el('p', { className: 'exits touch' }, 'Till menyn: håll fingret på texten uppe till höger i två sekunder.')),
    );
    this.fit();
  }

  /** How many pixels of the world the panel hides on the left. */
  covers(): number {
    const { right, width } = this.panel.getBoundingClientRect();
    return width < innerWidth * 0.6 ? right : 0;
  }

  lock(status: LockStatus): void {
    this.notice.hidden = status === 'ready';
    this.notice.textContent = NOTICES[status];
    if (status === 'permission') {
      const allow = el('button', { type: 'button', className: 'plain', textContent: 'Tillåt låset' });
      allow.addEventListener('click', () => this.bridge.allow());
      this.notice.append(' ', allow);
    }
    if (status === 'web') {
      // To the page and not the file: it says how to install it and what it needs.
      const get = el('a', { href: 'https://github.com/kallewesterling/knattra/releases/latest', target: '_blank', rel: 'noopener', textContent: 'Hämta appen för Mac, Windows eller Linux' });
      this.notice.append(' ', get, '. På Linux fungerar låset bara med skrivbordet Hyprland.');
    }
  }
  /** A newer version. The app starts again by itself when it has been fetched. */
  update(status: UpdateStatus): void {
    this.news.hidden = status.is === 'none';
    this.start.disabled = status.is === 'fetching';
    if (status.is === 'available') {
      const get = el('button', { type: 'button', className: 'plain', textContent: 'Uppdatera' });
      get.addEventListener('click', () => this.bridge.update());
      this.news.replaceChildren(`Det finns en ny version, ${status.version}.`, get);
    } else {
      this.news.textContent = status.is === 'fetching' ? `Hämtar den nya versionen: ${status.percent} %. Sedan startar Knattra om.`
        : status.is === 'ready' ? 'Den nya versionen startar nästa gång ni öppnar Knattra.'
        : 'Den nya versionen gick inte att hämta. Försök igen nästa gång ni öppnar Knattra.';
    }
  }
  /** Play begins. */
  leave(): void {
    this.recorder?.leave();
  }

  private set<K extends keyof Settings>(key: K, value: Settings[K]): void {
    this.settings[key] = value;
    this.bridge.save({ ...this.settings });
    this.fit();
    this.changed();
  }
  private fit(): void {
    const { scene } = this.settings;
    this.about.textContent = `${SCENES[scene].about}.${scene === 'havet' ? ' Här nere finns varken årstider eller väder.' : ''}`;
    for (const one of this.above) one.disabled = scene === 'havet';
  }
  private choice(key: Choice, title: string, options: { value: string | number; name: string }[], look = 'row'): HTMLFieldSetElement {
    return el('fieldset', { className: look }, el('legend', {}, title), el('div', {}, ...options.map(({ value, name }) => {
      const input = el('input', { type: 'radio', name: key, value: String(value), checked: this.settings[key] === value });
      input.addEventListener('change', () => this.set(key, value as never));
      const picture = PICTURES[value];
      return el('label', {}, input, el('span', {}, ...(picture ? [el('i', { ariaHidden: 'true' }, picture)] : []), name));
    })));
  }
  private toggle(key: Switch, name: string, about?: string): HTMLElement {
    const input = el('input', { type: 'checkbox', name: key, checked: this.settings[key] });
    input.addEventListener('change', () => this.set(key, input.checked));
    return el('label', { className: `switch ${key}` }, el('span', {}, name, ...(about ? [el('small', {}, about)] : [])), input);
  }
}
