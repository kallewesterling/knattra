import { EventEmitter } from 'node:events';
import { beforeEach, expect, it, vi } from 'vitest';
import type { UpdateStatus } from '../app/shared/messages';

const updater = vi.hoisted(() => ({ current: null as any }));
vi.mock('electron', () => ({ app: { isPackaged: true } }));
vi.mock('electron-updater', () => ({ get autoUpdater() { return updater.current; } }));
const { Updates } = await import('../app/main/update');

let told: UpdateStatus[] = [];
let locked = false;
let updates: InstanceType<typeof Updates>;
beforeEach(() => {
  told = [];
  locked = false;
  updater.current = Object.assign(new EventEmitter(), {
    checkForUpdates: vi.fn(async () => null), downloadUpdate: vi.fn(async () => []), quitAndInstall: vi.fn(),
  });
  updates = new Updates((status) => told.push(status), () => locked);
});
const found = (): void => void updater.current.emit('update-available', { version: '0.2.0' });

it('asks once, and fetches nothing until told to', () => {
  updates.hello();
  updates.hello();
  found();
  expect(updater.current.autoDownload).toBe(false);
  expect(updater.current.checkForUpdates).toHaveBeenCalledTimes(1);
  expect(updater.current.downloadUpdate).not.toHaveBeenCalled();
  expect(told.at(-1)).toEqual({ is: 'available', version: '0.2.0' });
  updates.fetch();
  updates.fetch();
  expect(updater.current.downloadUpdate).toHaveBeenCalledTimes(1);
  updater.current.emit('update-downloaded');
  expect(updater.current.quitAndInstall).toHaveBeenCalledTimes(1);
});
it('never restarts or fetches while the app is locked', () => {
  found();
  locked = true;
  updates.fetch();
  expect(updater.current.downloadUpdate).not.toHaveBeenCalled();
  locked = false;
  updates.fetch();
  locked = true;
  updater.current.emit('update-downloaded');
  expect(updater.current.quitAndInstall).not.toHaveBeenCalled();
  expect(told.at(-1)).toEqual({ is: 'ready' });
});
it('tells when it is fetching, as play cannot begin then', () => {
  found();
  expect(updates.fetching).toBe(false);
  updates.fetch();
  expect(updates.fetching).toBe(true);
  updater.current.emit('download-progress', { percent: 50 });
  expect(updates.fetching).toBe(true);
  updater.current.emit('error', new Error('offline'));
  expect(updates.fetching).toBe(false);
});
it('says nothing about a missing network, unless the adult is waiting', () => {
  updates.hello();
  updater.current.emit('error', new Error('offline'));
  expect(told).toEqual([{ is: 'none' }]);
  found();
  updates.fetch();
  updater.current.emit('error', new Error('offline'));
  expect(told.at(-1)).toEqual({ is: 'failed' });
});
