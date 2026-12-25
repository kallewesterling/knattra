import * as THREE from 'three';
import { expect, test } from 'vitest';
import type { AudioEngine } from '../app/renderer/core/audio';
import { Island } from '../app/renderer/world/island';
import { Weather } from '../app/renderer/world/weather';

const silent = { effect() {} } as unknown as AudioEngine;
const DT = 0.05;

test('sun is the rule, and other weather visits for one to two minutes', () => {
  const weather = new Weather('sommar', silent);
  const seen: string[] = [], visits: number[] = [];
  let sunny = 0, steps = 0, since = 0, was = false;
  for (let t = 0; t < 3 * 3600; t += DT) {
    weather.update(DT, 1, true);
    const now = weather['visiting'];
    if (now && !was) seen.push(weather['kind']);
    if (!now && was) visits.push(t - since);
    if (now !== was) since = t;
    was = now;
    steps++;
    if (!now) sunny++;
    if (t < 85) expect(now).toBe(false);
  }
  expect(sunny / steps).toBeGreaterThan(0.5);
  expect(Math.min(...visits)).toBeGreaterThan(59);
  expect(Math.max(...visits)).toBeLessThan(121);
  for (let i = 0; i + 4 <= seen.length; i += 4) expect(new Set(seen.slice(i, i + 4)).size).toBe(4);
  seen.forEach((kind, i) => expect(kind).not.toBe(seen[i - 1]));
}, 20_000);

test('the sky clears when play ends', () => {
  const weather = new Weather('sommar', silent, 'aska');
  for (let t = 0; t < 30; t += DT) weather.update(DT, 1, true);
  expect(weather.gloom).toBeGreaterThan(0.8);
  for (let t = 0; t < 25; t += DT) weather.update(DT, 3, false);
  expect(weather.gloom).toBeLessThan(0.02);
});

test('a flower never comes up where one has just been, and wilts away', () => {
  const island = new Island('sommar', { hut: true, pond: true });
  const at = new THREE.Vector3(0, 0, 0.6), spots: THREE.Vector3[] = [];
  for (let i = 0; i < 40; i++) {
    island.blossom(at);
    spots.push(island['blossoms'].at(-1)!.mesh.position.clone());
    for (let t = 0; t < 1; t += DT) island.update(DT);
  }
  spots.forEach((spot, i) => {
    expect(spot.distanceTo(at)).toBeLessThan(4.1); // still the key's own part of the meadow
    for (const other of spots.slice(Math.max(0, i - 20), i)) expect(spot.distanceTo(other)).toBeGreaterThan(0.4);
  });
  for (let t = 0; t < 21; t += DT) island.update(DT);
  expect(island['blossoms']).toHaveLength(0);
});

test('a chosen weather is there from the start and stays, and chosen sun has no visits', () => {
  const rain = new Weather('sommar', silent, 'regn', 'clouds'), sun = new Weather('sommar', silent, 'sol');
  rain.update(DT, 1, true);
  expect(rain['gathered']).toBe(1);
  for (let t = 0; t < 1800; t += DT) {
    rain.update(DT, 1, true);
    sun.update(DT, 1, true);
    expect(rain['visiting']).toBe(true);
    expect(sun['visiting']).toBe(false);
  }
  expect(rain['amount']).toBe(1);
}, 20_000);
