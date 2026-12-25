import * as THREE from 'three';
import { clamp01, ease, smooth } from './kit';
import { way, type Solid } from './steer';
import { openEye, openMouth, type Rig, type Style } from './rig';

const HOP_S = 0.55;

/** Brings a rig to life: it breathes and blinks by itself, and hops, speaks, walks and sleeps on request. */
export class Actor {
  readonly home = new THREE.Vector3();
  facing = 0;
  /** Moves by itself all the time instead of waiting for a key (the pictures in Ord). */
  playful = false;
  /** What to walk round. */
  solids: (() => Solid[]) | null = null;
  private beat = 0;
  private t = Math.random() * 10;
  private hopAt = -1;
  private hopHeight = 0.9;
  private again: [number, number] | null = null;
  private talking = 0;
  private wave = 0;
  private spin = 0;
  private sleepiness = 0;
  private sleepGoal = 0;
  private path: { to: THREE.Vector3; speed: number } | null = null;
  private stride = 0;
  private eating = 0;
  private eyesOpen = 1;
  private rest: { flaps: number[]; legs: THREE.Euler[]; bodyY: number };

  constructor(readonly rig: Rig, readonly style: Style = rig.style ?? 'walk', readonly size = 1) {
    rig.root.scale.setScalar(size);
    rig.body.rotation.order = 'YXZ';
    this.rest = { flaps: rig.flaps.map((f) => f.rotation.z), legs: rig.legs.map((l) => l.rotation.clone()), bodyY: rig.body.position.y };
  }

  at(x: number, y: number, z: number, facing = 0): this {
    this.home.set(x, y, z);
    this.rig.root.position.copy(this.home);
    this.facing = facing;
    this.rig.root.rotation.y = facing;
    return this;
  }
  /** Half of how wide it is, with a little air. */
  get width(): number {
    return this.measure().r;
  }
  /** The ground it takes up: three circles from tail to nose. */
  get body(): Solid[] {
    const { r, long } = this.measure(), { position: { x, z }, rotation: { y } } = this.rig.root;
    return [-1, 0, 1].map((n) => ({ x: x + Math.sin(y) * long * n, z: z + Math.cos(y) * long * n, r }));
  }
  private measured: { r: number; long: number } | null = null;
  private measure(): { r: number; long: number } {
    if (this.measured) return this.measured;
    const { x, z } = new THREE.Box3().setFromObject(this.rig.body.clone(), true).getSize(new THREE.Vector3()).multiplyScalar(this.size / 2);
    return (this.measured = { r: x * 1.1, long: Math.max(0, z - x) });
  }
  get asleep(): boolean {
    return this.sleepGoal > 0;
  }
  get busy(): boolean {
    return this.hopAt >= 0 || this.talking > 0 || this.eating > 0;
  }

  /** `energy` 0 to 1: a lower hop with less crouching first, and another one after a rest if asked again. Quicker
      or closer hops would flash (rule S1, tests/flash.mjs). */
  hop(height = 0.9, energy = 0): void {
    // A hop in progress is not restarted, or a mashed key would freeze it at its first frame.
    if (this.hopAt < 0) this.takeOff(height, energy);
    else if (energy > 0) this.again = [height, energy];
    this.wave = Math.max(this.wave, 1 - energy * 0.7);
    this.spin = 1;
  }
  private takeOff(height: number, energy: number): void {
    this.hopAt = energy * 0.14;
    this.hopHeight = height * (1 - energy * 0.5);
    this.again = null;
  }
  speak(seconds: number): void {
    this.talking = Math.max(this.talking, seconds);
  }
  eat(): void {
    this.eating = 1.8;
  }
  sleep(yes = true): void {
    this.sleepGoal = yes ? 1 : 0;
  }
  walkTo(to: THREE.Vector3, speed: number): void {
    this.path = { to: to.clone(), speed };
  }
  get walking(): boolean {
    return this.path !== null;
  }

