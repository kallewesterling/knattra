import type { AppState } from '../shared/messages';

export type StateEvent = 'start' | 'toggle' | 'sunset' | 'asleep';

/** Spec §7.1. Quitting works in every state, so it is not a state here. */
export function next(state: AppState, event: StateEvent): AppState {
  switch (event) {
    case 'start':
      return state === 'setup' ? 'play' : state;
    case 'toggle':
      return state === 'setup' ? 'play' : 'setup';
    case 'sunset':
      return state === 'play' ? 'winddown' : state;
    case 'asleep':
      return state === 'winddown' ? 'night' : state;
  }
}

export const isLocked = (state: AppState): boolean => state !== 'setup';
