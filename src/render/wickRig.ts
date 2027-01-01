import type { Ctx } from './atlas';

/**
 * The wick: a moth in its own wings, with a lantern where its heart is.
 * Everything is in cells, facing right, with the feet at 0,0.
 */
export type Pt = [x: number, y: number];
/** A foot: where it would stand flat, and its turn. Above 0 the heel lifts off the toe, below 0 the toe lifts off the heel. */
export type Foot = [x: number, y: number, turn?: number];

/** The near wing folded down the back: its back corner, its front corner, and how much the hem ripples. */
export interface Cloak {
  tail: Pt;
  front: Pt;
  ripple?: number;
}
export interface Wing {
  /** The leading corner, the trailing corner, and where the edge comes back to the body. */
  tip: Pt;
  end: Pt;
  hem: Pt;
  /** 0: one smooth edge. Higher: a fore wing and a hind wing. */
  notch?: number;
  /** 0: the dark outside. 1: the inside, with the lantern shining through. */
  lit?: number;
  /** Size of the eye spot. */
  spot?: number;
  /** Only the cloth, without the pattern. */
  plain?: boolean;
}
export interface Pose {
  x?: number;
  y?: number;
  /** Lean from the hips. */
  rot?: number;
  /** Shift and tilt of the head on top of the lean. */
  head?: [x: number, y: number, rot: number];
  eyes?: 'open' | 'shut' | 'wide' | 'happy' | 'up' | 'down';
  /** How far the feathers fold back, far one first. Negative: they swing forward. */
  feathers?: [number, number];
  feet?: [far: Foot, near: Foot];
  /** A hand that is left out stays under the wing. */
  hands?: [far: Pt | null, near: Pt | null];
  /** Open wings, drawn behind the body. Far wing first. */
  wings?: [far: Wing | null, near: Wing | null];
  /** Drawn in front of the body. */
  cloak?: Cloak;
  tool?: { kind: 'pick' | 'spade' | 'strip'; at: Pt; rot: number };
  /** 0..1, how far the light has gone out. */
  dim?: number;
  /** Size of the lantern, 1 as a rule. */
  swell?: number;
}

const TAU = Math.PI * 2;
/** Night blues, dark to light. */
const N = ['#12143a', '#242a63', '#3f4a94', '#7483d0', '#cfd7fb'] as const;
const HIP: Pt = [0.2, -4.5];
const SHOULDER: Pt = [0.5, -8.4];
const NECK: Pt = [0.9, -8.7];
const HEART: Pt = [1, -5.9];
const THIGH = 2.6;
const SHIN = 2.5;
/** The ankle's height over the ground. */
const SOLE = 0.78;

const mix = (a: Pt, b: Pt, t: number): Pt => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
const alpha = (hex: string, a: number) => hex + Math.round(Math.max(0, Math.min(1, a)) * 255).toString(16).padStart(2, '0');
const grey = (v: number, a = 1) => `rgba(${[v, v, v].map((n) => Math.round(Math.max(0, Math.min(1, n)) * 255)).join()},${a})`;

/** Draws on both layers at once: ink keeps its colours, glass takes the colour of the job and shines. */
class Pen {
  constructor(
    readonly glass: Ctx,
    readonly ink: Ctx,
  ) {}
  within(x: number, y: number, rot: number, scale: number, draw: () => void): void {
    for (const g of [this.glass, this.ink]) {
      g.save();
      g.translate(x, y);
      g.rotate(rot);
      g.scale(scale, scale);
    }
    draw();
    for (const g of [this.glass, this.ink]) g.restore();
  }
  fill(p: Path2D, paint: string | CanvasGradient): void {
    this.ink.fillStyle = paint;
    this.ink.fill(p);
  }
  line(p: Path2D, paint: string, width: number): void {
    this.ink.strokeStyle = paint;
    this.ink.lineWidth = width;
    this.ink.stroke(p);
  }
  /** Opens the ink by `open` and lights what is behind it. */
  shine(p: Path2D, paint: string | CanvasGradient, open = 1): void {
    this.ink.globalCompositeOperation = 'destination-out';
    this.ink.fillStyle = `rgba(0,0,0,${open})`;
    this.ink.fill(p);
    this.ink.globalCompositeOperation = 'source-over';
    this.glass.fillStyle = paint;
    this.glass.fill(p);
  }
  shineLine(p: Path2D, v: number, width: number, open = 1): void {
    this.ink.globalCompositeOperation = 'destination-out';
    this.line(p, `rgba(0,0,0,${open})`, width);
    this.ink.globalCompositeOperation = 'source-over';
    this.glass.strokeStyle = grey(v);
    this.glass.lineWidth = width;
    this.glass.stroke(p);
  }
}

