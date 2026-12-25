import * as THREE from 'three';
import { CAST, type Character } from '../../shared/content';
import type { Effect } from '../core/audio';
import { NOTES, pitch } from '../core/audio';
import type { KeyEvent } from '../core/keyboard';
import { Actor } from '../world/actor';
import type { Style } from '../world/rig';
import * as animals from '../world/animals';
import { HUT, HUT_DOOR, Island } from '../world/island';
import { ball, C, clamp01, dice, ease, group, put, rod, scrap, tube } from '../world/kit';
import type { Rig } from '../world/rig';
import { Sparks } from '../world/sparks';
import type { Solid } from '../world/steer';
import * as things from '../world/things';
import type { Scene, World } from './scene';

interface Place { make: () => Rig; at: [number, number, number]; facing: number; size: number; sound?: Effect; hop?: number }
type Name = 'hagen' | 'havet' | 'vagen';

const PLACES: Record<Name, Place[]> = {
  hagen: [
    { make: animals.tupp, at: [-3.9, 0, -1.8], facing: 0.4, size: 1.2 },
    { make: animals.katt, at: [-0.9, 0, -1.2], facing: 0.35, size: 1.25 },
    { make: animals.far, at: [-7.0, 0, 1.0], facing: 0.55, size: 1.12 },
    { make: animals.ko, at: [-3.0, 0, 3.4], facing: 0.5, size: 1.12 },
    { make: animals.anka, at: [6.3, -0.38, -2.6], facing: -0.5, size: 1.25 },
    { make: animals.hund, at: [1.9, 0, -1.8], facing: -0.35, size: 1.25 },
    { make: animals.gris, at: [7.4, 0, 2.0], facing: -0.5, size: 1.22 },
    { make: animals.hast, at: [3.0, 0, 3.5], facing: -0.45, size: 1.05 },
  ],
  havet: [
    { make: animals.val, at: [-5.6, 3.7, -5], facing: 0, size: 1.6, sound: 'val', hop: 0.5 },
    { make: animals.fisk, at: [-1.7, 3.5, -1.5], facing: 0, size: 1.35, sound: 'bubble', hop: 0.6 },
    { make: animals.skoldpadda, at: [-5.6, 1.35, 0.8], facing: 0, size: 1.25, sound: 'bubble', hop: 0.5 },
    { make: animals.krabba, at: [-2.6, 0, 3.6], facing: 0.1, size: 1.25, sound: 'klick', hop: 0.45 },
    { make: animals.delfin, at: [4.9, 4.4, -3], facing: -1.5, size: 1.5, sound: 'delfin', hop: 1.1 },
    { make: animals.manet, at: [1.8, 2.9, -0.6], facing: 0, size: 1.3, sound: 'bubble', hop: 0.8 },
    { make: animals.blackfisk, at: [5.7, 0.6, 0.6], facing: -0.3, size: 1.4, sound: 'bubble', hop: 0.6 },
    { make: animals.sjostjarna, at: [2.5, 0, 3.7], facing: -0.15, size: 1.15, sound: 'pop', hop: 0.5 },
  ],
  vagen: [
    { make: things.flygplan, at: [-4.6, 4.7, -4.5], facing: 0, size: 1.35, sound: 'flygplan', hop: 0.5 },
    { make: things.tag, at: [-2.9, 0.1, -2.5], facing: 0, size: 1.12, sound: 'tag', hop: 0.25 },
    { make: things.buss, at: [-6.0, 0.08, 1.0], facing: 0, size: 1.05, sound: 'buss', hop: 0.35 },
    { make: things.bil, at: [-2.7, 0.08, 4.2], facing: 0, size: 1.1, sound: 'bil', hop: 0.4 },
    { make: things.ballong, at: [5.6, 3.5, -2.9], facing: 0, size: 1.2, sound: 'ballong', hop: 0.9 },
    { make: things.bat, at: [2.6, 0.02, -2.6], facing: 0, size: 1.1, sound: 'bat', hop: 0.3 },
    { make: things.brandbil, at: [5.6, 0.08, 1.0], facing: 0, size: 1.05, sound: 'brandbil', hop: 0.3 },
    { make: things.traktor, at: [2.9, 0.08, 4.2], facing: 0, size: 1.08, sound: 'traktor', hop: 0.35 },
  ],
};
/** Who is moving at once (rule V6). */
const MAX_BUSY = 3;
/** From this energy on the whole scene plays along: all may move, and every key has a note. */
const LIVELY = 0.15;
/** Their own sounds are longer than a quick press, so they take turns. */
const SOUND_GAP_S = 0.45;
const PARTY_GAP_S = 3;
const AGAIN_S = 10;

