import { expect, it } from 'vitest';
import { KeyboardModel, positionOf } from '../app/renderer/core/keyboard';

it('places keys left to right as they sit on the keyboard', () => {
  const xs = ['KeyQ', 'KeyT', 'KeyP', 'BracketLeft'].map((code) => positionOf(code).x);
  expect(xs).toEqual([...xs].sort((a, b) => a - b));
  expect(positionOf('KeyQ')).toMatchObject({ kind: 'grid', row: 1 });
  expect(positionOf('KeyM').row).toBe(3);
});

it('knows the big keys and the quiet ones', () => {
  expect(['Space', 'Enter', 'Backspace'].map((code) => positionOf(code).kind)).toEqual(['big', 'big', 'big']);
  expect(['Escape', 'F5', 'MetaLeft', 'Tab', ''].map((code) => positionOf(code).kind)).toEqual(Array(5).fill('quiet'));
});

it('answers the first key of a slap at once and drops the rest', () => {
  const model = new KeyboardModel();
  expect(model.press('KeyA', 0)?.code).toBe('KeyA');
  expect(model.press('KeyS', 20)).toBeNull();
  expect(model.press('KeyD', 79)).toBeNull();
  expect(model.press('KeyF', 80)?.code).toBe('KeyF');
});

it('lets five events a second through', () => {
  const model = new KeyboardModel();
  let passed = 0;
  for (let t = 0; t < 10_000; t += 10) if (model.press('KeyA', t)) passed++;
  expect(passed).toBe(50);
});
