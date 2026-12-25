import * as THREE from 'three';
import { ball, clamp01 } from './kit';

/** Small soft balls that rise and go: the least a key press ever does. */
export class Sparks {
  readonly root = new THREE.Group();
  private live: { ball: THREE.Mesh; age: number; life: number; size: number; speed: number }[] = [];

  add(at: THREE.Vector3, color: string, count = 1, size = 0.16, life = 1.4, speed = 1.3): void {
    for (let i = 0; i < count; i++) {
      const one = ball(color, 0.01, [at.x + (i - (count - 1) / 2) * size * 2.2, at.y + (i % 2) * size, at.z]);
      one.castShadow = false;
      this.root.add(one);
      this.live.push({ ball: one, age: -i * 0.08, life, size: size * (1 - (i % 3) * 0.2), speed });
    }
    while (this.live.length > 40) this.root.remove(this.live.shift()!.ball);
  }
  update(dt: number): void {
    this.live = this.live.filter((s) => {
      s.age += dt;
      const t = clamp01(s.age / s.life);
      s.ball.scale.setScalar(Math.max(0.001, s.size * Math.sin(Math.PI * Math.min(1, t * 1.05)) ** 0.5));
      if (s.age > 0) s.ball.position.y += s.speed * dt;
      s.ball.position.x += Math.sin(s.age * 4) * dt * 0.2;
      if (t < 1) return true;
      this.root.remove(s.ball);
      return false;
    });
  }
}
