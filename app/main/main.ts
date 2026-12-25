import { app, BrowserWindow, ipcMain, Menu, powerSaveBlocker, session } from 'electron';
import { mkdirSync, readdirSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import type { AppState, LockStatus } from '../shared/messages';
import { ExitWatcher, HOLD_MS } from '../shared/exits';
import { clean, WINDDOWN_MS, type Settings } from '../shared/settings';
import { GOODNIGHT_MS, isLocked, next, type StateEvent } from '../shared/state';
import { SystemLock } from './lock';

// Both ways out are detected here, not in the page, so they keep working when the page hangs.
// This process only watches keys and must never cancel them: Chromium drops the key-up of a
// cancelled key-down, and a tapped Q would then count as held for ever. The page cancels them.

let win: BrowserWindow;
let state: AppState = 'setup';
let quitting = false;
let holdTimer: NodeJS.Timeout | undefined;
let awake: number | undefined;
let clock: NodeJS.Timeout | undefined;
let lock: SystemLock;
let settings: Settings;
const timeScale = Number(process.env.KNATTRA_TIME_SCALE) || 1;
const exits = new ExitWatcher();
const crashes: number[] = [];

function send(channel: 'state' | 'hold' | 'lock', value: string | boolean): void {
  if (!win.isDestroyed() && !win.webContents.isCrashed()) win.webContents.send(channel, value);
}

function advance(event: StateEvent): void {
  const before = state;
  state = next(state, event);
  if (state === before) return;
  const locked = isLocked(state);
  if (locked) void lock.engage(settings.volume, settings.trackpad);
  else lock.release();
  runClock();
  win.setKiosk(locked);
  win.setAlwaysOnTop(locked, 'screen-saver');
  if (locked && awake === undefined) {
    awake = powerSaveBlocker.start('prevent-display-sleep');
  } else if (!locked && awake !== undefined) {
    powerSaveBlocker.stop(awake);
    awake = undefined;
  }
  send('state', state);
}

/** The sun sets when the time is up, and it is night when the sunset is over. */
function runClock(): void {
  clearTimeout(clock);
  if (state === 'play' && settings.minutes > 0) {
    clock = setTimeout(() => advance('sunset'), (settings.minutes * 60_000) / timeScale);
  } else if (state === 'winddown') {
    clock = setTimeout(() => advance('asleep'), WINDDOWN_MS / timeScale);
  } else if (state === 'goodnight') {
    clock = setTimeout(() => advance('asleep'), GOODNIGHT_MS);
  }
}

const file = (...path: string[]): string => join(app.getPath('userData'), ...path);
const isId = (id: unknown): id is string => typeof id === 'string' && /^[a-z0-9-]+$/.test(id);

function read(path: string): Buffer | null {
  try {
    return readFileSync(path);
  } catch {
    return null;
  }
}

function serveFiles(): void {
  const saved = read(file('settings.json'));
  try {
    settings = clean(JSON.parse(saved?.toString() ?? 'null'));
  } catch {
    settings = clean(null);
  }
  mkdirSync(file('voice'), { recursive: true });
  ipcMain.handle('load', () => settings);
  ipcMain.on('save', (_e, raw) => {
    settings = clean(raw);
    writeFileSync(file('settings.json.new'), JSON.stringify(settings, null, 2));
    renameSync(file('settings.json.new'), file('settings.json'));
  });
  ipcMain.handle('clip', (_e, id) =>
    isId(id) ? (read(file('voice', `${id}.webm`)) ?? read(join(__dirname, '../../app/assets/audio', `${id}.ogg`))) : null);
  ipcMain.handle('recorded', () => readdirSync(file('voice')).map((name) => name.replace('.webm', '')));
  ipcMain.handle('record', (_e, id, sound: ArrayBuffer | null) => {
    if (!isId(id)) return;
    if (sound) writeFileSync(file('voice', `${id}.webm`), Buffer.from(sound));
    else rmSync(file('voice', `${id}.webm`), { force: true });
  });
}

/** Start or stop the two-second timer to match what is held. */
function syncHold(): void {
  if (exits.holdSince !== null && !holdTimer) {
    send('hold', true);
    holdTimer = setTimeout(() => {
      exits.consumeHold();
      syncHold();
      advance('toggle');
    }, HOLD_MS);
  } else if (exits.holdSince === null && holdTimer) {
    clearTimeout(holdTimer);
    holdTimer = undefined;
    send('hold', false);
  }
}

function createWindow(): void {
  win = new BrowserWindow({
    fullscreen: true,
    frame: false,
    title: 'Knattra',
    backgroundColor: '#a9d8ec',
    webPreferences: {
      preload: join(__dirname, 'preload.js'),
      devTools: false,
      spellcheck: false,
      // Sound must be ready for the first key press.
      autoplayPolicy: 'no-user-gesture-required',
      backgroundThrottling: false,
      additionalArguments: [`--time-scale=${timeScale}`, `--weather=${process.env.KNATTRA_WEATHER ?? ''}`],
    },
  });

  const page = win.webContents;
  page.on('before-input-event', (_event, input) => {
    const now = performance.now();
    if (input.type === 'keyUp') {
      exits.up(input.code, now);
    } else if (!input.isAutoRepeat) {
      if (exits.escape(input.code, now)) advance('escape');
      if (exits.down(input.code, now)) {
        // First a quick goodnight. Typed again, or when it is night already, quit at once.
        const before = state;
        advance('exit');
        if (state === before) return app.quit();
      }
    }
    syncHold();
  });
  page.setWindowOpenHandler(() => ({ action: 'deny' }));
  page.on('will-navigate', (event) => event.preventDefault());
  page.on('render-process-gone', () => {
    // Bring the world back, but do not loop on a page that cannot run.
    const now = performance.now();
    crashes.push(now);
    if (crashes.filter((t) => now - t < 60_000).length > 3) app.quit();
    else page.reload();
  });

  win.on('blur', () => {
    exits.clear();
    syncHold();
  });
  win.on('close', (event) => {
    if (isLocked(state) && !quitting) event.preventDefault();
  });

  void win.loadFile(join(__dirname, '../renderer/index.html'));
}

if (!app.requestSingleInstanceLock()) {
  app.quit();
} else {
  // Also covers SIGTERM, so the lock helper can always end the app.
  app.on('before-quit', () => (quitting = true));
  app.on('window-all-closed', () => app.quit());
  // The page asks when it is listening. Sent on load, these would arrive too early and be lost.
  ipcMain.on('ready', () => {
    send('lock', lock.available ? 'ready' : 'missing');
    send('state', state);
  });
  ipcMain.on('start', () => advance('start'));
  ipcMain.on('quit', () => isLocked(state) || app.quit());

  void app.whenReady().then(() => {
    Menu.setApplicationMenu(null);
    session.defaultSession.webRequest.onBeforeRequest((details, done) =>
      done({ cancel: !/^(file|blob|data):/.test(details.url) }),
    );
    // The microphone, for the parent's own recordings, and only while unlocked.
    session.defaultSession.setPermissionRequestHandler((_page, permission, done, details) =>
      // While locked, only the pointer, and only to keep it inside the page.
      done(isLocked(state) ? permission === 'pointerLock' && settings.trackpad :
        permission === 'media' && 'mediaTypes' in details && details.mediaTypes?.join() === 'audio'));
    serveFiles();
    lock = new SystemLock((status: LockStatus) => {
      // Never leave a child at a desktop that is not locked.
      if (status === 'failed' && isLocked(state)) advance('toggle');
      send('lock', status);
    });
    createWindow();
  });
}
