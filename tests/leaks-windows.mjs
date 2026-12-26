// Fills in docs/LEAKS.md on Windows: tries the real lock with key presses made by a program (tests/windows-hand.cpp).
//
//   npm run leaks:windows [PART]      1 or 2, for half of the shortcuts each; 2 also ends the lock in every way
//
// It takes over the screen for some minutes: leave the computer alone. It needs no administrator rights, but the C++
// part of Visual Studio's build tools. `.github/workflows/windows.yml` runs it on GitHub's computers.
import assert from 'node:assert/strict';
import { execFileSync, spawn, spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { release, tmpdir, version } from 'node:os';
import { join } from 'node:path';
import { createInterface } from 'node:readline';
import { _electron } from 'playwright-core';

const pictures = process.env.KNATTRA_PICTURES;
const wait = (ms) => new Promise((done) => setTimeout(done, ms));
const folder = mkdtempSync(join(tmpdir(), 'knattra-leaks-'));
const program = process.env.KNATTRA_HAND ?? join(folder, 'hand.exe'); // made elsewhere, for a computer without Visual Studio
if (!process.env.KNATTRA_HAND) execFileSync('node', ['tools/windows-lock.mjs', 'tests/windows-hand.cpp', program], { stdio: 'inherit' });
const hand = spawn(program, { stdio: ['pipe', 'pipe', 'inherit'] });
const answers = createInterface({ input: hand.stdout })[Symbol.asyncIterator]();
/** What takes longer is stuck, and must say so. GitHub's computers draw the world without a graphics card, and that can hold
    up a key for half a minute while the Game Bar starts. With the drawing stopped it is a third of a second at most. */
const soon = (what, name, ms = 120_000) => Promise.race([what, wait(ms).then(() => { throw new Error(`no answer: ${name}`); })]);
const ask = async (...words) => {
  hand.stdin.write(`${words.join(' ')}\n`);
  return JSON.parse((await soon(answers.next(), words.join(' '))).value);
};

const [WIN, SHIFT, RSHIFT, CTRL, ALT, ESC, TAB, SPACE] = [0x5b, 0xa0, 0xa1, 0xa2, 0xa4, 0x1b, 9, 0x20];
const letter = (one) => one.charCodeAt(0);
const F = (n) => 0x6f + n;
const key = (...codes) => () => ask('key', 40, ...codes);
/** Name, what to do, and whether it is left out of the control, where it would end the test. */
const TRIES = [
  ['Win (Start)', key(WIN)],
  ['Right Win', key(0x5c)],
  ['Ctrl+Escape (Start)', key(CTRL, ESC)],
  ...[['A', 'quick settings'], ['B', 'the taskbar'], ['C', 'Copilot'], ['D', 'the desktop'], ['E', 'files'], ['F', 'feedback'],
    ['H', 'dictation'], ['I', 'settings'], ['K', 'cast'], ['M', 'minimise'], ['N', 'notifications'], ['P', 'project'], ['Q', 'search'],
    ['R', 'run'], ['S', 'search'], ['T', 'the taskbar'], ['U', 'accessibility'], ['V', 'clipboard'], ['W', 'widgets'], ['X', 'the system menu'], ['Z', 'layouts'],
  ].map(([one, about]) => [`Win+${one} (${about})`, key(WIN, letter(one))]),
  // Slow to come up.
  ...[['Win+G (Game Bar)', [letter('G')]], ['Win+Alt+R (Game Bar, recording)', [ALT, letter('R')]], ['Win+Alt+Print Screen (Game Bar, picture)', [ALT, 0x2c]]]
    .map(([name, keys]) => [name, async () => { await ask('key', 40, WIN, ...keys); await wait(4000); }]),
  ['Win+1', key(WIN, letter('1'))],
  ['Win+Tab', key(WIN, TAB)],
  ['Win+Down', key(WIN, 0x28)],
  ['Win+Left', key(WIN, 0x25)],
  ['Win+Home', key(WIN, 0x24)],
  ['Win+. (emoji)', key(WIN, 0xbe)],
  ['Win++ (magnifier)', key(WIN, 0xbb), true],
  ['Win+Space (keyboard)', key(WIN, SPACE)],
  ['Win+Ctrl+D (new desktop)', key(WIN, CTRL, letter('D')), true],
  ['Win+Ctrl+Enter (Narrator)', key(WIN, CTRL, 13), true],
  ['Win+Ctrl+O (screen keyboard)', key(WIN, CTRL, letter('O')), true],
  ['Win+Shift+S (picture of the screen)', key(WIN, SHIFT, letter('S'))],
  ['Win+Ctrl+Alt+Shift (Office)', key(WIN, CTRL, ALT, SHIFT)],
  ['Win+Shift+F23 (Copilot key)', key(WIN, SHIFT, F(23))],
  ['Print Screen', key(0x2c)],
  ['Alt+Print Screen', key(ALT, 0x2c)],
  ['Alt+Tab', key(ALT, TAB)],
  ['Alt+Escape', key(ALT, ESC)],
  ['Ctrl+Alt+Tab', key(CTRL, ALT, TAB)],
  ['Alt+Space (window menu)', key(ALT, SPACE)],
  ['Alt', key(ALT)],
  ['F10', key(F(10))],
  ['Menu key', key(0x5d)],
  ['Shift+F10', key(SHIFT, F(10))],
  ['Alt+F4', key(ALT, F(4)), true],
  ['Ctrl+Shift+Escape (Task Manager)', key(CTRL, SHIFT, ESC)],
  ['Ctrl+W', key(CTRL, letter('W')), true],
  ['Ctrl+R', key(CTRL, letter('R'))],
  ['Ctrl+Shift+I', key(CTRL, SHIFT, letter('I'))],
  ['F11', key(F(11))],
  ['Shift five times (Sticky Keys)', async () => { for (let i = 0; i < 5; i++) await ask('key', 30, SHIFT); }],
  ['Right Shift for nine seconds (Filter Keys)', () => ask('key', 9000, RSHIFT)],
  ['Num Lock for six seconds (Toggle Keys)', () => ask('key', 6000, 0x90)],
  ['Left Alt+Shift+Num Lock (Mouse Keys)', key(ALT, SHIFT, 0x90)],
  ['Left Alt+Shift+Print Screen (contrast)', key(ALT, SHIFT, 0x2c)],
  ['Caps Lock', key(0x14)],
  ['Num Lock', key(0x90)],
  ['Volume up', key(0xaf)],
  ['Volume down', key(0xae)],
  ['Mute', key(0xad)],
  ['Play', key(0xb3)],
  ['Browser key', key(0xac)],
  ['Mail key', key(0xb4)],
  ['Calculator key', key(0xb7)],
  // Unlocked, these two would land on GitHub's own console, which stops while text in it is marked.
  ['A click in the middle', () => ask('click', 500, 400), true],
  ['A right click', () => ask('right', 500, 400), true],
  ['A click at the bottom', () => ask('click', 512, 760)],
  ['A click in the corner (the desktop)', () => ask('click', 5000, 5000)],
  ['Win+L (lock the computer)', key(WIN, letter('L')), true],
];
const part = Number(process.argv[2]) || 0;
const half = Math.ceil(TRIES.length / 2);
if (process.env.KNATTRA_ONLY) TRIES.splice(0, TRIES.length, ...TRIES.filter(([name]) => new RegExp(process.env.KNATTRA_ONLY).test(name)));
else if (part) TRIES.splice(part === 1 ? half : 0, part === 1 ? TRIES.length : half);
const look = () => ask('see');
/** What a leak changes. Small helper windows come and go behind everything. */
function changed(before, after) {
  const news = [];
  for (const one of ['front', 'volume', 'toggles', 'clipboard', 'stickyOn', 'gameBar']) if (before[one] !== after[one]) news.push(`${one}: ${before[one]} → ${after[one]}`);
  const extra = (a, b) => a.filter((one) => !b.includes(one));
  for (const one of extra(after.windows, before.windows)) news.push(`+ ${one}`);
  for (const one of extra(before.windows, after.windows)) news.push(`- ${one}`);
  return news;
}
const SHOT = 'Add-Type -AssemblyName System.Windows.Forms,System.Drawing; while ($name = [Console]::In.ReadLine()) { try { $b = [Windows.Forms.SystemInformation]::VirtualScreen; ' +
  '$i = New-Object Drawing.Bitmap $b.Width, $b.Height; $g = [Drawing.Graphics]::FromImage($i); $g.CopyFromScreen($b.Location, [Drawing.Point]::Empty, $b.Size); ' +
  '$i.Save($name, [Drawing.Imaging.ImageFormat]::Jpeg); $g.Dispose(); $i.Dispose() } catch {}; [Console]::Out.WriteLine("ok") }';
const camera = pictures && spawn('powershell', ['-NoProfile', '-Command', SHOT], { stdio: ['pipe', 'pipe', 'inherit'], windowsHide: true });
const flashes = camera && createInterface({ input: camera.stdout })[Symbol.asyncIterator]();
async function picture(name) {
  if (!camera) return;
  camera.stdin.write(`${join(process.cwd(), pictures, `${name.replace(/[^a-zA-Z0-9+]+/g, '-')}.jpg`)}\n`);
  await soon(flashes.next(), `picture of ${name}`, 120_000);
}
const close = (...programs) => spawnSync('taskkill', ['/F', ...programs.flatMap((one) => ['/IM', `${one}.exe`])], { stdio: 'ignore', timeout: 10_000 });

/** The same presses must be seen when nothing is locked, or the test proves nothing. Afterwards, as what they open can
    come late and get in the way. */
async function control() {
  const seen = [];
  for (const [name, act, ends] of TRIES) {
    if (ends) continue;
    at = `${name}, unlocked`;
    const before = await look();
    await act();
    await wait(900);
    if (changed(before, await look()).length) seen.push(name);
    await picture(`control ${name}`);
    for (let i = 0; i < 2; i++) await ask('key', 30, ESC);
    if (name.startsWith('Win+D') || name.endsWith('Lock')) await act();
    close('Taskmgr', 'SystemSettings', 'CalculatorApp', 'SnippingTool', 'ScreenClippingHost', 'msedge');
    await ask('volume', 0.5);
    await wait(250);
  }
  close('FeedbackHub', 'copilotapp', 'wsl', 'GameBar');
  await ask('key', 40, WIN, letter('M'));
  console.log(`control: ${seen.length} of ${TRIES.filter((one) => !one[2]).length} do something that this test can see:\n  ${seen.join('\n  ')}`);
  return new Set(seen);
}

/** The lock presses these in place of the keys it holds back (lock/windows/knattra-lock.cpp), so they must do nothing. */
async function standIns() {
  const does = async (key, place) => {
    const before = await look();
    await ask('raw', key, place);
    await wait(1200);
    return changed(before, await look()).join('; ');
  };
  // F13 to F24, to know which of them a real keyboard could do harm with.
  for (let n = 13; n <= 24; n++) console.log(`  F${n} unlocked: ${await does(F(n), n < 24 ? 0x64 + n - 13 : 0x76) || 'nothing'}`);
  close('SlideToShutDown');
  await wait(1000);
  for (let n = 0; n < 5; n++) assert.equal(await does(0x97 + n, 0x64 + n), '', `stand-in ${n} does something`);
  console.log('ok stand-ins');
}

async function closeStart() {
  for (let i = 0; i < 8 && /StartMenu|Search/.test((await look()).front); i++) {
    await ask('key', 40, ESC);
    await wait(700);
  }
}

/** GitHub's computers have consoles open, and a key or a click in one stops everything that writes to it. */
async function tidy() {
  if (process.env.CI) {
    close('wsl');
    await ask('consoles');
  }
  await closeStart();
}

let run = 0;
async function launch() {
  const profile = join(folder, `profile-${++run}`);
  mkdirSync(profile);
  writeFileSync(join(profile, 'settings.json'), JSON.stringify({ volume: 35 }));
  const env = { ...process.env };
  delete env.KNATTRA_NO_LOCK;
  env.KNATTRA_LOCK_LOG = '1';
  const app = await _electron.launch({ args: [`--user-data-dir=${profile}`, '.'], env });
  app.process().stderr?.on('data', (text) => /lock helper|main:/.test(text) && console.log(`  the app says: ${String(text).trim()}`));
  const page = await app.firstWindow();
  page.setDefaultTimeout(30_000);
  await page.waitForSelector('[data-ready]');
  // Something else may come up on top once more.
  for (let i = 0, calm = 0; i < 20 && calm < 3; i++) {
    calm = (await look()).front.startsWith('electron.exe') ? calm + 1 : 0;
    if (!calm) await tidy();
    if (!calm) await ask('front', 'electron.exe');
    await wait(700);
  }
  await page.evaluate(() => {
    window.keys = [];
    addEventListener('keydown', (one) => one.repeat || window.keys.push(one.code), true);
    addEventListener('keyup', (one) => window.keys.push(`-${one.code}`), true);
    addEventListener('blur', () => window.keys.push('(away)'));
  });
  // Playwright's own process is only the shell that started the app here.
  const pid = await app.evaluate(() => process.pid);
  return { app, page, end: () => process.kill(pid, 'SIGKILL'), gone: new Promise((done) => app.once('close', done)) };
}
const state = (page) => page.evaluate(() => document.body.dataset.state);
const inState = (page, name) => page.waitForSelector(`body[data-state=${name}]`);
const hold = () => ask('key', 2300, letter('Q'), letter('P'));
/** Something that takes the keyboard for a moment ends the hold, and then an adult would do it again. */
async function begin(page) {
  for (let i = 0; i < 4 && (await state(page)) === 'setup'; i++) {
    await page.evaluate(() => (window.keys = []));
    await hold();
    await wait(700);
    // On a busy computer the helper can be too slow, and the app is back at the start panel. An adult would try again.
    for (let n = 0; n < 50 && (await state(page)) === 'locking'; n++) await wait(500);
    if ((await state(page)) === 'setup') console.log(`  a hold did nothing. The app heard: ${await page.evaluate(() => window.keys.join(' '))}. In front: ${(await look()).front}`);
  }
  await inState(page, 'play');
}
/** Types the exit word until the app ends: twice, or again if the computer held up the letters, as the app allows two seconds between them. */
async function leave(app, gone) {
  await app.evaluate(({ BrowserWindow }) => {
    globalThis.pressed = [];
    BrowserWindow.getAllWindows()[0].webContents.on('before-input-event', (_event, input) => {
      if (input.type !== 'keyUp' && !input.isAutoRepeat) globalThis.pressed.push([input.code, performance.now()]);
    });
  });
  const ended = (ms) => Promise.race([gone.then(() => true), wait(ms).then(() => false)]);
  let slow = 0;
  for (let i = 0; i < 2 + slow; i++) {
    const before = await app.evaluate(() => (globalThis.pressed = []).length).catch(() => undefined);
    if (before === undefined) return;
    for (const one of 'VUXEN') await ask('key', 30, letter(one));
    if (await ended(i ? 8000 : 700)) return;
    const pressed = await app.evaluate(() => globalThis.pressed);
    const gap = Math.round(Math.max(0, ...pressed.slice(1).map(([, at], n) => at - pressed[n][1])));
    if (gap < 2000) continue;
    console.log(`  the computer held up the exit word: ${gap} ms between two letters`);
    if (slow < 3) slow++;
  }
  throw new Error(`the exit word did not end the app. It heard ${JSON.stringify(await app.evaluate(() => globalThis.pressed))}`);
}

/** Presses it once and tells what changed, and whether the app still has the keyboard. */
async function attempt(page, act) {
  const before = await look();
  await act();
  await wait(250);
  const first = changed(before, await look());
  await wait(500);
  const news = [...new Set([...first, ...changed(before, await look())])];
  await page.evaluate(() => (window.keys = [])).catch(() => {});
  await ask('key', 30, letter('A'));
  await wait(150);
  const heard = await page.evaluate(() => window.keys.includes('KeyA')).catch(() => false);
  const where = await state(page).catch(() => 'gone');
  if (!heard && where !== 'gone') await wait(800);
  return { news, heard, where, leaked: news.length > 0 || !heard || where !== 'play' };
}

const results = [];
let at = 'the start';
if (process.env.CI) setTimeout(() => { console.error(`stuck at ${at}`); close('electron', 'knattra-lock'); process.exit(1); }, 13 * 60_000);
async function shortcuts() {
  const began = Date.now();
  const { app, page, gone } = await launch();
  console.log(`\nthe notice is "${await page.textContent('.notice')}"`);
  const asked = Date.now();
  await begin(page);
  console.log(`locked ${Date.now() - asked} ms after the hold began`);
  await wait(1500);
  let leaks = 0;
  for (const [name, act] of TRIES) {
    at = name;
    let one = await soon(attempt(page, act), name, 150_000);
    await picture(`locked ${name}`);
    // Windows opens and closes things of its own. What a key does, it does again.
    let again = '';
    if (one.leaked && one.where === 'play') {
      const more = [await attempt(page, act), await attempt(page, act)].find(({ leaked }) => leaked);
      if (!more) again = `  (once, and not again: ${one.news.join('; ')})`;
      one = more ?? { ...one, leaked: false, news: [], heard: true };
    }
    if (one.leaked) leaks++;
    const result = one.leaked ? 'LEAKED' : 'held';
    results.push({ name, result, again, ...one });
    console.log(`  ${result} ${name}${one.news.length ? `  ${one.news.join('; ')}` : ''}${one.heard ? '' : '  THE APP LOST THE KEYBOARD'}${one.where === 'play' ? '' : `  STATE ${one.where}`}${again}`);
    if (one.where === 'gone') return leaks;
  }
  console.log(`took ${Math.round((Date.now() - began) / 1000)} s`);
  await leave(app, gone);
  return leaks;
}

/** However the lock ends, the volume and the Sticky Keys shortcut come back, and shortcuts work again. */
async function endings() {
  const { stickyKey } = await look();
  const free = async (what) => {
    at = what;
    await wait(1500);
    const now = await look();
    assert.ok(now.volume === 50 || now.volume === -1, `${what}: the volume is ${now.volume}, not 50`);
    assert.equal(now.stickyKey, stickyKey, `${what}: the shortcut for Sticky Keys did not come back`);
    await ask('key', 40, CTRL, ESC);
    await wait(1200);
    assert.ok(changed(now, await look()).length, `${what}: the Start menu does not open`);
    await closeStart();
    console.log(`  ok ${what}`);
  };
  const start = async () => {
    await ask('volume', 0.5);
    const one = await launch();
    await begin(one.page);
    await wait(1200);
    const now = await look();
    assert.ok(now.volume === 35 || now.volume === -1, `the volume is ${now.volume} while locked, not 35`);
    assert.equal(now.stickyKey, 0, 'the shortcut for Sticky Keys is on while locked');
    return one;
  };
  let one = await start();
  await hold();
  await inState(one.page, 'setup');
  await wait(1000);
  assert.ok(await one.app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0].isFullScreen()), 'the start panel is not fullscreen after play');
  one.end();
  await free('two-key hold');
  one = await start();
  one.end();
  await free('the app killed');
  one = await start();
  close('knattra-lock');
  await inState(one.page, 'setup');
  one.end();
  await free('the lock helper killed');
  one = await start();
  await ask('key', 2000, CTRL, ALT, SHIFT, ESC);
  assert.equal(await state(one.page), 'play', 'the emergency key acted too soon');
  await ask('key', 3400, CTRL, ALT, SHIFT, ESC);
  await Promise.race([one.gone, wait(3000).then(() => { throw new Error('the emergency key did not end the app'); })]);
  await free('emergency key');
}

try {
  console.log(version(), release(), process.arch, await look());
  if (camera) await picture('start'); // the first one takes long
  await tidy();
  await ask('key', 40, WIN, letter('M'));
  await wait(1000);
  const leaks = await shortcuts();
  console.log(`${leaks} of ${TRIES.length} leaked`);
  if (part !== 1) {
    await endings();
    await standIns();
  }
  const seen = await control();
  for (const one of results) one.seen = seen.has(one.name);
  assert.equal(leaks, 0, 'something leaked');
  console.log('ok leaks-windows');
} catch (error) {
  console.error(error);
  console.error('on the screen:', await look());
  await picture('failed');
  process.exitCode = 1;
} finally {
  writeFileSync('leaks-windows.json', JSON.stringify(results, null, 1));
  camera?.kill();
  hand.kill();
  close('electron', 'knattra-lock');
  await wait(1000);
  try {
    rmSync(folder, { recursive: true, force: true, maxRetries: 5 });
  } catch { /* the system's temporary folder */ }
}
process.exit();
