import { SCENES, SEASONS, type SceneName, type Season } from './content';

export interface Settings {
  scene: SceneName;
  season: Season;
  /** Minutes until the sun sets; 0 is never. */
  minutes: number;
  /** System volume while locked, in percent. */
  volume: number;
  voice: boolean;
  letterSounds: boolean;
  calm: boolean;
  /** Play along when many keys come at once. Off: at most five answers a second. */
  lively: boolean;
}

export const MINUTES = [5, 10, 15, 20, 0];
export const DEFAULTS: Settings = {
  scene: 'hagen', season: 'sommar', minutes: 10, volume: 35, voice: true, letterSounds: false, calm: false, lively: true,
};

/** Settings from a file or a page, with anything missing or wrong put back to its default. */
export function clean(raw: unknown): Settings {
  const r = (typeof raw === 'object' && raw !== null ? raw : {}) as Partial<Record<keyof Settings, unknown>>;
  const flag = (key: 'voice' | 'letterSounds' | 'calm' | 'lively') => (typeof r[key] === 'boolean' ? r[key] : DEFAULTS[key]);
  return {
    scene: Object.hasOwn(SCENES, String(r.scene)) ? (r.scene as SceneName) : DEFAULTS.scene,
    season: Object.hasOwn(SEASONS, String(r.season)) ? (r.season as Season) : DEFAULTS.season,
    minutes: MINUTES.includes(r.minutes as number) ? (r.minutes as number) : DEFAULTS.minutes,
    volume: typeof r.volume === 'number' && r.volume >= 10 && r.volume <= 60 ? Math.round(r.volume) : DEFAULTS.volume,
    voice: flag('voice'), letterSounds: flag('letterSounds'), calm: flag('calm'), lively: flag('lively'),
  };
}

/** The sun sets for this long before the night (spec §6.5). */
export const WINDDOWN_MS = 90_000;
