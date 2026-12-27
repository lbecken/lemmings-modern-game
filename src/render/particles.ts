import type { Frame } from './atlas';
import type { Batch } from './batch';
import type { RGB } from './palette';

export interface Particle {
  f: Frame;
  x: number;
  y: number;
  vx: number;
  vy: number;
  /** Pull per second, and how quickly it slows down. */
  g: number;
  drag: number;
  rot: number;
  spin: number;
  life: number;
  age: number;
  s0: number;
  s1: number;
  tint: RGB;
  alpha: number;
  glow: number;
  flat: number;
  /** Paper flutters from side to side as it falls. */
  flutter: number;
  add: boolean;
  /** A point to be drawn towards, for sparks flying home. */
  to?: { x: number; y: number };
}

const MAX = 2600;

export class Particles {
  private list: Particle[] = [];

  emit(p: Partial<Particle> & { f: Frame; x: number; y: number; life: number }): void {
    if (this.list.length >= MAX) this.list.shift();
    this.list.push({ vx: 0, vy: 0, g: 0, drag: 0, rot: 0, spin: 0, age: 0, s0: 1, s1: 1, tint: [1, 1, 1], alpha: 1, glow: 1, flat: 0.5, flutter: 0, add: false, ...p });
  }

  clear(): void {
    this.list = [];
  }

  update(dt: number): void {
    for (const p of this.list) {
      p.age += dt;
      if (p.to) {
        const k = Math.min(1, p.age / p.life);
        p.vx += (p.to.x - p.x) * dt * 26 * k;
        p.vy += (p.to.y - p.y) * dt * 26 * k;
      }
      const slow = Math.exp(-p.drag * dt);
      p.vx *= slow;
      p.vy = p.vy * slow + p.g * dt;
      p.x += (p.vx + Math.sin(p.age * 7 + p.rot) * p.flutter) * dt;
      p.y += p.vy * dt;
      p.rot += p.spin * dt;
    }
    this.list = this.list.filter((p) => p.age < p.life);
  }

  draw(b: Batch, add: boolean): void {
    for (const p of this.list) {
      if (p.add !== add) continue;
      const k = p.age / p.life;
      const fade = Math.min(1, (1 - k) * 2.4);
      b.add(p.f, p.x, p.y, {
        scale: p.s0 + (p.s1 - p.s0) * (1 - (1 - k) * (1 - k)),
        sy: p.flutter ? 0.35 + 0.65 * Math.abs(Math.cos(p.age * 6 + p.rot)) : 1,
        rot: p.rot,
        tint: p.tint,
        alpha: p.alpha * fade,
        glow: p.glow,
        flat: p.flat,
      });
    }
  }
}
