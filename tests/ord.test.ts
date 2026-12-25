import { beforeAll, expect, it, vi } from 'vitest';
import { positionOf } from '../app/renderer/core/keyboard';
import type { AudioEngine } from '../app/renderer/core/audio';
import { Ord } from '../app/renderer/scenes/ord';
import { WORDS } from '../app/shared/content';
import { clean } from '../app/shared/settings';

beforeAll(() => {
  // The letters are painted on a canvas, which there is none of here.
  const ink = { actualBoundingBoxAscent: 1, actualBoundingBoxDescent: 0 };
  const paint = { measureText: () => ink, translate() {}, scale() {}, fillText() {} };
  vi.stubGlobal('document', { createElement: () => ({ getContext: () => paint }) });
});

/** Presses G and K, `gap` seconds apart, and lets the keyboard rest. Returns what is said. */
function mash(gap: number): string[] {
  const said: string[] = [];
  const audio = { say: (...ids: string[]) => said.push(...ids), hush() {}, note() {}, effect() {} } as unknown as AudioEngine;
  const ord = new Ord({ audio, settings: clean({ voice: true }) });
  const run = (seconds: number): void => { for (let t = 0; t < seconds - 0.001; t += 0.01) ord.update(0.01, 0); };
  const press = (code: string): void => ord.press({ code, energy: 0.5, ...positionOf(code) }, 0);
  run(1);
  press('KeyG');
  run(gap);
  press('KeyK');
  run(0.6);
  ord.quiet();
  run(1);
  ord.dispose();
  return said;
}

it('says the word for the picture that is showing, whenever the mashing stops', () => {
  for (const gap of [0.05, 0.13, 0.2, 0.26, 0.35, 0.5, 0.79, 0.9]) expect(mash(gap), `${gap} s`).toEqual([WORDS.KeyK![0]!.id]);
});
