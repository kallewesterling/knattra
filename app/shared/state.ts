import type { AppState } from './messages';

export type StateEvent = 'start' | 'locked' | 'toggle' | 'sunset' | 'asleep' | 'exit' | 'escape';

/** How long the goodnight lasts, and how much of it is the sunset. */
export const GOODNIGHT_MS = 7000;
export const GOODNIGHT_SUNSET_MS = 4500;

/** Spec §7.1. `exit` is the exit word. Where it changes nothing, the app quits at once. */
export function next(state: AppState, event: StateEvent): AppState {
  switch (event) {
    case 'start':
      return state === 'setup' ? 'locking' : state;
    case 'locked':
      return state === 'locking' ? 'play' : state;
    case 'toggle':
      return state === 'setup' ? 'locking' : 'setup';
    case 'sunset':
      return state === 'play' ? 'winddown' : state;
    case 'asleep':
      return state === 'winddown' ? 'night' : state === 'goodnight' ? 'dark' : state;
    case 'exit':
      return state === 'play' || state === 'winddown' ? 'goodnight' : state;
    case 'escape':
      return state === 'goodnight' || state === 'dark' ? 'setup' : state;
  }
}

/** True from the moment the lock is asked for, so that no key does anything while it closes. */
export const isLocked = (state: AppState): boolean => state !== 'setup';
/** The screen is kept on while there is something to see. At night and in the dark it may go to sleep. */
export const isLit = (state: AppState): boolean => ['locking', 'play', 'winddown', 'goodnight'].includes(state);
