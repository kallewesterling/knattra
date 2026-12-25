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

/** Turns the world with the touchpad. */
export class Turn {
  angle = 0;
  private wanted = 0;
  private idle = 0;

  push(pixels: number): void {
    const to = this.wanted + pixels * PER_PIXEL;
    this.wanted = Math.max(this.angle - AHEAD, Math.min(this.angle + AHEAD, to));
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
    if (home) this.wanted = Math.round(this.angle / (Math.PI * 2)) * Math.PI * 2;
    const rest = this.wanted - this.angle;
    if (Math.abs(rest) < 0.0005) {
      this.angle = this.wanted;
      return false;
    }
    const top = (home ? HOME_SPEED : TOP_SPEED) * dt;
    this.angle += Math.max(-top, Math.min(top, rest * (1 - Math.exp(-dt * (home ? 1.6 : 7)))));
    return true;
  }
}
