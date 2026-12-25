// Drives the real app: the lock, both ways out, and a storm of random keys (spec §11).
// It runs without the desktop lock and in a profile of its own, so it changes nothing outside the app.
// KNATTRA_ELECTRON_ARGS adds switches, e.g. --ozone-platform=headless on a machine with no screen.
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';
import { _electron } from 'playwright-core';

const EVENTS = 100_000;
const extra = process.env.KNATTRA_ELECTRON_ARGS?.split(' ') ?? [];
const profile = mkdtempSync(join(homedir(), '.cache/knattra-test-'));
// KNATTRA_SCENE picks the scene: hagen, havet, vagen, speldosan or ord. KNATTRA_LOOK=filt is the felt world.
writeFileSync(join(profile, 'settings.json'), JSON.stringify({ scene: process.env.KNATTRA_SCENE ?? 'hagen', look: process.env.KNATTRA_LOOK }));
process.on('exit', () => rmSync(profile, { recursive: true, force: true }));
const launch = async (...more) => {
  const app = await _electron.launch({ args: [...extra, ...more, `--user-data-dir=${profile}`, '.'], env: { ...process.env, KNATTRA_NO_LOCK: '1' } });
  const page = await app.firstWindow();
  page.setDefaultTimeout(5000);
  await page.waitForSelector('[data-ready]');
  return { app, page };
};
const inState = (page, state) => page.waitForSelector(`body[data-state=${state}]`, { timeout: 5000 });
const send = (app, type, ...keys) =>
  app.evaluate(({ BrowserWindow }, [type, keys]) => {
    const page = BrowserWindow.getAllWindows()[0].webContents;
    for (const keyCode of keys) page.sendInputEvent({ type, keyCode });
  }, [type, keys]);
// Once says goodnight, twice quits.
const typeWord = async (app, word = 'VUXENVUXEN') => {
  for (const key of word) {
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
  await page.click('#setup .start');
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
  await typeWord(app, 'VUXEN');
  await inState(page, 'goodnight');
  await page.waitForSelector('body[data-state=dark]', { timeout: 9000 });
  await send(app, 'keyDown', 'A', 'Escape'); // a mashing child does not get the menu
  await send(app, 'keyUp', 'A', 'Escape');
  await page.waitForTimeout(1200);
  await inState(page, 'dark');
  await send(app, 'keyDown', 'Escape');
  await send(app, 'keyUp', 'Escape');
  await inState(page, 'setup');
  await page.click('#setup .start');
  await inState(page, 'play');
  const closed = closes(app);
  await typeWord(app);
  assert.ok(await closed, 'the exit word did not quit');
}

async function hung() {
  const { app, page } = await launch();
  await page.click('#setup .start');
  await inState(page, 'play');
  page.evaluate(() => { for (;;); }).catch(() => {});
  await new Promise((done) => setTimeout(done, 500));
  const closed = closes(app);
  await typeWord(app);
  assert.ok(await closed, 'the exit word did not quit a hung app');
}

async function sigterm() {
  const { app, page } = await launch();
  await page.click('#setup .start');
  await inState(page, 'play');
  const closed = closes(app);
  app.process().kill('SIGTERM');
  assert.ok(await closed, 'SIGTERM did not end a locked app');
}

async function crash() {
  const { app, page } = await launch();
  assert.equal(await page.isVisible('.notice'), true, 'no warning that the lock is missing');
  await page.click('#setup .start');
  await inState(page, 'play');
  await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0].webContents.forcefullyCrashRenderer());
  // Playwright loses a crashed page, so ask the main process about the new one.
  const state = () => app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0].webContents
    .executeJavaScript('document.body.dataset.ready && document.body.dataset.state').catch(() => null)).catch(() => null);
  let now = null;
  for (let i = 0; i < 40 && now !== 'play'; i++) {
    await new Promise((done) => setTimeout(done, 250));
    now = await state();
  }
  assert.equal(now, 'play', 'the page did not come back locked after a crash');
  // A page that keeps crashing must not end in an open desktop.
  for (let i = 0; i < 4; i++) {
    // The system can take seconds to finish off a crashed page, and one that is dying cannot crash again.
    await app.evaluate(({ BrowserWindow }) => new Promise((done) => {
      const page = BrowserWindow.getAllWindows()[0].webContents;
      page.once('render-process-gone', () => done());
      page.forcefullyCrashRenderer();
    }));
    await new Promise((done) => setTimeout(done, 1500));
  }
  const says = await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0].webContents.executeJavaScript('document.body.innerText'));
  assert.match(says, /Något gick fel/, 'the app is not still there after many crashes');
  const closed = closes(app);
  await typeWord(app, 'VUXEN');
  assert.ok(await closed, 'the exit word did not quit after many crashes');
}

