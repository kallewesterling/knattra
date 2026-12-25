import * as THREE from 'three';
import { BARE, NUMBERS, WORDS } from '../../shared/content';
import { NOTES, pitch } from '../core/audio';
import type { KeyEvent } from '../core/keyboard';
import { Actor } from '../world/actor';
import * as animals from '../world/animals';
import { Island } from '../world/island';
import { ball, block, C, clamp01, group, put, rod, tube } from '../world/kit';
import { rig, type Rig } from '../world/rig';
import { Sparks } from '../world/sparks';
import { MODELS } from '../world/things';
import type { Scene, World } from './scene';

const SWAP_S = 0.4;
/** In a flurry of keys the picture changes no faster than this, so that there is time
    to see it and it does not flash (rule S1, tests/flash.mjs). */
const HURRY_S = 0.8;
const WARM = [C.red, C.orange, C.blue, C.green, C.purple];

/** A wooden block with a letter on it. */
function letterBlock(letter: string, color: string): THREE.Group {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 384;
  const g = canvas.getContext('2d')!;
  g.fillStyle = color;
  g.textAlign = 'center';
  g.font = '700 300px Andika, sans-serif';
  // Centred on the letter's own ink, so that Å and Ä fit too.
  const ink = g.measureText(letter);
  const height = ink.actualBoundingBoxAscent + ink.actualBoundingBoxDescent;
  const scale = Math.min(1, 330 / height);
  g.translate(192, 192);
  g.scale(scale, scale);
  g.fillText(letter, 0, (ink.actualBoundingBoxAscent - ink.actualBoundingBoxDescent) / 2);
  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 8;
  const face = new THREE.Mesh(new THREE.PlaneGeometry(2.15, 2.15), new THREE.MeshStandardMaterial({ map, transparent: true, roughness: 0.8 }));
  face.position.set(0, 1.3, 0.92);
  return group(block(color, [2.6, 2.6, 1.6], [0, 1.3, 0], 0.3), block(C.white, [2.25, 2.25, 0.3], [0, 1.3, 0.75], 0.14), face);
}
/** One to nine apples in rows that are easy to take in. */
function apples(count: number): Rig {
  const rows = count <= 3 ? [count] : count === 4 ? [2, 2] : count <= 6 ? [3, count - 3] : count <= 8 ? [4, count - 4] : [3, 3, 3];
  const all = rows.flatMap((n, row) => Array.from({ length: n }, (_, i) =>
    put(group(ball(C.red, [0.34, 0.32, 0.34]), rod(C.darkBrown, 0.03, 0.2, [0, 0.36, 0]), ball(C.green, [0.13, 0.03, 0.07], [0.12, 0.4, 0])), [(i - (n - 1) / 2) * 0.82, 0.34 + row * 0.85, 0])));
  return rig({ body: group(...all) });
}
function balloon(color: string): Rig {
  return rig({ body: group(ball(color, [0.8, 0.95, 0.8], [0, 1.85, 0]), ball(color, [0.12, 0.09, 0.12], [0, 0.88, 0]), tube(C.white, [[0, 0.85, 0], [0.12, 0.6, 0], [-0.08, 0.3, 0], [0.05, 0, 0]], 0.025)) });
}

interface Shown { letter: string; root: THREE.Group; actor: Actor; age: number; leaving: number }

/** A picture, its letter and its word (spec §6.3). */
export class Ord implements Scene {
  readonly root = new THREE.Group();
  readonly clips = [
    ...Object.values(WORDS).flatMap(({ id }) => [id, `bokstav-${id.slice(4)}`]),
    ...Object.values(BARE).map(({ letter }) => `namn-${letter.toLowerCase()}`), ...NUMBERS.map((_, i) => `tal-${i + 1}`),
  ];
  readonly daylight = 1;
  private island: Island;
  private sparks = new Sparks();
  private shown: Shown[] = [];
  private built = new Map<string, Shown>();
  private say: string[] = [];
  private friend = new Actor(animals.nalle(), 'walk', 1.05).at(-7.3, 0, 1.4, 0.55);
  private t = 0;
  private shownAt = -9;
  private pending: KeyEvent | null = null;

  constructor(private world: World) {
    this.island = new Island(world.settings.season);
    this.root.add(this.island.root, this.sparks.root, this.friend.rig.root);
  }

