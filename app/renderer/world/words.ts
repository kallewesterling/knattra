import * as THREE from 'three';
import * as animals from './animals';
import { ears, fourLegs, nostrils, quarter } from './animals';
import { ball, block, C, drum, group, hoop, mat, put, rod, tube } from './kit';
import { eyes, mouth, rig, type Rig } from './rig';
import * as things from './things';
import { glassBlock, lathe, lights, pairOf, thing, vehicle } from './things';

// The pictures for Ord: which model belongs to which word, how each one moves, and the models
// that only Ord uses. About two and a half high, standing on y = 0.

type Move = NonNullable<Rig['move']>;
const { sin, cos, abs, max, PI } = Math;
const moving = (a: Rig, move: Move): Rig => ({ ...a, move });
const floating = (a: Rig): Rig => ({ ...a, style: 'float' });
const driving = (a: Rig): Rig => ({ ...a, style: 'drive' });
/** Everything in the model, on a pivot at height y, so that a move can turn it as one piece. */
function pivot(a: Rig, y: number): THREE.Group {
  const inner = put(group(...a.body.children), [0, -y, 0]);
  const made = put(group(inner), [0, y, 0]);
  a.body.add(made);
  return made;
}
const rock = (a: Rig, amount = 0.12, pace = 1.7): Rig => {
  const p = pivot(a, 0);
  return moving(a, (t, joy) => (p.rotation.z = sin(t * pace) * (amount + joy * 0.1)));
};
/** To and fro along the ground, turning as something of radius r does. */
const roll = (a: Rig, r: number, far = 0.55): Rig => {
  const p = pivot(a, r);
  return moving(a, (t) => {
    p.position.x = sin(t * 1.1) * far;
    p.rotation.z = -p.position.x / r;
  });
};
/** Puffs that rise from a chimney, one after the other. */
function smoke(at: [number, number, number], size = 0.2): { puffs: THREE.Group; puff: (t: number) => void } {
  const all = [0, 1, 2].map(() => ball('#f2f0ec', size));
  for (const one of all) one.castShadow = false;
  return {
    puffs: put(group(...all), at),
    puff: (t) => all.forEach((one, i) => {
      const u = (t * 0.4 + i / 3) % 1;
      one.position.set(sin(u * 4 + i) * 0.1 - u * 0.35, u * 1.0, 0);
      one.scale.setScalar(max(0.001, size * sin(PI * u) * 1.3));
    }),
  };
}

// ---------- moves for models that other scenes use too ----------
const boll = (): Rig => {
  const a = things.boll(), p = pivot(a, 1.1);
  return moving(a, (t, joy) => {
    p.position.y = 1.1 + abs(sin(t * 2.3)) * (0.45 + joy * 0.4);
    p.rotation.set(0, t * 0.5, -t * 0.9);
  });
};
const docka = (): Rig => rock(things.docka(), 0.09, 2.2);
const tag = (): Rig => {
  const a = things.tag(), { puffs, puff } = smoke([0.85, 2.15, 0]);
  a.body.children[0]!.add(puffs);
  return driving(moving(a, puff));
};
const ko = (): Rig => animals.ko();
const paron = (): Rig => rock(things.paron(), 0.13, 1.9);
const apple = (): Rig => roll(things.apple(), 1.05, 0.4);
const jordgubbe = (): Rig => {
  const a = things.jordgubbe(), p = pivot(a, 0);
  return moving(a, (t) => { p.rotation.y = t * 0.8; p.rotation.z = sin(t * 1.6) * 0.08; });
};
const vante = (): Rig => rock(things.vante(), 0.24, 3); // it waves
const ora = (): Rig => {
  const a = things.ora(), p = pivot(a, 0.3);
  // Still, then a quick wiggle, as when something is heard.
  return moving(a, (t, joy) => (p.rotation.z = sin(t * 9) * 0.09 * max(joy, max(0, sin(t * 1.1)) ** 3)));
};

