// Fills in docs/LEAKS.md on a Mac: tries the real lock with key presses that the system cannot tell from a keyboard's.
//
//   npm run leaks:mac [allowed] [refused]
//
// "allowed" is with the Accessibility permission, "refused" without it, which is also all an app from the App Store can do.
// It takes over the screen for some minutes: leave the computer alone. What runs it needs the Accessibility permission
// too. GitHub's Macs have it, so `.github/workflows/mac.yml` runs this.
import assert from 'node:assert/strict';
import { execFileSync, spawn, spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';
import { createInterface } from 'node:readline';
import { _electron } from 'playwright-core';

const modes = process.argv.slice(2).length ? process.argv.slice(2) : ['allowed', 'refused'];
const pictures = process.env.KNATTRA_PICTURES;
const wait = (ms) => new Promise((done) => setTimeout(done, ms));
mkdirSync(join(homedir(), '.cache'), { recursive: true });
const folder = mkdtempSync(join(homedir(), '.cache/knattra-leaks-'));
process.on('exit', () => rmSync(folder, { recursive: true, force: true }));

execFileSync('swiftc', ['-O', '-o', join(folder, 'hand'), 'tests/mac-hand.swift'], { stdio: 'inherit' });
const hand = spawn(join(folder, 'hand'), { stdio: ['pipe', 'pipe', 'inherit'] });
const answers = createInterface({ input: hand.stdout })[Symbol.asyncIterator]();
const ask = async (...words) => {
  hand.stdin.write(`${words.join(' ')}\n`);
  return JSON.parse((await answers.next()).value);
};

const [CMD, SHIFT, ALT, CTRL, FN, ESC, SPACE, TAB] = [55, 56, 58, 59, 63, 53, 49, 48];
const LETTERS = { V: 9, U: 32, X: 7, E: 14, N: 45, Q: 12, P: 35, A: 0 };
const key = (...codes) => () => ask('key', 40, ...codes);
/** Name, what to do, and whether it is left out of the control, where it would end the test. */
const TRIES = [
  ['Cmd+Space (Spotlight)', key(CMD, SPACE)],
  ['Cmd+Alt+Space (search in Finder)', key(CMD, ALT, SPACE)],
  ['Spotlight key', key(177)],
  ['Cmd+Tab', key(CMD, TAB)],
  ['Cmd+` (next window)', key(CMD, 50)],
  ['Ctrl+Up (Mission Control)', key(CTRL, 126)],
  ['Ctrl+Down (windows of the app)', key(CTRL, 125)],
  ['Ctrl+Left', key(CTRL, 123)],
  ['Ctrl+Right', key(CTRL, 124)],
  ['Mission Control key', key(160)],
  ['Launchpad key', key(131)],
  ['F11 (show the desktop)', key(FN, 103)],
  ['Globe', key(FN)],
  ['Globe+A (the Dock)', key(FN, 0)],
  ['Globe+C (Control Centre)', key(FN, 8)],
  ['Globe+N (notifications)', key(FN, 45)],
  ['Globe+E (emoji)', key(FN, 14)],
  ['Globe+Q (quick note)', key(FN, 12)],
  ['Globe+H (the desktop)', key(FN, 4)],
  ['Cmd+Ctrl+Space (emoji)', key(CMD, CTRL, SPACE)],
  ['Cmd twice', async () => { await ask('key', 30, CMD); await ask('key', 30, CMD); }],
  ['Ctrl twice', async () => { await ask('key', 30, CTRL); await ask('key', 30, CTRL); }],
  ['Cmd+Shift+3 (picture of the screen)', key(CMD, SHIFT, 20)],
  ['Cmd+Shift+4', key(CMD, SHIFT, 21)],
  ['Cmd+Shift+5', key(CMD, SHIFT, 23)],
  ['Cmd+Shift+/ (help)', key(CMD, SHIFT, 44)],
  ['Ctrl+F2 (the menu bar)', key(CTRL, FN, 120)],
  ['Ctrl+F3 (the Dock)', key(CTRL, FN, 99)],
  ['Cmd+Alt+D (the Dock)', key(CMD, ALT, 2)],
  ['Cmd+H', key(CMD, 4)],
  ['Cmd+Alt+H', key(CMD, ALT, 4)],
  ['Cmd+M', key(CMD, 46)],
  ['Cmd+W', key(CMD, 13), true],
  ['Cmd+Q', key(CMD, 12), true],
  ['Cmd+R', key(CMD, 15)],
  ['Cmd+Ctrl+F (fullscreen)', key(CMD, CTRL, 3)],
  ['Cmd+Alt+Escape (force quit)', key(CMD, ALT, ESC)],
  ['Cmd+Alt+F5 (accessibility)', key(CMD, ALT, FN, 96)],
  ['Cmd+F5 (VoiceOver)', key(CMD, FN, 96), true],
  ['Shift five times', async () => { for (let i = 0; i < 5; i++) await ask('key', 30, SHIFT); }],
  ['Volume up', () => ask('aux', 0)],
  ['Volume down', () => ask('aux', 1)],
  ['Mute', () => ask('aux', 7)],
  ['Brightness', () => ask('aux', 2)],
  ['Play', () => ask('aux', 16)],
  ['A click in the middle', () => ask('click', 500, 400)],
  ['A click at the top', () => ask('click', 30, 5)],
  ['A corner that shows the desktop', async () => { await ask('move', 40, 700); for (let y = 700; y < 1300; y += 60) await ask('move', 0, y); }],
  ['Cmd+Shift+Q (log out)', key(CMD, SHIFT, 12), true],
];
const speaking = () => spawnSync('pgrep', ['-x', 'VoiceOver']).status === 0;
const look = async () => ({ ...(await ask('see')), speaking: speaking() });
/** What a leak changes. Windows of the app itself and what is always there do not count. */
function changed(before, after) {
  const news = [];
  for (const one of ['front', 'volume', 'caps', 'speaking']) if (before[one] !== after[one]) news.push(`${one}: ${before[one]} → ${after[one]}`);
  const POINTER = 'Window Server/2147483630'; // it comes and goes, and reaches nothing
  const extra = (a, b) => a.filter((one) => !b.includes(one) && !one.startsWith(POINTER));
  for (const one of extra(after.windows, before.windows)) news.push(`+ ${one}`);
  // The Dock opens a window behind the app now and then, and closes it soon after. That it closes says nothing about the lock.
  for (const one of extra(before.windows, after.windows)) if (!one.startsWith('Dock/20 ')) news.push(`- ${one}`);
  for (const one of extra(after.apps, before.apps)) news.push(`started ${one}`);
  return news;
}
const picture = (name) => pictures && spawnSync('screencapture', ['-x', '-t', 'jpg', join(pictures, `${name.replace(/[^a-zA-Z0-9+]+/g, '-')}.jpg`)]);
const results = [];

/** The same presses must be seen when nothing is locked, or the test proves nothing. */
async function control() {
  const seen = [];
  for (const [name, act, ends] of TRIES) {
    if (ends) continue;
    spawnSync('open', ['-a', 'Finder']);
    await wait(300);
    const before = await look();
    await act();
    await wait(700);
    if (changed(before, await look()).length) seen.push(name);
    picture(`control ${name}`);
    for (let i = 0; i < 2; i++) await ask('key', 30, ESC);
    if (name.includes('Mission') || name.includes('desktop') || name.includes('windows of')) await act();
    await ask('volume', 0.5);
    await wait(500);
  }
  console.log(`control: ${seen.length} of ${TRIES.filter((one) => !one[2]).length} do something that this test can see:\n  ${seen.join('\n  ')}`);
  return new Set(seen);
}

async function launch(mode) {
  const profile = join(folder, `${mode}-${Date.now()}`);
  mkdirSync(profile);
  writeFileSync(join(profile, 'settings.json'), JSON.stringify({ volume: 35 }));
  const env = { ...process.env };
  delete env.KNATTRA_NO_LOCK;
  if (mode === 'refused') env.APP_SANDBOX_CONTAINER_ID = 'test'; // the helper then does without the permission
  const app = await _electron.launch({ args: [`--user-data-dir=${profile}`, '.'], env });
  const page = await app.firstWindow();
  page.setDefaultTimeout(15_000);
  await page.waitForSelector('[data-ready]');
  await wait(2500); // the window slides into fullscreen
  await page.evaluate(() => { window.keys = []; addEventListener('keydown', (one) => window.keys.push(one.code), true); });
  return { app, page, gone: new Promise((done) => app.once('close', done)) };
}
const state = (page) => page.evaluate(() => document.body.dataset.state);
const inState = (page, name) => page.waitForSelector(`body[data-state=${name}]`);
const hold = () => ask('key', 2300, LETTERS.Q, LETTERS.P);
const word = async (times) => { for (const one of 'VUXEN'.repeat(times)) await ask('key', 30, LETTERS[one]); };

/** Presses it once and tells what changed, and whether the app still has the keyboard. */
async function attempt(app, page, act) {
  const before = await look();
  await act();
  await wait(250);
  const soon = changed(before, await look());
  await wait(600);
  const news = [...new Set([...soon, ...changed(before, await look())])];
  await page.evaluate(() => (window.keys = [])).catch(() => {});
  await ask('key', 30, LETTERS.A);
  await wait(150);
  const heard = await page.evaluate(() => window.keys.includes('KeyA')).catch(() => false);
  const where = await state(page).catch(() => 'gone');
  if (!heard && where !== 'gone') {
    for (let i = 0; i < 2; i++) await ask('key', 30, ESC);
    await app.evaluate(({ app, BrowserWindow }) => { app.focus({ steal: true }); BrowserWindow.getAllWindows()[0].focus(); }).catch(() => {});
    await wait(800);
  }
  return { news, heard, where, leaked: news.length > 0 || !heard || where !== 'play' };
}

async function shortcuts(mode, seen) {
  const { app, page, gone } = await launch(mode);
  console.log(`\n${mode}: the notice is "${await page.textContent('.notice')}"`);
  await hold();
  await inState(page, 'play');
  await wait(1500);
  let leaks = 0;
  for (const [name, act] of TRIES) {
    let one = await attempt(app, page, act);
    picture(`${mode} ${name}`);
    // The Dock opens and closes a window behind the app when it likes. What a key does, it does again.
    let again = '';
    if (one.leaked && one.where === 'play') {
      const more = [await attempt(app, page, act), await attempt(app, page, act)].find(({ leaked }) => leaked);
      if (!more) again = `  (once, and not again: ${one.news.join('; ')})`;
      one = more ?? { ...one, leaked: false, news: [], heard: true };
    }
    if (one.leaked) leaks++;
    const result = one.leaked ? 'LEAKED' : 'held';
    results.push({ mode, name, result, seen: seen.has(name), again, ...one });
    console.log(`  ${result} ${name}${seen.has(name) ? '' : ' (not seen in the control)'}${one.news.length ? `  ${one.news.join('; ')}` : ''}${one.heard ? '' : '  THE APP LOST THE KEYBOARD'}${one.where === 'play' ? '' : `  STATE ${one.where}`}${again}`);
    if (one.where === 'gone') return leaks;
  }
  await word(2);
  await Promise.race([gone, wait(8000).then(() => { throw new Error('the exit word did not end the app'); })]);
  return leaks;
}

/** However the lock ends, the volume comes back and the shortcuts work again. */
async function endings(mode) {
  const free = async (what) => {
    await wait(1500);
    const now = await look();
    assert.ok(now.volume === 50 || now.volume === -1, `${what}: the volume is ${now.volume}, not 50`);
    console.log(`  ok ${what}`);
  };
  const start = async () => {
    await ask('volume', 0.5);
    const one = await launch(mode);
    await hold();
    await inState(one.page, 'play');
    await wait(1200);
    const { volume } = await look();
    assert.ok(volume === 35 || volume === -1, `the volume is ${volume} while locked, not 35`);
    return one;
  };
  let one = await start();
  await hold();
  await inState(one.page, 'setup');
  await free('two-key hold');
  await hold();
  await inState(one.page, 'play');
  one.app.process().kill('SIGKILL');
  await free('kill -9 on the app');
  one = await start();
  spawnSync('pkill', ['-9', '-f', 'knattra-lock hold']);
  await inState(one.page, 'setup');
  await free('kill -9 on the helper');
  one.app.process().kill('SIGKILL');
  if (mode === 'allowed') {
    one = await start();
    await ask('key', 2000, CTRL, ALT, SHIFT, ESC);
    assert.equal(await state(one.page), 'play', 'the emergency key acted too soon');
    await ask('key', 3400, CTRL, ALT, SHIFT, ESC);
    await Promise.race([one.gone, wait(3000).then(() => { throw new Error('the emergency key did not end the app'); })]);
    await free('emergency key');
  }
}

const may = await ask('may');
assert.ok(may.post, 'this program may not press keys: allow it under Accessibility in System Settings');
console.log(execFileSync('sw_vers', { encoding: 'utf8' }).trim(), may);
const seen = await control();
let leaks = 0;
for (const mode of modes) {
  const found = await shortcuts(mode, seen);
  console.log(`${mode}: ${found} of ${TRIES.length} leaked`);
  if (mode === 'allowed') leaks += found;
  await endings(mode);
}
writeFileSync('leaks-mac.json', JSON.stringify(results, null, 1));
hand.stdin.end();
assert.equal(leaks, 0, 'something leaked');
console.log('ok leaks-mac');
process.exit();
