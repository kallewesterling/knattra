import { describe, expect, it } from 'vitest';
import { ExitWatcher, EXIT_WORD } from '../app/shared/exits';

function type(watcher: ExitWatcher, codes: string[], gap = 200): boolean {
  let done = false;
  codes.forEach((code, i) => {
    done = watcher.down(code, i * gap);
    watcher.up(code, i * gap + 50);
  });
  return done;
}

describe('exit word', () => {
  it('matches the word', () => expect(type(new ExitWatcher(), EXIT_WORD)).toBe(true));
  it('matches after other keys and a false start', () =>
    expect(type(new ExitWatcher(), ['KeyA', 'KeyV', 'KeyU', ...EXIT_WORD])).toBe(true));
  it('allows two seconds between letters', () => {
    expect(type(new ExitWatcher(), EXIT_WORD, 2000)).toBe(true);
    expect(type(new ExitWatcher(), EXIT_WORD, 2001)).toBe(false);
  });
  it('rejects a key in the middle', () =>
    expect(type(new ExitWatcher(), ['KeyV', 'KeyU', 'KeyA', 'KeyX', 'KeyE', 'KeyN'])).toBe(false));
  it('counts a letter whose earlier key-up was lost', () => {
    const watcher = new ExitWatcher();
    watcher.down('KeyX', 0);
    expect(type(watcher, EXIT_WORD)).toBe(true);
  });
});

describe('two-key hold', () => {
  it('counts from when the second key goes down, in either order', () => {
    const watcher = new ExitWatcher();
    watcher.down('KeyP', 0);
    expect(watcher.holdSince).toBeNull();
    watcher.down('KeyQ', 300);
    watcher.down('KeyQ', 600); // a key already down does not restart it
    expect(watcher.holdSince).toBe(300);
  });
  it('is cancelled by a release or a third key, and restarts when that key comes up', () => {
    const watcher = new ExitWatcher();
    watcher.down('KeyQ', 0);
    watcher.down('KeyP', 0);
    watcher.down('KeyA', 500);
    expect(watcher.holdSince).toBeNull();
    watcher.up('KeyA', 900);
    expect(watcher.holdSince).toBe(900);
    watcher.up('KeyQ', 1000);
    expect(watcher.holdSince).toBeNull();
  });
  it('does not fire again until the keys come up', () => {
    const watcher = new ExitWatcher();
    watcher.down('KeyQ', 0);
    watcher.down('KeyP', 0);
    watcher.consumeHold();
    watcher.down('KeyP', 2100);
    expect(watcher.holdSince).toBeNull();
  });
  it('does not fire again when a third key is tapped during the same hold', () => {
    const watcher = new ExitWatcher();
    watcher.down('KeyQ', 0);
    watcher.down('KeyP', 0);
    watcher.consumeHold();
    watcher.down('KeyA', 2100);
    watcher.up('KeyA', 2200);
    expect(watcher.holdSince).toBeNull();
    watcher.up('KeyP', 2300);
    watcher.down('KeyP', 2400);
    expect(watcher.holdSince).toBe(2400);
  });
  it('works after focus was lost with a key down', () => {
    const watcher = new ExitWatcher();
    watcher.down('KeyA', 0);
    watcher.clear();
    watcher.down('KeyQ', 10);
    watcher.down('KeyP', 10);
    expect(watcher.holdSince).toBe(10);
  });
});

it('takes Escape only when no other key was pressed just before', () => {
  const watcher = new ExitWatcher();
  expect(watcher.escape('Escape', 0)).toBe(true);
  expect(watcher.escape('KeyA', 5000)).toBe(false);
  expect(watcher.escape('Escape', 5400)).toBe(false);
  expect(watcher.escape('Escape', 6000)).toBe(true);
});
