import * as THREE from 'three';
import { BARE, NUMBERS, soundOf, WORDS } from '../../shared/content';
import { NOTES, pitch } from '../core/audio';
import type { KeyEvent } from '../core/keyboard';
import { Actor } from '../world/actor';
import * as animals from '../world/animals';
import { Island } from '../world/island';
import { ball, block, C, clamp01, drum, group, put, rod, scrap, tube } from '../world/kit';
import { rig, type Rig } from '../world/rig';
import { Sparks } from '../world/sparks';
import { Surprises } from '../world/surprises';
import { MODELS } from '../world/words';
import type { Scene, World } from './scene';

const SWAP_S = 0.4;
/** In a flurry of keys the picture changes no faster than this, so that there is time
    to see it and it does not flash (rule S1, tests/flash.mjs). */
const HURRY_S = 1.2;
/** The same letter again this soon makes the picture hop; later it brings the letter's next word. */
const STAY_S = 1.2;
/** The size of a picture where 1.75 does not suit. */
const SIZES: Record<string, number> = {
  'ord-odla': 1.25, 'ord-anka': 2, 'ord-kanin': 2, 'ord-mus': 2.2, 'ord-tupp': 2, 'ord-fisk': 2.1, 'ord-igloo': 1.45, 'ord-lastbil': 1.55,
  'ord-ubat': 1.6, 'ord-al': 1.7, 'ord-xylofon': 1.6, 'ord-snigel': 2, 'ord-hast': 1.6, 'ord-alg': 1.5, 'ord-flygplan': 1.6,
};
const WARM = [C.red, C.orange, C.blue, C.green, C.purple];

/** The painted letters, which are shared by all of a letter's words. */
const faces = new Map<string, THREE.MeshStandardMaterial>();
function faceOf(letter: string, color: string): THREE.MeshStandardMaterial {
  const found = faces.get(letter);
  if (found) return found;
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
  const made = new THREE.MeshStandardMaterial({ map, transparent: true, roughness: 0.8 });
  faces.set(letter, made);
  return made;
}
const PAGE = new THREE.PlaneGeometry(2.15, 2.15);
/** A wooden block with a letter on it. */
function letterBlock(letter: string, color: string): THREE.Group {
  const face = new THREE.Mesh(PAGE, faceOf(letter, color));
  face.position.set(0, 1.3, 0.92);
  return group(block(color, [2.6, 2.6, 1.6], [0, 1.3, 0], 0.3), block(C.white, [2.25, 2.25, 0.3], [0, 1.3, 0.75], 0.14), face);
}
/** One to nine apples in rows that are easy to take in; for none, an empty plate. */
function apples(count: number): Rig {
  if (!count) return rig({ body: group(drum(C.white, 1.15, 0.7, 0.2, [0, 0.12, 0]), drum(C.blue, 0.86, 0.86, 0.03, [0, 0.22, 0]), drum(C.white, 0.78, 0.78, 0.04, [0, 0.225, 0])) });
  const rows = count <= 3 ? [count] : count === 4 ? [2, 2] : count <= 6 ? [3, count - 3] : count <= 8 ? [4, count - 4] : [3, 3, 3];
  const all = rows.flatMap((n, row) => Array.from({ length: n }, (_, i) =>
    put(group(ball(C.red, [0.34, 0.32, 0.34]), rod(C.darkBrown, 0.03, 0.2, [0, 0.36, 0]), ball(C.green, [0.13, 0.03, 0.07], [0.12, 0.4, 0])), [(i - (n - 1) / 2) * 0.82, 0.34 + row * 0.85, 0])));
  return rig({ body: group(...all) });
}
function balloon(color: string): Rig {
  return rig({ body: group(ball(color, [0.8, 0.95, 0.8], [0, 1.85, 0]), ball(color, [0.12, 0.09, 0.12], [0, 0.88, 0]), tube(C.white, [[0, 0.85, 0], [0.12, 0.6, 0], [-0.08, 0.3, 0], [0.05, 0, 0]], 0.025)) });
}

interface Shown { id: string; letter: string; root: THREE.Group; actor: Actor; age: number; leaving: number }

/** A picture, its letter and its word (spec §6.3). */
export class Ord implements Scene {
  readonly root = new THREE.Group();
  readonly clips = [
    ...Object.values(WORDS).flat().map(({ id }) => id), ...Object.keys(WORDS).map(soundOf),
    ...Object.values(BARE).map(({ letter }) => `namn-${letter.toLowerCase()}`), ...NUMBERS.map((_, i) => `tal-${i}`),
  ];
  readonly daylight = 1;
  private island: Island;
  private sparks = new Sparks();
  private shown: Shown[] = [];
  private built = new Map<string, Shown>();
  private say: string[] = [];
  /** The picture has come and its word is not said yet. */
  private unsaid = false;
  /** Which of its words each letter brings next. */
  private turn = new Map<string, number>();
  private surprises: Surprises;
  private friend = new Actor(animals.nalle(), 'walk', 1.05).at(-7.3, 0, 1.4, 0.55);
  private t = 0;
  private shownAt = -9;
  private pending: KeyEvent | null = null;
  /** The keys went quiet while a picture was waiting for room, so its word comes when it does. */
  private hushed = false;

