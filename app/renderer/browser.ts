import type { AppState, Bridge } from '../shared/messages';
import { ExitWatcher, HOLD_MS } from '../shared/exits';
import { clean, WINDDOWN_MS } from '../shared/settings';
import { GOODNIGHT_MS, isLocked, next, type StateEvent } from '../shared/state';

/**
 * Stands in for Electron when the page is opened in an ordinary browser, to try the scenes out.
 * It is not a lock: the browser's and the desktop's own shortcuts still work.
 */
export function browserBridge(): Bridge {
  const exits = new ExitWatcher();
  let state: AppState = 'setup';
  let timer: number | undefined;
  let onState = (_state: AppState): void => {};
  let onHold = (_holding: boolean): void => {};

  const timeScale = Number(new URLSearchParams(location.search).get('speed')) || 1;
  const stored = () => clean(JSON.parse(localStorage.getItem('settings') ?? 'null'));
  let clock: number | undefined;

  const enter = (newState: AppState): void => {
    state = newState;
    onState(state);
    clearTimeout(clock);
    const { minutes } = stored();
    if (state === 'play' && minutes) clock = setTimeout(() => advance('sunset'), (minutes * 60_000) / timeScale);
    if (state === 'winddown') clock = setTimeout(() => advance('asleep'), WINDDOWN_MS / timeScale);
    if (state === 'goodnight') clock = setTimeout(() => advance('asleep'), GOODNIGHT_MS);
    // Fullscreen can be refused, for instance on a phone. The preview works without it.
    if (isLocked(state)) document.documentElement.requestFullscreen?.().catch(() => {});
    else if (document.fullscreenElement) document.exitFullscreen().catch(() => {});
  };
  const advance = (event: StateEvent): void => enter(next(state, event));
  const syncHold = (): void => {
    if (exits.holdSince !== null && timer === undefined) {
      onHold(true);
      timer = setTimeout(() => {
        exits.consumeHold();
        syncHold();
        advance('toggle');
      }, HOLD_MS);
    } else if (exits.holdSince === null && timer !== undefined) {
      clearTimeout(timer);
      timer = undefined;
      onHold(false);
    }
  };

  addEventListener('keydown', (key) => {
    if (key.repeat) return;
    // A page cannot close its own tab, so the exit word goes back to Setup.
    if (exits.escape(key.code, performance.now()) && next(state, 'escape') !== state) enter('setup');
    if (exits.down(key.code, performance.now())) enter(next(state, 'exit') === state ? 'setup' : 'goodnight');
    syncHold();
  });
  addEventListener('keyup', (key) => {
    exits.up(key.code, performance.now());
    syncHold();
  });
  addEventListener('blur', () => {
    exits.clear();
    syncHold();
  });

  return {
    onState: (listener) => (onState = listener),
    onHold: (listener) => (onHold = listener),
    onLock: (listener) => listener('missing'),
    ready: () => onState(state),
    start: () => advance('start'),
    quit: () => enter('setup'),
    load: async () => stored(),
    save: (settings) => localStorage.setItem('settings', JSON.stringify(settings)),
    clip: async () => null,
    recorded: async () => [],
    record: async () => {},
    timeScale,
    weather: new URLSearchParams(location.search).get('weather') ?? undefined,
  };
}
