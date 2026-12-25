// Checks the browser preview. Usage: node tests/browser.mjs URL CHROMIUM
import assert from 'node:assert/strict';
import { chromium } from 'playwright-core';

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
await page.keyboard.type('vuxen', { delay: 20 });
await inState('goodnight');
await page.waitForSelector('body[data-state=dark]', { timeout: 9000 });
await page.keyboard.press('Escape');
await inState('setup');
// A second time during the goodnight ends it at once.
await page.click('#setup .start');
await page.keyboard.type('vuxenvuxen', { delay: 20 });
await inState('setup');
assert.deepEqual(errors, []);
await browser.close();
console.log('ok browser');