const ellipse = (x: number, y: number, rx: number, ry: number, rot = 0): Path2D => {
  const p = new Path2D();
  p.ellipse(x, y, rx, ry, rot, 0, TAU);
  return p;
};

/** Two bones that reach their target. `bend` 1 puts the joint in front, -1 behind. */
function joint(a: Pt, b: Pt, l1: number, l2: number, bend: number): Pt {
  const d = Math.min(Math.hypot(b[0] - a[0], b[1] - a[1]), (l1 + l2) * 0.999);
  const t = Math.atan2(b[1] - a[1], b[0] - a[0]);
  const q = Math.acos(Math.max(-1, Math.min(1, (l1 * l1 + d * d - l2 * l2) / (2 * l1 * d || 1))));
  return [a[0] + l1 * Math.cos(t - q * bend), a[1] + l1 * Math.sin(t - q * bend)];
}

function limb(pen: Pen, a: Pt, j: Pt, b: Pt, w0: number, w1: number, color: string): void {
  const seg = (p: Pt, q: Pt, wp: number, wq: number) => {
    const t = Math.atan2(q[1] - p[1], q[0] - p[0]);
    const s = new Path2D();
    s.arc(p[0], p[1], wp / 2, t + Math.PI / 2, t - Math.PI / 2);
    s.arc(q[0], q[1], wq / 2, t - Math.PI / 2, t + Math.PI / 2);
    s.closePath();
    pen.fill(s, color);
  };
  seg(a, j, w0, (w0 + w1) / 2);
  seg(j, b, (w0 + w1) / 2, w1);
}

function leg(pen: Pen, hip: Pt, [x, y, turn = 0]: Foot, near: boolean): void {
  const skin = near ? '#a9b5ee' : N[2];
  const pivot = turn > 0 ? 2.1 : -0.6;
  const ankle: Pt = [x + pivot - pivot * Math.cos(turn) + SOLE * Math.sin(turn), y - pivot * Math.sin(turn) - SOLE * Math.cos(turn)];
  // Knees point forward, and never through the floor.
  let knee = joint(hip, ankle, THIGH, SHIN, 1);
  if (knee[1] > ankle[1]) knee = joint(hip, ankle, THIGH, SHIN, -1);
  limb(pen, hip, knee, ankle, 1.05, 0.62, skin);
  pen.within(ankle[0], ankle[1], turn, 1, () => {
    const shoe = new Path2D('M-.55,-.5 L.45,-.5 C.7,.05 1.5,.15 2.1,.78 L-.62,.78 Z');
    pen.fill(shoe, near ? '#eef1ff' : '#5b68b6');
  });
}

function arm(pen: Pen, from: Pt, to: Pt, near: boolean): void {
  const skin = near ? '#dfe4ff' : N[3];
  const e = joint(from, to, 2.3, 2.4, -1);
  limb(pen, from, e, to, 0.9, 0.7, alpha(N[0], 0.45));
  limb(pen, from, e, to, 0.7, 0.5, skin);
  pen.fill(ellipse(to[0], to[1], 0.62, 0.62), N[0]);
  pen.fill(ellipse(to[0], to[1], 0.48, 0.48), near ? '#fff' : N[4]);
}