/** Eight characters, each with its own part of the keyboard: Hagen, Havet and Vägen. */
export class Friends implements Scene {
  readonly root = new THREE.Group();
  readonly clips: string[];
  readonly underWater: boolean;
  readonly daylight = 1;
  private actors: Actor[];
  private cast: Character[];
  private places: Place[];
  private island: Island | null = null;
  private sea: Sea | null = null;
  private sparks = new Sparks();
  private t = 0;
  private last: { who: number; at: number; count: number; soundEnds: number } | null = null;
  private drives: number[] = Array(8).fill(0);
  private wave = -1;
  private soundAt = -9;
  private partyAt = -9;
  private apple: { mesh: THREE.Group; speed: number; eaten: number } | null = null;

  constructor(private name: Name, private world: World) {
    this.cast = CAST[name];
    this.places = PLACES[name];
    this.underWater = name === 'havet';
    // Some have a sound that is made here, and no file.
    this.clips = this.cast.flatMap(({ id }, i) => [...(this.places[i]!.sound ? [] : [`ljud-${id}`]), `say-${id}`, `more-${id}`]);
    const style: Style = name === 'hagen' ? 'walk' : name === 'havet' ? 'float' : 'drive';
    this.actors = this.places.map(({ make, at, facing, size }) => {
      const onGround = name === 'havet' && at[1] === 0;
      return new Actor(make(), onGround ? 'walk' : style, size).at(...at, facing);
    });
    if (name === 'havet') this.root.add((this.sea = new Sea()).root);
    else this.root.add((this.island = new Island(world.settings.season, name === 'hagen' ? { hut: true, pond: true } : { road: true })).root);
    if (name === 'hagen') this.island!.keepOff(this.places.map(({ at: [x, , z] }) => ({ x, z })));
    if (name === 'vagen') {
      const pond = ball(C.water, [2.9, 0.1, 1.0], [3.2, 0.03, -2.6]);
      pond.castShadow = false;
      this.root.add(pond);
      this.island!.keepOff([1.2, 2.5, 3.9, 5.2].map((x) => ({ x, z: -2.6 })));
    }
    this.root.add(this.sparks.root, ...this.actors.map((a) => a.rig.root));
    if (name === 'hagen') {
      // The same opening every time: out of the barn one after another, those with the longest way first.
      this.actors.forEach((actor, i) => {
        actor.solids = () => this.inTheWay(actor);
        if (i === 4) return; // the duck is on its pond
        actor.rig.root.position.set(HUT.x, 0, HUT.z);
        actor.rig.root.rotation.y = HUT.turn;
        actor.rig.root.visible = false;
        this.inside.push(actor);
      });
      this.inside.sort((a, b) => b.home.distanceTo(HUT_DOOR) - a.home.distanceTo(HUT_DOOR));
    }
  }