/** A parent's recording replaces the built-in voice, and can be taken away again. Uses a pretend microphone. */
async function record() {
  const { app, page } = await launch('--use-fake-device-for-media-stream');
  const recorded = () => page.evaluate(() => window.knattra.recorded());
  const length = (id) => page.evaluate(async (id) => (await window.knattra.clip(id))?.byteLength ?? 0, id);
  await page.click('text=Fler val');
  await page.click('text=Spela in egna röster');
  const builtIn = await length('say-tupp');
  await page.click('.recorder .start');
  await page.waitForSelector('.recorder .recording');
  await page.waitForTimeout(1200);
  await page.click('.recorder .start');
  await page.waitForSelector('text=Sparad.');
  assert.deepEqual(await recorded(), ['say-tupp']);
  assert.notEqual(await length('say-tupp'), builtIn, 'the recording is not used');
  // A double click must not replace it, nor leave a microphone on.
  await page.evaluate(() => {
    window.microphones = [];
    const real = navigator.mediaDevices.getUserMedia.bind(navigator.mediaDevices);
    navigator.mediaDevices.getUserMedia = async (wanted) => {
      await new Promise((done) => setTimeout(done, 250));
      const one = await real(wanted);
      window.microphones.push(one);
      return one;
    };
  });
  await page.waitForTimeout(1500); // it plays the line back
  const mine = await length('say-tupp');
  await page.evaluate(() => new Promise((done) => {
    const button = document.querySelector('.recorder .start');
    // Stopped at once, from inside the page: from here it takes long enough to catch a beep on a slow computer.
    new MutationObserver((_, observer) => {
      if (!button.classList.contains('recording')) return;
      observer.disconnect();
      button.click();
      done();
    }).observe(button, { attributeFilter: ['class'] });
    button.click();
    button.click();
  }));
  await page.waitForSelector('.recorder .start:not(.recording, :disabled)'); // neither recording nor saving
  assert.equal(await length('say-tupp'), mine, 'an empty recording replaced the good one');
  assert.match(await page.textContent('.recorder .message'), /hördes ingenting/, 'nobody is told that the recording was empty');
  assert.deepEqual(await page.evaluate(() => window.microphones.map((one) => one.active)), [false], 'a microphone is still on');
  // The eight seconds belong to one recording.
  await page.click('text=Nästa');
  await page.click('.recorder .start');
  await page.waitForSelector('.recorder .recording');
  await page.waitForTimeout(1000);
  await page.click('.recorder .start');
  await page.waitForSelector('text=Sparad.');
  await page.waitForTimeout(4500);
  await page.click('.recorder .start');
  await page.waitForSelector('.recorder .recording');
  await page.waitForTimeout(4000);
  assert.equal(await page.isVisible('.recorder .recording'), true, 'the last recording ended this one');
  // Play begins: the microphone goes off and nothing is saved.
  await send(app, 'keyDown', 'Q', 'P');
  await inState(page, 'play');
  await send(app, 'keyUp', 'Q', 'P');
  await page.waitForTimeout(500);
  assert.equal(await page.evaluate(() => window.microphones.some((one) => one.active)), false, 'the microphone is on during play');
  await send(app, 'keyDown', 'Q', 'P');
  await inState(page, 'setup');
  await send(app, 'keyUp', 'Q', 'P');
  await page.click('text=Spela in egna röster');
  await page.click('text=Föregående');
  await page.click('text=Föregående');
  while ((await page.textContent('.recorder .count')).startsWith('Rad 1 ') === false) await page.click('text=Föregående');
  const second = (await recorded()).filter((id) => id !== 'say-tupp');
  assert.equal(second.length, 1);
  await page.evaluate((id) => window.knattra.record(id, null), second[0]);
  await page.click('text=Ta bort min');
  await page.waitForSelector('text=Borttagen.');
  assert.deepEqual(await recorded(), []);
  assert.equal(await length('say-tupp'), builtIn, 'the built-in voice did not come back');
  await app.close();
}

