import * as THREE from 'three';
import { ball, C, drum, group, hoop, put, rod, tube } from './kit';
import { eyes, mouth, rig, type Rig } from './rig';

// Rounder and bigger-headed than life, but with each species' own colours, markings and body
// (rules V3 to V5). No clothes, no props.

interface Shape {
  color: string;
  /** Radii of the body: width, height, length. */
  body: [number, number, number];
  leg: { h: number; r: number; color?: string; foot?: string };
  /** Where the head sits and how big it is. */
  head: { at: [number, number, number]; r: [number, number, number]; color?: string };
  muzzle?: { r: [number, number, number]; at: [number, number, number]; color?: string };
  eye?: { x: number; y: number; z: number; r: number };
  neck?: number;
}

function fourLegs(s: Shape): Rig & { headGroup: THREE.Group; top: number } {
  const [w, h, l] = s.body;
  const y = s.leg.h + h * 0.72;
  const body = group(ball(s.color, s.body, [0, y, 0]));
  const legs = [[-1, 1], [1, 1], [-1, -1], [1, -1]].map(([x, z]) => {
    const leg = group(rod(s.leg.color ?? s.color, s.leg.r, s.leg.h + 0.25, [0, -s.leg.h / 2 + 0.1, 0]));
    if (s.leg.foot) leg.add(drum(s.leg.foot, s.leg.r * 1.05, s.leg.r * 1.15, 0.13, [0, -s.leg.h + 0.05, 0]));
    leg.position.set(x! * w * 0.55, s.leg.h, z! * l * 0.55);
    body.add(leg);
    return leg;
  });
  const [hx, hy, hz] = s.head.r;
  const headColor = s.head.color ?? s.color;
  const headGroup = put(group(ball(headColor, s.head.r)), s.head.at);
  if (s.neck) {
    const from = new THREE.Vector3(0, y + h * 0.3, l * 0.55);
    const to = new THREE.Vector3(...s.head.at);
    const neck = rod(s.color, s.neck, from.distanceTo(to) + s.neck, [0, 0, 0]);
    neck.position.copy(from).lerp(to, 0.5);
    neck.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), to.sub(from).normalize());
    body.add(neck);
  }
  const m = s.muzzle ?? { r: [hx * 0.5, hy * 0.4, hz * 0.4], at: [0, -hy * 0.3, hz * 0.8] };
  headGroup.add(ball(m.color ?? headColor, m.r, m.at));
  const e = s.eye ?? { x: hx * 0.45, y: hy * 0.22, z: hz * 0.84, r: hx * 0.17 };
  const pair = eyes(e.x, e.y, e.z, e.r);
  const lips = mouth(m.at[1] - m.r[1] * 0.45, m.at[2] + m.r[2] * 0.78, m.r[0] * 0.5);
  headGroup.add(...pair, lips);
  body.add(headGroup);
  const tail = new THREE.Group();
  tail.position.set(0, y + h * 0.35, -l * 0.9);
  body.add(tail);
  return { ...rig({ body, head: headGroup, legs, eyes: pair, mouth: lips, tail }), headGroup, top: y };
}

/** A pair of ears hung at their base, so they can flick. */
function ears(on: { headGroup: THREE.Group; flaps: THREE.Object3D[] }, x: number, y: number, z: number, tilt: number,
  make: () => THREE.Object3D): void {
  for (const side of [-1, 1]) {
    const ear = group(make());
    ear.position.set(side * x, y, z);
    const holder = group(ear);
    ear.rotation.z = -side * tilt;
    ear.scale.x = side;
    on.headGroup.add(holder);
    on.flaps.push(ear);
  }
}
const nostrils = (color: string, x: number, y: number, z: number, r: number): THREE.Object3D =>
  group(...[-1, 1].map((side) => ball(color, [r, r * 1.3, r * 0.5], [side * x, y, z])));

export function ko(): Rig {
  const a = fourLegs({
    color: C.white, body: [0.78, 0.74, 1.1], leg: { h: 0.62, r: 0.2, foot: C.darkBrown },
    head: { at: [0, 1.75, 1.15], r: [0.52, 0.55, 0.5] },
    muzzle: { r: [0.42, 0.29, 0.28], at: [0, -0.26, 0.36], color: C.pink },
    eye: { x: 0.24, y: 0.13, z: 0.43, r: 0.095 },
  });
  const patch = (r: [number, number, number], at: [number, number, number]) => a.body.add(ball(C.brown, r, at));
  patch([0.45, 0.4, 0.45], [-0.42, a.top + 0.32, 0.25]);
  patch([0.42, 0.38, 0.5], [0.45, a.top + 0.25, -0.35]);
  patch([0.3, 0.3, 0.3], [0.52, a.top + 0.05, 0.5]);
  a.headGroup.add(ball(C.brown, [0.27, 0.3, 0.34], [-0.25, 0.17, 0.16]), nostrils(C.darkPink, 0.16, -0.18, 0.62, 0.05));
  a.eyes[0]!.position.z += 0.06;
  ears(a, 0.45, 0.22, 0, 1.3, () => ball(C.brown, [0.14, 0.27, 0.08], [0, 0.2, 0]));
  for (const side of [-1, 1]) a.headGroup.add(rod(C.cream, 0.075, 0.34, [side * 0.27, 0.58, 0], [0, 0, -side * 0.35]));
  a.body.add(ball(C.pink, [0.3, 0.2, 0.3], [0, 0.72, -0.45]));
  a.tail.add(tube(C.white, [[0, 0, 0], [0.05, -0.2, -0.16], [0, -0.75, -0.15]], 0.05), ball(C.brown, [0.11, 0.17, 0.11], [0, -0.85, -0.15]));
  return a;
}