function wing(pen: Pen, root: Pt, w: Wing, heart: Pt, near: boolean, power: number): void {
  const { tip, end, hem } = w;
  const lit = w.lit ?? 0;
  const centre = mix(mix(root, tip, 0.5), mix(end, hem, 0.5), 0.5);
  const notch = mix(mix(tip, end, 0.52), root, w.notch ?? 0);
  // A curve from a to b that swells away from the middle of the wing.
  const bow = (p: Path2D, a: Pt, b: Pt, by: number) => {
    const m = mix(a, b, 0.5);
    const d = Math.hypot(m[0] - centre[0], m[1] - centre[1]) || 1;
    const k = (by * Math.hypot(b[0] - a[0], b[1] - a[1])) / d;
    p.quadraticCurveTo(m[0] + (m[0] - centre[0]) * k, m[1] + (m[1] - centre[1]) * k, b[0], b[1]);
  };
  const outline = (t: number): Path2D => {
    const at = (q: Pt) => mix(root, q, t);
    const p = new Path2D();
    p.moveTo(...root);
    bow(p, root, at(tip), 0.3 * t);
    bow(p, at(tip), at(notch), 0.16);
    bow(p, at(notch), at(end), 0.24);
    bow(p, at(end), at(hem), 0.16);
    p.closePath();
    return p;
  };
  const shape = outline(1);
  const reach = Math.max(...[tip, end, hem].map((q) => Math.hypot(q[0] - root[0], q[1] - root[1])));

  pen.line(shape, alpha(N[0], 0.5), 0.45);
  const through = pen.glass.createRadialGradient(...heart, 0.5, ...heart, reach * 1.05);
  through.addColorStop(0, grey(0.95 * power));
  through.addColorStop(0.45, grey((0.62 + 0.2 * lit) * power));
  through.addColorStop(1, grey((0.34 + 0.3 * lit) * power));
  pen.shine(shape, through);
  const cloth = pen.ink.createLinearGradient(...root, ...mix(tip, end, 0.6));
  const a = near ? 1 : 0.88;
  cloth.addColorStop(0, alpha(lit ? N[1] : N[2], a * (0.97 - 0.5 * lit)));
  cloth.addColorStop(0.45, alpha(N[1], a * (0.88 - 0.5 * lit)));
  cloth.addColorStop(1, alpha(N[1], a * (0.62 - 0.28 * lit)));
  pen.fill(shape, cloth);

  if (w.plain) return pen.shineLine(shape, 0.9 * power, 0.3, 0.9);
  // Veins run from the shoulder to the edge.
  for (const q of [mix(tip, notch, 0.5), notch, mix(notch, end, 0.5), end, mix(end, hem, 0.45)]) {
    const v = new Path2D();
    v.moveTo(...mix(root, q, 0.18));
    v.quadraticCurveTo(...mix(mix(root, q, 0.55), centre, 0.18), ...mix(root, q, 0.97));
    pen.line(v, alpha(lit ? N[0] : N[3], lit ? 0.5 : 0.38), 0.17);
  }
  // Two bands of light follow the edge.
  pen.ink.save();
  pen.glass.save();
  pen.ink.clip(shape);
  pen.glass.clip(shape);
  const band = (t: number, v: number, width: number) => {
    const at = (q: Pt) => mix(root, q, t);
    const p = new Path2D();
    p.moveTo(...at(tip));
    bow(p, at(tip), at(notch), 0.16);
    bow(p, at(notch), at(end), 0.24);
    bow(p, at(end), at(hem), 0.16);
    pen.shineLine(p, v * power, width, 0.95);
  };
  band(0.86, 1, 0.5);
  band(0.74, 0.8, 0.22);
  pen.glass.restore();
  pen.ink.restore();
  pen.shineLine(shape, 0.85 * power, 0.24, near ? 0.9 : 0.6);

  spot(pen, mix(root, mix(tip, end, 0.45), 0.6), w.spot ?? 1, power);
}