// ---------- animals ----------
const ekorre = (): Rig => {
  const coat = '#c4622d';
  const a = fourLegs({
    color: coat, body: [0.42, 0.5, 0.56], leg: { h: 0.3, r: 0.12, color: '#a34f22' },
    head: { at: [0, 1.42, 0.5], r: [0.45, 0.42, 0.42] },
    muzzle: { r: [0.21, 0.16, 0.17], at: [0, -0.13, 0.36], color: C.white }, eye: { x: 0.21, y: 0.08, z: 0.36, r: 0.1 },
  });
  a.headGroup.add(ball(C.black, [0.055, 0.045, 0.04], [0, -0.06, 0.53]));
  ears(a, 0.25, 0.3, 0, 0.2, () => group(ball(coat, [0.1, 0.2, 0.07], [0, 0.12, 0]), drum('#8f4119', 0.005, 0.06, 0.26, [0, 0.38, 0])));
  a.body.add(ball(C.white, [0.3, 0.38, 0.2], [0, a.top + 0.02, 0.42]), rod(coat, 0.27, 0.7, [0, 1.05, 0.34], [0.3, 0, 0]));
  // The tail stands higher than the head and curls over, to one side so that it shows from the front.
  const plume = new THREE.CatmullRomCurve3([[0, 0], [0.35, 0.1], [0.62, 0.5], [0.66, 1.0], [0.72, 1.45], [1.0, 1.62], [1.2, 1.4]].map(([x, y]) => new THREE.Vector3(x, y, -0.1)));
  for (let i = 0; i < 30; i++) {
    const u = i / 29, { x, y, z } = plume.getPoint(u);
    a.tail.add(ball(coat, 0.16 + 0.25 * sin(PI * Math.min(1, u * 0.95 + 0.05)), [x, y, z]));
  }
  return a;
};
const groda = (): Rig => {
  const coat = '#67b84a', light = '#d9e8a0';
  const throat = ball(light, [0.48, 0.26, 0.25], [0, 0.62, 0.62]);
  const pair = eyes(0.36, 1.42, 0.5, 0.15), lips = mouth(0.86, 0.79, 0.34);
  const body = group(ball(coat, [0.82, 0.55, 0.82], [0, 0.6, 0]), ball(coat, [0.72, 0.42, 0.5], [0, 0.98, 0.34]), throat,
    ...[-1, 1].flatMap((s) => [ball(coat, 0.27, [s * 0.36, 1.38, 0.3]), ball(C.yellow, [0.2, 0.2, 0.1], [s * 0.36, 1.42, 0.47]),
      ball('#56a13c', [0.3, 0.34, 0.55], [s * 0.82, 0.38, -0.1], [0, -s * 0.3, 0]), ball('#56a13c', [0.24, 0.07, 0.36], [s * 0.95, 0.07, 0.45], [0, s * 0.4, 0]),
      rod(coat, 0.12, 0.6, [s * 0.46, 0.3, 0.68]), ball(coat, [0.2, 0.06, 0.22], [s * 0.5, 0.06, 0.84])]), ...pair, lips);
  const a = rig({ body, eyes: pair, mouth: lips }), p = pivot(a, 0);
  return moving(a, (t) => {
    const breath = max(0, sin(t * 2.6));
    throat.scale.set(0.48 + breath * 0.08, 0.26 + breath * 0.14, 0.25 + breath * 0.14);
    p.position.y = max(0, sin(t * 1.3)) ** 6 * 0.7; // a leap now and then
  });
};
const isbjorn = (): Rig => {
  const coat = '#f8f5ec';
  const a = fourLegs({
    color: coat, body: [0.8, 0.76, 1.12], leg: { h: 0.55, r: 0.25 }, head: { at: [0, 1.62, 1.08], r: [0.5, 0.46, 0.48] },
    muzzle: { r: [0.27, 0.21, 0.32], at: [0, -0.12, 0.42], color: '#ebe4d3' }, eye: { x: 0.21, y: 0.11, z: 0.41, r: 0.075 },
  });
  a.headGroup.add(ball(C.black, [0.12, 0.085, 0.07], [0, -0.03, 0.73]));
  ears(a, 0.34, 0.33, 0, 0.5, () => group(ball(coat, [0.14, 0.14, 0.07], [0, 0.07, 0]), ball('#d8cdb8', [0.08, 0.08, 0.05], [0, 0.07, 0.04])));
  a.legs.forEach((leg, i) => i < 2 && [-0.13, 0, 0.13].forEach((x) => leg.add(ball(C.black, [0.03, 0.03, 0.05], [x, -0.48, 0.24]))));
  a.tail.add(ball(coat, 0.15));
  return a;
};
const kanin = (): Rig => {
  const coat = '#b8977a';
  const a = fourLegs({
    color: coat, body: [0.5, 0.54, 0.66], leg: { h: 0.24, r: 0.15 }, head: { at: [0, 1.2, 0.54], r: [0.46, 0.43, 0.42] },
    muzzle: { r: [0.22, 0.15, 0.14], at: [0, -0.13, 0.36], color: C.white }, eye: { x: 0.25, y: 0.09, z: 0.34, r: 0.095 },
  });
  a.headGroup.add(ball(C.darkPink, [0.065, 0.045, 0.04], [0, -0.06, 0.5]), block(C.white, [0.13, 0.13, 0.04], [0, -0.3, 0.45], 0.015));
  ears(a, 0.18, 0.34, -0.02, 0.14, () => group(ball(coat, [0.13, 0.52, 0.08], [0, 0.44, 0]), ball(C.pink, [0.075, 0.4, 0.04], [0, 0.44, 0.06])));
  a.tail.add(ball(C.white, 0.2));
  return a;
};
const lejon = (): Rig => {
  const coat = '#e3ab4f', mane = '#9c5a28';
  const a = fourLegs({
    color: coat, body: [0.56, 0.58, 0.92], leg: { h: 0.62, r: 0.19 }, head: { at: [0, 1.65, 0.88], r: [0.48, 0.46, 0.42] },
    muzzle: { r: [0.25, 0.19, 0.2], at: [0, -0.14, 0.36], color: C.cream }, eye: { x: 0.21, y: 0.1, z: 0.36, r: 0.088 },
  });
  a.headGroup.add(ball(C.darkBrown, [0.1, 0.065, 0.05], [0, -0.04, 0.55]));
  for (let i = 0; i < 14; i++) {
    const u = (i / 14) * PI * 2;
    a.headGroup.add(ball(mane, [0.26, 0.26, 0.24], [cos(u) * 0.52, sin(u) * 0.52 - 0.03, -0.06]));
  }
  a.headGroup.add(ball(mane, [0.6, 0.6, 0.34], [0, 0, -0.26]));
  ears(a, 0.36, 0.4, 0.14, 0.5, () => ball(coat, [0.14, 0.14, 0.07], [0, 0.07, 0]));
  a.tail.add(tube(coat, [[0, 0, 0], [0.2, -0.1, -0.3], [0.55, 0.2, -0.45], [0.75, 0.6, -0.4]], 0.055), ball(mane, [0.13, 0.2, 0.13], [0.78, 0.72, -0.4]));
  return a;
};
const mus = (): Rig => {
  const coat = '#a9a4a6';
  const a = fourLegs({
    color: coat, body: [0.46, 0.45, 0.62], leg: { h: 0.16, r: 0.1, color: C.pink }, head: { at: [0, 0.86, 0.56], r: [0.42, 0.37, 0.42] },
    muzzle: { r: [0.17, 0.14, 0.24], at: [0, -0.09, 0.38] }, eye: { x: 0.2, y: 0.08, z: 0.34, r: 0.085 },
  });
  a.headGroup.add(ball(C.darkPink, 0.07, [0, -0.06, 0.63]));
  for (const side of [-1, 1]) for (const y of [-0.05, 0.05]) a.headGroup.add(rod(C.white, 0.01, 0.4, [side * 0.32, -0.1 + y, 0.5], [0, 0, PI / 2 + side * y * 4]));
  ears(a, 0.32, 0.26, 0, 0.55, () => group(ball(coat, [0.29, 0.29, 0.06], [0, 0.2, 0]), ball(C.pink, [0.21, 0.21, 0.04], [0, 0.2, 0.04])));
  a.tail.add(tube(C.pink, [[0, -0.15, 0], [0.3, -0.25, -0.25], [0.75, -0.1, -0.2], [1.0, 0.35, -0.1], [1.25, 0.45, -0.1]], 0.04));
  return a;
};
const noshorning = (): Rig => {
  const coat = '#9b9a98';
  const a = fourLegs({
    color: coat, body: [0.84, 0.76, 1.08], leg: { h: 0.48, r: 0.26, foot: '#7f7e7c' }, head: { at: [0, 1.36, 1.1], r: [0.46, 0.44, 0.52] },
    muzzle: { r: [0.35, 0.29, 0.32], at: [0, -0.15, 0.46], color: '#a8a7a4' }, eye: { x: 0.31, y: 0.16, z: 0.34, r: 0.075 },
  });
  a.headGroup.add(drum(C.cream, 0.015, 0.16, 0.8, [0, 0.36, 0.68], [0.32, 0, 0]), drum(C.cream, 0.015, 0.12, 0.34, [0, 0.44, 0.3], [0.1, 0, 0]), nostrils(C.darkGrey, 0.15, -0.1, 0.76, 0.04));
  ears(a, 0.32, 0.36, -0.12, 0.35, () => ball(coat, [0.11, 0.2, 0.07], [0, 0.13, 0]));
  a.tail.add(rod(coat, 0.05, 0.5, [0, -0.2, -0.05]));
  return a;
};
const pingvin = (): Rig => {
  const coat = '#2f3440';
  const head = put(group(ball(coat, [0.48, 0.45, 0.44]), ...[-1, 1].map((s) => ball(C.white, [0.21, 0.24, 0.14], [s * 0.19, -0.02, 0.32])),
    drum(C.orange, 0.012, 0.12, 0.32, [0, -0.09, 0.54], [PI / 2, 0, 0])), [0, 1.88, 0]);
  const pair = eyes(0.19, 0.04, 0.44, 0.08), lips = mouth(-0.24, 0.4, 0.08);
  head.add(...pair, lips);
  const flaps = [-1, 1].map((s) => put(group(ball(coat, [0.11, 0.5, 0.24], [s * 0.05, -0.42, 0])), [s * 0.58, 1.42, 0], [0, 0, s * 0.3]));
  const body = group(ball(coat, [0.66, 0.88, 0.58], [0, 0.92, 0]), ball(C.white, [0.51, 0.74, 0.32], [0, 0.86, 0.33]), head, ...flaps,
    ...[-1, 1].map((s) => ball(C.orange, [0.23, 0.07, 0.31], [s * 0.27, 0.07, 0.28], [0, s * 0.25, 0])));
  return rock(rig({ body, head, eyes: pair, mouth: lips, flaps }), 0.1, 2.6); // it waddles
};
const snigel = (): Rig => {
  const skin = '#d9b98a', head = group(ball(skin, [0.27, 0.3, 0.27], [0, 0, 0]));
  const lips = mouth(-0.06, 0.25, 0.12);
  const pair = [-1, 1].map((s) => {
    head.add(rod(skin, 0.045, 0.55, [s * 0.18, 0.42, 0.03], [0, 0, -s * 0.2]));
    const eye = eyes(0, 0, 0, 0.085)[0]!;
    eye.add(ball(C.white, 0.13, [0, 0, -0.07]));
    return put(eye, [s * 0.24, 0.72, 0.12]);
  });
  head.add(...pair, lips);
  put(head, [0, 0.72, 0.98]);
  const spiral = Array.from({ length: 46 }, (_, i): [number, number, number] => {
    const u = i * 0.33, r = 0.74 * (1 - i / 50);
    return [-0.36 - i * 0.003, 1.0 + sin(u) * r, -0.2 + cos(u) * r];
  });
  const body = group(ball(skin, [0.32, 0.19, 1.15], [0, 0.18, -0.05]), rod(skin, 0.22, 0.8, [0, 0.45, 0.85], [0.35, 0, 0]),
    ball('#c98645', [0.42, 0.82, 0.82], [0, 1.0, -0.2]), tube('#8d5227', spiral, 0.065), head);
  const a = quarterTo(rig({ body, head, eyes: pair, mouth: lips }), 0.95), p = pivot(a, 0);
  return moving(a, (t) => { // slowly forward, stretching, and back
    p.position.x = sin(t * 0.5) * 0.35;
    p.scale.x = 1 + sin(t * 2) * 0.05;
  });
};
/** Turned so that the side shows. */
function quarterTo(a: Rig, turn: number): Rig {
  const inner = group(...a.body.children);
  inner.rotation.y = turn;
  a.body.add(inner);
  return a;
}
const dinosaurie = (): Rig => {
  const coat = '#5fa98a';
  const a = fourLegs({
    color: coat, body: [0.66, 0.66, 0.92], leg: { h: 0.45, r: 0.21, foot: '#4a8a70' }, head: { at: [0, 2.35, 1.12], r: [0.36, 0.33, 0.4] }, neck: 0.24,
    muzzle: { r: [0.26, 0.2, 0.25], at: [0, -0.07, 0.32] }, eye: { x: 0.21, y: 0.1, z: 0.31, r: 0.085 },
  });
  a.headGroup.add(nostrils('#3d7560', 0.09, 0.0, 0.55, 0.03));
  for (let i = 0; i < 7; i++) a.tail.add(ball(coat, 0.36 - i * 0.045, [i * i * 0.012, -0.22 - i * 0.03, -0.05 - i * 0.24]));
  for (const [x, y, z] of [[0.36, 0.45, 0.2], [0.42, 0.35, -0.3], [-0.38, 0.45, -0.1], [-0.36, 0.42, 0.4], [0.05, 0.6, -0.1]]) a.body.add(ball('#478f72', [0.16, 0.12, 0.16], [x!, a.top + y!, z!]));
  return quarterTo(a, 0.5);
};
const alg = (): Rig => {
  const coat = '#6e4a33', horn = '#d3b48a';
  const a = fourLegs({
    color: coat, body: [0.6, 0.62, 0.95], leg: { h: 0.95, r: 0.13, color: '#a99684', foot: C.black }, head: { at: [0, 2.05, 1.05], r: [0.34, 0.38, 0.42] }, neck: 0.3,
    muzzle: { r: [0.29, 0.33, 0.36], at: [0, -0.28, 0.42], color: '#83604a' }, eye: { x: 0.22, y: 0.1, z: 0.33, r: 0.08 },
  });
  a.headGroup.add(nostrils(C.black, 0.13, -0.2, 0.74, 0.045), ball(coat, [0.09, 0.24, 0.09], [0, -0.68, 0.22]));
  ears(a, 0.27, 0.22, -0.02, 1.25, () => ball(coat, [0.09, 0.22, 0.06], [0, 0.17, 0]));
  for (const s of [-1, 1]) {
    a.headGroup.add(rod(horn, 0.06, 0.5, [s * 0.35, 0.45, -0.05], [0, 0, -s * 1.0]), ball(horn, [0.36, 0.2, 0.08], [s * 0.78, 0.66, -0.05], [0, 0, s * 0.35]),
      ...[0, 1, 2, 3].map((i) => rod(horn, 0.05, 0.36, [s * (0.55 + i * 0.17), 0.86 + i * 0.05, -0.05], [0, 0, -s * i * 0.14])));
  }
  a.tail.add(ball(coat, [0.09, 0.2, 0.09], [0, -0.1, 0]));
  return a;
};
const odla = (): Rig => {
  const coat = '#93a24a', dark = '#5f6d2c';
  const a = fourLegs({
    color: coat, body: [0.36, 0.28, 0.72], leg: { h: 0.2, r: 0.09 }, head: { at: [0, 0.62, 0.86], r: [0.31, 0.25, 0.36] },
    muzzle: { r: [0.23, 0.16, 0.24], at: [0, -0.04, 0.28] }, eye: { x: 0.23, y: 0.13, z: 0.2, r: 0.08 },
  });
  a.legs.forEach((leg, i) => {
    const s = i % 2 ? 1 : -1;
    leg.position.x = s * 0.32;
    leg.add(rod(coat, 0.085, 0.4, [s * 0.15, 0, 0], [0, 0, PI / 2]), ...[-1, 0, 1].map((n) => rod(coat, 0.035, 0.22, [s * 0.34 * 0.5, -0.17, 0.1 + abs(n) * -0.02], [PI / 2, 0, n * 0.6])));
  });
  for (const [i, z] of [-0.5, -0.25, 0, 0.25, 0.5].entries()) for (const s of [-1, 1]) a.body.add(ball(dark, [0.07, 0.04, 0.08], [s * 0.15, a.top + 0.245 - abs(i - 2) * 0.025, z]));
  const links = Array.from({ length: 16 }, (_, i) => ball(i % 3 === 2 ? dark : coat, 0.21 - i * 0.011));
  a.tail.add(...links);
  quarterTo(a, 1.05);
  a.body.children[0]!.scale.setScalar(1.45);
  return moving(a, (t) => links.forEach((one, i) => one.position.set(sin(t * 2 - i * 0.35) * i * 0.022, -0.1 - i * 0.008, -i * 0.11)));
};
/** A long body that waves from the head backwards. */
function wave(links: THREE.Object3D[], place: (i: number, t: number) => [number, number, number]): Move {
  return (t) => links.forEach((one, i) => one.position.set(...place(i, t)));
}
const al = (): Rig => {
  const coat = '#4c5668', links = Array.from({ length: 34 }, (_, i) => ball(coat, 0.27 - i * 0.0058));
  const fin = Array.from({ length: 22 }, () => ball('#6b7890', [0.12, 0.14, 0.03]));
  const head = group(ball(coat, [0.36, 0.28, 0.29]), ball('#6b7890', [0.13, 0.17, 0.04], [-0.35, -0.02, 0.27], [0, 0, 0.9]));
  const pair = eyes(0.13, 0.09, 0.22, 0.08), lips = mouth(-0.1, 0.27, 0.1);
  pair.forEach((eye) => eye.position.setX(eye.position.x + 0.08));
  lips.position.x = 0.1;
  head.add(...pair, lips);
  // Seen from the side, a little above the ground, with its head to the right.
  const place = (i: number, t: number): [number, number, number] => [1.35 - i * 0.092, 1.05 + sin(t * 2.2 - i * 0.22) * (0.1 + i * 0.008), 0];
  const swim = wave([head, ...links], (i, t) => place(max(0, i - 1), t));
  return floating(moving(rig({ body: group(...links, ...fin, head), eyes: pair, mouth: lips }), (t, joy) => {
    swim(t, joy);
    fin.forEach((one, i) => { const [x, y] = place(i + 9, t); one.position.set(x, y + 0.27 - i * 0.004, 0); });
  }));
};
const fjaril = (): Rig => {
  const wings = [-1, 1].map((s) => put(group(
    ball(C.orange, [0.68, 0.62, 0.05], [s * 0.68, 0.42, 0], [0, 0, s * 0.5]), ball(C.yellow, [0.4, 0.36, 0.05], [s * 0.72, 0.45, 0.025], [0, 0, s * 0.5]),
    ball(C.orange, [0.48, 0.45, 0.05], [s * 0.5, -0.42, 0], [0, 0, -s * 0.4]), ball(C.blue, [0.22, 0.22, 0.05], [s * 0.55, -0.45, 0.025])), [s * 0.08, 1.45, 0]));
  const pair = eyes(0.12, 2.12, 0.2, 0.07), lips = mouth(1.96, 0.23, 0.09);
  const body = group(rod(C.darkBrown, 0.14, 1.35, [0, 1.35, 0]), ball(C.darkBrown, 0.25, [0, 2.08, 0]), ...wings, lips,
    ...pair, ...[-1, 1].flatMap((s) => [ball(C.white, [0.11, 0.12, 0.05], [s * 0.12, 2.12, 0.18]), tube(C.darkBrown, [[s * 0.08, 2.28, 0], [s * 0.18, 2.52, 0], [s * 0.36, 2.64, 0]], 0.025), ball(C.darkBrown, 0.055, [s * 0.37, 2.65, 0])]));
  return floating(moving(rig({ body, eyes: pair, mouth: lips }), (t, joy) =>
    wings.forEach((wing, i) => (wing.rotation.y = (i ? -1 : 1) * (0.55 + sin(t * (4 + joy)) * 0.5)))));
};
/** Its tongue has a forked end, clear of the smile and hanging down so that it is seen from the front. */
const orm = (): Rig => {
  const coat = '#6fbf55', dark = '#4a9339', red = '#d92b45';
  const links = Array.from({ length: 34 }, (_, i) => ball(i % 6 < 2 ? dark : coat, 0.27 - i * 0.0055));
  const neck = tube(coat, [[0, 0.24, 0.1], [0, 0.6, 0.36], [0, 1.05, 0.34]], 0.24);
  const tongue = put(group(tube(red, [[0, 0, 0], [0, -0.03, 0.2], [0, -0.2, 0.36], [0, -0.38, 0.4]], 0.05),
    ...[-1, 1].map((s) => tube(red, [[0, -0.36, 0.4], [s * 0.07, -0.47, 0.42], [s * 0.17, -0.55, 0.46]], 0.04))), [0, -0.17, 0.42]);
  const pair = eyes(0.25, 0.17, 0.38, 0.11), lips = mouth(-0.13, 0.5, 0.25);
  const head = put(group(ball(coat, [0.5, 0.38, 0.52]), nostrils('#356f28', 0.08, 0.04, 0.51, 0.025), tongue, ...pair, lips), [0, 1.36, 0.46]);
  const body = group(...links, neck, head);
  const a = rig({ body, head, eyes: pair, mouth: lips });
  const slither = wave(links, (i, t) => [sin(i * 0.33 - t * 1.6) * 0.5 * Math.min(1, i / 6) + i * 0.03, 0.25 - i * 0.004, 0.12 - i * 0.075]);
  quarterTo(a, 0.35);
  return moving(a, (t, joy) => {
    slither(t, joy);
    // Out for a good while, in for a moment.
    const out = THREE.MathUtils.smoothstep(sin(t * 1.5), -0.85, -0.55);
    tongue.scale.set(1, max(0.01, out), max(0.01, out));
    tongue.visible = out > 0.05;
    tongue.rotation.x = sin(t * 7) * 0.09 * out;
  });
};

