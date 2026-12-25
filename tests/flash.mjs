// Looks for flashing (spec §11, WCAG 2.3.1) in every scene while keys are mashed.
//   node tests/flash.mjs URL CHROMIUM [LOOK | vrid]
// Needs a real graphics card and nothing else going on: few frames hide flashes, so it refuses to judge them.
// The screen is read as 24 x 15 squares. A flash is a pair of opposite changes in relative luminance
// of 0.1 or more, where the darker one is below 0.8. More than three in a second over a tenth of the
// screen at once fails; the standard allows a quarter of the central field.
import assert from 'node:assert/strict';
import { chromium } from 'playwright-core';

/** As many as the app answers in a second (LIVELY_PER_SECOND), at an even pace, so that computers can be compared. */
const PACE = 24;
const [url, executablePath] = process.argv.slice(2);
const browser = await chromium.launch({ executablePath, args: ['--use-angle=gl', '--ignore-gpu-blocklist'] });
async function check(scene, season, weather, look, spin) {
  const page = await (await browser.newContext({ viewport: { width: 1536, height: 960 } })).newPage();
  await page.addInitScript((s) => localStorage.setItem('knattra.settings', s), JSON.stringify({ scene, season, look, minutes: 5, trackpad: Boolean(spin) }));
  // Without a weather the sun sets after 10 s and is down after 13. With one the clock is real:
  // clouds gather for 10 s, rain begins, and lightning comes at about 20 s and then every 14 to 26 s.
  await page.goto(weather ? `${url}?weather=${weather}` : `${url}?speed=30`);
  await page.waitForSelector('[data-ready]');
  await page.click('#setup .start');
  const result = page.evaluate((ms) => new Promise((done) => {
    const [w, h] = [24, 15], n = w * h, canvas = document.querySelector('canvas');
    const small = Object.assign(document.createElement('canvas'), { width: w, height: h }).getContext('2d', { willReadFrequently: true });
    const linear = (c) => ((c /= 255) <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
    const cells = Array.from({ length: n }, () => ({ low: 1, high: 0, going: 0, turns: [] }));
    const start = performance.now();
    let worst = 0, frames = 0, biggest = 0;
    const look = (now) => {
      small.drawImage(canvas, 0, 0, w, h);
      const { data } = small.getImageData(0, 0, w, h);
      let flashing = 0;
      cells.forEach((cell, i) => {
        const y = 0.2126 * linear(data[i * 4]) + 0.7152 * linear(data[i * 4 + 1]) + 0.0722 * linear(data[i * 4 + 2]);
        cell.low = Math.min(cell.low, y);
        cell.high = Math.max(cell.high, y);
        if (cell.going <= 0 && y - cell.low >= 0.1 && cell.low < 0.8) { cell.going = 1; cell.turns.push(now); cell.high = y; }
        else if (cell.going >= 0 && cell.high - y >= 0.1 && y < 0.8) { cell.going = -1; cell.turns.push(now); cell.low = y; }
        if (cell.going > 0) cell.low = y; // measure the next fall from the top
        if (cell.going < 0) cell.high = y;
        if (cell.going > 0) cell.high = Math.max(cell.high, y);
        if (cell.going < 0) cell.low = Math.min(cell.low, y);
        while (cell.turns[0] < now - 1000) cell.turns.shift();
        const flashes = Math.floor(cell.turns.length / 2);
        biggest = Math.max(biggest, flashes);
        if (flashes > 3) flashing++;
      });
      worst = Math.max(worst, flashing / n);
      frames++;
      if (now - start < ms) requestAnimationFrame(look);
      else done({ worst, frames, biggest });
    };
    requestAnimationFrame(look);
  }), weather ? 40000 : 16000);
  let ended = false;
  // A small hand that sweeps back and forth, or on and on, with or without keys.
  const sweep = async () => { for (let i = 0; !ended; i++) { const by = (every) => (i % every < every / 2 ? -120 : 120); await page.mouse.wheel(spin === 'upp' ? 0 : spin === 'fram' ? 120 : by(40), spin === 'fram' ? 0 : by(140)).catch(() => {}); await page.waitForTimeout(30).catch(() => {}); } };
  if (spin) void sweep();
  result.finally(() => (ended = true)).catch(() => {});
  const keys = ['Space', 'Enter', 'Backspace', ...'QWERTYUIOPASDFGHJKLZCBNM'.split('').map((k) => `Key${k}`), 'Digit1', 'Digit9', 'Digit0', 'KeyX', 'Comma', 'Period', 'Minus', 'Tab', 'ArrowLeft', 'ShiftLeft'];
  const began = performance.now();
  for (let i = 0; !ended && !spin; i++) {
    await new Promise((done) => setTimeout(done, began + (i * 1000) / PACE - performance.now()));
    page.keyboard.press(keys[(i * 7) % keys.length], { delay: 8 }).catch(() => {});
  }
  const { worst, frames, biggest } = await result;
  await page.close();
  console.log(`${scene}, ${season}${weather ? `, ${weather}` : ''}${look ? `, ${look}` : ''}${spin ? `, turning ${spin}` : ''}: ${frames} frames, at most ${biggest} flashes a second in one square, ` +
    `${(worst * 100).toFixed(1)} % of the screen over three`);
  assert.ok(frames > (weather ? 40 : 16) * 45, 'too few frames to judge');
  assert.ok(worst < 0.1, `${scene} flashes`);
}
// Three at a time still leaves enough frames to judge; the felt look is heavier. "animerad" or "filt" as a third argument runs only that look,
// and "vrid" only the turning.
const only = process.argv[4];
const all = async (...list) => { while (list.length) await Promise.all(list.splice(0, list[0][3] === 'filt' ? 1 : 3).map((one) => check(...one))); };
if (!only || only === 'animerad') {
  await all(['hagen', 'sommar'], ['hagen', 'vinter'], ['havet', 'sommar'], ['vagen', 'host'], ['speldosan', 'sommar'], ['ord', 'vinter'], ['ord', 'sommar']);
  await all(['hagen', 'sommar', 'aska'], ['speldosan', 'host', 'aska'], ['ord', 'sommar', 'hagel'], ['hagen', 'vinter', 'sno']);
}
if (!only || only === 'filt') {
  await all(['hagen', 'sommar', '', 'filt'], ['havet', 'sommar', '', 'filt'], ['ord', 'vinter', '', 'filt']);
  await all(['vagen', 'host', '', 'filt'], ['speldosan', 'sommar', '', 'filt']);
  await all(['hagen', 'sommar', 'aska', 'filt'], ['ord', 'sommar', 'hagel', 'filt']);
}
if (!only || only === 'vrid') {
  await all(['hagen', 'sommar', '', 'animerad', 'fram'], ['vagen', 'host', '', 'animerad', 'fram'], ['ord', 'vinter', '', 'animerad', 'fram'], ['speldosan', 'sommar', '', 'animerad', 'fram']);
  await all(['hagen', 'sommar', '', 'animerad', 'upp'], ['hagen', 'vinter', '', 'animerad', 'back'], ['vagen', 'host', '', 'animerad', 'upp'], ['havet', 'sommar', '', 'animerad', 'back']);
  await all(['hagen', 'sommar', '', 'filt', 'fram'], ['havet', 'sommar', '', 'filt', 'fram']);
  await all(['hagen', 'vinter', '', 'filt', 'back'], ['vagen', 'host', '', 'filt', 'upp']);
}
await browser.close();
