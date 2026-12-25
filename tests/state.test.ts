import { clean } from '../app/shared/settings';
import { expect, it, test } from 'vitest';
import { isLocked, next } from '../app/shared/state';

it('toggles between setup and play', () => {
  expect(next('setup', 'toggle')).toBe('play');
  for (const state of ['play', 'winddown', 'night'] as const) expect(next(state, 'toggle')).toBe('setup');
});

it('runs one way from play to night', () => {
  expect(next('setup', 'start')).toBe('play');
  expect(next('play', 'sunset')).toBe('winddown');
  expect(next('winddown', 'asleep')).toBe('night');
  expect(next('night', 'start')).toBe('night');
  expect(next('setup', 'sunset')).toBe('setup');
});

it('says goodnight on the exit word, once', () => {
  expect(next('play', 'exit')).toBe('goodnight');
  expect(next('winddown', 'exit')).toBe('goodnight');
  // No change means quit at once.
  for (const state of ['goodnight', 'night', 'setup'] as const) expect(next(state, 'exit')).toBe(state);
  expect(next('goodnight', 'asleep')).toBe('dark');
  expect(next('dark', 'exit')).toBe('dark');
  expect(next('goodnight', 'toggle')).toBe('setup');
  expect(isLocked('dark')).toBe(true);
});

it('opens the menu with Escape only after the goodnight', () => {
  for (const state of ['goodnight', 'dark'] as const) expect(next(state, 'escape')).toBe('setup');
  for (const state of ['setup', 'play', 'winddown', 'night'] as const) expect(next(state, 'escape')).toBe(state);
  expect(isLocked('goodnight')).toBe(true);
});

it('locks everything but setup', () => {
  expect((['setup', 'play', 'winddown', 'night'] as const).map(isLocked)).toEqual([false, true, true, true]);
});

test('the volume goes from 10 to 100 percent, and starts at 35', () => {
  expect(clean({ volume: 100 }).volume).toBe(100);
  expect(clean({ volume: 10 }).volume).toBe(10);
  for (const wrong of [101, 0, '50', null]) expect(clean({ volume: wrong }).volume).toBe(35);
});
