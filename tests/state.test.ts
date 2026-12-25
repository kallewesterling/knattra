import { clean } from '../app/shared/settings';
import { expect, it, test } from 'vitest';
import { isLit, isLocked, next } from '../app/shared/state';

it('plays only when the desktop is locked', () => {
  for (const event of ['toggle', 'start'] as const) expect(next('setup', event)).toBe('locking');
  expect(next('locking', 'locked')).toBe('play');
  for (const event of ['start', 'sunset', 'asleep', 'exit', 'escape'] as const) expect(next('locking', event)).toBe('locking');
  for (const state of ['setup', 'night'] as const) expect(next(state, 'locked')).toBe(state);
});

it('toggles back to setup', () => {
  for (const state of ['locking', 'play', 'winddown', 'night'] as const) expect(next(state, 'toggle')).toBe('setup');
});

it('runs one way from play to night', () => {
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
  expect((['setup', 'locking', 'play', 'winddown', 'night'] as const).map(isLocked)).toEqual([false, true, true, true, true]);
});

it('keeps the screen on only while there is something to see', () => {
  for (const state of ['play', 'winddown', 'goodnight'] as const) expect(isLit(state)).toBe(true);
  for (const state of ['setup', 'night', 'dark'] as const) expect(isLit(state)).toBe(false);
});

test('the volume goes from 10 to 100 percent, and starts at 35', () => {
  expect(clean({ volume: 100 }).volume).toBe(100);
  expect(clean({ volume: 10 }).volume).toBe(10);
  for (const wrong of [101, 0, '50', null]) expect(clean({ volume: wrong }).volume).toBe(35);
});
