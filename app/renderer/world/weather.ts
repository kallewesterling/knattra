import * as THREE from 'three';
import { WEATHERS, type Season, type WeatherName } from '../../shared/content';
import type { AudioEngine } from '../core/audio';
import { ball, clamp01, ease, group, lerp, put, smooth } from './kit';
import { sol } from './things';

/** How dark the day gets, how grey the clouds are, and what falls. */
const KINDS: Record<WeatherName, { gloom: number; cloud: string; falls?: 'rain' | 'hail' | 'snow'; bolts?: boolean }> = {
  moln: { gloom: 0.4, cloud: '#e3e8ee' },
  regn: { gloom: 0.65, cloud: '#b9c4d1', falls: 'rain' },
  hagel: { gloom: 0.65, cloud: '#c3cbd6', falls: 'hail' },
  aska: { gloom: 0.9, cloud: '#8f9bb0', falls: 'rain', bolts: true },
  sno: { gloom: 0.4, cloud: '#dde4ec', falls: 'snow' },
};
const BY_SEASON: Record<Season, WeatherName[]> = {
  sommar: ['moln', 'regn', 'hagel', 'aska'], host: ['moln', 'regn', 'hagel', 'aska'], vinter: ['moln', 'sno', 'hagel'],
};
/** Sun is the rule. Every other weather is a visit of one to two minutes. */
const SUN_S = [90, 180] as const;
const VISIT_S = [60, 120] as const;
/** Nothing changes suddenly (rules V7 and S1): clouds take this long to gather, and rain to begin. */
const GATHER_S = 10;
const FALL_S = 6;
/** Lightning comes up slowly and fades: it is a drawing of a bolt and never a flash. */
const BOLT = { rise: 0.6, stay: 0.7, fade: 1.4 };
const BOLT_GAP_S = [14, 26] as const;
/** Light comes before sound. */
const RUMBLE_S = 1.5;

/** The sun's height at morning, day, golden light, dusk and night. */
const SUN_Y = [-2.5, 6.5, 5.2, 1, -7];
const between = ([from, to]: readonly [number, number]): number => from + Math.random() * (to - from);

/** Drops, hail or snow over the island. Each falls again and again in a spot of its own. */
class Falling {
  readonly mesh: THREE.InstancedMesh;
  private spots: { x: number; z: number; at: number; pace: number }[];
  private spot = new THREE.Object3D();

  constructor(private kind: 'rain' | 'hail' | 'snow') {
    const count = { rain: 170, hail: 90, snow: 130 }[kind];
    const material = new THREE.MeshStandardMaterial({ color: kind === 'rain' ? '#5fb2e6' : '#ffffff', roughness: 0.5 });
    this.mesh = new THREE.InstancedMesh(new THREE.SphereGeometry(1, 10, 8), material, count);
    this.mesh.frustumCulled = false;
    this.spots = Array.from({ length: count }, () => {
      const angle = Math.random() * Math.PI * 2, far = Math.sqrt(Math.random());
      return { x: Math.cos(angle) * far * 10.6, z: Math.sin(angle) * far * 7, at: Math.random(), pace: 0.85 + Math.random() * 0.3 };
    });
  }
  /** `amount` runs from 0, nothing falls, to 1. */
  update(dt: number, amount: number): void {
    const { kind, spot } = this;
    const seconds = { rain: 1.5, hail: 1.5, snow: 9 }[kind];
    this.spots.forEach((one, i) => {
      one.at += (dt / seconds) * one.pace;
      const u = one.at % 1, land = kind === 'snow' ? 0.95 : 0.72;
      const size = clamp01(amount * this.spots.length - i);
      const after = clamp01((u - land) / (1 - land));
      spot.position.set(one.x, 9.5 * (1 - u / land), one.z);
      if (kind === 'snow') spot.position.x += Math.sin(one.at * 9 + i) * 0.5;
      if (u < land) {
        if (kind === 'rain') spot.scale.set(0.05, 0.21, 0.05);
        else spot.scale.setScalar(kind === 'hail' ? 0.12 : 0.1);
      } else {
        // A drop spreads out, hail bounces once, and both are gone.
        spot.position.y = kind === 'hail' ? 0.1 + Math.sin(after * Math.PI) * 0.6 : 0.05;
        if (kind === 'hail') spot.position.x += after * 0.4 * (i % 2 ? 1 : -1);
        if (kind === 'rain') spot.scale.set(0.08 + after * 0.16, 0.03, 0.08 + after * 0.16).multiplyScalar(1 - after * after);
        else spot.scale.setScalar((kind === 'hail' ? 0.12 : 0.1) * (1 - after ** 4));
      }
      spot.scale.multiplyScalar(size).addScalar(0.0001);
      spot.updateMatrix();
      this.mesh.setMatrixAt(i, spot.matrix);
    });
    this.mesh.instanceMatrix.needsUpdate = true;
  }
}