export function hast(coat: string = C.brown, stripes = false, mane: string = C.darkBrown): Rig {
  const a = fourLegs({
    color: coat, body: [0.62, 0.64, 1.02], leg: { h: 0.95, r: 0.16, foot: C.black },
    head: { at: [0, 2.35, 1.12], r: [0.36, 0.42, 0.42] }, neck: 0.3,
    muzzle: { r: [0.27, 0.27, 0.36], at: [0, -0.26, 0.38], color: stripes ? C.darkGrey : C.cream },
    eye: { x: 0.21, y: 0.09, z: 0.33, r: 0.088 },
  });
  a.headGroup.add(nostrils(C.black, 0.1, -0.2, 0.71, 0.035));
  ears(a, 0.2, 0.34, 0, 0.25, () => ball(coat, [0.09, 0.2, 0.07], [0, 0.13, 0]));
  for (let i = 0; i < 6; i++) {
    const t = i / 5;
    a.body.add(ball(mane, [0.12, 0.2, 0.18], [0, 2.72 - t * 1.0, 0.86 - t * 0.42]));
  }
  a.headGroup.add(ball(mane, [0.14, 0.2, 0.14], [0, 0.36, 0.2]));
  a.tail.add(ball(mane, [0.15, 0.5, 0.16], [0, -0.42, -0.12], [0.25, 0, 0]));
  if (stripes) {
    for (let i = 0; i < 6; i++) {
      const z = -0.72 + i * 0.29;
      const r = Math.sqrt(1 - (z / 1.02) ** 2);
      a.body.add(put(hoop(C.black, 1, 0.075, [0, 0, 0]), [0, a.top, z], [0, 0, 0]));
      a.body.children.at(-1)!.scale.set(0.62 * r, 0.64 * r, 0.8);
    }
    for (const leg of a.legs) leg.add(hoop(C.black, 0.15, 0.04, [0, -0.35, 0], [Math.PI / 2, 0, 0]), hoop(C.black, 0.15, 0.04, [0, -0.6, 0], [Math.PI / 2, 0, 0]));
    a.headGroup.add(hoop(C.black, 0.36, 0.035, [0, 0.02, 0.02], [0, Math.PI / 2, 0], Math.PI));
  }
  return a;
}
export const zebra = (): Rig => hast(C.white, true, C.black);

export function asna(): Rig {
  const a = fourLegs({
    color: C.grey, body: [0.6, 0.62, 0.92], leg: { h: 0.75, r: 0.15, foot: C.black },
    head: { at: [0, 1.95, 0.98], r: [0.38, 0.42, 0.42] }, neck: 0.27,
    muzzle: { r: [0.29, 0.26, 0.32], at: [0, -0.24, 0.36], color: C.white },
    eye: { x: 0.22, y: 0.1, z: 0.34, r: 0.09 },
  });
  a.headGroup.add(nostrils(C.darkGrey, 0.11, -0.18, 0.65, 0.035));
  ears(a, 0.19, 0.32, 0, 0.22, () => group(ball(C.grey, [0.12, 0.42, 0.08], [0, 0.36, 0]), ball(C.pink, [0.07, 0.3, 0.05], [0, 0.36, 0.05])));
  for (let i = 0; i < 4; i++) a.body.add(ball(C.darkGrey, [0.09, 0.15, 0.14], [0, 2.18 - i * 0.2, 0.66 - i * 0.1]));
  a.tail.add(rod(C.grey, 0.05, 0.6, [0, -0.3, -0.08], [0.2, 0, 0]), ball(C.darkGrey, [0.1, 0.18, 0.1], [0, -0.62, -0.14]));
  return a;
}

