import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { sew } from './seams';

// The one palette (spec §4): calm ground, warm animals and things.
export const C = {
  grass: '#7cc46a', grassDark: '#5fa84f', earth: '#a0714f', stone: '#8d7f74', water: '#6cc3e0',
  white: '#fbf7ee', cream: '#f4e3c1', black: '#2b2729', brown: '#9a6240', darkBrown: '#5f3c2a',
  red: '#e2503f', orange: '#f28a35', yellow: '#f8c93f', pink: '#f5a3ad', darkPink: '#e27a8b',
  blue: '#3f8fd0', darkBlue: '#2f5f9a', purple: '#9a7bd0', green: '#58ad58', darkGreen: '#3f8f4a',
  grey: '#a3a5ab', darkGrey: '#6d7079', glass: '#cfeaf5',
} as const;

type V3 = [number, number, number];
const materials = new Map<string, THREE.MeshStandardMaterial>();
/** Shared by everything of the same colour. Clone it before changing it. */
export function mat(color: string): THREE.MeshStandardMaterial {
  let found = materials.get(color);
  if (!found) materials.set(color, (found = new THREE.MeshStandardMaterial({ color, roughness: 0.85 })));
  return found;
}

const SPHERE = sew(new THREE.SphereGeometry(1, 32, 22), 'ball');
/** For what is only a few pixels wide, such as eyes and sparks. */
const SMALL = sew(new THREE.SphereGeometry(1, 16, 12), 'ball');
const SMALL_R = 0.2;
const geometries = new Map<string, THREE.BufferGeometry>();
function shared(key: string, make: () => THREE.BufferGeometry): THREE.BufferGeometry {
  let found = geometries.get(key);
  if (!found) geometries.set(key, (found = make()));
  return found;
}
function mesh(geometry: THREE.BufferGeometry, color: string, at: V3, turn: V3 = [0, 0, 0]): THREE.Mesh {
  const made = new THREE.Mesh(geometry, mat(color));
  made.position.set(...at);
  made.rotation.set(...turn);
  made.castShadow = made.receiveShadow = true;
  return made;
}

/** An egg: `r` is one radius or three. */
export function ball(color: string, r: number | V3, at: V3 = [0, 0, 0], turn?: V3): THREE.Mesh {
  const largest = typeof r === 'number' ? r : Math.max(...r);
  const made = mesh(largest < SMALL_R ? SMALL : SPHERE, color, at, turn);
  if (typeof r === 'number') made.scale.setScalar(r);
  else made.scale.set(...r);
  return made;
}
/** A rod with round ends, standing up. `h` is the whole height. */
export function rod(color: string, r: number, h: number, at: V3 = [0, 0, 0], turn?: V3): THREE.Mesh {
  return mesh(shared(`rod ${r} ${h}`, () => sew(new THREE.CapsuleGeometry(r, Math.max(0.001, h - 2 * r), 8, 18), 'rod', [r, 0, 0])), color, at, turn);
}
export function drum(color: string, top: number, bottom: number, h: number, at: V3 = [0, 0, 0], turn?: V3): THREE.Mesh {
  return mesh(shared(`drum ${top} ${bottom} ${h}`, () => sew(new THREE.CylinderGeometry(top, bottom, h, 36), 'drum', [top, bottom, h / 2])), color, at, turn);
}
export function block(color: string, size: V3, at: V3 = [0, 0, 0], round = 0.12, turn?: V3): THREE.Mesh {
  const r = Math.min(round, Math.min(...size) / 2 - 0.001);
  return mesh(shared(`block ${size} ${r}`, () => sew(new RoundedBoxGeometry(...size, 5, r), 'block', [size[0] / 2, size[1] / 2, size[2] / 2])), color, at, turn);
}
export function hoop(color: string, r: number, tube: number, at: V3 = [0, 0, 0], turn?: V3, arc = Math.PI * 2): THREE.Mesh {
  return mesh(shared(`hoop ${r} ${tube} ${arc}`, () => sew(new THREE.TorusGeometry(r, tube, 14, 40, arc), 'rod', [tube, 0, 0])), color, at, turn);
}
/** A round-ended tube through points. */
export function tube(color: string, points: V3[], r: number): THREE.Group {
  const curve = new THREE.CatmullRomCurve3(points.map((p) => new THREE.Vector3(...p)));
  return group(
    mesh(sew(new THREE.TubeGeometry(curve, points.length * 10, r, 14), 'rod', [r, 0, 0]), color, [0, 0, 0]),
    ball(color, r, points[0]), ball(color, r, points.at(-1)),
  );
}
export function group(...parts: THREE.Object3D[]): THREE.Group {
  const made = new THREE.Group();
  if (parts.length) made.add(...parts);
  return made;
}
export function put<T extends THREE.Object3D>(thing: T, at: V3, turn: V3 = [0, 0, 0], scale = 1): T {
  thing.position.set(...at);
  thing.rotation.set(...turn);
  thing.scale.setScalar(scale);
  return thing;
}

/** Gives back the graphics memory of everything in `root`. Shapes that are shared are sent again
    when they are next drawn. */
export function scrap(root: THREE.Object3D): void {
  root.traverse((part) => {
    if (!(part instanceof THREE.Mesh)) return;
    part.geometry.dispose();
    if (part instanceof THREE.InstancedMesh) part.dispose();
  });
}

export const lerp = THREE.MathUtils.lerp;
export const clamp01 = (x: number): number => Math.min(1, Math.max(0, x));
export const smooth = (x: number): number => THREE.MathUtils.smoothstep(x, 0, 1);
/** Moves toward a target at the same pace whatever the frame rate. */
export const ease = (from: number, to: number, rate: number, dt: number): number =>
  lerp(from, to, 1 - Math.exp(-rate * dt));
/** The same "random" numbers every time: the world must not change between sessions. */
export function dice(seed: number): (from?: number, to?: number) => number {
  let s = seed;
  return (from = 0, to = 1) => {
    s = (s * 48271) % 2147483647;
    return from + (s / 2147483647) * (to - from);
  };
}
