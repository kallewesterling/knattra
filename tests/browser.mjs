// Checks the browser preview. Usage: node tests/browser.mjs URL CHROMIUM
import assert from 'node:assert/strict';
import { chromium, devices } from 'playwright-core';

const [url, executablePath] = process.argv.slice(2);
// With the graphics card: without it a computer can be too slow for the sounds to come in time.
const browser = await chromium.launch({ executablePath, args: process.platform === 'linux' ? ['--use-angle=gl', '--ignore-gpu-blocklist'] : [] });
const page = await browser.newPage();
page.setDefaultTimeout(5000);
const errors = [];
page.on('pageerror', (error) => errors.push(error.message));
page.on('console', (message) => message.type() === 'error' && errors.push(message.text()));
const inState = (state) => page.waitForSelector(`body[data-state=${state}]`);

const clips = [];
page.on('response', (response) => response.url().includes('.ogg') && clips.push(response.status()));
await page.addInitScript(() => {
  const { keyboard } = navigator;
  const lock = keyboard?.lock?.bind(keyboard);
  if (lock) keyboard.lock = () => lock().then(() => { document.documentElement.dataset.keys = 'locked'; });
});
// Every sound, with its length in seconds; effects loop.
await page.addInitScript(() => {
  window.sounds = [];
  const start = AudioBufferSourceNode.prototype.start;
  AudioBufferSourceNode.prototype.start = function (...args) {
    window.sounds.push(this.loop ? 'effect' : this.buffer.duration);
    return start.apply(this, args);
  };
});
await page.goto(url);
await page.waitForSelector('[data-ready]');
for (const name of ['Spela in egna röster', 'Avsluta']) {
  assert.equal(await page.locator('#setup button', { hasText: name }).getAttribute('hidden'), '', `${name} does nothing in a browser`);
}
await page.click('#setup .start');
await inState('play');
assert.equal(await page.isVisible('#tip'), true, 'the exit tip is missing');
await page.waitForSelector('html[data-keys=locked]', { state: 'attached' });
await page.waitForTimeout(1500); // the sounds load
assert.ok(clips.length > 0 && clips.every((status) => status === 200), `the voice clips are missing: ${clips}`);
await page.keyboard.press('g');
await page.waitForFunction(() => window.sounds.filter(Number).length >= 2, null, { timeout: 6000 }); // the animal and then its word
await page.keyboard.press('q');
await page.keyboard.press('p');
await page.waitForTimeout(2300);
await inState('play');
for (const state of ['setup', 'play']) {
  await page.keyboard.down('q');
  await page.keyboard.down('p');
  await inState(state);
  await page.keyboard.up('q');
  await page.keyboard.up('p');
}
// Browsers lose key-ups, and a French Q sits where others have A.
const key = (type, code, letter, repeat = false) => page.evaluate(([type, init]) =>
  dispatchEvent(new KeyboardEvent(type, { bubbles: true, cancelable: true, ...init })), [type, { code, key: letter, repeat }]);
await key('keydown', 'CapsLock', 'CapsLock');
await key('keydown', 'Enter', 'Enter');
await page.waitForTimeout(3100);
for (const [q, state] of [['KeyQ', 'setup'], ['KeyA', 'play']]) {
  await key('keydown', q, 'q');
  await key('keydown', 'KeyP', 'p');
  await inState(state);
  await key('keyup', q, 'q');
  await key('keyup', 'KeyP', 'p');
}
await page.keyboard.type('vuxen', { delay: 20 });
await inState('goodnight');
await page.waitForSelector('body[data-state=dark]', { timeout: 9000 });
await page.keyboard.press('Escape');
await inState('setup');
// A second time during the goodnight ends it at once.
await page.click('#setup .start');
await page.keyboard.type('vuxenvuxen', { delay: 20 });
await inState('setup');
// Rain that was chosen in the menu begins in play, and is heard.
await page.click('label:has-text("Regn")');
await page.evaluate(() => (window.sounds = []));
await page.click('#setup .start');
await page.waitForFunction(() => window.sounds.includes('effect'), null, { timeout: 12_000 });
await page.close();

// Many sessions do not fill the graphics memory.
const long = await browser.newPage();
await long.addInitScript(() => {
  window.live = 0;
  for (const [name, by] of [['createBuffer', 1], ['deleteBuffer', -1]]) {
    const real = WebGL2RenderingContext.prototype[name];
    WebGL2RenderingContext.prototype[name] = function (...args) { window.live += by; return real.apply(this, args); };
  }
});
await long.goto(url);
const sessions = async (count) => {
  for (let i = 0; i < count; i++) {
    await long.click('#setup .start');
    await long.waitForSelector('body[data-state=play]');
    await long.waitForTimeout(150);
    await long.keyboard.type('vuxenvuxen');
    await long.waitForSelector('body[data-state=setup]');
  }
  return long.evaluate(() => window.live);
};
for (const scene of ['Hagen', 'Havet', 'Ord']) {
  await long.click(`.cards label:has-text("${scene}")`);
  const before = await sessions(3), after = await sessions(6);
  console.log(`  ${scene}: ${before} buffers after 3 sessions, ${after} after 9`);
  // Which pictures happen to be showing makes a difference of a few tens.
  assert.ok(after < before + 60, `${scene} leaves graphics memory behind`);
}
await long.close();

// A phone: no keyboard, and on an iPhone neither fullscreen nor pointer lock.
const { defaultBrowserType: _, ...iphone } = devices['iPhone 13'];
const phone = await (await browser.newContext(iphone)).newPage();
phone.setDefaultTimeout(8000);
phone.on('pageerror', (error) => errors.push(`phone: ${error.message}`));
await phone.addInitScript(() => {
  localStorage.setItem('knattra.settings', '{broken'); // what is stored may be damaged
  delete Element.prototype.requestFullscreen;
  delete Element.prototype.requestPointerLock;
  delete Document.prototype.exitPointerLock;
  const start = AudioScheduledSourceNode.prototype.start;
  window.sounds = 0;
  AudioBufferSourceNode.prototype.start = function (...args) { window.sounds++; return start.apply(this, args); };
});
const phoneIn = (state) => phone.waitForSelector(`body[data-state=${state}]`);
await phone.goto(url);
assert.ok(await phone.evaluate(() => innerWidth < 500), 'the page is laid out for a wide screen');
assert.match(await phone.innerText('.notice'), /app för datorn/);
assert.match(await phone.getAttribute('.notice a', 'href'), /\/knattra\/releases\/latest$/, 'no way to the download');
await phone.tap('#setup .start');
await phoneIn('play');
await phone.waitForTimeout(1500);
const before = await phone.evaluate(() => window.sounds);
await phone.touchscreen.tap(200, 400);
await phone.waitForTimeout(300);
assert.ok(await phone.evaluate(() => window.sounds) > before, 'a tap does nothing');
const { x, y, width, height } = await phone.locator('#tip').boundingBox();
const finger = await phone.context().newCDPSession(phone);
const hold = async (ms) => {
  await finger.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: x + width / 2, y: y + height / 2 }] });
  await phone.waitForTimeout(ms);
  await finger.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
};
await hold(800);
await phone.waitForTimeout(1500);
await phoneIn('play');
await hold(2300);
await phoneIn('setup');
await phone.close();

// Where 3D graphics cannot start, the page says so.
const bare = await browser.newPage();
await bare.addInitScript(() => (HTMLCanvasElement.prototype.getContext = () => null));
await bare.goto(url);
await bare.waitForSelector('text=Knattra kunde inte starta');
assert.deepEqual(errors, []);
await browser.close();
console.log('ok browser');