function cloak(pen: Pen, root: Pt, w: Cloak, heart: Pt, power: number): void {
  const { tail, front } = w;
  const wave = w.ripple ?? 0;
  const hem = (p: Path2D, a: Pt, b: Pt, k: number) =>
    p.bezierCurveTo(a[0] + (b[0] - a[0]) * 0.36, a[1] + (b[1] - a[1]) * 0.36 - (0.75 + wave) * k, a[0] + (b[0] - a[0]) * 0.62, a[1] + (b[1] - a[1]) * 0.62 + (1.15 - wave) * k, b[0], b[1]);
  const shape = new Path2D();
  shape.moveTo(root[0] + 0.6, root[1]);
  shape.lineTo(root[0] - 1.9, root[1] + 0.4);
  shape.bezierCurveTo(root[0] - 2.8, root[1] + 2.6, tail[0] + 2.1, tail[1] - 1.5, tail[0], tail[1]);
  hem(shape, tail, front, 1);
  shape.quadraticCurveTo(front[0] - 0.55, (front[1] + root[1]) / 2, root[0] + 0.6, root[1]);
  shape.closePath();

  const through = pen.glass.createRadialGradient(...heart, 0.5, ...heart, 7.5);
  through.addColorStop(0, grey(power));
  through.addColorStop(1, grey(0.3 * power));
  pen.shine(shape, through);
  const cloth = pen.ink.createLinearGradient(root[0] - 2.4, root[1], front[0], front[1]);
  cloth.addColorStop(0, '#2c3374');
  cloth.addColorStop(0.35, '#1c2058');
  cloth.addColorStop(1, '#12143af4');
  pen.fill(shape, cloth);

  pen.ink.save();
  pen.glass.save();
  pen.ink.clip(shape);
  pen.glass.clip(shape);
  const eye: Pt = [mix(root, mix(tail, front, 0.45), 0.56)[0] - 0.25, root[1] + (Math.min(tail[1], front[1]) - root[1]) * 0.56];
  // Veins fan out from the eye spot, the hem has one line of light and one of dusk.
  for (let i = 0; i < 6; i++) {
    const v = new Path2D();
    v.moveTo(...eye);
    v.lineTo(...mix(mix(tail, front, 0.14 + i * 0.15), eye, -0.1));
    pen.line(v, alpha(N[3], 0.22), 0.14);
  }
  const line = (t: number): Path2D => {
    const p = new Path2D();
    const a = mix(root, tail, t);
    a[0] -= 1;
    p.moveTo(...a);
    hem(p, a, mix([root[0] + 0.6, root[1]], front, t), 0.9);
    return p;
  };
  pen.shineLine(line(0.86), power, 0.5);
  // Moonlight down the back.
  const back = new Path2D();
  back.moveTo(root[0] - 1.9, root[1] + 0.4);
  back.bezierCurveTo(root[0] - 2.8, root[1] + 2.6, tail[0] + 2.1, tail[1] - 1.5, tail[0], tail[1]);
  pen.line(back, alpha(N[3], 0.7), 0.42);
  pen.glass.restore();
  pen.ink.restore();
  spot(pen, eye, 0.88, power);
}

/** The eye on a wing, that watches whoever comes too close. */
function spot(pen: Pen, [x, y]: Pt, r: number, power: number): void {
  pen.fill(ellipse(x, y, 1.42 * r, 1.58 * r), N[4]);
  pen.shine(ellipse(x, y, 1.18 * r, 1.34 * r), grey(0.72 * power));
  pen.shine(ellipse(x, y, 0.88 * r, 1.04 * r), grey(power));
  pen.fill(ellipse(x + 0.1 * r, y, 0.52 * r, 0.68 * r), N[0]);
  pen.fill(ellipse(x + 0.26 * r, y - 0.26 * r, 0.19 * r, 0.23 * r), '#fff');
}

function lantern(pen: Pen, power: number, swell: number): void {
  pen.within(HEART[0], HEART[1], 0, swell, () => {
    const pane = new Path2D('M-1.15,-2.35 C-2.25,-1.2 -2.25,1.2 -1,2.35 L1.1,2.35 C2.35,1.2 2.35,-1.2 1.25,-2.35 Z');
    pen.line(pane, N[0], 0.6);
    const g = pen.glass.createRadialGradient(0.1, 0.3, 0.2, 0.1, 0, 2.7);
    g.addColorStop(0, grey(0.95 * power));
    g.addColorStop(0.55, grey(0.76 * power));
    g.addColorStop(1, grey(0.6 * power));
    pen.shine(pane, g);
    const flame = new Path2D('M.1,1.75 C-1,1.5 -.85,.3 -.2,-.35 C0,-.75 .1,-1.1 .05,-1.7 C.95,-.9 1.45,.2 1.1,1 C.9,1.55 .5,1.75 .1,1.75 Z');
    pen.glass.fillStyle = grey(1);
    pen.glass.fill(flame);
    pen.fill(flame, alpha('#fffbe8', 0.6 * power));
    const bars = new Path2D('M-.95,-2.3 C-1.45,-1 -1.45,1 -.8,2.3 M1.05,-2.3 C1.6,-1 1.6,1 .9,2.3 M-1.95,0 Q.1,.55 2.1,0');
    pen.line(bars, N[1], 0.24);
    const cap = new Path2D();
    cap.roundRect(-1.4, 2.05, 2.95, 0.72, 0.28);
    pen.fill(cap, N[2]);
    pen.shine(new Path2D('M.08,1.95 l.38,.46 l-.38,.46 l-.38,-.46 Z'), grey(power));
  });
}

