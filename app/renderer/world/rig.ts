import * as THREE from 'three';
import { ball, C, group, hoop } from './kit';

/** Stands and walks, hangs in the air, or has an engine that shakes. */
export type Style = 'walk' | 'float' | 'drive';

/** A creature or thing the scenes can move. It stands on y = 0 and faces +z, toward the child. */
export interface Rig {
  root: THREE.Group;
  /** Everything visible: squashed, stretched and hopped. */
  body: THREE.Group;
  head: THREE.Object3D;
  legs: THREE.Object3D[];
  /** Ears, wings, arms or fins, left ones first. They flap about z. */
  flaps: THREE.Object3D[];
  tail: THREE.Object3D;
  eyes: THREE.Object3D[];
  mouth: THREE.Object3D;
  wheels: THREE.Object3D[];
  style?: Style;
  /** The model's own movement. `t` is in seconds and stops in sleep; `joy` is 1 just after a press. */
  move?: (t: number, joy: number) => void;
}

export function rig(parts: Partial<Omit<Rig, 'root'>> & { body: THREE.Group }): Rig {
  const none = new THREE.Object3D();
  return { root: group(parts.body), head: none, legs: [], flaps: [], tail: none, eyes: [], mouth: none, wheels: [], ...parts };
}

/** Two dark eyes with one highlight each, and a curved line for when they are closed. */
export function eyes(x: number, y: number, z: number, r: number): THREE.Group[] {
  return [-1, 1].map((side) => {
    const eye = group(
      ball(C.black, r),
      ball('#ffffff', r * 0.32, [r * 0.3, r * 0.4, r * 0.8]),
    );
    const closed = hoop(C.black, r * 0.85, r * 0.17, [0, r * 0.35, r * 0.92], [0, 0, Math.PI * 1.1], Math.PI * 0.8);
    closed.visible = false;
    closed.castShadow = false;
    closed.name = 'closed';
    eye.add(closed);
    eye.position.set(side * x, y, z);
    return eye;
  });
}
/** A smile that turns into an open mouth while speaking. */
export function mouth(y: number, z: number, size: number): THREE.Group {
  const smile = hoop('#8c3b40', 1, 0.17, [0, 0.75, 0], [0, 0, Math.PI * 1.17], Math.PI * 0.66);
  smile.scale.set(size, size * 0.85, size * 0.9);
  smile.position.y = size * 0.75;
  smile.castShadow = false;
  const open = ball('#8c3b40', [size * 0.85, size * 0.8, size * 0.45]);
  open.castShadow = false;
  open.visible = false;
  const made = group(smile, open);
  made.position.set(0, y, z);
  return made;
}
/** 1 is open and 0 is closed. A half-closed eye looks angry, so the line takes over early. */
export function openEye(eye: THREE.Object3D, amount: number): void {
  const [pupil, light, closed] = eye.children;
  pupil!.visible = light!.visible = amount > 0.6;
  closed!.visible = !pupil!.visible;
  pupil!.scale.y = pupil!.scale.x * amount;
}
/** 0 is a smile, 1 is wide open. */
export function openMouth(lips: THREE.Object3D, amount: number): void {
  const [smile, open] = lips.children;
  if (!smile || !open) return;
  smile.visible = amount < 0.12;
  open.visible = !smile.visible;
  open.scale.y = open.scale.x * (0.2 + amount * 0.85);
}
