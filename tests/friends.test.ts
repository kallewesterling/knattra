import * as THREE from 'three';
import { expect, test } from 'vitest';
import type { AudioEngine } from '../app/renderer/core/audio';
import type { KeyEvent } from '../app/renderer/core/keyboard';
import { Friends } from '../app/renderer/scenes/friends';
import type { Solid } from '../app/renderer/world/steer';
import { DEFAULTS } from '../app/shared/settings';

const audio = new Proxy({}, { get: () => () => 0 }) as unknown as AudioEngine;
const DT = 1 / 60;

test.each([['no keys', 0], ['calm keys', 0.1], ['mashing', 1]])('the animals leave the barn without walking through anything: %s', (_, energy) => {
  const scene = new Friends('hagen', { audio, settings: { ...DEFAULTS } }), actors = scene['actors'];
  // Each body is a row of three balls along the way it faces.
  const shape = actors.map(({ rig, size }) => {
    const box = new THREE.Box3().setFromObject(rig.body.clone(), true).getSize(new THREE.Vector3()).multiplyScalar(size / 2);
    return { r: box.x, long: Math.max(0, box.z - box.x) };
  });
  const balls = (i: number) => [-1, 0, 1].map((n) => {
    const { position: p, rotation } = actors[i]!.rig.root;
    return { x: p.x + Math.sin(rotation.y) * n * shape[i]!.long, z: p.z + Math.cos(rotation.y) * n * shape[i]!.long, r: shape[i]!.r };
  });
  const depth = (a: Solid[], b: Solid[]) => Math.max(...a.flatMap((p) => b.map((q) => p.r + q.r - Math.hypot(p.x - q.x, p.z - q.z))));
  let deepest = 0, home = 0, wood = 0;
  for (let t = 0; t < 20; t += DT) {
    const n = Math.round(t / DT);
    if (energy && n % 15 === 0) scene.press({ code: 'KeyF', kind: 'grid', x: (n / 15 * 0.37) % 1, row: (n / 15 * 3) % 4, energy } as KeyEvent, 0);
    // An apple for the horse, once all are in place.
    if (Math.abs(t - 11) < DT / 2) scene.press({ code: 'Enter', kind: 'big', x: 0.9, row: 2, energy: 0 } as KeyEvent, 0);
    scene.update(DT, 0);
    let now = 0;
    actors.forEach((a, i) => {
      if (!a.rig.root.visible || a === scene['leaving']) return;
      for (const tree of scene['island']!['trees']) wood = Math.max(wood, depth(balls(i), [{ x: tree.position.x, z: tree.position.z, r: tree.scale.x * 0.8 }]));
      for (let j = 0; j < i; j++) if (actors[j]!.rig.root.visible && actors[j] !== scene['leaving']) now = Math.max(now, depth(balls(i), balls(j)));
    });
    deepest = Math.max(deepest, now);
    if (t < 11 && actors.some((a) => !a.rig.root.visible || a.walking)) home = t;
  }
  expect(deepest).toBeLessThan(0.15);
  expect(wood).toBeLessThan(0.05);
  expect(home).toBeLessThan(6);
  for (const a of actors) expect(a.rig.root.position.distanceTo(a.home)).toBeLessThan(0.1);
});