/** One antenna, curling outwards: back for the near one, forward for the far one. */
function feather(pen: Pen, x: number, y: number, rot: number, near: boolean): void {
  pen.within(x, y, rot, 1, () => {
    if (!near) for (const g of [pen.glass, pen.ink]) g.scale(-1, 1);
    const c = near ? N[4] : '#8b98e2';
    const at = (t: number): Pt => [-0.5 * t - 2.9 * t * t * t, -5 * t + 1.1 * t * t * t];
    const comb = new Path2D();
    const leaf: Pt[] = [];
    for (let i = 0; i <= 8; i++) {
      const t = i / 8;
      const [px, py] = at(t);
      const [qx, qy] = at(t + 0.02);
      const n = Math.hypot(qx - px, qy - py);
      const [ux, uy] = [(qx - px) / n, (qy - py) / n];
      const l = 0.95 * Math.sin(Math.PI * Math.pow(0.06 + t * 0.94, 0.7));
      const side = (d: number): Pt => [px + (uy * d + ux * 0.55) * l, py + (-ux * d + uy * 0.55) * l];
      leaf.push(side(1));
      leaf.unshift(side(-1));
      if (i) comb.lineTo(px, py);
      else comb.moveTo(px, py);
      if (i % 8 === 0) continue;
      comb.moveTo(...side(1));
      comb.lineTo(px, py);
      comb.lineTo(...side(-1));
      comb.moveTo(px, py);
    }
    const shape = new Path2D();
    leaf.forEach((q, i) => (i ? shape.lineTo(...q) : shape.moveTo(...q)));
    pen.fill(shape, alpha(c, 0.18));
    pen.line(comb, c, 0.25);
  });
}

function head(pen: Pen, p: Pose, power: number): void {
  const [far, near] = p.feathers ?? [0, 0];
  feather(pen, 1.9, -3.8, 0.42 - far, false);
  pen.fill(new Path2D('M-1.5,-3.9 C-3.9,-2.3 -3.3,.7 -.7,1.25 L1.2,.8 Z'), N[1]);
  const mask = new Path2D('M-1.75,-3.55 C-2.95,-2 -2.4,.3 .45,1.25 C3.2,.5 3.85,-1.8 2.65,-3.55 C1.5,-4.6 -.55,-4.6 -1.75,-3.55 Z');
  pen.line(mask, alpha(N[0], 0.4), 0.32);
  // A little of the light comes through the mask, so a face is never lost in the dark.
  pen.shine(mask, grey(0.8 * Math.max(0.45, power)));
  const white = pen.ink.createLinearGradient(-1.5, -4, 1.6, 1.2);
  white.addColorStop(0, 'rgba(255,255,255,.96)');
  white.addColorStop(0.62, 'rgba(240,242,255,.95)');
  white.addColorStop(1, 'rgba(204,206,246,.8)');
  pen.fill(mask, white);

  const eyes = p.eyes ?? 'open';
  for (const [x, k, lean] of [[-0.45, 1.05, 0.2], [1.95, 0.88, -0.2]] as const) {
    if (eyes === 'happy' || eyes === 'shut') {
      const arc = new Path2D();
      const up = eyes === 'happy';
      arc.moveTo(x - 0.72 * k, -1.35 + (up ? 0.3 : -0.1));
      arc.quadraticCurveTo(x, -1.35 + (up ? -0.95 : 0.7), x + 0.72 * k, -1.35 + (up ? 0.3 : -0.1));
      pen.line(arc, N[0], 0.42);
      continue;
    }
    const big = eyes === 'wide' ? 1.18 : 1;
    const look = eyes === 'up' ? -0.35 : eyes === 'down' ? 0.35 : 0;
    pen.within(x, -1.45 + look * 0.5, lean, big, () => {
      pen.fill(ellipse(0, 0, 0.78 * k, 1.16), N[0]);
      pen.shine(ellipse(0, 0.56 + look * 0.3, 0.46 * k, 0.34), grey(power), 0.95);
      pen.fill(ellipse(0.2 * k, -0.48 + look * 0.6, 0.27 * k, 0.34), '#fff');
    });
  }
  pen.shine(new Path2D('M.6,-4.15 l.46,.75 l-.46,.95 l-.46,-.95 Z'), grey(power));
  feather(pen, -1, -3.7, -0.12 - near, true);
}

