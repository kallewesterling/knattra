import { expect, it } from 'vitest';
import { keyAt, KeyboardModel, positionOf } from '../app/renderer/core/keyboard';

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

it('answers every key of a slap when playing along, with rising energy', () => {
  const model = new KeyboardModel();
  const slap = ['KeyA', 'KeyS', 'KeyD', 'KeyF', 'KeyG', 'KeyH', 'KeyJ', 'KeyK', 'KeyL'].map((code, i) => model.press(code, i * 5, true));
  expect(slap.every(Boolean)).toBe(true);
  expect(slap[0]!.energy).toBe(0);
  expect(slap.at(-1)!.energy).toBe(1);
  expect(model.press('KeyA', 2000, true)!.energy).toBe(0); // calm again
});

it('stays calm for one key at a time, and has a limit', () => {
  const model = new KeyboardModel();
  for (let t = 0; t < 5000; t += 350) expect(model.press('KeyA', t, true)!.energy).toBe(0);
  let passed = 0;
  for (let t = 10_000; t < 20_000; t += 10) if (model.press('KeyA', t, true)) passed++;
  expect(passed).toBe(240);
});

it('gives a finger on the screen the key at the same place', () => {
  for (const code of ['Digit1', 'KeyQ', 'KeyP', 'KeyG', 'KeyM']) {
    const { x, row } = positionOf(code);
    expect(keyAt(x, (row + 0.5) / 4)).toBe(code);
  }
  for (const [x, y] of [[0, 0], [1, 1], [0, 1], [1, 0], [-1, 2]] as const) expect(positionOf(keyAt(x, y)).kind).toBe('grid');
});