/** The sun, and the weather that visits now and then (spec §6.6). */
export class Weather {
  readonly root = new THREE.Group();
  /** 0 in sunshine, towards 1 under dark clouds. */
  gloom = 0;
  private sun = sol();
  private bank: THREE.Group[] = [];
  private grey = new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 1, emissive: '#ffffff', emissiveIntensity: 0 });
  private falling = new Map<string, Falling>();
  private kind: WeatherName = 'moln';
  private visiting = false;
  private left: number;
  private bag: WeatherName[] = [];
  private last: WeatherName | null = null;
  private gathered = 0;
  private amount = 0;
  private t = 0;
  private bolt: { root: THREE.Group; material: THREE.MeshBasicMaterial; age: number; heard: boolean };
  private nextBolt = 4;

  /** No sounds, for the menu. */
  muted = false;

  /** `only` comes at once and stays. `from` says how much of it is there already. */
  constructor(private season: Season, private audio: AudioEngine, private only: WeatherName | 'sol' | null = null, from: 'sun' | 'clouds' | 'all' = 'sun') {
    this.left = only === 'sol' ? Infinity : only ? 0 : between(SUN_S);
    this.sun.root.scale.setScalar(1.15);
    this.root.add(this.sun.root);
    for (let i = 0; i < 9; i++) {
      const cloud = group(ball('#ffffff', [2.1, 1.05, 0.9]), ball('#ffffff', [1.5, 1.15, 0.9], [-1.4, 0.35, 0]), ball('#ffffff', [1.6, 1.3, 0.9], [0.8, 0.55, 0]), ball('#ffffff', [1.3, 0.8, 0.8], [2.3, 0, 0]));
      this.bank.push(put(cloud, [0, 7 + (i % 2) * 0.75, -11.5 - (i % 3)]));
    }
    const material = new THREE.MeshBasicMaterial({ color: '#ffe27a', transparent: true, opacity: 0, depthWrite: false });
    const corners: [number, number][] = [[0.3, 0], [-0.45, -1.35], [0.3, -1.6], [-0.4, -3.2]];
    const bolt = group(...corners.slice(1).map(([x, y], i) => {
      const [fromX, fromY] = corners[i]!;
      const length = Math.hypot(x - fromX, y - fromY);
      const part = new THREE.Mesh(new THREE.CapsuleGeometry(0.15, length, 6, 12), material);
      return put(part, [(x + fromX) / 2, (y + fromY) / 2, 0], [0, 0, Math.atan2(y - fromY, x - fromX) - Math.PI / 2]);
    }));
    bolt.visible = false;
    this.bolt = { root: bolt, material, age: 0, heard: true };
    this.root.add(...this.bank, bolt);
    this.root.traverse((part) => (part.castShadow = part.receiveShadow = false));
    for (const cloud of this.bank) cloud.traverse((part) => part instanceof THREE.Mesh && (part.material = this.grey));
    if (only && only !== 'sol' && from !== 'sun') {
      this.visiting = true;
      this.start(only);
      this.gathered = 1;
      this.gloom = KINDS[only].gloom;
      if (from === 'all' && KINDS[only].falls) this.amount = 1;
    }
  }

  /** Every kind comes once before any comes again, and never the same twice in a row. */
  private pick(): WeatherName {
    if (this.only && this.only !== 'sol') return this.only;
    if (!this.bag.length) this.bag = BY_SEASON[this.season].slice();
    const choices = this.bag.filter((one) => one !== this.last);
    const kind = choices[Math.floor(Math.random() * choices.length)]!;
    this.bag = this.bag.filter((one) => one !== kind);
    return (this.last = kind);
  }

  /** `time` is the time of day as in Stage.light. When play ends the sky clears. `speed` is the test clock. */
  update(dt: number, time: number, playing: boolean, speed = 1): void {
    this.t += dt;
    if (!playing) this.visiting = false;
    else if (!this.only || !this.visiting) {
      this.left -= dt * speed;
      if (this.left <= 0 && (this.visiting || this.gathered === 0)) {
        this.visiting = !this.visiting;
        this.left = between(this.visiting ? VISIT_S : SUN_S);
        if (this.visiting) this.start(this.pick());
      }
    }
    const { gloom, falls, bolts } = KINDS[this.kind];
    // First the clouds and then the rain; first the rain stops and then the clouds part.
    const falling = Boolean(falls) && this.visiting && this.gathered > 0.75;
    const before = this.amount;
    this.amount = clamp01(this.amount + (falling ? dt : -dt) / FALL_S);
    if (falling && before === 0 && falls !== 'snow' && !this.muted) this.audio.effect(falls!);
    this.gathered = clamp01(this.gathered + (this.visiting ? dt : this.amount > 0.2 ? 0 : -dt) / GATHER_S);
    this.gloom = ease(this.gloom, gloom * smooth(this.gathered), 0.8, dt);

    const i = Math.min(3, Math.floor(time)), y = lerp(SUN_Y[i]!, SUN_Y[i + 1]!, smooth(clamp01(time - i)));
    // By day it slips up behind the clouds as they gather.
    this.sun.root.position.set(-11, y - 1.6 + (y > 3 ? smooth(this.gathered) * 2.6 : 0), -17);
    this.sun.move!(this.t * 0.5, 0);
    this.bank.forEach((cloud, n) => {
      const home = (n - 4) * 3.9, side = n < 4.5 ? -1 : 1;
      cloud.visible = this.gathered > 0;
      cloud.position.x = home + Math.sin(this.t * 0.13 + n * 2) * 0.5 + side * (1 - smooth(clamp01(this.gathered * 1.3 - (n % 3) * 0.15))) * 25;
    });
    for (const [name, one] of this.falling) {
      one.mesh.visible = this.amount > 0 && name === falls;
      if (one.mesh.visible) one.update(dt, this.amount);
    }
    this.lightning(dt, Boolean(bolts) && this.visiting && this.amount === 1);
  }
  private start(kind: WeatherName): void {
    this.kind = kind;
    this.nextBolt = 4;
    const { cloud, falls } = KINDS[kind];
    this.grey.color.set(cloud);
    if (!falls || this.falling.has(falls)) return;
    const made = new Falling(falls);
    this.falling.set(falls, made);
    this.root.add(made.mesh);
  }
  private lightning(dt: number, may: boolean): void {
    const { bolt } = this;
    if (may && (this.nextBolt -= dt) <= 0) {
      this.nextBolt = between(BOLT_GAP_S);
      Object.assign(bolt, { age: 0, heard: false });
      // Not in front of the sun's place, nor behind the tip in the corner.
      put(bolt.root, [-7 + Math.random() * 14, 6.6, -10.4]);
    }
    bolt.age += dt;
    const { rise, stay, fade } = BOLT;
    const shown = smooth(clamp01(bolt.age / rise)) * (1 - smooth(clamp01((bolt.age - rise - stay) / fade)));
    bolt.root.visible = !bolt.heard || shown > 0 && bolt.age < rise + stay + fade;
    bolt.material.opacity = bolt.root.visible ? shown : 0;
    this.grey.emissiveIntensity = bolt.root.visible ? shown * 0.08 : 0;
    if (!bolt.heard && bolt.age > RUMBLE_S) {
      bolt.heard = true;
      if (this.visiting && !this.muted) this.audio.effect('thunder');
    }
  }
  /** Gives back the graphics memory that only this sky used. */
  dispose(): void {
    for (const { mesh } of this.falling.values()) {
      mesh.geometry.dispose();
      (mesh.material as THREE.Material).dispose();
      mesh.dispose();
    }
    this.grey.dispose();
    this.bolt.material.dispose();
    this.bolt.root.children.forEach((part) => (part as THREE.Mesh).geometry.dispose());
  }
}
export const asWeather = (name: string | null | undefined): WeatherName | null => WEATHERS.find((one) => one === name) ?? null;
