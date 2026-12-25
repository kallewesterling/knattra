import * as THREE from 'three';
import { NOTES, pitch, semitone, type Instrument } from '../core/audio';
import type { KeyEvent } from '../core/keyboard';
import { Actor } from '../world/actor';
import * as animals from '../world/animals';
import { Island } from '../world/island';
import { ball, block, C, ease, group, put, rod, scrap } from '../world/kit';
import { Sparks } from '../world/sparks';
import type { Scene, World } from './scene';

const COLORS = ['#e2503f', '#f07a35', '#f6a436', '#f8cf3f', '#a9cc4c', '#58b368', '#3fb0a8', '#3f8fd0', '#7f78d2', '#d274b8'];
const BY_ROW: Instrument[] = ['speldosa', 'klockspel', 'kalimba', 'klocka'];
/** Tunes as half steps from C5. All are out of copyright. */
const parse = (text: string): number[] => text.split(' ').map(Number);
export const TUNES = {
  'Blinka lilla stjärna': parse('0 0 7 7 9 9 7 5 5 4 4 2 2 0 7 7 5 5 4 4 2 7 7 5 5 4 4 2 0 0 7 7 9 9 7 5 5 4 4 2 2 0'),
  'Broder Jakob': parse('0 2 4 0 0 2 4 0 4 5 7 4 5 7 7 9 7 5 4 0 7 9 7 5 4 0 0 -5 0 0 -5 0'),
  Bjällerklang: parse('4 4 4 4 4 4 4 7 0 2 4 5 5 5 5 5 4 4 4 4 2 2 4 2 7 4 4 4 4 4 4 4 7 0 2 4 5 5 5 5 5 4 4 4 7 7 5 2 0'),
};
const SCALE = [0, 2, 4, 7, 9, 12, 14, 16, 19, 21];

/** Ten bells across the island. Column gives the note, row the instrument, Space a whole tune. */
export class Speldosan implements Scene {
  readonly root = new THREE.Group();
  readonly clips: string[] = [];
  readonly daylight = 2.95;
  private island: Island;
  private sparks = new Sparks();
  private bars: { root: THREE.Group; bar: THREE.Mesh; material: THREE.MeshStandardMaterial; ring: number }[];
  private listeners: Actor[];
  private tune = 0;
  private at = 0;
  private run = -1;

  constructor(private world: World) {
    this.island = new Island(world.settings.season);
    this.bars = COLORS.map((color, i) => {
      const height = 3.5 - i * 0.2;
      const bar = block(color, [1.12, height, 0.34], [0, 0, 0], 0.16);
      bar.material = new THREE.MeshStandardMaterial({ color, roughness: 0.4, emissive: color, emissiveIntensity: 0.06 });
      const root = put(group(bar, ball(C.cream, [0.1, 0.1, 0.06], [0, height / 2 - 0.3, 0.18]), ball(C.cream, [0.1, 0.1, 0.06], [0, -height / 2 + 0.3, 0.18])), [(i - 4.5) * 1.52, 0.55 + height / 2, 0]);
      return { root, bar, material: bar.material as THREE.MeshStandardMaterial, ring: 0 };
    });
    for (const y of [0.95, 3.15]) {
      const rail = rod(C.brown, 0.13, 16.2, [0, y, -0.32], [0, 0, Math.PI / 2 - (y > 2 ? 0.105 : 0)]);
      this.root.add(rail);
    }
    for (const x of [-7.9, 7.9]) this.root.add(rod(C.darkBrown, 0.2, x < 0 ? 4.4 : 2.9, [x, x < 0 ? 2 : 1.3, -0.32]));
    this.listeners = [
      new Actor(animals.katt(), 'walk', 0.95).at(-4.4, 0, 3.9, 0.45),
      new Actor(animals.far(), 'walk', 0.95).at(0.1, 0, 4.4, 0),
      new Actor(animals.hund(), 'walk', 0.95).at(4.5, 0, 3.9, -0.45),
    ];
    this.root.add(this.island.root, this.sparks.root, ...this.bars.map((b) => b.root), ...this.listeners.map((l) => l.rig.root));
  }

  press(event: KeyEvent, sleepy: number): void {
    const { audio } = this.world;
    const loud = 1 - sleepy * 0.5;
    if (event.kind === 'quiet') return audio.effect('tick');
    if (event.code === 'Space') {
      const notes = Object.values(TUNES)[this.tune]!;
      const n = notes[this.at]!;
      audio.note(semitone(n), 'speldosa', loud);
      this.strike(SCALE.reduce((best, s, i) => (Math.abs(s - n) < Math.abs(SCALE[best]! - n) ? i : best), 0), sleepy);
      if (++this.at === notes.length) [this.at, this.tune] = [0, (this.tune + 1) % Object.keys(TUNES).length];
      return;
    }
    if (event.code === 'Enter') return void (this.run = 0);
    if (event.code === 'Backspace') {
      audio.effect('whoosh');
      return this.island.breeze();
    }
    // The letters run from Q at 0.13 to the last key at 0.95; spread the bells over them.
    const step = Math.max(0, Math.min(NOTES - 1, Math.floor(((event.x - 0.09) / 0.72) * NOTES)));
    audio.note(pitch(step), BY_ROW[event.row] ?? 'speldosa', loud);
    this.strike(step, sleepy, event.energy);
  }
  private strike(i: number, sleepy: number, energy = 0): void {
    const bar = this.bars[i]!;
    bar.ring = 1;
    this.sparks.add(bar.root.position.clone().add(new THREE.Vector3(0, 1.4 - i * 0.08, 0.5)), COLORS[i]!, 2, 0.2, 1.7, 1.5);
    const listener = this.listeners[i < 4 ? 0 : i < 7 ? 1 : 2]!;
    if (!listener.asleep) listener.hop((0.35 + energy * 0.3) * (1 - sleepy * 0.6), energy);
  }
  quiet(): void {}
  dispose(): void {
    scrap(this.root);
  }

  update(dt: number, sleepy: number): void {
    this.island.update(dt);
    this.sparks.update(dt);
    if (this.run >= 0) {
      const before = Math.floor(this.run / 0.13);
      this.run += dt;
      if (Math.floor(this.run / 0.13) > before && before < NOTES) {
        this.world.audio.note(pitch(before), 'speldosa', 0.8);
        this.strike(before, sleepy);
      }
      if (before >= NOTES) this.run = -1;
    }
    this.bars.forEach((bar, i) => {
      bar.ring = ease(bar.ring, 0, 2.6, dt);
      bar.material.emissiveIntensity = 0.06 + bar.ring * 0.42;
      bar.root.scale.setScalar(1 + bar.ring * 0.07);
      bar.root.rotation.z = Math.sin(bar.ring * 22 + i) * bar.ring * 0.025;
    });
    this.listeners.forEach((listener, i) => {
      listener.sleep(sleepy > 0.35 + i * 0.2);
      listener.update(dt);
    });
  }
}