  constructor(private world: World) {
    this.island = new Island(world.settings.season);
    this.surprises = new Surprises(world.audio, this.sparks, this.island, this.friend);
    this.root.add(this.island.root, this.sparks.root, this.friend.rig.root, this.surprises.root);
  }

  press(event: KeyEvent, sleepy: number): void {
    const { audio } = this.world;
    const { code } = event;
    this.hushed = false;
    const now = this.shown.at(-1);
    if (!WORDS[code] && !BARE[code] && !/^Digit\d$/.test(code)) return this.surprises.press(event, sleepy);
    audio.hush();
    if (event.energy > 0) {
      audio.note(pitch(Math.min(NOTES - 1, Math.floor(event.x * NOTES))), 'kalimba', 0.75);
      this.sparks.add(Island.ground(event.x, event.row).setY(0.5), WARM[Math.floor(event.x * 5) % 5]!, 2, 0.2);
      this.friend.hop(0.6, event.energy);
      if (this.t - this.shownAt < HURRY_S) {
        this.pending = event; // the latest key gets its picture as soon as there is room
        return;
      }
    } else audio.effect('pop', 1 - sleepy * 0.5);
    this.picture(code);
  }
  private picture(code: string): void {
    const { settings } = this.world;
    const words = WORDS[code], bare = BARE[code];
    const now = this.shown.at(-1);
    this.pending = null;
    this.unsaid = true;
    const color = WARM[code.charCodeAt(code.length - 1) % WARM.length]!;
    if (words) {
      const turn = this.turn.get(code) ?? 0;
      if (now?.letter === words[0]!.letter && !now.leaving && (words.length === 1 || this.t - this.shownAt < STAY_S)) return now.actor.hop(0.7);
      this.turn.set(code, turn + 1);
      const word = words[turn % words.length]!;
      this.say = [...(settings.letterSounds ? [soundOf(code)] : []), word.id];
      this.show(word.id, word.letter, MODELS[word.id]!, color);
    } else if (bare) {
      this.say = [`namn-${bare.letter.toLowerCase()}`];
      this.show(code, bare.letter, () => balloon(color), color);
    } else {
      const digit = code.slice(-1);
      this.say = [`tal-${digit}`];
      this.show(code, digit, () => apples(Number(digit)), color);
    }
  }
  private show(id: string, letter: string, make: () => Rig, color: string): void {
    const now = this.shown.at(-1);
    if (now?.id === id) return now.actor.hop(0.7);
    this.shownAt = this.t;
    for (const one of this.shown) one.leaving ||= 0.001;
    // Built once and kept: a storm of keys must not fill the memory.
    let next = this.built.get(id);
    if (!next) {
      const actor = new Actor(make(), undefined, SIZES[id] ?? 1.75);
      actor.playful = true;
      // Each grows and shrinks where it stands. Towards the middle of the island they would sweep over the screen.
      const root = group(put(group(put(letterBlock(letter, color), [0, 0, 0], [0, 0.16, 0], 1.12)), [-2.7, 0, 1.6]), put(group(actor.rig.root), [2.5, 0, 1.6]));
      this.built.set(id, (next = { id, letter, root, actor, age: 0, leaving: 0 }));
    }
    Object.assign(next, { age: 0, leaving: 0 });
    for (const part of next.root.children) part.scale.setScalar(0.001);
    this.root.add(next.root);
    this.shown = [...this.shown.filter((one) => one !== next), next];
    this.friend.hop(0.3);
  }
  private speak(): void {
    this.unsaid = false;
    const seconds = this.world.audio.say(...this.say);
    if (seconds) this.shown.at(-1)?.actor.speak(seconds - 0.4);
  }
  quiet(): void {
    if (this.pending) this.hushed = true;
    else if (this.unsaid && this.world.settings.voice) this.speak();
  }

  dispose(): void {
    scrap(this.root);
    for (const { root } of this.built.values()) scrap(root);
    this.surprises.dispose();
  }
  update(dt: number, sleepy: number): void {
    this.t += dt;
    if (this.pending && this.t - this.shownAt >= HURRY_S) {
      this.picture(this.pending.code);
      if (this.hushed) this.quiet();
      this.hushed = false;
    }
    this.island.update(dt);
    this.sparks.update(dt);
    this.surprises.update(dt);
    this.friend.sleep(sleepy > 0.6);
    this.friend.update(dt);
    this.shown = this.shown.filter((one) => {
      one.age += dt;
      if (one.leaving) one.leaving += dt;
      const grow = clamp01(one.age / SWAP_S), shrink = clamp01(1 - one.leaving / (SWAP_S * 0.6));
      for (const part of one.root.children) part.scale.setScalar(Math.max(0.001, grow * (1 + Math.sin(grow * Math.PI) * 0.16) * shrink));
      one.actor.facing = Math.sin(this.t * 0.55) * 0.5;
      one.actor.sleep(sleepy > 0.75);
      one.actor.update(dt);
      if (shrink > 0) return true;
      this.root.remove(one.root);
      return false;
    });
  }
}