// ---------- food and plants ----------
const ananas = (): Rig => {
  const knobs = Array.from({ length: 70 }, (_, i) => {
    const y = 1 - (2 * (i + 0.5)) / 70, u = i * 2.39996, r = Math.sqrt(1 - y * y);
    return ball(i % 2 ? '#d6912a' : '#c07f22', [0.12, 0.12, 0.07], [cos(u) * r * 0.75, 0.98 + y * 0.96, sin(u) * r * 0.75], [0, PI / 2 - u, 0]);
  });
  const crown = Array.from({ length: 16 }, (_, i) => {
    const u = i * 2.4, lean = 0.75 - i * 0.045;
    const leaf = put(group(ball(i % 2 ? C.green : C.darkGreen, [0.12, 0.45, 0.05], [0, 0.4, 0])), [0, 1.85 + i * 0.012, 0]);
    leaf.rotation.set(lean, u, 0, 'YXZ');
    return leaf;
  });
  return rock(thing(ball('#e3a733', [0.76, 0.98, 0.76], [0, 0.98, 0]), ...knobs, ...crown), 0.12, 1.8);
};
const banan = (): Rig => {
  const parts = Array.from({ length: 40 }, (_, i) => {
    const u = i / 39, turn = PI * (1.1 + u * 0.85);
    return ball(C.yellow, 0.34 * Math.min(1, 0.42 + sin(PI * u) * 1.1), [cos(turn) * 1.25, 1.62 + sin(turn) * 1.25, 0]);
  });
  const end = (u: number, r: number): THREE.Mesh => ball(C.darkBrown, r, [cos(PI * u) * 1.27, 1.62 + sin(PI * u) * 1.27, 0]);
  return rock(thing(...parts, rod(C.yellow, 0.12, 0.45, [1.29, 1.6, 0], [0, 0, 0.1]), end(1.08, 0.12), ball(C.darkBrown, 0.12, [1.27, 1.82, 0])), 0.26, 1.9);
};
const citron = (): Rig => {
  const yellow = '#fbdc3e';
  return roll(thing(ball(yellow, [1.05, 0.8, 0.8], [0, 0.82, 0]), ball(yellow, [0.3, 0.24, 0.24], [1.0, 0.82, 0]), ball(yellow, [0.26, 0.2, 0.2], [-1.0, 0.82, 0]),
    ball(C.darkBrown, 0.08, [-1.24, 0.82, 0]), ball(C.green, [0.36, 0.05, 0.18], [-1.3, 1.08, 0], [0, 0, 0.9])), 0.82, 0.14);
};
const ekollon = (): Rig => rock(thing(lathe('#b9793a', [[0.001, 0], [0.12, 0.1], [0.55, 0.5], [0.7, 1.05], [0.68, 1.5], [0.001, 1.6]]),
  lathe('#75502f', [[0.86, 1.32], [0.84, 1.55], [0.55, 1.95], [0.001, 2.08]]), ...Array.from({ length: 46 }, (_, i) => {
    const u = i * 2.39996, k = Math.sqrt((i + 1) / 47);
    return ball('#8d6540', [0.1, 0.06, 0.1], [cos(u) * k * 0.84, 1.42 + 0.63 * (1 - k * k), sin(u) * k * 0.84]);
  }), tube('#75502f', [[0, 2.03, 0], [0.04, 2.25, 0], [0.16, 2.45, 0]], 0.07)), 0.14, 1.8);
