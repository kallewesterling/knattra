// Drives the real app: the lock, both ways out, and a storm of random keys (spec §11).
// KNATTRA_ELECTRON_ARGS adds switches, e.g. --ozone-platform=headless on a machine with no screen.
import assert from 'node:assert/strict';
import { _electron } from 'playwright-core';

const EVENTS = 100_000;
const extra = process.env.KNATTRA_ELECTRON_ARGS?.split(' ') ?? [];
const launch = async () => {
  const app = await _electron.launch({ args: [...extra, '.'] });
  const page = await app.firstWindow();
  page.setDefaultTimeout(5000);
  await page.waitForLoadState();
  return { app, page };
};
const inState = (page, state) => page.waitForSelector(`body[data-state=${state}]`, { timeout: 5000 });
const send = (app, type, ...keys) =>
  app.evaluate(({ BrowserWindow }, [type, keys]) => {
    const page = BrowserWindow.getAllWindows()[0].webContents;
    for (const keyCode of keys) page.sendInputEvent({ type, keyCode });
  }, [type, keys]);
const typeWord = async (app) => {
  for (const key of 'VUXEN') {
    await send(app, 'keyDown', key).catch(() => {}); // the last letter ends the app
    await send(app, 'keyUp', key).catch(() => {});
  }
};
const closes = (app, ms = 5000) =>
  Promise.race([
    app.waitForEvent('close').then(() => true),
    new Promise((done) => setTimeout(() => done(false), ms)),
  ]);

async function hold() {
  const { app, page } = await launch();
  await inState(page, 'setup');
  // What is left of each key press after the app has had it.
  await page.evaluate(() => {
    window.keys = [];
    addEventListener('keydown', (key) => window.keys.push([key.code, key.defaultPrevented]));
  });
  const keysSeen = (count) => page.waitForFunction((n) => window.keys.length >= n, count)
    .then(() => page.evaluate(() => window.keys.splice(0)));
  await send(app, 'keyDown', 'A');
  await send(app, 'keyUp', 'A');
  assert.deepEqual(await keysSeen(1), [['KeyA', false]]); // Setup leaves keys alone
  await page.click('button');
  await inState(page, 'play');

  await send(app, 'keyDown', 'Q', 'P');
  await page.waitForTimeout(1000);
  assert.equal(await page.evaluate(() => document.body.dataset.state), 'play', 'unlocked after one second');
  await inState(page, 'setup');
  await send(app, 'keyUp', 'Q', 'P');
  await send(app, 'keyDown', 'Q', 'P');
  await inState(page, 'play');
  await send(app, 'keyUp', 'Q', 'P');

  // Tapping Q and then P is not holding them.
  await keysSeen(4);
  for (const key of 'QP') {
    await send(app, 'keyDown', key);
    await send(app, 'keyUp', key);
  }
  await page.waitForTimeout(2500);
  assert.equal(await page.evaluate(() => document.body.dataset.state), 'play', 'two taps unlocked the app');
  assert.deepEqual(await keysSeen(2), [['KeyQ', true], ['KeyP', true]], 'a key was not cancelled while locked');

  await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0].close());
  await page.waitForTimeout(300);
  await inState(page, 'play'); // closing is refused while locked
  const closed = closes(app);
  await typeWord(app);
  assert.ok(await closed, 'the exit word did not quit');
}

async function hung() {
  const { app, page } = await launch();
  await page.click('button');
  await inState(page, 'play');
  page.evaluate(() => { for (;;); }).catch(() => {});
  await new Promise((done) => setTimeout(done, 500));
  const closed = closes(app);
  await typeWord(app);
  assert.ok(await closed, 'the exit word did not quit a hung app');
}

async function sigterm() {
  const { app, page } = await launch();
  await page.click('button');
  await inState(page, 'play');
  const closed = closes(app);
  app.process().kill('SIGTERM');
  assert.ok(await closed, 'SIGTERM did not end a locked app');
}

async function storm() {
  const { app, page } = await launch();
  await page.click('button');
  await inState(page, 'play');
  await page.evaluate(() => {
    window.sameLoad = true;
    window.frames_ = [];
    let last = performance.now();
    const tick = (now) => {
      window.frames_.push(now - last);
      last = now;
      requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  });
  const heap = () => app.evaluate(({ app }) =>
    app.getAppMetrics().reduce((sum, p) => sum + p.memory.workingSetSize, 0) / 1024);
  const batch = (seed, count) => app.evaluate(async ({ BrowserWindow }, [seed, count]) => {
    const page = BrowserWindow.getAllWindows()[0].webContents;
    const random = () => (seed = (seed * 48271) % 2147483647) / 2147483647;
    const pick = (list) => list[Math.floor(random() * list.length)];
    const keys = [...'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789-=[];\',./`\\', 'Space', 'Enter', 'Backspace', 'Tab',
      'Escape', 'Delete', 'Insert', 'Home', 'End', 'PageUp', 'PageDown', 'Up', 'Down', 'Left', 'Right',
      'PrintScreen', 'VolumeUp', 'MediaPlayPause', ...Array.from({ length: 12 }, (_, i) => `F${i + 1}`)];
    const modifiers = ['control', 'shift', 'alt', 'meta'];
    for (let i = 0; i < count; i++) {
      page.sendInputEvent({
        type: random() < 0.6 ? 'keyDown' : 'keyUp',
        keyCode: pick(keys),
        modifiers: modifiers.filter(() => random() < 0.3),
      });
      if (i % 100 === 0) await new Promise((done) => setTimeout(done, 10));
    }
  }, [seed, count]);

  await batch(1, EVENTS / 5);
  const before = await heap();
  for (let i = 2; i <= 5; i++) await batch(i, EVENTS / 5);
  await page.waitForTimeout(1000);
  const after = await heap();
  const result = await page.evaluate(() => ({
    state: document.body.dataset.state, sameLoad: window.sameLoad, zoom: devicePixelRatio,
    frames: window.frames_.length, slowest: Math.max(...window.frames_.slice(5)),
  }));
  console.log(`  ${EVENTS} events, ${result.frames} frames, slowest ${result.slowest.toFixed(0)} ms, ` +
    `memory ${before.toFixed(0)} -> ${after.toFixed(0)} MB`);
  assert.equal(result.state, 'play');
  assert.equal(result.sameLoad, true, 'the page was reloaded');
  assert.ok(after < before * 1.1, 'memory grew');
  if (result.slowest > 50) console.log('  NOTE: a frame took over 50 ms; the limit counts on the target laptop');
  const closed = closes(app);
  await typeWord(app);
  assert.ok(await closed, 'the exit word did not quit after the storm');
}

const checks = { hold, hung, sigterm, storm };
const names = process.argv.length > 2 ? process.argv.slice(2) : Object.keys(checks);
for (const name of names) {
  await checks[name]();
  console.log(`ok ${name}`);
}
process.exit(0);
