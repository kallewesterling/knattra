// Looks for flashing (spec §11, WCAG 2.3.1) in every scene while keys are mashed.
//   node tests/flash.mjs URL CHROMIUM
// The screen is read as 24 x 15 squares. A flash is a pair of opposite changes in relative luminance
// of 0.1 or more, where the darker one is below 0.8. More than three in a second over a tenth of the
// screen at once fails; the standard allows a quarter of the central field.
import assert from 'node:assert/strict';
import { chromium } from 'playwright-core';

const [url, executablePath] = process.argv.slice(2);
const browser = await chromium.launch({ executablePath, args: ['--use-angle=gl', '--ignore-gpu-blocklist'] });
async function check(scene, season, weather) {
  const page = await (await browser.newContext({ viewport: { width: 1536, height: 960 } })).newPage();
  await page.addInitScript((s) => localStorage.setItem('settings', s), JSON.stringify({ scene, season, minutes: 5 }));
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
  result.finally(() => (ended = true)).catch(() => {});
  const keys = ['Space', 'Enter', 'Backspace', ...'QWERTYUIOPASDFGHJKLZCBNM'.split('').map((k) => `Key${k}`), 'Digit1', 'Digit9', 'Digit0', 'KeyX', 'Comma', 'Period', 'Minus', 'Tab', 'ArrowLeft', 'ShiftLeft'];
  for (let i = 0; !ended; i++) await page.keyboard.press(keys[(i * 7) % keys.length], { delay: 8 }).catch(() => {});
  const { worst, frames, biggest } = await result;
  console.log(`${scene}, ${season}${weather ? `, ${weather}` : ''}: ${frames} frames, at most ${biggest} flashes a second in one square, ` +
    `${(worst * 100).toFixed(1)} % of the screen over three`);
  assert.ok(frames > 300, 'too few frames to judge');
  assert.ok(worst < 0.1, `${scene} flashes`);
}
const all = (...list) => Promise.all(list.map((one) => check(...one)));
await all(['hagen', 'sommar'], ['hagen', 'vinter'], ['havet', 'sommar'], ['vagen', 'host'], ['speldosan', 'sommar'], ['ord', 'vinter'], ['ord', 'sommar']);
await all(['hagen', 'sommar', 'aska'], ['speldosan', 'host', 'aska'], ['ord', 'sommar', 'hagel'], ['hagen', 'vinter', 'sno']);
await browser.close();
