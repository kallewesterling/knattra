// @ts-expect-error The project has no Node types; only this check reads the disk.
import { existsSync } from 'node:fs';
import { expect, it } from 'vitest';
import { MODELS } from '../app/renderer/world/words';
import { LINES, WORDS } from '../app/shared/content';

const words = Object.values(WORDS).flat();

it('has a picture that can be built and move for every word', () => {
  for (const { id } of words) {
    const rig = MODELS[id]!();
    rig.move?.(1.3, 0.5);
    expect(rig.body.children.length, id).toBeGreaterThan(0);
  }
});
it('starts each word with its letter, and uses each word once', () => {
  for (const { letter, word } of words) expect(word[0]!.toUpperCase()).toBe(letter);
  expect(new Set(words.map(({ id }) => id)).size).toBe(words.length);
});
it('has a voice file for every line', () => {
  for (const { id } of LINES) expect(existsSync(`app/assets/audio/${id}.ogg`), id).toBe(true);
});