export function gris(): Rig {
  const a = fourLegs({
    color: C.pink, body: [0.74, 0.68, 0.9], leg: { h: 0.38, r: 0.19, foot: C.darkPink },
    head: { at: [0, 1.25, 0.88], r: [0.56, 0.53, 0.48] },
    muzzle: { r: [0.27, 0.21, 0.18], at: [0, -0.08, 0.48], color: C.darkPink },
    eye: { x: 0.28, y: 0.17, z: 0.41, r: 0.088 },
  });
  a.mouth.position.set(0, -0.32, 0.4);
  a.headGroup.add(nostrils('#a84c5c', 0.09, -0.06, 0.65, 0.045));
  ears(a, 0.34, 0.36, 0.08, 0.45, () => ball(C.darkPink, [0.17, 0.22, 0.07], [0, 0.12, 0.05], [0.5, 0, 0]));
  a.tail.add(tube(C.darkPink, [[0, 0, 0], [0.12, 0.08, -0.08], [0.02, 0.2, -0.12], [-0.1, 0.1, -0.16], [0.02, 0.02, -0.24]], 0.045));
  return a;
}

export function far(): Rig {
  const a = fourLegs({
    color: C.white, body: [0.72, 0.68, 0.86], leg: { h: 0.48, r: 0.13, color: '#4a4246' },
    head: { at: [0, 1.52, 0.92], r: [0.38, 0.45, 0.4], color: '#4a4246' },
    muzzle: { r: [0.24, 0.2, 0.2], at: [0, -0.2, 0.3], color: '#5b5257' },
    eye: { x: 0.19, y: 0.08, z: 0.34, r: 0.09 },
  });
  // White rims, or dark eyes are lost on a dark face.
  for (const eye of a.eyes) eye.add(ball(C.white, [0.125, 0.13, 0.06], [0, 0, -0.035]));
  const roll = dicePuffs(26);
  for (const [x, y, z] of roll) a.body.add(ball(C.white, 0.29, [x * 0.62, a.top + y * 0.56, z * 0.76]));
  for (const [x, y] of [[-0.18, 0.4], [0.18, 0.4], [0, 0.5]]) a.headGroup.add(ball(C.white, 0.2, [x!, y!, 0.02]));
  ears(a, 0.34, 0.14, 0, 1.45, () => ball('#4a4246', [0.1, 0.22, 0.06], [0, 0.16, 0]));
  a.tail.add(ball(C.white, 0.2, [0, -0.05, 0.02]));
  return a;
}
/** Points spread evenly over a ball. */
function dicePuffs(count: number): [number, number, number][] {
  return Array.from({ length: count }, (_, i) => {
    const y = 1 - (2 * (i + 0.5)) / count;
    const a = i * 2.39996;
    const r = Math.sqrt(1 - y * y);
    return [Math.cos(a) * r, y, Math.sin(a) * r] as [number, number, number];
  });
}