const gurka = (): Rig => {
  const skin = '#3f8f3c';
  const long = group(rod(skin, 0.42, 2.5, [0.1, 0, 0], [0, 0, PI / 2]), ...Array.from({ length: 26 }, (_, i) => ball('#5fae52', 0.045, [-0.85 + (i % 9) * 0.23, cos(i * 1.9) * 0.41, sin(i * 1.9) * 0.41])));
  const slice = (x: number, turn: number): THREE.Group => put(group(drum(skin, 0.43, 0.43, 0.13, [0, 0, 0], [PI / 2, 0, 0]), drum('#d3ecae', 0.37, 0.37, 0.15, [0, 0, 0], [PI / 2, 0, 0]),
    ...Array.from({ length: 7 }, (_, i) => ball('#f3f7d8', [0.035, 0.07, 0.03], [cos(i * 0.9) * 0.2, sin(i * 0.9) * 0.2, 0.075], [0, 0, i * 0.9 - PI / 2]))), [x, 0.45, 0.75], [-0.25, turn, 0]);
  const slices = [slice(-0.55, 0.15), slice(0.45, -0.15)];
  put(long, [0, 0.95, -0.1], [0, 0, 0.18]);
  return moving(thing(long, ...slices), (t) => {
    long.rotation.x = sin(t * 1.2) * 0.8;
    slices.forEach((one, i) => { one.position.x = (i ? 0.5 : -0.5) + sin(t * 1.2) * 0.2; one.rotation.z = -sin(t * 1.2) * 0.45; });
  });
};
const morot = (): Rig => {
  const root = lathe(C.orange, [[0.001, 0], [0.12, 0.08], [0.32, 0.8], [0.5, 1.5], [0.42, 1.78], [0.001, 1.84]]);
  const rings = [[0.45, 0.2], [0.8, 0.32], [1.15, 0.42], [1.5, 0.5]].map(([y, r]) => hoop('#d9742a', r!, 0.018, [0, y!, 0], [PI / 2, 0, 0], PI * 1.1));
  const leaves = [-0.6, -0.3, 0, 0.3, 0.6].map((lean, i) => put(group(rod(C.darkGreen, 0.035, 0.8, [0, 0.38, 0]),
    ...[0.35, 0.55, 0.75].flatMap((y) => [-1, 1].map((s) => ball(C.green, [0.15, 0.07, 0.06], [s * 0.11, y, 0], [0, 0, s * 0.6]))), ball(C.green, [0.09, 0.14, 0.06], [0, 0.88, 0])), [0, 1.78, (i % 2) * 0.1], [0, 0, lean]));
  const a = rock(thing(root, ...rings, ...leaves), 0.12, 2), turn = a.move!;
  return moving(a, (t, joy) => { turn(t, joy); leaves.forEach((leaf, i) => (leaf.rotation.z = (i - 2) * -0.3 + sin(t * 2.4 + i) * 0.09)); });
};
const ost = (): Rig => {
  const outline = new THREE.Shape([new THREE.Vector2(-1.2, 0), new THREE.Vector2(1.2, 0), new THREE.Vector2(1.2, 1.45), new THREE.Vector2(-1.2, 0.35)]);
  const wedge = new THREE.Mesh(new THREE.ExtrudeGeometry(outline, { depth: 0.8, bevelSize: 0.09, bevelThickness: 0.09, bevelSegments: 5 }), mat(C.yellow));
  wedge.position.set(0, 0.1, -0.4);
  wedge.castShadow = wedge.receiveShadow = true;
  const hole = (x: number, y: number, r: number): THREE.Mesh => ball('#d99e25', [r, r, 0.03], [x, y, 0.485]);
  return rock(thing(wedge, hole(-0.55, 0.35, 0.16), hole(0.1, 0.62, 0.22), hole(0.75, 0.4, 0.19), hole(0.85, 1.08, 0.17), hole(0.3, 0.24, 0.1), hole(-0.95, 0.25, 0.08)), 0.09, 2);
};
const ros = (): Rig => {
  const petals = Array.from({ length: 15 }, (_, i) => {
    const u = i * 2.39996, k = Math.sqrt(i / 15);
    const petal = put(group(ball(i % 2 ? C.red : '#cf3f34', [0.3, 0.36, 0.09], [0, 0.24, 0.1 + k * 0.38])), [0, 1.65, 0]);
    petal.rotation.set(0, u, 0, 'YXZ');
    return petal;
  });
  const leaf = (s: number, y: number): THREE.Mesh => ball(C.green, [0.4, 0.06, 0.2], [s * 0.38, y, 0], [0.3, 0, s * 0.5]);
  const top = group(ball(C.red, [0.25, 0.32, 0.25], [0, 1.92, 0]), ball(C.green, [0.3, 0.14, 0.3], [0, 1.6, 0]), ...petals);
  const a = thing(tube(C.darkGreen, [[0, 0, 0], [0.05, 0.8, 0], [0, 1.62, 0]], 0.065), leaf(1, 0.7), leaf(-1, 1.0), top), p = pivot(a, 0);
  return moving(a, (t) => { // it opens and closes
    const open = 0.32 + 0.32 * sin(t * 0.9);
    petals.forEach((petal, i) => (petal.rotation.x = open * (0.3 + i / 15)));
    p.rotation.z = sin(t * 1.3) * 0.07;
  });
};
const vattenmelon = (): Rig => {
  const half = (color: string, r: number, deep: number): THREE.Mesh => {
    const made = new THREE.Mesh(new THREE.CylinderGeometry(r, r, deep, 48, 1, false, -PI / 2, PI), mat(color));
    made.rotation.set(PI / 2, 0, 0);
    made.castShadow = true;
    return made;
  };
  const slab = (color: string, r: number, deep: number): THREE.Group => group(half(color, r, deep), block(color, [r * 2, 0.02, deep], [0, 0, 0], 0.005));
  const seeds = [[-0.7, -0.25], [-0.35, -0.5], [0, -0.28], [0.35, -0.5], [0.7, -0.25], [0, -0.82]].map(([x, y]) => ball(C.black, [0.05, 0.085, 0.03], [x!, y!, 0.27]));
  return rock(thing(put(group(slab('#3b8a3f', 1.4, 0.44), slab('#e8f2c8', 1.28, 0.48), slab('#ea4f55', 1.18, 0.52), ...seeds), [0, 1.42, 0])), 0.24, 1.7);
};
const agg = (): Rig => rock(thing(lathe('#f3dcc0', [[0.001, 0.55], [0.55, 0.72], [0.82, 1.25], [0.68, 1.95], [0.32, 2.35], [0.001, 2.42]]),
  lathe(C.blue, [[0.5, 0], [0.42, 0.1], [0.2, 0.3], [0.3, 0.5], [0.72, 0.72], [0.86, 1.08]])), 0.1, 2.3);

