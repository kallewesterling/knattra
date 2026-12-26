// Runs the finished app, as people download it, without a window. Usage: node tests/package.mjs release/Knattra.AppImage [update]
// With "update" it expects to find a newer version, fetches it, and ends when the app has gone to start again.
import assert from 'node:assert/strict';
import { spawn, spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync } from 'node:fs';
import { homedir } from 'node:os';
import { join, resolve } from 'node:path';
import { chromium } from 'playwright-core';

const [path, update] = process.argv.slice(2);
mkdirSync(join(homedir(), '.cache'), { recursive: true });
const profile = mkdtempSync(join(homedir(), '.cache/knattra-test-'));
const extra = process.env.KNATTRA_ELECTRON_ARGS?.split(' ') ?? [];
// No display, so that an app that starts again by itself cannot open on the screen.
const { WAYLAND_DISPLAY: _w, DISPLAY: _d, ...env } = process.env;
// Its fuses are set: it does not become a Node that runs whatever it is given.
const node = spawnSync(resolve(path), ['--version'], { env: { ...env, ELECTRON_RUN_AS_NODE: '1', KNATTRA_NO_LOCK: '1' }, timeout: 4000, killSignal: 'SIGKILL', encoding: 'utf8' });
assert.doesNotMatch(node.stdout ?? '', /^v\d+\.\d+/m, 'the finished app runs as Node');
// A Mac has no way to run it without a window, and cannot draw with the software that Linux has.
const hidden = process.platform === 'darwin' ? [] : ['--ozone-platform=headless', '--ozone-override-screen-size=1280,800', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'];
const app = spawn(resolve(path), [...hidden, '--remote-debugging-port=0', `--user-data-dir=${profile}`, ...extra],
  { env: { ...env, KNATTRA_NO_LOCK: '1', TMPDIR: join(homedir(), '.cache') }, stdio: ['ignore', 'ignore', 'pipe'] });
const gone = new Promise((done) => app.once('exit', done));
process.on('exit', () => {
  app.kill('SIGKILL');
  rmSync(profile, { recursive: true, force: true });
});
let said = '';
const address = await new Promise((done, fail) => {
  app.stderr.on('data', (text) => {
    said += text;
    const found = /DevTools listening on (\S+)/.exec(said);
    if (found) done(found[1]);
  });
  gone.then(() => fail(new Error(`the app ended at once:\n${said}`)));
  setTimeout(() => fail(new Error(`the app did not start:\n${said}`)), 30_000);
});
const browser = await chromium.connectOverCDP(address);
const page = browser.contexts()[0].pages()[0];
page.setDefaultTimeout(20_000);
await page.waitForSelector('[data-ready]');
if (update) {
  await page.click('.news button');
  await Promise.race([gone, new Promise((_, fail) => setTimeout(() => fail(new Error('the app did not go to start again')), 60_000))]);
  console.log('ok update');
  process.exit();
}
assert.equal(await page.isVisible('.notice'), true, 'no warning that the lock is missing');
assert.ok(await page.evaluate(async () => (await window.knattra.clip('ord-ko')).byteLength) > 1000, 'the voices are missing');
await page.click('#setup .start');
await page.waitForSelector('body[data-state=play]');
// Keys sent this way never reach the exit word, which tests/storm.mjs types instead. The app must still end when asked to.
app.kill('SIGTERM');
await Promise.race([gone, new Promise((_, fail) => setTimeout(() => fail(new Error('the app did not quit')), 10_000))]);
console.log('ok package');
process.exit();