export function hund(): Rig {
  const a = fourLegs({
    color: '#d99a55', body: [0.5, 0.52, 0.74], leg: { h: 0.5, r: 0.155, foot: C.white },
    head: { at: [0, 1.52, 0.72], r: [0.52, 0.49, 0.45] },
    muzzle: { r: [0.27, 0.21, 0.24], at: [0, -0.15, 0.41], color: C.white },
    eye: { x: 0.23, y: 0.12, z: 0.39, r: 0.092 },
  });
  a.headGroup.add(ball(C.black, [0.105, 0.08, 0.07], [0, -0.03, 0.65]));
  ears(a, 0.43, 0.3, 0.02, 2.75, () => ball(C.darkBrown, [0.17, 0.33, 0.1], [0, 0.26, 0]));
  a.body.add(ball(C.white, [0.33, 0.36, 0.26], [0, a.top - 0.02, 0.54]));
  a.tail.add(rod('#d99a55', 0.09, 0.62, [0, 0.22, -0.12], [-0.55, 0, 0]));
  return a;
}
export function rav(): Rig {
  const coat = '#e8752e';
  const a = fourLegs({
    color: coat, body: [0.44, 0.46, 0.72], leg: { h: 0.48, r: 0.13, color: C.darkBrown },
    head: { at: [0, 1.4, 0.7], r: [0.48, 0.42, 0.42] },
    muzzle: { r: [0.19, 0.15, 0.3], at: [0, -0.13, 0.42], color: C.white },
    eye: { x: 0.22, y: 0.1, z: 0.37, r: 0.085 },
  });
  for (const side of [-1, 1]) a.headGroup.add(ball(C.white, [0.2, 0.17, 0.15], [side * 0.24, -0.16, 0.26]));
  a.headGroup.add(ball(C.black, 0.075, [0, -0.08, 0.71]));
  ears(a, 0.3, 0.3, 0, 0.3, () => group(ball(coat, [0.16, 0.3, 0.08], [0, 0.15, 0]), ball(C.black, [0.08, 0.12, 0.07], [0, 0.35, 0])));
  a.body.add(ball(C.white, [0.28, 0.3, 0.22], [0, a.top - 0.05, 0.55]));
  a.tail.add(ball(coat, [0.23, 0.24, 0.55], [0.1, 0.1, -0.42], [0.5, -0.2, 0]), ball(C.white, [0.16, 0.17, 0.22], [0.2, 0.36, -0.88], [0.5, -0.2, 0]));
  return a;
}
export function katt(): Rig {
  const coat = '#f0a04b', dark = '#cf7528';
  const a = fourLegs({
    color: coat, body: [0.44, 0.46, 0.66], leg: { h: 0.42, r: 0.135, foot: C.white },
    head: { at: [0, 1.36, 0.6], r: [0.54, 0.47, 0.44] },
    muzzle: { r: [0.23, 0.15, 0.14], at: [0, -0.16, 0.38], color: C.white },
    eye: { x: 0.24, y: 0.06, z: 0.38, r: 0.105 },
  });
  a.headGroup.add(ball(C.darkPink, [0.065, 0.045, 0.04], [0, -0.09, 0.51]));
  ears(a, 0.33, 0.3, 0, 0.32, () => {
    const outer = drum(coat, 0.015, 0.2, 0.36, [0, 0.16, 0]);
    outer.scale.z = 0.5;
    const inner = drum(C.pink, 0.01, 0.12, 0.24, [0, 0.13, 0.07]);
    inner.scale.z = 0.4;
    return group(outer, inner);
  });
  for (const x of [-0.13, 0, 0.13]) a.headGroup.add(ball(dark, [0.04, 0.13, 0.05], [x, 0.4, 0.22], [-0.9, 0, 0]));
  for (const side of [-1, 1]) for (const y of [-0.03, 0.05]) {
    a.headGroup.add(rod(C.white, 0.012, 0.42, [side * 0.42, -0.16 + y, 0.4], [0, 0, Math.PI / 2 + side * y * 4]));
  }
  for (const z of [-0.35, -0.05, 0.25]) a.body.add(ball(dark, [0.36, 0.16, 0.07], [0, a.top + 0.34, z]));
  a.tail.add(tube(coat, [[0, 0, 0], [0, 0.1, -0.3], [0.08, 0.5, -0.42], [0.2, 0.85, -0.3]], 0.085), ball(dark, 0.11, [0.2, 0.87, -0.3]));
  return a;
}
export function elefant(): Rig {
  const coat = '#9aa7b8';
  const a = fourLegs({
    color: coat, body: [0.86, 0.8, 0.98], leg: { h: 0.55, r: 0.28, foot: '#8593a5' },
    head: { at: [0, 1.75, 0.95], r: [0.62, 0.6, 0.5] },
    muzzle: { r: [0.2, 0.2, 0.2], at: [0, -0.1, 0.45] },
    eye: { x: 0.33, y: 0.1, z: 0.42, r: 0.085 },
  });
  a.mouth.position.set(0, -0.42, 0.36);
  a.headGroup.add(tube(coat, [[0, -0.05, 0.45], [0, -0.35, 0.72], [0, -0.85, 0.75], [0.05, -1.1, 0.95], [0.08, -0.98, 1.12]], 0.14));
  ears(a, 0.52, 0.1, -0.08, 1.4, () => group(ball(coat, [0.5, 0.48, 0.08], [0, 0.38, 0]), ball(C.pink, [0.36, 0.34, 0.05], [0, 0.38, 0.06])));
  for (const side of [-1, 1]) a.headGroup.add(rod(C.white, 0.06, 0.36, [side * 0.24, -0.38, 0.5], [-0.8, 0, 0]));
  a.tail.add(rod(coat, 0.05, 0.6, [0, -0.3, -0.05]), ball(C.darkGrey, 0.09, [0, -0.6, -0.05]));
  return a;
}
export function igelkott(): Rig {
  const a = fourLegs({
    color: '#d9b48a', body: [0.6, 0.54, 0.7], leg: { h: 0.2, r: 0.12 },
    head: { at: [0, 0.66, 0.66], r: [0.42, 0.37, 0.36] },
    muzzle: { r: [0.17, 0.14, 0.26], at: [0, -0.06, 0.34] },
    eye: { x: 0.2, y: 0.09, z: 0.31, r: 0.08 },
  });
  a.headGroup.add(ball(C.black, 0.08, [0, -0.02, 0.6]));
  ears(a, 0.28, 0.24, 0, 0.6, () => ball('#c69a6b', [0.11, 0.12, 0.05], [0, 0.06, 0]));
  for (const [x, y, z] of dicePuffs(170)) {
    if (y < -0.12 || z > 0.55) continue;
    const spine = drum(y * 7 % 1 > 0.5 ? C.brown : C.darkBrown, 0.012, 0.07, 0.4, [x * 0.6, 0.6 + y * 0.58, z * 0.7 - 0.06]);
    spine.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), new THREE.Vector3(x, y + 0.35, z - 0.35).normalize());
    a.body.add(spine);
  }
  return a;
}

