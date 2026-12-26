/// <reference types="vite/client" />
import type { AppState, Bridge } from '../shared/messages';
import { ExitWatcher, HOLD_KEYS, HOLD_MS } from '../shared/exits';
import { clean, WINDDOWN_MS, type Settings } from '../shared/settings';
import { GOODNIGHT_MS, isLocked, next, type StateEvent } from '../shared/state';

/** A name of its own: other pages on the same site share this storage. */
const KEY = 'knattra.settings';
const CLIPS = import.meta.glob<string>('../assets/audio/*.ogg', { query: '?url&no-inline', import: 'default', eager: true });

/** A browser does not always tell when a key comes up: never for Caps Lock on a Mac, nor for a key pressed with
    Cmd. One of these not heard from for this long is taken to be up, or Q and P would never work again. */
const FORGET_MS = 3000;

/** Chromium only, and only in fullscreen: most shortcuts then come to the page. Holding Escape always gets out. */
type KeyboardLock = { keyboard?: { lock?(): Promise<void> } };

/**
 * Stands in for Electron when the page is opened in an ordinary browser, as a preview or published.
 * It is not a safe lock: some of the browser's and the desktop's own shortcuts still work.
 */
export function browserBridge(): Bridge {
  const exits = new ExitWatcher();
  let state: AppState = 'setup';
  let timer: number | undefined;
  let onState = (_state: AppState, _age: number): void => {};
  let onHold = (_holding: boolean): void => {};

  const timeScale = Number(new URLSearchParams(location.search).get('speed')) || 1;
  /** The storage can be switched off, full or hold something else. The choices then last until the page closes. */
  const stored = (): Settings => {
    try {
      return clean(JSON.parse(localStorage.getItem(KEY) ?? 'null'));
    } catch {
      return clean(null);
    }
  };
  let settings = stored();
  let clock: number | undefined;

  const enter = (newState: AppState): void => {
    if (newState === state) return;
    state = newState;
    onState(state, 0);
    clearTimeout(clock);
    if (state === 'locking') return advance('locked'); // there is nothing to wait for
    const { minutes } = settings;
    if (state === 'play' && minutes) clock = setTimeout(() => advance('sunset'), (minutes * 60_000) / timeScale);
    if (state === 'winddown') clock = setTimeout(() => advance('asleep'), WINDDOWN_MS / timeScale);
    if (state === 'goodnight') clock = setTimeout(() => advance('asleep'), GOODNIGHT_MS);
    // Fullscreen can be refused, for instance on a phone. The page works without it.
    if (state === 'play') {
      document.documentElement.requestFullscreen?.()
        .then(() => (navigator as KeyboardLock).keyboard?.lock?.())
        .catch(() => {});
    } else if (!isLocked(state) && document.fullscreenElement) document.exitFullscreen().catch(() => {});
  };
  const advance = (event: StateEvent): void => enter(next(state, event));
  const syncHold = (): void => {
    const held = exits.holdSince !== null;
    if (held && timer === undefined) {
      onHold(true);
      timer = setTimeout(() => {
        exits.consumeHold();
        syncHold();
        advance('toggle');
      }, HOLD_MS);
    } else if (!held && timer !== undefined) {
      clearTimeout(timer);
      timer = undefined;
      onHold(false);
    }
  };

  /** The keys that are down, each with the name it went down by and when it was last heard from. */
  const down = new Map<string, { name: string; heard: number }>();
  addEventListener('keydown', (key) => {
    const now = performance.now();
    for (const [code, { name, heard }] of down) {
      if (HOLD_KEYS.includes(name) || now - heard < FORGET_MS) continue;
      down.delete(code);
      exits.up(name, now);
    }
    // By the letter on the key, so that it also works on a French keyboard.
    const name = /^[a-z]$/i.test(key.key) ? `Key${key.key.toUpperCase()}` : key.code;
    down.set(key.code, { name: down.get(key.code)?.name ?? name, heard: now });
    if (key.repeat) return syncHold();
    // A page cannot close its own tab, so the exit word goes back to Setup.
    if (exits.escape(name, now) && next(state, 'escape') !== state) enter('setup');
    if (exits.down(name, now)) enter(next(state, 'exit') === state ? 'setup' : 'goodnight');
    syncHold();
  });
  addEventListener('keyup', (key) => {
    exits.up(down.get(key.code)?.name ?? key.code, performance.now());
    down.delete(key.code);
    syncHold();
  });
  // Without a keyboard: a finger held on the hint in the corner.
  let finger: number | undefined;
  const letGo = (): void => {
    if (finger === undefined) return;
    clearTimeout(finger);
    finger = undefined;
    onHold(false);
  };
  addEventListener('pointerdown', (touch) => {
    const { left, bottom } = document.querySelector('#tip')!.getBoundingClientRect();
    if (touch.pointerType !== 'touch' || !isLocked(state) || touch.clientX < left - 16 || touch.clientY > bottom + 16) return;
    letGo();
    onHold(true);
    finger = setTimeout(() => {
      letGo();
      enter('setup');
    }, HOLD_MS);
  });
  addEventListener('pointerup', letGo);
  addEventListener('pointercancel', letGo);
  addEventListener('blur', () => {
    exits.clear();
    down.clear();
    letGo();
    syncHold();
  });

  return {
    onState: (listener) => (onState = listener),
    onHold: (listener) => (onHold = listener),
    onLock: (listener) => listener('web'),
    onUpdate: () => {},
    update: () => {},
    ready: () => onState(state, 0),
    start: () => advance('start'),
    allow: () => {},
    quit: () => enter('setup'),
    load: async () => settings,
    save: (changed) => {
      settings = clean(changed);
      try {
        localStorage.setItem(KEY, JSON.stringify(settings));
      } catch {}
    },
    clip: async (id) => {
      const url = CLIPS[`../assets/audio/${id}.ogg`];
      if (!url) return null;
      // A phone on a train loses one now and then, and a sound that is lost stays silent.
      for (let wait = 300; wait < 3000; wait *= 3) {
        try {
          const answer = await fetch(url);
          if (answer.ok) return await answer.arrayBuffer();
          if (answer.status < 500) return null;
        } catch {}
        await new Promise((done) => setTimeout(done, wait));
      }
      return null;
    },
    recorded: async () => [],
    record: async () => false,
    timeScale,
    weather: new URLSearchParams(location.search).get('weather') ?? undefined,
    web: true,
  };
}