// ---------- things ----------
const bat = (): Rig => {
  const a = things.bat(), p = pivot(a, 0.4), { puffs, puff } = smoke([-0.15, 1.95, 0], 0.16);
  a.body.children[0]!.children[0]!.children[0]!.add(puffs);
  return moving(a, (t) => { puff(t); p.rotation.z = sin(t * 1.4) * 0.09; p.position.y = 0.45 + sin(t * 1.4 + 1) * 0.07; });
};
const hus = (): Rig => {
  const red = '#b8402f', { puffs, puff } = smoke([0.55, 2.75, -0.1], 0.17);
  const gable = new THREE.Shape([new THREE.Vector2(-1.15, 0), new THREE.Vector2(1.15, 0), new THREE.Vector2(0, 0.95)]);
  const top = new THREE.Mesh(new THREE.ExtrudeGeometry(gable, { depth: 1.5, bevelEnabled: false }), mat(red));
  top.position.set(0, 1.45, -0.75);
  top.castShadow = true;
  const window = (x: number): THREE.Group => group(block(C.white, [0.58, 0.58, 0.08], [x, 0.95, 0.77], 0.03), glassBlock([0.42, 0.42, 0.1], [x, 0.95, 0.78]),
    block(C.white, [0.05, 0.44, 0.12], [x, 0.95, 0.78], 0.01), block(C.white, [0.44, 0.05, 0.12], [x, 0.95, 0.78], 0.01));
  const door = put(group(block(C.blue, [0.5, 0.95, 0.08], [0.25, 0.475, 0], 0.03), ball(C.yellow, 0.05, [0.42, 0.45, 0.07])), [-0.25, 0.02, 0.78]);
  const a = thing(block(red, [2.3, 1.46, 1.5], [0, 0.73, 0], 0.03), top, ...[-1, 1].map((s) => block(C.white, [0.12, 1.46, 0.12], [s * 1.12, 0.73, 0.73], 0.02)),
    ...[-1, 1].map((s) => block('#4d4543', [1.65, 0.14, 1.85], [s * 0.62, 1.92, 0], 0.05, [0, 0, -s * 0.69])), block('#8f5a46', [0.34, 0.8, 0.34], [0.55, 2.3, -0.1], 0.04),
    block('#3a2a22', [0.5, 0.95, 0.04], [0, 0.49, 0.755], 0.01), window(-0.72), window(0.72), door, puffs);
  return moving(a, (t) => { puff(t); door.rotation.y = -max(0, sin(t * 0.9)) * 1.3; }); // the door opens and shuts
};
const igloo = (): Rig => {
  const dome = (r: number, deep = 1): THREE.Mesh => {
    const made = new THREE.Mesh(new THREE.SphereGeometry(r, 40, 20, 0, PI * 2, 0, PI / 2), mat('#eef6fb'));
    made.scale.z = deep;
    made.castShadow = made.receiveShadow = true;
    return made;
  };
  const line = '#b5cfde', rows = [0.4, 0.8, 1.18];
  const joints = rows.flatMap((y, row) => {
    const r = Math.sqrt(1.6 ** 2 - y * y);
    return [hoop(line, r, 0.025, [0, y, 0], [PI / 2, 0, 0]), ...Array.from({ length: 9 - row * 2 }, (_, i) => {
      const u = ((i + (row % 2) / 2) / (9 - row * 2)) * PI + 0.15, mid = y - 0.2, q = Math.sqrt(1.6 ** 2 - mid * mid);
      return rod(line, 0.025, 0.38, [cos(u) * q, mid, sin(u) * q], [0, 0, 0]);
    })];
  });
  const arch = (color: string, r: number, deep: number, z: number): THREE.Mesh => { // the upper half of a lying drum
    const made = new THREE.Mesh(new THREE.CylinderGeometry(r, r, deep, 32, 1, false, PI / 2, PI), mat(color));
    put(made, [0, 0, z], [PI / 2, 0, 0]).castShadow = true;
    return made;
  };
  const tunnel = group(arch('#eef6fb', 0.68, 0.9, 1.6), hoop(line, 0.62, 0.07, [0, 0, 2.05], [0, 0, 0], PI), arch('#3d5a70', 0.58, 0.06, 2.04));
  const flakes = Array.from({ length: 9 }, (_, i) => ball('#ffffff', 0.06, [((i * 0.73) % 1) * 3.4 - 1.7, 0, 0.6 + (i % 3) * 0.6]));
  const floor = drum('#f7fbfd', 1.95, 2.05, 0.1, [0, 0.03, 0.4]);
  return moving(thing(dome(1.6), ...joints, tunnel, floor, ...flakes), (t) => flakes.forEach((one, i) => {
    const u = (t * 0.16 + i * 0.37) % 1;
    one.position.y = 2.7 * (1 - u);
    one.scale.setScalar(max(0.001, 0.065 * Math.min(1, sin(PI * u) * 3)));
  }));
};
const julgran = (): Rig => {
  const colors = [C.red, C.yellow, C.blue, C.orange];
  const baubles = Array.from({ length: 15 }, (_, i) => {
    const y = 0.62 + (i / 15) * 1.6, r = 0.98 - (y - 0.5) * 0.46, u = i * 2.39996;
    return ball(colors[i % 4]!, 0.11, [cos(u) * r, y, sin(u) * r]);
  });
  const star = put(group(...[0, 1, 2, 3, 4].map((i) => put(group(drum(C.yellow, 0.01, 0.1, 0.32, [0, 0.16, 0])), [0, 0, 0], [0, 0, (i * PI * 2) / 5])), ball(C.yellow, [0.13, 0.13, 0.08])), [0, 2.78, 0]);
  const a = thing(drum('#7b5137', 0.16, 0.2, 0.5, [0, 0.2, 0]), drum(C.darkGreen, 0.12, 1.12, 1.05, [0, 0.9, 0]), drum('#469a52', 0.08, 0.88, 0.95, [0, 1.52, 0]), drum(C.darkGreen, 0.02, 0.62, 0.9, [0, 2.12, 0]), ...baubles, star);
  const p = pivot(a, 0);
  return moving(a, (t) => { // turns, and the baubles swell one after the other instead of blinking
    p.rotation.y = t * 0.45;
    star.rotation.y = -t * 0.45;
    baubles.forEach((one, i) => one.scale.setScalar(0.11 * (1 + 0.35 * max(0, sin(t * 1.6 + i * 1.7)))));
  });
};
const jacka = (): Rig => {
  const sleeve = (s: number): THREE.Group => put(group(rod(C.red, 0.27, 1.35, [0, -0.5, 0]), drum(C.darkBlue, 0.24, 0.24, 0.16, [0, -1.1, 0])), [s * 0.62, 1.95, 0], [0, 0, s * 0.45]);
  const flaps = [sleeve(-1), sleeve(1)];
  const body = group(block(C.red, [1.4, 1.75, 0.72], [0, 1.25, 0], 0.3), block(C.darkBlue, [1.36, 0.2, 0.74], [0, 0.42, 0], 0.09), hoop(C.red, 0.36, 0.17, [0, 2.15, 0], [PI / 2 - 0.15, 0, 0]),
    drum('#7d2a20', 0.3, 0.3, 0.05, [0, 2.17, 0]), block(C.white, [0.07, 1.6, 0.05], [0, 1.25, 0.36], 0.02), ball(C.yellow, [0.06, 0.09, 0.05], [0, 1.95, 0.4]),
    ...[-1, 1].map((s) => block('#c23f31', [0.42, 0.36, 0.08], [s * 0.38, 0.85, 0.35], 0.04)), ...flaps);
  const a = rig({ body, flaps }), p = pivot(a, 0);
  return moving(a, (t) => { // it waves one sleeve
    p.rotation.z = sin(t * 1.5) * 0.07;
    flaps[1]!.rotation.z = 0.45 + (0.5 + 0.5 * sin(t * 0.9)) * (1.3 + sin(t * 5) * 0.25);
  });
};
const lastbil = (): Rig => {
  const load = [[-1.35, 1.3], [-0.85, 1.35], [-0.35, 1.32], [-1.1, 1.65], [-0.6, 1.68]].map(([x, y]) => ball(C.brown, 0.36, [x!, y!, 0]));
  const a = vehicle([...pairOf(-1.05, 0.38, 0.55), ...pairOf(-0.25, 0.38, 0.55), ...pairOf(1.1, 0.38, 0.55)],
    block(C.darkGrey, [3.1, 0.2, 0.9], [-0.05, 0.55, 0], 0.08), block(C.orange, [0.95, 1.45, 1.2], [1.1, 1.3, 0], 0.22), glassBlock([0.45, 0.5, 1.24], [1.15, 1.6, 0]), glassBlock([0.1, 0.52, 0.95], [1.56, 1.58, 0]),
    block(C.yellow, [2.05, 0.6, 1.2], [-0.62, 0.98, 0], 0.1), ...load, ...lights(1.56, 0.85, 0.42));
  return driving(moving(a, (t) => load.forEach((one, i) => (one.position.y = [1.3, 1.35, 1.32, 1.65, 1.68][i]! + abs(sin(t * 3 + i * 1.3)) * 0.06))));
};
const nyckel = (): Rig => {
  const gold = '#e8b530';
  const a = thing(hoop(gold, 0.45, 0.14, [0, 2.0, 0]), rod(gold, 0.12, 1.65, [0, 0.82, 0]), block(gold, [0.45, 0.17, 0.17], [0.28, 0.2, 0], 0.05), block(gold, [0.34, 0.17, 0.17], [0.24, 0.52, 0], 0.05), hoop(gold, 0.13, 0.06, [0, 1.42, 0], [PI / 2, 0, 0]));
  const p = pivot(a, 0);
  return moving(a, (t) => (p.rotation.y = (THREE.MathUtils.smoothstep(sin(t * 1.2), -0.6, 0.6) - 0.5) * 2.2)); // turns as in a lock
};
const paraply = (): Rig => {
  const colors = [C.red, C.yellow, C.blue, C.green, C.red, C.yellow, C.blue, C.green];
  const top = put(group(...colors.map((color, i) => {
    const material = mat(color).clone();
    material.side = THREE.DoubleSide;
    const part = new THREE.Mesh(new THREE.SphereGeometry(1.35, 8, 16, (i * PI) / 4, PI / 4, 0, PI * 0.42), material);
    part.castShadow = true;
    return part;
  }), rod(C.darkGrey, 0.05, 0.3, [0, 1.42, 0])), [0, 1.1, 0]);
  const a = thing(top, rod(C.darkGrey, 0.05, 2.2, [0, 1.35, 0]), tube(C.brown, [[0, 0.45, 0], [0, 0.18, 0], [0.16, 0.03, 0], [0.34, 0.12, 0], [0.36, 0.3, 0]], 0.08)), p = pivot(a, 0);
  return moving(a, (t) => { // folds a little and opens again, and turns
    const open = 0.55 + 0.45 * THREE.MathUtils.smoothstep(sin(t * 1.1), -0.9, -0.1);
    top.scale.set(open, 1 + (1 - open) * 0.25, open);
    top.rotation.y = t * 0.6;
    p.rotation.z = 0.12 + sin(t * 1.1) * 0.05;
  });
};
const raket = (): Rig => {
  const flame = put(group(ball(C.orange, [0.26, 0.5, 0.26], [0, -0.35, 0]), ball(C.yellow, [0.15, 0.32, 0.27], [0, -0.25, 0])), [0, 0.6, 0]);
  const fin = (turn: number): THREE.Group => put(group(ball(C.red, [0.34, 0.42, 0.07], [0.52, 0.78, 0], [0, 0, -0.5])), [0, 0, 0], [0, turn, 0]);
  const ship = group(lathe(C.white, [[0.3, 0.55], [0.5, 0.9], [0.55, 1.5], [0.42, 2.05], [0.3, 2.3]]), lathe(C.red, [[0.31, 2.28], [0.18, 2.6], [0.001, 2.85]]), drum(C.darkGrey, 0.32, 0.36, 0.14, [0, 0.56, 0]),
    ball(C.glass, [0.23, 0.23, 0.1], [0, 1.62, 0.49]), hoop(C.blue, 0.24, 0.06, [0, 1.62, 0.5]), fin(0), fin(PI), fin(PI / 2), flame);
  return floating(moving(thing(ship), (t, joy) => {
    flame.scale.y = 0.9 + sin(t * 6) * 0.14 + joy * 0.35;
    ship.position.y = 0.25 + (0.5 + 0.5 * sin(t * 0.9)) * 0.5; // up and down
    ship.rotation.z = sin(t * 0.9 + 1) * 0.07;
  }));
};
const snogubbe = (): Rig => {
  const snow = '#fafcfe', head = put(group(ball(snow, 0.44), drum(C.orange, 0.015, 0.09, 0.42, [0, -0.02, 0.6], [PI / 2, 0, 0]), drum(C.black, 0.5, 0.5, 0.06, [0, 0.35, 0]), drum(C.black, 0.32, 0.34, 0.45, [0, 0.58, 0]), drum(C.red, 0.35, 0.35, 0.1, [0, 0.43, 0])), [0, 2.0, 0]);
  const pair = eyes(0.16, 0.12, 0.38, 0.065), lips = mouth(-0.2, 0.38, 0.14);
  head.add(...pair, lips);
  const flaps = [-1, 1].map((s) => put(group(rod(C.darkBrown, 0.045, 0.95, [0, -0.4, 0]), rod(C.darkBrown, 0.03, 0.3, [0.08, -0.72, 0], [0, 0, 0.7])), [s * 0.5, 1.5, 0], [0, 0, s * 1.9]));
  const body = group(ball(snow, [0.85, 0.72, 0.85], [0, 0.65, 0]), ball(snow, 0.6, [0, 1.42, 0]), hoop(C.red, 0.4, 0.1, [0, 1.74, 0], [PI / 2, 0, 0]), rod(C.red, 0.1, 0.55, [0.2, 1.48, 0.55], [-0.15, 0, 0.1]),
    ...[1.55, 1.3].map((y) => ball(C.black, 0.055, [-0.05, y, 0.6])), head, ...flaps);
  const a = rig({ body, eyes: pair, mouth: lips, flaps });
  return moving(a, (t) => { head.rotation.z = sin(t * 1.3) * 0.14; flaps[1]!.rotation.z = 2.1 + sin(t * 3.4) * 0.28; });
};
const ubat = (): Rig => {
  const yellow = '#f5bd2f', screw = put(group(...[0, 1, 2].map((i) => put(group(ball(C.red, [0.05, 0.27, 0.12], [0, 0.25, 0])), [0, 0, 0], [(i * PI * 2) / 3, 0, 0]))), [-1.58, 1.05, 0]);
  const scope = put(group(rod(C.darkGrey, 0.07, 0.75, [0, 0.3, 0]), rod(C.darkGrey, 0.08, 0.35, [0.1, 0.66, 0], [0, 0, PI / 2])), [0.25, 2.0, 0]);
  const bubbles = [0, 1, 2, 3].map(() => ball(C.glass, 0.1));
  const inner = group(ball(yellow, [1.45, 0.68, 0.66], [0, 1.05, 0]), block(yellow, [0.85, 0.65, 0.55], [0.05, 1.8, 0], 0.22), ...[-0.7, 0, 0.7].flatMap((x) => {
    const z = 0.66 * Math.sqrt(1 - (x / 1.45) ** 2 - 0.02);
    return [ball(C.glass, [0.19, 0.19, 0.07], [x, 1.12, z]), hoop(C.red, 0.2, 0.05, [x, 1.12, z + 0.01])];
  }), ball(C.red, [0.22, 0.5, 0.06], [-1.3, 1.05, 0]), screw, scope, ...bubbles);
  inner.rotation.y = -0.35;
  return floating(moving(thing(inner), (t) => {
    screw.rotation.x = t * 3;
    scope.rotation.y = sin(t * 0.9) * 1.2;
    bubbles.forEach((one, i) => { const u = (t * 0.4 + i / 4) % 1; one.position.set(-1.7 - u * 0.35 - (i % 2) * 0.15, 1.0 + u * 1.3, 0); one.scale.setScalar(max(0.001, 0.12 * sin(PI * u))); });
  }));
};
const xylofon = (): Rig => {
  const colors = [C.red, C.orange, C.yellow, C.green, C.blue, C.darkBlue, C.purple, C.pink];
  const bars = colors.map((color, i) => block(color, [0.3, 0.12, 1.9 - i * 0.14], [(i - 3.5) * 0.36, 0.42, 0], 0.05));
  const stick = put(group(rod(C.brown, 0.05, 1.3, [0, 0.35, 0.6], [1.0, 0, 0]), ball(C.red, 0.17)), [0, 0.7, 0]);
  const inner = group(...[-1, 1].map((s) => block(C.brown, [3.0, 0.24, 0.17], [0, 0.22, s * 0.48], 0.07, [0, s * 0.07, 0])), ...bars, stick);
  inner.rotation.x = 0.55; // tipped so that the bars are seen
  inner.position.y = 0.6;
  return moving(thing(inner), (t) => { // the stick goes up and down the bars
    const step = t * 1.8, n = Math.floor(step) % 14, at = n < 8 ? n : 14 - n, u = step % 1;
    const next = (n + 1) % 14, to = next < 8 ? next : 14 - next;
    stick.position.set((at + (to - at) * THREE.MathUtils.smoothstep(u, 0.2, 0.9) - 3.5) * 0.36, 0.64 + sin(PI * u) * 0.5, 0.15);
    bars.forEach((bar, i) => (bar.position.y = 0.42 - (i === at && u < 0.25 ? 0.05 : 0)));
  });
};
const oga = (): Rig => {
  const skin = '#f0bd98';
  const look = group(ball(C.blue, [0.44, 0.44, 0.14], [0, 0, 0.8]), ball(C.black, [0.22, 0.22, 0.1], [0, 0, 0.9]), ball('#ffffff', [0.09, 0.09, 0.05], [0.13, 0.15, 0.97]));
  const lid = (up: boolean): THREE.Mesh => {
    const made = new THREE.Mesh(new THREE.SphereGeometry(1.0, 36, 18, 0, PI * 2, 0, PI / 2), mat(skin));
    if (!up) made.scale.y = -1;
    (made.material = mat(skin).clone()).side = THREE.DoubleSide;
    made.castShadow = true;
    return made;
  };
  const lashes = Array.from({ length: 7 }, (_, i) => {
    const u = PI * (0.2 + i * 0.1);
    return rod(C.darkBrown, 0.035, 0.34, [cos(u) * 1.05, 0.03, sin(u) * 1.1], [PI / 2 - 0.5, 0, -cos(u) * 0.9]);
  });
  const upper = group(lid(true), ...lashes), lower = group(lid(false));
  const eye = put(group(ball('#ffffff', 0.93), look, upper, lower), [0, 1.35, 0]);
  const brow = tube(C.brown, [[-0.8, 2.5, 0.4], [0, 2.72, 0.55], [0.8, 2.5, 0.4]], 0.11);
  return moving(thing(put(eye, [0, 1.25, 0], [0, 0, 0], 1), brow), (t) => { // looks about, and blinks
    look.rotation.set(sin(t * 0.7) * 0.12, sin(t * 0.9) * 0.45, 0);
    const shut = max(0, 1 - abs(((t * 0.3) % 1) - 0.5) * 14);
    upper.rotation.x = -0.75 + shut * 0.8;
    lower.rotation.x = 0.6 - shut * 0.45;
    brow.position.y = -shut * 0.08;
  });
};