/** Sits up: the monkey and the teddy bear. */
function sitting(coat: string, light: string, ear: () => THREE.Object3D, earAt: [number, number]): Rig & { headGroup: THREE.Group } {
  const headGroup = put(group(ball(coat, [0.62, 0.56, 0.52])), [0, 1.72, 0]);
  const pair = eyes(0.23, 0.1, 0.46, 0.095), lips = mouth(-0.25, 0.58, 0.14);
  headGroup.add(...pair, lips);
  const body = group(ball(coat, [0.58, 0.66, 0.5], [0, 0.72, 0]), ball(light, [0.38, 0.44, 0.2], [0, 0.7, 0.36]), headGroup);
  const a = { ...rig({ body, head: headGroup, eyes: pair, mouth: lips }), headGroup };
  ears(a, ...earAt, 0, 0.7, ear);
  const arms = [-1, 1].map((side) => {
    const arm = put(group(rod(coat, 0.16, 0.8, [0, -0.3, 0]), ball(light, 0.17, [0, -0.62, 0.04])), [side * 0.48, 1.12, 0.1], [-0.3, 0, side * 0.7]);
    body.add(arm);
    return arm;
  });
  a.flaps.push(...arms);
  for (const side of [-1, 1]) {
    body.add(rod(coat, 0.2, 0.75, [side * 0.38, 0.22, 0.42], [Math.PI / 2 - 0.1, 0, -side * 0.35]), ball(light, [0.19, 0.21, 0.1], [side * 0.5, 0.26, 0.8]));
  }
  return a;
}
export function apa(): Rig {
  const a = sitting('#8a5a3c', '#e9bd92', () => group(ball('#8a5a3c', [0.2, 0.22, 0.08], [0, 0.1, 0]), ball('#e9bd92', [0.12, 0.14, 0.05], [0, 0.1, 0.05])), [0.56, 0.08]);
  a.headGroup.add(ball('#e9bd92', [0.27, 0.27, 0.16], [-0.2, 0.08, 0.36]), ball('#e9bd92', [0.27, 0.27, 0.16], [0.2, 0.08, 0.36]),
    ball('#e9bd92', [0.4, 0.26, 0.24], [0, -0.2, 0.36]), nostrils('#8a5a3c', 0.05, -0.08, 0.59, 0.028));
  for (const eye of a.eyes) eye.position.z += 0.05;
  a.mouth.position.set(0, -0.28, 0.58);
  a.body.add(tube('#8a5a3c', [[0, 0.3, -0.4], [0.5, 0.25, -0.6], [0.95, 0.6, -0.5], [0.9, 1.05, -0.4], [0.68, 0.95, -0.4]], 0.075));
  return a;
}
export function nalle(): Rig {
  const a = sitting('#b67b47', '#edcfa0', () => group(ball('#b67b47', [0.22, 0.22, 0.12], [0, 0.08, 0]), ball('#edcfa0', [0.13, 0.13, 0.07], [0, 0.08, 0.08])), [0.4, 0.42]);
  a.headGroup.add(ball('#edcfa0', [0.27, 0.22, 0.2], [0, -0.16, 0.42]), ball(C.black, [0.09, 0.07, 0.06], [0, -0.06, 0.61]));
  a.mouth.position.set(0, -0.24, 0.6);
  return a;
}

