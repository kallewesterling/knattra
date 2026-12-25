import type { AppState } from './messages';

export type StateEvent = 'start' | 'toggle' | 'sunset' | 'asleep' | 'exit' | 'escape';

/** How long the goodnight lasts, and how much of it is the sunset. */
export const GOODNIGHT_MS = 7000;
export const GOODNIGHT_SUNSET_MS = 4500;

/** Spec §7.1. `exit` is the exit word. Where it changes nothing, the app quits at once. */
export function next(state: AppState, event: StateEvent): AppState {
  switch (event) {
    case 'start':
      return state === 'setup' ? 'play' : state;
    case 'toggle':
      return state === 'setup' ? 'play' : 'setup';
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

export const isLocked = (state: AppState): boolean => state !== 'setup';
