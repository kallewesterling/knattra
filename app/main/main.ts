import { app, BrowserWindow, ipcMain, Menu, powerSaveBlocker, session, type IpcMainEvent, type IpcMainInvokeEvent } from 'electron';
import { mkdirSync, readdirSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { join, sep } from 'node:path';
import { pathToFileURL } from 'node:url';
import type { AppState, LockStatus, UpdateStatus } from '../shared/messages';
import { ExitWatcher, HOLD_MS } from '../shared/exits';
import { clean, WINDDOWN_MS, type Settings } from '../shared/settings';
import { GOODNIGHT_MS, isLit, isLocked, next, type StateEvent } from '../shared/state';
import { SystemLock } from './lock';
import { canUpdate, Updates } from './update';

// Both ways out are detected here, not in the page, so they keep working when the page hangs.
// This process only watches keys and must never cancel them: Chromium drops the key-up of a
// cancelled key-down, and a tapped Q would then count as held for ever. The page cancels them.

let win: BrowserWindow;
let state: AppState = 'setup';
/** This process has the session's clock. A page that comes back after a crash is told how far it has come. */
let stateAt = performance.now();
/** The page listens. Until then nothing is locked: an empty window has nothing to play. */
let listening = false;
/** The page crashed too often and a plain one took its place, which has no start panel. */
let broken = false;
let quitting = false;
let holdTimer: NodeJS.Timeout | undefined;
let awake: number | undefined;
let clock: NodeJS.Timeout | undefined;
let lock: SystemLock;
let updates: Updates | undefined;
let settings: Settings;
const timeScale = Number(process.env.KNATTRA_TIME_SCALE) || 1;
const mac = process.platform === 'darwin';
const exits = new ExitWatcher(mac);
const crashes: number[] = [];
/** Another program can steer the page of a finished app that it started this way, and must not get the microphone with it. */
const steered = app.isPackaged && ['remote-debugging-port', 'remote-debugging-pipe'].some((one) => app.commandLine.hasSwitch(one));
const PLAIN = `data:text/html;charset=utf-8,${encodeURIComponent('<title>Knattra</title><body style="background:#000;color:#777;font:16px sans-serif">Något gick fel. Skriv vuxen för att avsluta.')}`;
/** Recordings stay between a click by mistake and more than eight seconds can fill. */
const SOUND_BYTES = [500, 2_000_000] as const;

function send(channel: 'state' | 'hold' | 'lock' | 'update', ...values: (string | boolean | number | UpdateStatus)[]): void {
  if (!win.isDestroyed() && !win.webContents.isCrashed()) win.webContents.send(channel, ...values);
}
const sendState = (): void => send('state', state, performance.now() - stateAt);
/** Messages count only from the page itself. */
const ours = (event: IpcMainEvent | IpcMainInvokeEvent): boolean => event.senderFrame === win.webContents.mainFrame;

function advance(event: StateEvent): void {
  // The app starts again when a new version has come, and it uses no network while it is locked.
  if (state === 'setup' && (!listening || updates?.fetching)) return;
  const before = state;
  state = next(state, event);
  if (state === before) return;
  // The plain page has nothing to go back to.
  if (broken && !isLocked(state)) return app.quit();
  stateAt = performance.now();
  const locked = isLocked(state);
  const timed = (what: string): void => { if (process.env.KNATTRA_LOCK_LOG) console.error(`main: ${what} ${Math.round(performance.now() - stateAt)} ms after ${state}`); };
  if (locked) void lock.engage(settings.volume, settings.trackpad);
  else lock.release();
  runClock();
  timed('engaged');
  win.setKiosk(locked);
  timed('kiosk');
  // On Windows the end of kiosk mode is the end of fullscreen too.
  if (!locked && process.platform === 'win32') win.setFullScreen(true);
  win.setAlwaysOnTop(locked, 'screen-saver');
  timed('on top');
  if (isLit(state) && awake === undefined) {
    awake = powerSaveBlocker.start('prevent-display-sleep');
  } else if (!isLit(state) && awake !== undefined) {
    powerSaveBlocker.stop(awake);
    awake = undefined;
  }
  timed('awake');
  if (process.env.KNATTRA_LOCK_LOG) setImmediate(() => timed('free'));
  sendState();
  if (state === 'locking' && !lock.available) advance('locked'); // nothing to wait for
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

/** Never leaves half a file, whatever happens on the way. */
function write(path: string, data: string | Buffer): void {
  writeFileSync(`${path}.new`, data);
  renameSync(`${path}.new`, path);
}

function serveFiles(): void {
  const saved = read(file('settings.json'));
  try {
    settings = clean(JSON.parse(saved?.toString() ?? 'null'));
  } catch {
    settings = clean(null);
  }
  ipcMain.handle('load', (event) => (ours(event) ? settings : null));
  ipcMain.on('save', (event, raw) => {
    if (!ours(event) || isLocked(state)) return;
    settings = clean(raw);
    try {
      write(file('settings.json'), JSON.stringify(settings, null, 2));
    } catch (error) {
      console.error('The settings hold for now but were not saved.', error);
    }
  });
  ipcMain.handle('clip', (event, id, builtIn) => {
    if (!ours(event) || !isId(id)) return null;
    return (builtIn ? null : read(file('voice', `${id}.webm`))) ?? read(join(__dirname, '../../app/assets/audio', `${id}.ogg`));
  });
  ipcMain.handle('recorded', (event) => {
    if (!ours(event)) return [];
    mkdirSync(file('voice'), { recursive: true });
    return readdirSync(file('voice')).filter((name) => name.endsWith('.webm')).map((name) => name.slice(0, -5));
  });
  // What goes wrong here is thrown to the page, which tells the parent.
  ipcMain.handle('record', (event, id, sound: unknown) => {
    if (!ours(event) || !isId(id) || isLocked(state)) return false;
    const path = file('voice', `${id}.webm`);
    if (sound === null) {
      rmSync(path, { force: true });
      return true;
    }
    if (!(sound instanceof ArrayBuffer) || sound.byteLength < SOUND_BYTES[0] || sound.byteLength > SOUND_BYTES[1]) return false;
    mkdirSync(file('voice'), { recursive: true });
    write(path, Buffer.from(sound));
    return true;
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
      sandbox: true,
      contextIsolation: true,
      nodeIntegration: false,
      webviewTag: false,
      devTools: false,
      spellcheck: false,
      // Sound must be ready for the first key press.
      autoplayPolicy: 'no-user-gesture-required',
      backgroundThrottling: false,
      additionalArguments: [`--time-scale=${timeScale}`, `--weather=${process.env.KNATTRA_WEATHER ?? ''}`, ...(mac ? ['--grab'] : [])],
    },
  });

  const page = win.webContents;
  // WebRTC goes past the request filter below, so it gets no way out either.
  page.setWebRTCIPHandlingPolicy('disable_non_proxied_udp');
  page.on('before-input-event', (_event, input) => {
    const now = performance.now();
    if (input.type === 'keyUp') {
      exits.up(input.code, now);
    } else if (!input.isAutoRepeat) {
      if (exits.escape(input.code, now)) advance('escape');
      if (exits.down(input.code, now, input.meta)) {
        // First a quick goodnight. Typed again, or when it is night already, quit at once.
        const before = state;
        if (!broken) advance('exit'); // there is no sunset to see on the plain page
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
    listening = false;
    crashes.push(now);
    if (!broken && crashes.filter((t) => now - t < 60_000).length <= 3) return page.reload();
    if (!isLocked(state)) return app.quit();
    // Quitting would leave a child at an open desktop. The ways out need no more than a living page.
    broken = true;
    setTimeout(() => win.isDestroyed() || void page.loadURL(PLAIN), 500);
  });

  win.on('blur', () => {
    exits.clear();
    syncHold();
    // On a Mac nothing else gives the keyboard back. On Hyprland and Windows the lock helper does.
    if (mac && isLocked(state)) {
      app.focus({ steal: true });
      win.focus();
    }
  });
  win.on('focus', () => {
    // The adult may have been in System Settings to allow the lock.
    if (mac && !isLocked(state) && lock.refresh()) send('lock', lock.status);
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
  ipcMain.on('ready', (event) => {
    if (!ours(event)) return;
    listening = true;
    send('lock', lock.status);
    sendState();
    updates?.hello();
  });
  ipcMain.on('update', (event) => ours(event) && updates?.fetch());
  ipcMain.on('allow', (event) => ours(event) && !isLocked(state) && lock.refresh(true) && send('lock', lock.status));
  ipcMain.on('start', (event) => ours(event) && advance('start'));
  ipcMain.on('quit', (event) => ours(event) && (isLocked(state) || app.quit()));

  // Or Chromium fetches a spelling dictionary from Google. `spellcheck: false` on the window does not stop that.
  app.on('session-created', (made) => made.setSpellCheckerLanguages([]));
  void app.whenReady().then(() => {
    Menu.setApplicationMenu(null);
    // The page's own files and nothing else, neither on the network nor on the disk.
    const home = pathToFileURL(join(__dirname, '..') + sep).href;
    session.defaultSession.webRequest.onBeforeRequest((details, done) =>
      done({ cancel: !details.url.startsWith(home) && !/^(blob|data):/.test(details.url) }),
    );
    // The microphone, for the parent's own recordings, and only while unlocked.
    session.defaultSession.setPermissionRequestHandler((_page, permission, done, details) =>
      // While locked, only the pointer, and only to keep it inside the page.
      done(isLocked(state) ? permission === 'pointerLock' && (mac || settings.trackpad) :
        !steered && permission === 'media' && 'mediaTypes' in details && details.mediaTypes?.join() === 'audio'));
    session.defaultSession.setPermissionCheckHandler((_page, permission) =>
      isLocked(state) ? permission === 'pointerLock' && (mac || settings.trackpad) : !steered && permission === 'media');
    serveFiles();
    const tell = (status: LockStatus): void => send('lock', status);
    lock = new SystemLock(
      () => {
        tell(lock.status);
        // The key-ups of the hold that locked it can be lost while the screen and the keyboard change hands.
        if (process.platform !== 'linux') exits.clear();
        advance('locked');
      },
      () => {
        // Never leave a child at a desktop that is not locked.
        if (isLocked(state)) advance('toggle');
        tell('failed');
      },
    );
    if (canUpdate()) updates = new Updates((status) => send('update', status), () => isLocked(state));
    createWindow();
  });
}