function bird(coat: string, belly: string, beak: THREE.Object3D, legColor: string): Rig & { headGroup: THREE.Group } {
  const headGroup = put(group(ball(coat, [0.4, 0.4, 0.38])), [0, 1.42, 0.3]);
  const pair = eyes(0.22, 0.08, 0.29, 0.082), lips = mouth(-0.09, 0.4, 0.09);
  headGroup.add(...pair, lips, beak);
  const body = group(ball(coat, [0.52, 0.52, 0.66], [0, 0.78, 0]), ball(belly, [0.4, 0.42, 0.4], [0, 0.72, 0.27]),
    rod(coat, 0.27, 0.9, [0, 1.12, 0.22], [0.15, 0, 0]), headGroup);
  const flaps = [-1, 1].map((side) => {
    const wing = put(group(ball(coat, [0.1, 0.3, 0.45], [side * 0.03, -0.2, -0.05])), [side * 0.48, 0.98, 0]);
    body.add(wing);
    return wing;
  });
  const legs = [-1, 1].map((side) => {
    const leg = put(group(rod(legColor, 0.05, 0.42, [0, -0.16, 0]), ball(legColor, [0.16, 0.045, 0.2], [0, -0.33, 0.08])), [side * 0.2, 0.36, 0.05]);
    body.add(leg);
    return leg;
  });
  const tail = put(new THREE.Group(), [0, 0.95, -0.55]);
  body.add(tail);
  return { ...rig({ body, head: headGroup, eyes: pair, mouth: lips, flaps, legs, tail }), headGroup };
}
export function tupp(): Rig {
  const beak = drum(C.yellow, 0.01, 0.12, 0.3, [0, -0.04, 0.48], [Math.PI / 2, 0, 0]);
  const a = bird('#c8562c', '#e58a3c', beak, C.yellow);
  for (const [y, z, r] of [[0.42, 0.18, 0.13], [0.5, 0.02, 0.16], [0.42, -0.15, 0.13]]) a.headGroup.add(ball(C.red, [0.07, r!, r!], [0, y!, z!]));
  a.headGroup.add(ball(C.red, [0.08, 0.15, 0.07], [0, -0.28, 0.38]));
  a.body.add(ball('#f0b048', [0.42, 0.2, 0.4], [0, 1.12, 0.2]));
  for (const [i, color] of ['#1f6b55', '#2a8a6c', '#1f4f6b', '#2a8a6c', '#1f6b55'].entries()) {
    const side = (i - 2) * 0.12;
    a.tail.add(tube(color, [[side * 0.4, 0, 0], [side, 0.42, -0.25], [side * 1.6, 0.55, -0.6], [side * 2, 0.25, -0.86]], 0.085));
  }
  return a;
}
export function anka(): Rig {
  const beak = group(ball(C.orange, [0.2, 0.06, 0.24], [0, -0.04, 0.45]), ball('#d9742a', [0.16, 0.045, 0.19], [0, -0.13, 0.4]));
  const a = bird('#ffd95e', '#ffe58e', beak, C.orange);
  a.tail.add(ball('#ffd95e', [0.2, 0.12, 0.26], [0, 0.05, -0.12], [0.6, 0, 0]));
  a.headGroup.add(ball('#ffd95e', [0.05, 0.14, 0.06], [0, 0.42, -0.02], [-0.4, 0, 0]));
  return a;
}
export function uggla(): Rig {
  const coat = '#9a6b45', light = '#e6c79c';
  const headGroup = put(group(ball(coat, [0.66, 0.54, 0.5])), [0, 1.62, 0]);
  const pair = eyes(0.25, 0.04, 0.55, 0.15), lips = mouth(-0.2, 0.5, 0.07);
  for (const side of [-1, 1]) {
    headGroup.add(ball(light, [0.31, 0.31, 0.14], [side * 0.25, 0.04, 0.42]));
    const tuft = drum(coat, 0.01, 0.16, 0.42, [side * 0.42, 0.5, 0.05], [0, 0, -side * 0.45]);
    headGroup.add(tuft);
  }
  headGroup.add(...pair, lips, drum(C.yellow, 0.09, 0.01, 0.22, [0, -0.13, 0.57], [0.35, 0, 0]));
  const body = group(ball(coat, [0.62, 0.78, 0.52], [0, 0.82, 0]), ball(light, [0.45, 0.58, 0.28], [0, 0.76, 0.3]), headGroup);
  for (const [x, y] of [[-0.18, 0.95], [0.18, 0.95], [0, 0.75], [-0.2, 0.55], [0.2, 0.55]]) body.add(ball(coat, [0.07, 0.05, 0.04], [x!, y!, 0.57]));
  const flaps = [-1, 1].map((side) => {
    const wing = put(group(ball('#7d5535', [0.13, 0.55, 0.36], [0, -0.4, 0])), [side * 0.6, 1.2, 0]);
    body.add(wing);
    return wing;
  });
  for (const side of [-1, 1]) body.add(ball(C.yellow, [0.15, 0.07, 0.18], [side * 0.22, 0.06, 0.32]));
  return rig({ body, head: headGroup, eyes: pair, mouth: lips, flaps });
}