export const MODELS: Record<string, () => Rig> = {
  ballong: things.ballong, // not a word: it is one of the surprises
  'ord-apa': animals.apa, 'ord-anka': animals.anka, 'ord-ananas': ananas,
  'ord-boll': boll, 'ord-bil': () => driving(things.bil()), 'ord-banan': banan, 'ord-bat': bat,
  'ord-cykel': () => driving(things.cykel()), 'ord-citron': citron,
  'ord-docka': docka, 'ord-delfin': () => floating(animals.delfin()), 'ord-dinosaurie': dinosaurie,
  'ord-elefant': animals.elefant, 'ord-ekorre': ekorre, 'ord-ekollon': ekollon,
  'ord-fisk': () => floating(animals.fisk()), 'ord-far': animals.far, 'ord-fjaril': fjaril, 'ord-flygplan': () => floating(things.flygplan()),
  'ord-gris': animals.gris, 'ord-groda': groda, 'ord-gurka': gurka,
  'ord-hund': animals.hund, 'ord-hast': () => animals.hast(), 'ord-hus': hus,
  'ord-igelkott': animals.igelkott, 'ord-isbjorn': isbjorn, 'ord-igloo': igloo,
  'ord-jordgubbe': jordgubbe, 'ord-jacka': jacka, 'ord-julgran': julgran,
  'ord-katt': animals.katt, 'ord-ko': ko, 'ord-kanin': kanin, 'ord-krabba': animals.krabba,
  'ord-lampa': things.lampa, 'ord-lejon': lejon, 'ord-lastbil': lastbil,
  'ord-mane': things.mane, 'ord-mus': mus, 'ord-morot': morot,
  'ord-nalle': animals.nalle, 'ord-nyckel': nyckel, 'ord-noshorning': noshorning,
  'ord-orm': orm, 'ord-ost': ost,
  'ord-paron': paron, 'ord-pingvin': pingvin, 'ord-paraply': paraply,
  'ord-rav': animals.rav, 'ord-raket': raket, 'ord-ros': ros,
  'ord-sol': things.sol, 'ord-snigel': snigel, 'ord-snogubbe': snogubbe,
  'ord-tag': tag, 'ord-tupp': animals.tupp, 'ord-traktor': () => driving(things.traktor()),
  'ord-uggla': animals.uggla, 'ord-ubat': ubat,
  'ord-vante': vante, 'ord-val': () => floating(animals.val()), 'ord-vattenmelon': vattenmelon,
  'ord-xylofon': xylofon, 'ord-yoghurt': things.yoghurt, 'ord-zebra': animals.zebra,
  'ord-asna': animals.asna, 'ord-al': al,
  'ord-apple': apple, 'ord-agg': agg, 'ord-alg': alg,
  'ord-ora': ora, 'ord-oga': oga, 'ord-odla': odla,
};
