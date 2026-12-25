import { expect, test } from 'vitest';
import { Turn } from '../app/renderer/core/turn';

const DT = 1 / 60;

test('the world follows the finger, but never fast', () => {
  const turn = new Turn();
  let last = 0, high = 0;
  for (let t = 0; t < 15; t += DT) {
    turn.push(400, 400); // much faster than a hand
    turn.update(DT);
    expect(Math.hypot(turn.angle - last, turn.tilt - high) / DT).toBeLessThan(0.51);
    [last, high] = [turn.angle, turn.tilt];
  }
  expect(turn.angle).toBeGreaterThan(Math.PI * 2);
  for (let t = 0; t < 2; t += DT) turn.update(DT);
  expect(turn.angle - last).toBeLessThan(0.51);
});

test('left alone, it shows its face again', () => {
  const turn = new Turn();
  for (let t = 0; t < 3; t += DT) {
    turn.push(-50, 50);
    turn.update(DT);
  }
  for (let t = 0; t < 20; t += DT) turn.update(DT);
  expect(Math.cos(turn.angle)).toBeCloseTo(1, 4);
  expect(turn.tilt).toBe(0);
  expect(turn.update(DT)).toBe(false);
});

test('it can be seen from above, but never from below or past the top', () => {
  const turn = new Turn();
  for (let t = 0; t < 5; t += DT) {
    turn.push(0, 300);
    turn.update(DT);
  }
  expect(turn.tilt).toBeCloseTo(1.15, 2);
  for (let t = 0; t < 5; t += DT) {
    turn.push(0, -300);
    turn.update(DT);
  }
  expect(turn.tilt).toBeCloseTo(0, 2);
  expect(turn.angle).toBe(0);
});