// ---------- under the sea: these float, and their middle is about 0.9 up ----------
function swimmer(body: THREE.Group, x: number, y: number, z: number, r: number, lip: [number, number, number], rest: Partial<Rig> = {}): Rig {
  const pair = eyes(x, y, z, r), lips = mouth(lip[0], lip[1], lip[2]);
  body.add(...pair, lips);
  return rig({ body, eyes: pair, mouth: lips, head: body, ...rest });
}
/** Turned a little, so both the face and the side show. */
const TURN = 0.75;
const quarter = (a: Rig): Rig => {
  const inner = group(...a.body.children);
  inner.rotation.y = TURN;
  a.body.add(inner);
  return a;
};
export function fisk(): Rig {
  const body = group(ball(C.orange, [0.42, 0.52, 0.72], [0, 0.9, 0]));
  for (const z of [0.22, -0.24]) {
    const band = ball(C.white, [0.425, 0.525, 0.09], [0, 0.9, z]);
    body.add(band);
  }
  const tail = put(group(ball(C.orange, [0.09, 0.42, 0.26], [0, 0.18, -0.25], [0.7, 0, 0]), ball(C.orange, [0.09, 0.42, 0.26], [0, -0.18, -0.25], [-0.7, 0, 0])), [0, 0.9, -0.66]);
  const flaps = [-1, 1].map((side) => put(group(ball('#d9742a', [0.05, 0.2, 0.26], [side * 0.1, -0.1, -0.08])), [side * 0.36, 0.82, 0.12]));
  body.add(tail, ...flaps, ball('#d9742a', [0.07, 0.28, 0.36], [0, 1.4, -0.05]));
  return quarter(swimmer(body, 0.26, 1.02, 0.5, 0.11, [0.8, 0.68, 0.11], { tail, flaps }));
}
export function val(): Rig {
  const coat = '#4d86bd';
  const body = group(ball(coat, [0.95, 0.82, 1.35], [0, 1, 0]), ball(C.white, [0.84, 0.6, 1.2], [0, 0.74, 0.1]));
  const tail = put(group(rod(coat, 0.3, 1.1, [0, 0.12, -0.35], [Math.PI / 2 - 0.35, 0, 0]),
    ball(coat, [0.55, 0.1, 0.3], [-0.42, 0.35, -0.85], [0, -0.5, 0.15]), ball(coat, [0.55, 0.1, 0.3], [0.42, 0.35, -0.85], [0, 0.5, -0.15])), [0, 1.1, -1.1]);
  const flaps = [-1, 1].map((side) => put(group(ball(coat, [0.45, 0.1, 0.25], [side * 0.35, -0.1, 0])), [side * 0.8, 0.65, 0.35]));
  body.add(tail, ...flaps);
  return quarter(swimmer(body, 0.62, 1.05, 1.0, 0.1, [0.72, 1.24, 0.22], { tail, flaps }));
}
export function delfin(): Rig {
  const coat = '#7ea6c4';
  const body = group(ball(coat, [0.44, 0.48, 1.05], [0, 0.95, 0]), ball(C.white, [0.36, 0.34, 0.9], [0, 0.8, 0.08]),
    ball(coat, [0.16, 0.13, 0.36], [0, 0.85, 1.08]), ball(coat, [0.07, 0.34, 0.24], [0, 1.45, -0.1], [-0.6, 0, 0]));
  const tail = put(group(rod(coat, 0.17, 0.7, [0, 0.03, -0.2], [Math.PI / 2 - 0.2, 0, 0]),
    ball(coat, [0.34, 0.06, 0.2], [-0.25, 0.1, -0.55], [0, -0.5, 0]), ball(coat, [0.34, 0.06, 0.2], [0.25, 0.1, -0.55], [0, 0.5, 0])), [0, 0.98, -0.9]);
  const flaps = [-1, 1].map((side) => put(group(ball(coat, [0.3, 0.07, 0.17], [side * 0.22, -0.08, 0])), [side * 0.36, 0.75, 0.3]));
  body.add(tail, ...flaps);
  return quarter(swimmer(body, 0.34, 1.05, 0.72, 0.085, [0.76, 1.24, 0.12], { tail, flaps }));
}
export function skoldpadda(): Rig {
  const skin = '#8cc06a';
  const body = group(ball('#5a8f4a', [0.78, 0.5, 0.88], [0, 0.95, 0]), ball('#e2cf8f', [0.7, 0.24, 0.8], [0, 0.78, 0]));
  for (const [x, z] of [[0, 0], [-0.4, 0.1], [0.4, 0.1], [-0.22, -0.45], [0.22, -0.45], [-0.2, 0.5], [0.2, 0.5]]) {
    const y = 0.95 + 0.49 * Math.sqrt(1 - (x! / 0.78) ** 2 - (z! / 0.88) ** 2);
    body.add(ball('#76ad5c', [0.17, 0.07, 0.17], [x!, y - 0.02, z!], [z! * 0.7, 0, -x! * 0.8]));
  }
  const head = put(group(ball(skin, [0.34, 0.32, 0.36])), [0, 1.02, 1.08]);
  const pair = eyes(0.17, 0.09, 0.27, 0.075), lips = mouth(-0.1, 0.33, 0.12);
  head.add(...pair, lips);
  const flaps = [-1, 1].map((side) => put(group(ball(skin, [0.48, 0.08, 0.22], [side * 0.36, 0, 0], [0, side * 0.35, 0])), [side * 0.6, 0.82, 0.45]));
  body.add(head, ...flaps, ball(skin, [0.2, 0.07, 0.26], [-0.45, 0.8, -0.75]), ball(skin, [0.2, 0.07, 0.26], [0.45, 0.8, -0.75]));
  return quarter(rig({ body, head, eyes: pair, mouth: lips, flaps }));
}
export function krabba(): Rig {
  const body = group(ball(C.red, [0.8, 0.48, 0.55], [0, 0.6, 0]));
  const pair = [-1, 1].map((side) => {
    body.add(rod(C.red, 0.055, 0.42, [side * 0.26, 1.08, 0.22]));
    const eye = eyes(0, 0, 0, 0.1)[0]!;
    eye.add(ball(C.white, 0.17, [0, 0, -0.1]));
    return put(eye, [side * 0.26, 1.32, 0.34]);
  });
  const lips = mouth(0.56, 0.52, 0.17);
  const flaps = [-1, 1].map((side) => put(group(rod(C.red, 0.1, 0.62, [side * 0.18, 0.18, 0.06], [0, 0, -side * 0.8]),
    ball(C.red, [0.26, 0.3, 0.17], [side * 0.46, 0.5, 0.1]), ball('#c33c2e', [0.09, 0.22, 0.1], [side * 0.32, 0.78, 0.1], [0, 0, side * 0.3]),
    ball('#c33c2e', [0.09, 0.22, 0.1], [side * 0.6, 0.78, 0.1], [0, 0, -side * 0.3])), [side * 0.66, 0.68, 0.18]));
  const legs = [-1, 1].flatMap((side) => [-0.28, 0, 0.28].map((z) =>
    put(group(tube('#c33c2e', [[0, 0, 0], [side * 0.28, 0.08, 0], [side * 0.46, -0.4, 0]], 0.06)), [side * 0.6, 0.45, z - 0.05])));
  body.add(...pair, lips, ...flaps, ...legs);
  return rig({ body, eyes: pair, mouth: lips, flaps, legs, head: body });
}
export function blackfisk(): Rig {
  const coat = '#a77bd6';
  const body = group(ball(coat, [0.62, 0.7, 0.58], [0, 1.35, 0]));
  const legs = Array.from({ length: 8 }, (_, i) => {
    const a = (i / 8) * Math.PI * 2 + 0.2;
    const [x, z] = [Math.cos(a), Math.sin(a)];
    return put(group(tube(coat, [[0, 0, 0], [x * 0.24, -0.35, z * 0.24], [x * 0.5, -0.58, z * 0.5], [x * 0.75, -0.42, z * 0.75]], 0.11)), [x * 0.36, 0.95, z * 0.34]);
  });
  body.add(...legs);
  return swimmer(body, 0.24, 1.38, 0.5, 0.12, [1.12, 0.56, 0.13], { legs });
}
export function manet(): Rig {
  const coat = '#f08db4';
  const bell = new THREE.Mesh(new THREE.SphereGeometry(0.72, 32, 18, 0, Math.PI * 2, 0, Math.PI * 0.55), mat2(coat));
  bell.position.y = 1.05;
  const body = group(bell);
  const legs = Array.from({ length: 7 }, (_, i) => {
    const x = Math.cos((i / 7) * Math.PI * 2) * 0.42, z = Math.sin((i / 7) * Math.PI * 2) * 0.42;
    return put(group(tube('#f7b8d0', [[0, 0, 0], [0.08, -0.3, 0], [-0.07, -0.6, 0], [0.06, -0.95, 0]], 0.055)), [x, 1, z]);
  });
  body.add(...legs, ball('#f7b8d0', [0.62, 0.16, 0.62], [0, 0.98, 0]));
  return swimmer(body, 0.23, 1.28, 0.62, 0.1, [1.12, 0.66, 0.1], { legs });
}
function mat2(color: string): THREE.Material {
  return new THREE.MeshStandardMaterial({ color, roughness: 0.6, transparent: true, opacity: 0.86, side: THREE.DoubleSide });
}
export function sjostjarna(): Rig {
  const body = group(ball(C.yellow, [0.46, 0.46, 0.26], [0, 0.95, 0]));
  const flaps = Array.from({ length: 5 }, (_, i) => {
    const arm = put(group(ball(C.yellow, [0.27, 0.56, 0.19], [0, 0.55, 0]), ball(C.orange, 0.055, [0, 0.5, 0.17]), ball(C.orange, 0.045, [0, 0.76, 0.13])), [0, 0.95, 0], [0, 0, (i * Math.PI * 2) / 5]);
    body.add(arm);
    return arm;
  });
  // Only the two upper arms wave.
  return swimmer(body, 0.17, 1.02, 0.22, 0.085, [0.84, 0.24, 0.13], { flaps: [flaps[1]!, flaps[4]!] });
}
export function orm(): Rig {
  const coat = '#6fbf55';
  const at = (i: number): [number, number, number] => [Math.sin(i * 0.85) * 0.45 * (1 - i / 14), 0.2, 0.2 - i * 0.24];
  const body = group();
  for (let i = 0; i < 12; i++) {
    const t = i / 11;
    body.add(tube(i % 2 ? '#4f9a3d' : coat, [at(i), at(i + 0.5), at(i + 1)], 0.24 - t * 0.14));
  }
  body.add(tube(coat, [at(0), [0, 0.5, 0.42], [0, 0.95, 0.42]], 0.23));
  const head = put(group(ball(coat, [0.4, 0.34, 0.42]), rod(C.red, 0.03, 0.34, [0, -0.14, 0.52], [Math.PI / 2 + 0.3, 0, 0])), [0, 1.15, 0.52]);
  const pair = eyes(0.2, 0.12, 0.3, 0.09), lips = mouth(-0.12, 0.37, 0.13);
  head.add(...pair, lips);
  body.add(head);
  const inner = group(...body.children);
  inner.rotation.y = 0.5;
  inner.scale.setScalar(1.15);
  body.add(inner);
  return rig({ body, head, eyes: pair, mouth: lips });
}