/** In Ord a letter brings its next word each time, and keys without a letter never say a word again. */
async function words() {
  const { app, page } = await launch();
  await page.click('.cards label:has-text("Ord")');
  await page.evaluate(() => {
    window.spoken = [];
    const start = AudioBufferSourceNode.prototype.start;
    AudioBufferSourceNode.prototype.start = function (...args) {
      if (!this.loop) window.spoken.push(this.buffer.duration.toFixed(3)); // effects loop or are made of tones
      return start.apply(this, args);
    };
  });
  await page.click('#setup .start');
  await inState(page, 'play');
  await page.waitForTimeout(1500); // the voice files load
  const press = async (key) => {
    await page.evaluate(() => (window.spoken = []));
    await page.keyboard.press(key);
    await page.waitForTimeout(1500);
    return page.evaluate(() => window.spoken);
  };
  const said = [];
  for (let i = 0; i < 4; i++) said.push(...(await press('KeyK')));
  assert.equal(said.length, 4, 'a press does not say one word');
  assert.equal(new Set(said).size, 4, 'four presses do not bring four words');
  for (const key of ['Space', 'Enter', 'Backspace', 'Comma', 'Minus', 'Tab', 'ShiftLeft', 'ArrowLeft']) assert.deepEqual(await press(key), [], `${key} says something`);
  assert.equal((await press('Digit0')).length, 1, 'zero has no name');
  await app.close();
}

async function storm() {
  const { app, page } = await launch();
  await page.click('#setup .start');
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
      // Let the page catch up: a queue that only grows would measure this test, not the app.
      if (i % 1000 === 0) await page.executeJavaScript('0');
    }
  }, [seed, count]);

  await batch(1, EVENTS / 5);
  const before = await heap();
  for (let i = 2; i <= 5; i++) await batch(i, EVENTS / 5);
  await page.waitForTimeout(1000);
  const after = await heap();
  const result = await page.evaluate(() => ({
    state: document.body.dataset.state, sameLoad: window.sameLoad, zoom: devicePixelRatio,
    frames: window.frames_.length, slowest: Math.max(...window.frames_.slice(5)), when: window.frames_.indexOf(Math.max(...window.frames_.slice(5))),
  }));
  console.log(`  ${EVENTS} events, ${result.frames} frames, slowest ${result.slowest.toFixed(0)} ms (number ${result.when}), ` +
    `memory ${before.toFixed(0)} -> ${after.toFixed(0)} MB`);
  assert.equal(result.state, 'play');
  assert.equal(result.sameLoad, true, 'the page was reloaded');
  assert.ok(after < before * 1.1, 'memory grew');
  if (result.slowest > 50) console.log('  NOTE: a frame took over 50 ms; the limit counts on the target laptop');
  const closed = closes(app);
  await typeWord(app);
  assert.ok(await closed, 'the exit word did not quit after the storm');
}

const checks = { hold, hung, sigterm, crash, record, words, storm };
const names = process.argv.length > 2 ? process.argv.slice(2) : Object.keys(checks);
for (const name of names) {
  await checks[name]();
  console.log(`ok ${name}`);
}
process.exit(0);