  update(dt: number): void {
    const { rig, style } = this;
    this.t += dt;
    const awake = 1 - this.sleepiness;
    this.sleepiness = ease(this.sleepiness, this.sleepGoal, 1.1, dt);
    this.talking = Math.max(0, this.talking - dt);
    this.eating = Math.max(0, this.eating - dt);
    this.wave = ease(this.wave, 0, 1.6, dt);
    this.spin = ease(this.spin, 0, 0.9, dt);
    this.beat += dt * awake * (1 + this.wave * 0.8);
    // Six seconds over and over: a few steps on the spot, a wag of tail and ears, a look around.
    const turnOf = (from: number, to: number): number => {
      const u = ((this.beat % 6) - from) / (to - from);
      return this.playful && u > 0 && u < 1 ? Math.sin(u * Math.PI) * awake : 0;
    };
    const steps = turnOf(0, 2.6), wag = turnOf(2.4, 4.2), gaze = turnOf(4, 6);
    const wave = Math.max(this.wave, wag * 0.75);
    if (this.playful) this.spin = Math.max(this.spin, 0.3 * awake);
    rig.move?.(this.beat, this.wave);

    let turn = this.facing;
    if (this.path) {
      const p = rig.root.position, { to, speed } = this.path;
      const dx = to.x - p.x, dz = to.z - p.z, far = Math.hypot(dx, dz);
      if (far < 0.06) this.path = null;
      else {
        const step = Math.min(far, speed * dt);
        const go = this.solids ? way(p, to, this.width, this.solids()) : { x: dx / far, z: dz / far };
        p.x += go.x * step;
        p.z += go.z * step;
        turn = Math.atan2(go.x, go.z);
        this.stride += dt * speed * 3.4;
      }
    }
    if (this.busy && !this.path) turn = this.facing * 0.25; // look at the child
    const gap = Math.atan2(Math.sin(turn - rig.root.rotation.y), Math.cos(turn - rig.root.rotation.y));
    rig.root.rotation.y += gap * (1 - Math.exp(-6 * dt));

    // Breathing, then a hop: crouch, stretch on the way up, squash on landing.
    const breath = Math.sin(this.t * (1.5 + awake * 0.5)) * (0.012 + this.sleepiness * 0.014);
    let lift = 0, stretch = breath;
    if (this.hopAt >= 0) {
      this.hopAt += dt / HOP_S;
      const h = this.hopAt;
      if (h >= (this.again ? 1.8 : 1.25)) {
        this.hopAt = -1;
        if (this.again) this.takeOff(...this.again);
      }
      else if (h < 0.18) stretch -= 0.14 * Math.sin((h / 0.18) * Math.PI * 0.5);
      else if (h < 1) {
        const u = (h - 0.18) / 0.82;
        lift = 4 * u * (1 - u) * this.hopHeight;
        stretch += 0.13 * Math.cos(u * Math.PI) ** 2 - 0.02;
      } else if (h < 1.25) stretch -= 0.12 * Math.sin(((h - 1) / 0.25) * Math.PI);
    }
    const floating = style === 'float' ? Math.sin(this.t * 1.1) * 0.11 * awake : 0;
    const rattle = style === 'drive' && this.talking > 0 ? Math.sin(this.t * 38) * 0.014 : 0;
    const lying = this.sleepiness * (rig.legs.length === 4 ? Math.max(0, -this.legLength() * 0.72) : 0);
    rig.body.position.y = this.rest.bodyY + lift + floating + rattle - lying +
      (this.path && style === 'walk' ? Math.abs(Math.sin(this.stride)) * 0.07 : 0) +
      (rig.move ? 0 : Math.abs(Math.sin(this.beat * 5)) * 0.1 * steps);
    rig.body.scale.set(1 - stretch * 0.5, 1 + stretch, 1 - stretch * 0.5);
    rig.body.rotation.z = style === 'float' ? Math.sin(this.t * 0.8) * 0.035 : rig.move ? 0 : Math.sin(this.beat * 5) * 0.05 * steps;

    // Legs: walk, or fold away for sleep.
    rig.legs.forEach((leg, i) => {
      const rest = this.rest.legs[i]!;
      const swing = this.path ? Math.sin(this.stride + (i === 0 || i === 3 ? 0 : Math.PI)) * 0.55 : Math.sin(this.beat * 5 + (i === 0 || i === 3 ? 0 : Math.PI)) * 0.4 * steps;
      if (style === 'float') leg.rotation.z = rest.z + Math.sin(this.t * (1.4 + this.wave * 4) + i * 0.9) * (0.1 + wave * 0.16);
      else {
        leg.rotation.x = ease(leg.rotation.x, rest.x + swing, 14, dt);
        if (rig.legs.length === 4) leg.scale.y = 1 - this.sleepiness * 0.72;
      }
    });
    const flick = Math.max(0, Math.sin(this.t * 0.73) - 0.985) * 18;
    rig.flaps.forEach((flap, i) => {
      const side = i % 2 ? 1 : -1;
      const beat = Math.sin(this.t * 13) * wave * 0.32 + (i === 0 ? flick * 0.3 : 0);
      const drift = style === 'float' ? Math.sin(this.t * 1.7) * 0.12 : 0;
      flap.rotation.z = this.rest.flaps[i]! + side * (beat + drift + wave * 0.16);
    });
    rig.tail.rotation[style === 'float' ? 'y' : 'z'] = (Math.sin(this.t * 2) * 0.13 + Math.sin(this.beat * 9) * wave * 0.32) * awake;

    // A moving wheel turns forward: the car faces right, so that is clockwise.
    for (const wheel of rig.wheels) wheel.rotateZ(-dt * this.spin * 12);

    // Eyes close now and then, and for the night.
    const blink = (this.t * 0.31) % 1 < 0.035 ? 1 : 0;
    this.eyesOpen = ease(this.eyesOpen, 1 - Math.max(blink, smooth(this.sleepiness * 2)), 24, dt);
    for (const eye of rig.eyes) openEye(eye, this.eyesOpen);
    const open = this.talking > 0 ? 0.55 + 0.45 * Math.abs(Math.sin(this.t * 7)) : this.eating > 0 ? Math.abs(Math.sin(this.t * 9)) * 0.7 : 0;
    openMouth(rig.mouth, open * clamp01(awake * 1.5));
    if (rig.head !== rig.body) {
      const look = this.eating > 0 ? 0.55 : this.talking > 0 ? -0.2 : Math.sin(this.t * 0.41) * 0.05 + this.sleepiness * 0.4;
      rig.head.rotation.x = ease(rig.head.rotation.x, look, 7, dt);
      rig.head.rotation.y = Math.sin(this.t * 0.29) * 0.16 * awake + Math.sin(this.beat * 2.1) * 0.4 * gaze;
    }
  }
  private legLength(): number {
    const leg = this.rig.legs[0]!;
    return -Math.abs(leg.position.y);
  }
}