  private inside: Actor[] = [];
  private leaving: Actor | null = null;
  private opening(): void {
    const { leaving } = this, speed = (actor: Actor): number => 4.4 + actor.home.distanceTo(HUT_DOOR) * 0.28;
    if (leaving && leaving.rig.root.position.distanceTo(HUT_DOOR) < 0.5) {
      leaving.walkTo(leaving.home, speed(leaving));
      this.leaving = null;
    }
    const next = this.inside[0];
    if (!next || this.leaving || this.t < 0.3) return;
    // Not before there is room outside the door.
    if (this.actors.some((a) => a.rig.root.visible && a.walking && a.rig.root.position.distanceTo(HUT_DOOR) < a.width + next.width)) return;
    this.inside.shift();
    this.leaving = next;
    next.rig.root.visible = true;
    next.walkTo(HUT_DOOR, speed(next));
  }
  /** What an animal walks round: the others, trees, the pond, and the barn once it is out of it. */
  private inTheWay(actor: Actor): Solid[] {
    if (actor === this.leaving) return [];
    return [...this.island!.solids, ...this.actors.filter((a) => a !== actor && a.rig.root.visible && a !== this.leaving).flatMap((a) => a.body)];
  }

  press(event: KeyEvent, sleepy: number): void {
    const { audio } = this.world;
    const ground = Island.ground(event.x, event.row);
    if (event.kind === 'quiet') {
      audio.effect('tick');
      this.sparks.add(new THREE.Vector3(0, 0.6, 5.6), '#fff6d8', 1, 0.12);
      return;
    }
    if (event.kind === 'big') {
      this.last = null;
      audio.hush();
      if (event.code === 'Space') this.wave = 0;
      else if (event.code === 'Backspace') this.breeze();
      else this.treat(sleepy);
      return;
    }
    if (this.island) this.island.blossom(ground);
    else this.sparks.add(ground.setY(0.4), '#d8f4fb', 3, 0.15, 2.6, 2.2);

    const who = (event.x < 0.45 ? 0 : 4) + Math.min(3, event.row);
    const actor = this.actors[who]!;
    if (actor.asleep) {
      actor.speak(0.7);
      audio.effect('yawn', 0.8);
      return;
    }
    if (event.energy >= LIVELY) return this.playAlong(event, who);
    const others = this.actors.filter((a) => a.busy && a !== actor).length;
    const again = this.last?.who === who && this.t - this.last.at < AGAIN_S;
    const hadRoom = others < MAX_BUSY && !actor.busy;
    let seconds = 0;
    if (hadRoom) {
      actor.hop((this.places[who]!.hop ?? 0.9) * (1 - sleepy * 0.6));
      this.drives[who] ||= 1;
      seconds = this.sound(who);
      actor.speak(Math.max(0.5, seconds * 0.8));
    } else audio.effect('pop', 0.7); // three are moving: the press still gets its flower and a small sound
    audio.hush();
    this.last = { who, at: this.t, count: again ? this.last!.count + 1 : 0, soundEnds: this.t + seconds };
  }
  /** Many keys at once: each has its flower, a hop and a note at once, and at full speed everyone joins in. */
  private playAlong(event: KeyEvent, who: number): void {
    const { audio } = this.world, { energy } = event;
    const height = this.places[who]!.hop ?? 0.9;
    this.actors[who]!.hop(height, energy);
    this.drives[who] ||= 1;
    audio.hush();
    audio.note(pitch(Math.min(NOTES - 1, Math.floor(event.x * NOTES))), 'kalimba', 0.75);
    if (this.t - this.soundAt > SOUND_GAP_S) {
      this.soundAt = this.t;
      this.sound(who);
      this.actors[who]!.speak(0.5);
    }
    if (energy === 1 && this.t - this.partyAt > PARTY_GAP_S) {
      this.partyAt = this.t;
      this.actors.forEach((a, i) => !a.asleep && a.hop((this.places[i]!.hop ?? 0.9) * 0.8, 0.5));
      this.drives = this.drives.map((left) => left || 1);
      this.island?.breeze();
    }
    // Afterwards, when the keys go quiet, the last one is named.
    this.last = { who, at: this.t, count: 0, soundEnds: this.t + 0.5 };
  }
  private sound(who: number): number {
    const { audio } = this.world, { sound } = this.places[who]!;
    if (sound) {
      audio.effect(sound);
      return 0.9;
    }
    const seconds = audio.sample(`ljud-${this.cast[who]!.id}`);
    if (!seconds) audio.note(pitch(who), 'kalimba');
    return seconds || 0.6;
  }
  quiet(): void {
    if (!this.last || !this.world.settings.voice) return;
    const { who, count, soundEnds } = this.last;
    if (this.t < soundEnds) {
      // Its sound first, then the word for it.
      this.waiting = { who, count, at: soundEnds + 0.1 };
      return;
    }
    this.speak(who, count);
  }
  private waiting: { who: number; count: number; at: number } | null = null;
  private speak(who: number, count: number): void {
    const { id } = this.cast[who]!;
    const seconds = this.world.audio.say(count % 2 ? `more-${id}` : `say-${id}`);
    if (seconds) this.actors[who]!.speak(seconds - 0.3);
  }