function collar(pen: Pen): void {
  const [x, y] = NECK;
  const fur = new Path2D();
  fur.moveTo(x - 2.5, y - 0.3);
  const n = 11;
  for (let i = 0; i <= n * 2; i++) {
    const a = Math.PI * (1.06 - (i / (n * 2)) * 1.12);
    const r = i % 2 ? [3.35, 2.15] : [2.5, 1.35];
    fur.lineTo(x + Math.cos(a) * r[0]!, y + 0.1 + Math.sin(a) * r[1]!);
  }
  fur.lineTo(x + 1.6, y - 1);
  fur.lineTo(x - 1.4, y - 1);
  fur.closePath();
  const g = pen.ink.createLinearGradient(0, y - 1, 0, y + 2.2);
  g.addColorStop(0, N[4]);
  g.addColorStop(1, '#8c97dd');
  pen.fill(fur, g);
}

function tool(pen: Pen, t: NonNullable<Pose['tool']>): void {
  pen.within(t.at[0], t.at[1], t.rot, 1, () => {
    if (t.kind === 'strip') {
      const s = new Path2D();
      s.roundRect(-0.5, -0.6, 7, 1.3, 0.2);
      pen.fill(s, '#ffdf9e');
      return pen.line(s, N[0], 0.25);
    }
    const shaft = new Path2D('M-1.2,0 L4.4,0');
    pen.line(shaft, N[0], 0.95);
    pen.line(shaft, '#c98a5a', 0.55);
    const blade = new Path2D(t.kind === 'pick' ? 'M3.5,-2.9 Q6.1,0 3.5,2.9 Q4.6,0 3.5,-2.9 Z' : 'M3.6,-1.25 L5.6,-1.25 Q7.4,0 5.6,1.25 L3.6,1.25 Z');
    pen.fill(blade, '#eef2fa');
    pen.line(blade, N[0], 0.3);
  });
}

export function drawWick(glass: Ctx, ink: Ctx, p: Pose): void {
  const pen = new Pen(glass, ink);
  const rot = p.rot ?? 0;
  const [dx, dy] = [p.x ?? 0, p.y ?? 0];
  const power = 1 - (p.dim ?? 0) * 0.8;
  // From the body, which leans at the hips, to the level.
  const body = ([x, y]: Pt): Pt => {
    const [u, v] = [x - HIP[0], y - HIP[1]];
    return [HIP[0] + dx + u * Math.cos(rot) - v * Math.sin(rot), HIP[1] + dy + u * Math.sin(rot) + v * Math.cos(rot)];
  };
  const within = (draw: () => void) => pen.within(HIP[0] + dx, HIP[1] + dy, rot, 1, () => pen.within(-HIP[0], -HIP[1], 0, 1, draw));
  const heart = body(HEART);
  const [farWing, nearWing] = p.wings ?? [null, null];
  const [farHand, nearHand] = p.hands ?? [null, null];
  const [farFoot, nearFoot] = p.feet ?? [[1.9, 0], [-0.9, 0]];

  if (farWing) wing(pen, body([SHOULDER[0] + 0.7, SHOULDER[1]]), farWing, heart, false, power);
  if (nearWing) wing(pen, body(SHOULDER), nearWing, heart, true, power);
  if (farHand) arm(pen, body([2, -7.6]), farHand, false);
  leg(pen, body([0.95, -4.3]), farFoot, false);
  leg(pen, body([0, -4.3]), nearFoot, true);
  within(() => lantern(pen, power, p.swell ?? 1));
  if (p.tool) tool(pen, p.tool);
  if (p.cloak) cloak(pen, body(SHOULDER), p.cloak, heart, power);
  if (nearHand) arm(pen, body([-0.5, -7.5]), nearHand, true);
  within(() => {
    collar(pen);
    const [hx, hy, hr] = p.head ?? [0, 0, 0];
    pen.within(NECK[0] + hx, NECK[1] + hy, hr, 1, () => head(pen, p, power));
  });
}
