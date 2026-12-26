import { chmodSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { helperFor, SystemLock } from '../app/main/lock';

let dir = '';
beforeEach(() => {
  mkdirSync(join(homedir(), '.cache'), { recursive: true });
  dir = mkdtempSync(join(homedir(), '.cache/knattra-lock-'));
  vi.stubEnv('KNATTRA_NO_LOCK', '');
});
afterEach(() => {
  vi.unstubAllEnvs();
  rmSync(dir, { recursive: true, force: true });
});

/** Windows cannot run the stand-in, which is a script. */
const standIn = it.skipIf(process.platform === 'win32');

/** A stand-in for lock/hyprland/knattra-lock, with what it does when asked to hold. */
function lock(hold: string): { lock: SystemLock; seen: string[] } {
  const helper = join(dir, 'helper');
  writeFileSync(helper, `#!/bin/bash\ncase $1 in check) echo ready ;; hold) ${hold} ;; esac\n`);
  chmodSync(helper, 0o755);
  const seen: string[] = [];
  return { seen, lock: new SystemLock(() => seen.push('locked'), () => seen.push('failed'), helper) };
}
const rest = (ms: number): Promise<void> => new Promise((done) => setTimeout(done, ms));
const HOLD = 'echo locked; cat >/dev/null; sleep 0.4';

standIn('says when the desktop is locked, and nothing when it is let go', async () => {
  const { lock: one, seen } = lock(HOLD);
  expect(one.status).toBe('ready');
  void one.engage(35, false);
  await vi.waitFor(() => expect(seen).toEqual(['locked']));
  one.release();
  await rest(700);
  expect(seen).toEqual(['locked']);
});

standIn('can lock again while the last lock is still putting things back', async () => {
  const { lock: one, seen } = lock(HOLD);
  void one.engage(35, false);
  await vi.waitFor(() => expect(seen).toEqual(['locked']));
  one.release();
  void one.engage(35, false);
  one.release();
  void one.engage(35, false);
  await vi.waitFor(() => expect(seen).toEqual(['locked', 'locked']), 3000);
  await rest(300);
  expect(seen).toEqual(['locked', 'locked']);
  one.release();
});

standIn('reports a helper that ends by itself', async () => {
  const { lock: one, seen } = lock('echo locked; sleep 0.1');
  void one.engage(35, false);
  await vi.waitFor(() => expect(seen).toEqual(['locked', 'failed']), 3000);
});

standIn('gives up on a helper that never locks', async () => {
  const { lock: one, seen } = lock('exec sleep 20');
  void one.engage(35, false);
  await vi.waitFor(() => expect(seen).toEqual(['failed']), 7000);
}, 10_000);

it('has a helper for Hyprland, macOS and Windows, and nowhere else', () => {
  expect(helperFor('linux', { HYPRLAND_INSTANCE_SIGNATURE: 'x' })).toMatch(/lock.hyprland.knattra-lock$/);
  expect(helperFor('darwin', {})).toMatch(/lock.macos.knattra-lock$/);
  expect(helperFor('linux', {})).toBeUndefined();
  expect(helperFor('win32', {})).toMatch(/lock.windows.knattra-lock\.exe$/);
});

it('says that the lock is missing when the helper is not there', () => {
  expect(new SystemLock(() => {}, () => {}, join(dir, 'none')).status).toBe('missing');
});
