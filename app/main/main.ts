import { app, BrowserWindow, ipcMain, Menu, powerSaveBlocker, session } from 'electron';
import { join } from 'node:path';
import type { AppState } from '../shared/messages';
import { ExitWatcher, HOLD_MS } from '../shared/exits';
import { isLocked, next, type StateEvent } from '../shared/state';

// Both ways out are detected here, not in the page, so they keep working when the page hangs.
// This process only watches keys and must never cancel them: Chromium drops the key-up of a
// cancelled key-down, and a tapped Q would then count as held for ever. The page cancels them.

let win: BrowserWindow;
let state: AppState = 'setup';
let quitting = false;
let holdTimer: NodeJS.Timeout | undefined;
let awake: number | undefined;
const exits = new ExitWatcher();
const crashes: number[] = [];

function send(channel: 'state' | 'hold', value: string | boolean): void {
  if (!win.isDestroyed() && !win.webContents.isCrashed()) win.webContents.send(channel, value);
}

function advance(event: StateEvent): void {
  state = next(state, event);
  const locked = isLocked(state);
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
    },
  });

  const page = win.webContents;
  page.on('before-input-event', (_event, input) => {
    const now = performance.now();
    if (input.type === 'keyUp') {
      exits.up(input.code, now);
    } else if (!input.isAutoRepeat) {
      if (exits.down(input.code, now)) return app.quit();
    }
    syncHold();
  });
  page.setWindowOpenHandler(() => ({ action: 'deny' }));
  page.on('will-navigate', (event) => event.preventDefault());
  page.on('did-finish-load', () => send('state', state));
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
  ipcMain.on('start', () => advance('start'));

  void app.whenReady().then(() => {
    Menu.setApplicationMenu(null);
    session.defaultSession.webRequest.onBeforeRequest((details, done) =>
      done({ cancel: !details.url.startsWith('file:') }),
    );
    session.defaultSession.setPermissionRequestHandler((_page, _permission, done) => done(false));
    createWindow();
  });
}
