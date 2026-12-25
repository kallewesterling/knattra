import * as THREE from 'three';
import { NOTES, pitch, type AudioEngine } from '../core/audio';
import type { KeyEvent } from '../core/keyboard';
import type { Actor } from './actor';
import { Island } from './island';
import { C, clamp01, group, hoop, scrap, smooth } from './kit';
import type { Sparks } from './sparks';
import { MODELS } from './words';

const ARROWS: Record<string, [number, number]> = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] };
const OTHERS = ['butterfly', 'balloon', 'bubbles', 'dance'] as const;
const BUBBLES = ['#cfeaf5', '#f7c6d0', '#fbe7a1'];

/** Something that crosses the meadow by itself and is gone. `u` goes from 0 to 1. */
interface Visit { thing: THREE.Object3D; seconds: number; age: number; go: (u: number, t: number) => void }

/** What the keys without a letter or a number do in Ord. The picture and its word are left alone,
    and a key always does the same thing. */
export class Surprises {
  readonly root = new THREE.Group();
  private visits = new Map<string, Visit>();
  private built = new Map<string, Visit>();

  constructor(private audio: AudioEngine, private sparks: Sparks, private island: Island, private friend: Actor) {}

  press(event: KeyEvent, sleepy: number): void {
    const { audio, friend } = this;
    const { code } = event;
    const n = [...code].reduce((sum, letter) => (sum * 31 + letter.charCodeAt(0)) % 9973, 7);
    const arrow = ARROWS[code];
    if (arrow) { // the teddy goes where the arrow points
      const to = friend.rig.root.position.clone();
      to.x = Math.min(-5.9, Math.max(-9, to.x + arrow[0] * 1.1));
      to.z = Math.min(3.4, Math.max(-0.6, to.z + arrow[1] * 1.1));
      friend.walkTo(to, 2.4);
      friend.hop(0.4, event.energy);
      return audio.effect('boing', 0.8);
    }
    if (code === 'Space') return this.visit('ball', () => audio.effect('boing'));
    if (code === 'Enter') return this.visit('rainbow', () => [0, 2, 4, 7].forEach((step, i) => setTimeout(() => audio.note(pitch(step), 'speldosa', 0.7), i * 170)));
    if (code === 'Backspace') {
      audio.effect('whoosh');
      return this.island.breeze();
    }
    // Everything else: a flower and a note at once, and one more thing that belongs to the key.
    const at = event.kind === 'grid' ? Island.ground(event.x, event.row) : new THREE.Vector3(((n % 17) / 16 - 0.5) * 17, 0, 3 + (n % 3));
    this.island.blossom(at);
    audio.note(pitch(n % NOTES), 'kalimba', 0.8 - sleepy * 0.4);
    const kind = OTHERS[n % OTHERS.length]!;
    if (kind === 'dance') friend.hop(0.9, event.energy);
    else if (kind === 'bubbles') {
      for (const [i, color] of BUBBLES.entries()) this.sparks.add(at.clone().add(new THREE.Vector3((i - 1) * 0.7, 0.4 + i * 0.3, 0)), color, 2, 0.26, 2.6, 1.6);
    } else this.visit(kind);
  }

  /** Starts a visit, unless the same one is still going. */
  private visit(kind: string, sound?: () => void): void {
    if (this.visits.has(kind)) return this.audio.effect('tick');
    sound?.();
    let one = this.built.get(kind);
    if (!one) this.built.set(kind, (one = this.make(kind)));
    one.age = 0;
    one.go(0, 0);
    this.root.add(one.thing);
    this.visits.set(kind, one);
  }
  private make(kind: string): Visit {
    if (kind === 'rainbow') {
      const colors = [C.red, C.orange, C.yellow, C.green, C.blue, C.purple];
      const thing = group(...colors.map((color, i) => hoop(color, 9.6 - i * 0.42, 0.22, [0, 0, 0], [0, 0, 0], Math.PI)));
      thing.traverse((part) => (part.castShadow = part.receiveShadow = false));
      // It rises from behind the trees and sinks again, so that nothing large appears at once.
      return { thing, seconds: 8, age: 0, go: (u) => thing.position.set(0, -13 + 10.4 * smooth(clamp01(Math.min(u, 1 - u) * 5)), -10) };
    }
    const rig = MODELS[kind === 'ball' ? 'ord-boll' : 'ord-fjaril']!();
    if (kind === 'ball') {
      const { root: thing } = rig;
      thing.scale.setScalar(0.62);
      return { thing, seconds: 4.5, age: 0, go: (u, t) => {
        thing.position.set(-13 + u * 26, 0, 4.6);
        rig.move!(t * 1.5, 0.6);
      } };
    }
    if (kind === 'balloon') {
      const thing = group(MODELS.ballong!().root);
      thing.scale.setScalar(0.8);
      return { thing, seconds: 9, age: 0, go: (u, t) => {
        thing.position.set(8.2 + Math.sin(t * 0.8) * 0.5, -0.2 + u * u * 13, 0.5);
        thing.scale.setScalar(Math.max(0.001, 0.8 * smooth(clamp01(t / 0.6))));
      } };
    }
    const { root: thing } = rig;
    thing.scale.setScalar(0.55);
    return { thing, seconds: 7, age: 0, go: (u, t) => {
      thing.position.set(-12 + u * 24, 4.6 + Math.sin(t * 1.7) * 0.7, 2);
      thing.rotation.y = 0.5;
      rig.move!(t * 1.6, 0.5);
    } };
  }

  /** Also what is waiting for its next visit. */
  dispose(): void {
    for (const { thing } of this.built.values()) scrap(thing);
  }
  update(dt: number): void {
    for (const [kind, one] of this.visits) {
      one.age += dt;
      one.go(Math.min(1, one.age / one.seconds), one.age);
      if (one.age < one.seconds) continue;
      this.root.remove(one.thing);
      this.visits.delete(kind);
    }
  }
}