  private breeze(): void {
    this.world.audio.effect(this.sea ? 'splash' : 'whoosh');
    this.island?.breeze();
    if (this.sea) this.sparks.add(new THREE.Vector3(0, 0.3, 2), '#d8f4fb', 18, 0.2, 4.5, 2);
  }
  /** Enter: an apple for the nearest animal, a drive for the cars, a stream of bubbles in the sea. */
  private treat(sleepy: number): void {
    const { audio } = this.world;
    if (this.name === 'havet') {
      audio.effect('bubble');
      this.actors.forEach((a, i) => i < 3 && a.hop(0.4));
      this.sparks.add(new THREE.Vector3(5.5, 0.4, 3), '#d8f4fb', 9, 0.26, 4, 1.8);
    } else if (this.name === 'vagen') {
      audio.effect('buss');
      this.drives = this.drives.map((left) => left || 1);
      this.actors.forEach((a) => a.speak(0.8));
    } else if (!this.apple && sleepy < 0.5) {
      const mesh = put(group(ball(C.red, 0.34), rod(C.darkBrown, 0.04, 0.22, [0, 0.38, 0]), ball(C.green, [0.15, 0.03, 0.08], [0.13, 0.42, 0])), [5.0, 8, 3.2]);
      this.root.add(mesh);
      this.apple = { mesh, speed: 0, eaten: 0 };
      audio.effect('pop');
    }
  }

  update(dt: number, sleepy: number): void {
    this.t += dt;
    this.opening();
    this.island?.update(dt);
    this.sea?.update(dt);
    this.sparks.update(dt);
    if (this.waiting) {
      if (this.last?.who !== this.waiting.who || this.last.count !== this.waiting.count) this.waiting = null;
      else if (this.t >= this.waiting.at) {
        this.speak(this.waiting.who, this.waiting.count);
        this.waiting = null;
      }
    }
    if (this.wave >= 0) {
      const before = Math.floor(this.wave / 0.16);
      this.wave += dt;
      const now = Math.floor(this.wave / 0.16);
      if (now > before && before < 8) {
        const order = this.actors.map((a, i) => ({ a, i })).sort((p, q) => p.a.home.x - q.a.home.x);
        const { a } = order[before]!;
        if (!a.asleep) a.hop(0.6);
        this.world.audio.note(pitch(before), 'kalimba', 0.8);
      }
      if (before >= 8) this.wave = -1;
    }
    this.actors.forEach((actor, i) => {
      // One after another they lie down.
      actor.sleep(sleepy > 0.25 + i * 0.08);
      if (this.drives[i]! > 0 && !actor.walking && this.name !== 'hagen') {
        this.drives[i] = Math.max(0, this.drives[i]! - dt / 2.4);
        const u = 1 - this.drives[i]!;
        const far = this.name === 'havet' ? 0.7 : this.places[i]!.at[1] > 1 ? 2 : 1.5;
        actor.rig.root.position.x = actor.home.x + Math.sin(u * Math.PI) ** 2 * far * (i > 3 && this.name === 'havet' ? -1 : 1);
      }
      if (this.name === 'havet') actor.rig.root.position.y = ease(actor.rig.root.position.y, actor.asleep ? Math.max(0, actor.home.y * 0.55) : actor.home.y, 0.8, dt);
      actor.update(dt);
    });
    this.dropApple(dt);
  }
  dispose(): void {
    scrap(this.root);
  }
  private dropApple(dt: number): void {
    const { apple } = this;
    if (!apple) return;
    const p = apple.mesh.position;
    if (p.y > 0.34 || apple.speed < 0) {
      apple.speed += 13 * dt;
      p.y -= apple.speed * dt;
      if (p.y <= 0.34) {
        p.y = 0.34;
        if (apple.speed > 2.5) {
          apple.speed *= -0.4;
          this.world.audio.effect('tick', 2);
        } else apple.speed = 0;
      }
      return;
    }
    const horse = this.actors[7]!;
    if (apple.eaten === 0) {
      horse.walkTo(new THREE.Vector3(3.9, 0, 2.5), 2.2);
      apple.eaten = 0.01;
    } else if (!horse.walking) {
      if (apple.eaten === 0.01) {
        horse.eat();
        this.world.audio.effect('munch');
      }
      apple.eaten += dt;
      apple.mesh.scale.setScalar(clamp01(1 - (apple.eaten - 0.2) / 1.2) || 0.001);
      if (apple.eaten > 1.8) {
        this.root.remove(apple.mesh);
        this.apple = null;
        horse.walkTo(horse.home, 2.2);
      }
    }
  }
}

