/** Radians for each pixel the finger moves: across the touchpad is about half a turn. */
const PER_PIXEL = 0.005;
/** Trees and vehicles that sweep past are light and dark in turn: at 0.9 that counts as flashing in
    tests/flash.mjs, at 0.6 it is close to the limit (rules V7 and S1). */
const TOP_SPEED = 0.5;
const HOME_SPEED = 0.4;
/** How far ahead of the world the finger can get, so that it stops soon after the finger does. */
const AHEAD = 0.5;
/** Left alone, the world turns its face back. */
const HOME_AFTER_S = 6;
/** From the ordinary view to almost straight down. Never lower: there is nothing to see under the ground. */
const TOP_TILT = 1.15;

const clamp = (x: number, low: number, high: number): number => Math.max(low, Math.min(high, x));

/** Turns the world with the touchpad: sideways round, and up and down to see it from above. */
export class Turn {
  angle = 0;
  /** How much higher than usual it is seen from, in radians. */
  tilt = 0;
  private wanted = { angle: 0, tilt: 0 };
  private idle = 0;

  push(x: number, y: number): void {
    const { wanted } = this;
    wanted.angle = clamp(wanted.angle + x * PER_PIXEL, this.angle - AHEAD, this.angle + AHEAD);
    wanted.tilt = clamp(clamp(wanted.tilt + y * PER_PIXEL, this.tilt - AHEAD, this.tilt + AHEAD), 0, TOP_TILT);
    this.idle = 0;
  }
  /** Back to the front by the shortest way. */
  home(): void {
    this.idle = HOME_AFTER_S;
  }
  /** True while it moves. */
  update(dt: number): boolean {
    this.idle += dt;
    const home = this.idle >= HOME_AFTER_S;
    if (home) this.wanted = { angle: Math.round(this.angle / (Math.PI * 2)) * Math.PI * 2, tilt: 0 };
    const x = this.wanted.angle - this.angle, y = this.wanted.tilt - this.tilt, rest = Math.hypot(x, y);
    if (rest < 0.0005) {
      Object.assign(this, this.wanted);
      return false;
    }
    // One limit for both together, so that a slanting stroke is no faster.
    const step = Math.min((home ? HOME_SPEED : TOP_SPEED) * dt, rest * (1 - Math.exp(-dt * (home ? 1.6 : 7)))) / rest;
    this.angle += x * step;
    this.tilt += y * step;
    return true;
  }
}
