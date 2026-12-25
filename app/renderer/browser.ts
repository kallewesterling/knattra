import type { AppState, Bridge } from '../shared/messages';
import { ExitWatcher, HOLD_MS } from '../shared/exits';
import { isLocked, next, type StateEvent } from '../shared/state';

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

  const enter = (newState: AppState): void => {
    state = newState;
    onState(state);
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
    if (exits.down(key.code, performance.now())) enter('setup');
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
    start: () => advance('start'),
  };
}
