import { type GL, canvasTexture } from './gl';

export type Ctx = CanvasRenderingContext2D;
export interface Frame {
  u0: number;
  v0: number;
  u1: number;
  v1: number;
  /** Size in cells and the point that sits on the position, 0..1. */
  w: number;
  h: number;
  ax: number;
  ay: number;
}

/**
 * Artwork drawn in code onto one sheet. Every frame has two layers: "glass", which is
 * tinted per lantern and glows, and "ink", which keeps its own colours and is lit.
 */
export class Atlas {
  private x = 0;
  private y = 0;
  private row = 0;
  private glass: HTMLCanvasElement;
  private ink: HTMLCanvasElement;
  glassTex!: WebGLTexture;
  inkTex!: WebGLTexture;

  constructor(
    readonly size: number,
    /** Pixels per cell. */
    readonly scale: number,
  ) {
    this.glass = document.createElement('canvas');
    this.ink = document.createElement('canvas');
    for (const c of [this.glass, this.ink]) c.width = c.height = size;
  }

  /** `draw` works in cells with the origin at the anchor. */
  add(w: number, h: number, ax: number, ay: number, draw: (glass: Ctx, ink: Ctx) => void): Frame {
    const pw = Math.ceil(w * this.scale);
    const ph = Math.ceil(h * this.scale);
    if (this.x + pw > this.size) {
      this.x = 0;
      this.y += this.row + 4;
      this.row = 0;
    }
    if (this.y + ph > this.size) throw new Error('Atlas is full');
    const ctxs = [this.glass, this.ink].map((c) => {
      const g = c.getContext('2d')!;
      g.save();
      g.beginPath();
      g.rect(this.x, this.y, pw, ph);
      g.clip();
      g.translate(this.x + pw * ax, this.y + ph * ay);
      g.scale(this.scale, this.scale);
      g.lineCap = g.lineJoin = 'round';
      return g;
    });
    draw(ctxs[0]!, ctxs[1]!);
    for (const g of ctxs) g.restore();
    const s = this.size;
    const f = { u0: this.x / s, v0: this.y / s, u1: (this.x + pw) / s, v1: (this.y + ph) / s, w, h, ax, ay };
    this.x += pw + 4;
    this.row = Math.max(this.row, ph);
    return f;
  }

  upload(gl: GL): void {
    this.glassTex = canvasTexture(gl, this.glass, gl.CLAMP_TO_EDGE);
    this.inkTex = canvasTexture(gl, this.ink, gl.CLAMP_TO_EDGE);
    // The card has its own copy now.
    for (const c of [this.glass, this.ink]) c.width = c.height = 0;
  }
}