/** The sea floor: sand, stones and weed that sways. */
class Sea {
  readonly root = new THREE.Group();
  private weeds: THREE.Group[] = [];
  private bubbles: THREE.Mesh[] = [];
  private t = 0;
  constructor() {
    const roll = dice(9);
    const sand = ball('#efd9a3', [22, 2.2, 13], [0, -2.15, -1]);
    sand.castShadow = false;
    this.root.add(sand);
    for (const [x, z, r] of [[-9.3, -3, 1.3], [-8.2, -2.2, 0.8], [8.8, -3.4, 1.5], [7.6, -2.6, 0.8], [0.4, -5, 1.0]]) this.root.add(ball('#8fa3ae', [r!, r! * 0.8, r!], [x!, -0.1, z!]));
    for (const [x, z] of [[-8.6, 1.5], [-3.4, -3.2], [3.6, -3.4], [8.9, 0.6], [-0.4, -3.8], [9.4, 2.6]]) {
      const color = ['#3fa06a', '#5bb56b', '#2f8a72'][this.weeds.length % 3]!;
      const weed = put(group(...[-0.35, 0, 0.35].map((dx, i) => tube(color, [[dx, 0, 0], [dx * 1.4 + 0.12, 0.8, 0], [dx * 1.6 - 0.1, 1.6 + i * 0.25, 0], [dx * 1.8 + 0.1, 2.2 + i * 0.35, 0]], 0.12))), [x!, -0.15, z!]);
      this.weeds.push(weed);
    }
    for (const [x, z, color] of [[-6.8, 3.9, '#f3857b'], [6.6, 3.7, '#f0a04b'], [0, 5.2, '#e87fa6']] as const) {
      const coral = put(new THREE.Group(), [x, -0.1, z]);
      for (let i = 0; i < 6; i++) coral.add(rod(color, 0.13, roll(0.7, 1.15), [(i - 2.5) * 0.2, 0.4, roll(-0.2, 0.2)], [0, 0, (2.5 - i) * 0.24]));
      coral.traverse((o) => (o.castShadow = false));
      this.root.add(coral);
    }
    for (let i = 0; i < 7; i++) {
      const bubble = ball('#d8f4fb', roll(0.07, 0.16), [roll(-9, 9), roll(0, 9), roll(-5, 2)]);
      bubble.castShadow = false;
      this.bubbles.push(bubble);
    }
    this.root.add(...this.weeds, ...this.bubbles);
  }
  update(dt: number): void {
    this.t += dt;
    this.weeds.forEach((weed, i) => (weed.rotation.z = Math.sin(this.t * 0.7 + i) * 0.09));
    for (const bubble of this.bubbles) {
      bubble.position.y += dt * 0.55;
      if (bubble.position.y > 9.5) bubble.position.y = 0;
    }
  }
}
