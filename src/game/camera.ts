import type { Camera } from '../render/renderer';
import type { LevelDef } from '../sim/types';

/** The row of a level that should sit just above the controls. */
const FLOOR = 238;

/** Where we are looking. Works in CSS pixels; the renderer multiplies by the device ratio. */
export class View {
  x = 0;
  y = 0;
  zoom = 3;
  private fit = 3;
  private w = 1;
  private h = 1;
  private dock = 0;
  private def?: LevelDef;
  private glide?: { x0: number; x1: number; t: number; dur: number };
  /** Off once the player moves the view by hand. */
  auto = true;
  /** Shifts the action sideways, as a share of the width, to leave room for a title. */
  bias = 0;

  resize(w: number, h: number, dock: number): void {
    const near = this.zoom / this.fit;
    this.w = w;
    this.h = h;
    this.dock = dock;
    this.fit = Math.max(1.2, Math.min((h - dock) / (FLOOR + 2), w / 195));
    if (this.def) this.fit = Math.max(this.fit, w / this.def.size[0]);
    this.zoom = this.fit * (Number.isFinite(near) && near > 0 ? near : 1);
    this.clamp();
  }

  load(def: LevelDef, calm: boolean): void {
    this.def = def;
    this.zoom = this.fit;
    this.auto = true;
    this.resize(this.w, this.h, this.dock);
    this.zoom = this.fit;
    this.y = FLOOR;
    this.x = def.hearths[0]!.x;
    this.clamp();
    const x0 = this.x;
    this.x = def.hatches[0]!.x - (this.w / this.zoom) * this.bias;
    this.clamp();
    // Show the way home first, then travel back to the start.
    if (!calm && Math.abs(x0 - this.x) > 12) this.glide = { x0, x1: this.x, t: 0, dur: 1.5 };
    else this.glide = undefined;
    if (this.glide) this.x = x0;
  }

  /** Glide to a place, unless the player is looking around by hand. */
  goTo(x: number): void {
    if (this.auto) this.glide = { x0: this.x, x1: x, t: 0.45, dur: 0.8 };
  }

  pan(dx: number, dy: number): void {
    this.glide = undefined;
    this.auto = false;
    this.x -= dx / this.zoom;
    this.y -= dy / this.zoom;
    this.clamp();
  }
  zoomAt(px: number, py: number, factor: number): void {
    this.glide = undefined;
    const before = this.toCell(px, py);
    this.zoom = Math.max(this.fit * 0.8, Math.min(this.fit * 3, this.zoom * factor));
    const after = this.toCell(px, py);
    this.x += before.x - after.x;
    this.y += before.y - after.y;
    this.clamp();
  }

  update(dt: number, focus: number | null): void {
    if (this.glide) {
      const g = this.glide;
      g.t += dt;
      const k = Math.min(1, Math.max(0, g.t - 0.45) / g.dur);
      this.x = g.x0 + (g.x1 - g.x0) * (k * k * (3 - 2 * k));
      if (k >= 1) this.glide = undefined;
    } else if (this.auto && focus !== null) {
      // Leave the middle of the screen alone, so aiming is never a moving target for long.
      const slack = (this.w / this.zoom) * 0.16;
      const off = focus - (this.w / this.zoom) * this.bias - this.x;
      if (Math.abs(off) > slack) this.x += (off - Math.sign(off) * slack) * Math.min(1, dt * 1.4);
    }
    this.clamp();
  }

  private clamp(): void {
    if (!this.def) return;
    const half = this.w / 2 / this.zoom;
    const [w] = this.def.size;
    const room = half * 2 * this.bias;
    this.x = half * 2 >= w + room ? w / 2 - room / 2 : Math.max(half - room, Math.min(w - half, this.x));
    // Lowest view: the floor sits on top of the controls. Highest: the top edge is in sight.
    const low = FLOOR - (this.h / 2 - this.dock) / this.zoom;
    const high = this.h / 2 / this.zoom - 24;
    this.y = Math.max(Math.min(low, high), Math.min(low, this.y));
  }

  toCell(px: number, py: number): { x: number; y: number } {
    return { x: this.x + (px - this.w / 2) / this.zoom, y: this.y + (py - this.h / 2) / this.zoom };
  }
  toScreen(x: number, y: number): { x: number; y: number } {
    return { x: (x - this.x) * this.zoom + this.w / 2, y: (y - this.y) * this.zoom + this.h / 2 };
  }
  camera(ratio: number): Camera {
    return { x: this.x, y: this.y, zoom: this.zoom * ratio };
  }
}
