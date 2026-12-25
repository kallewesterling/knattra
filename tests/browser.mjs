// Checks the browser preview. Usage: node tests/browser.mjs URL CHROMIUM
import assert from 'node:assert/strict';
import { chromium, devices } from 'playwright-core';

const [url, executablePath] = process.argv.slice(2);
const browser = await chromium.launch({ executablePath });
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

await page.goto(url);
for (const name of ['Spela in egna röster', 'Avsluta']) {
  assert.equal(await page.locator('#setup button', { hasText: name }).getAttribute('hidden'), '', `${name} does nothing in a browser`);
}
await page.click('#setup .start');
await inState('play');
await page.waitForSelector('html[data-keys=locked]', { state: 'attached' });
await page.waitForTimeout(500);
assert.ok(clips.length > 0 && clips.every((status) => status === 200), `the voice clips are missing: ${clips}`);
assert.equal(await page.isVisible('#tip'), true, 'the exit tip is missing');
await page.keyboard.press('g');
await page.waitForTimeout(200);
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

// A phone: no keyboard, and on an iPhone neither fullscreen nor pointer lock.
const { defaultBrowserType: _, ...iphone } = devices['iPhone 13'];
const phone = await (await browser.newContext(iphone)).newPage();
phone.setDefaultTimeout(8000);
phone.on('pageerror', (error) => errors.push(`phone: ${error.message}`));
await phone.addInitScript(() => {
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
assert.deepEqual(errors, []);
await browser.close();
console.log('ok browser');