  press(event: KeyEvent, sleepy: number): void {
    const { audio } = this.world;
    const { code } = event;
    const now = this.shown.at(-1);
    if (code === 'Space') {
      now?.actor.hop(0.7);
      this.friend.hop(0.5);
      return audio.effect('boing');
    }
    if (code === 'Enter') return now ? this.speak() : audio.effect('pop');
    if (code === 'Backspace') {
      audio.effect('whoosh');
      return this.island.breeze();
    }
    const word = WORDS[code], bare = BARE[code];
    const digit = /^Digit([1-9])$/.exec(code)?.[1];
    if (!word && !bare && !digit) {
      audio.effect('tick');
      return this.sparks.add(Island.ground(event.x, event.row).setY(0.5), '#fff6d8', 1, 0.14);
    }
    audio.hush();
    if (event.energy > 0) {
      audio.note(pitch(Math.min(NOTES - 1, Math.floor(event.x * NOTES))), 'kalimba', 0.75);
      this.sparks.add(Island.ground(event.x, event.row).setY(0.5), WARM[Math.floor(event.x * 5) % 5]!, 2, 0.2);
      this.friend.hop(0.6, event.energy);
      now?.actor.hop(0.25, event.energy * 0.5);
      if (this.t - this.shownAt < HURRY_S) {
        this.pending = event; // the latest key gets its picture as soon as there is room
        return;
      }
    } else audio.effect('pop', 1 - sleepy * 0.5);
    this.picture(code);
  }
  private picture(code: string): void {
    const { settings } = this.world;
    const word = WORDS[code], bare = BARE[code];
    const digit = /^Digit([1-9])$/.exec(code)?.[1];
    this.pending = null;
    this.shownAt = this.t;
    const color = WARM[code.charCodeAt(code.length - 1) % WARM.length]!;
    if (word) {
      this.say = [...(settings.letterSounds ? [`bokstav-${word.id.slice(4)}`] : []), word.id];
      this.show(word.letter, MODELS[word.id]!, color);
    } else if (bare) {
      this.say = [`namn-${bare.letter.toLowerCase()}`];
      this.show(bare.letter, () => balloon(color), color);
    } else {
      this.say = [`tal-${digit}`];
      this.show(digit!, () => apples(Number(digit)), color);
    }
  }
  private show(letter: string, make: () => Rig, color: string): void {
    const now = this.shown.at(-1);
    if (now?.letter === letter) return now.actor.hop(0.7);
    for (const one of this.shown) one.leaving ||= 0.001;
    // Built once and kept: a storm of keys must not fill the memory.
    let next = this.built.get(letter);
    if (!next) {
      const actor = new Actor(make(), 'walk', 1.75).at(2.5, 0, 1.6, 0);
      const root = group(put(letterBlock(letter, color), [-2.7, 0, 1.6], [0, 0.16, 0], 1.12), actor.rig.root);
      this.built.set(letter, (next = { letter, root, actor, age: 0, leaving: 0 }));
    }
    Object.assign(next, { age: 0, leaving: 0 });
    next.root.scale.setScalar(0.001);
    this.root.add(next.root);
    this.shown = [...this.shown.filter((one) => one !== next), next];
    this.friend.hop(0.3);
  }
  private speak(): void {
    const seconds = this.world.audio.say(...this.say);
    if (seconds) this.shown.at(-1)?.actor.speak(seconds - 0.4);
  }
  quiet(): void {
    if (this.world.settings.voice && this.say.length && this.shown.length) this.speak();
  }

  update(dt: number, sleepy: number): void {
    this.t += dt;
    if (this.pending && this.t - this.shownAt >= HURRY_S) this.picture(this.pending.code);
    this.island.update(dt);
    this.sparks.update(dt);
    this.friend.sleep(sleepy > 0.6);
    this.friend.update(dt);
    this.shown = this.shown.filter((one) => {
      one.age += dt;
      if (one.leaving) one.leaving += dt;
      const grow = clamp01(one.age / SWAP_S), shrink = clamp01(1 - one.leaving / (SWAP_S * 0.6));
      one.root.scale.setScalar(Math.max(0.001, grow * (1 + Math.sin(grow * Math.PI) * 0.16) * shrink));
      one.actor.facing = Math.sin(this.t * 0.55) * 0.5;
      one.actor.sleep(sleepy > 0.75);
      one.actor.update(dt);
      if (shrink > 0) return true;
      this.root.remove(one.root);
      return false;
    });
  }
}
