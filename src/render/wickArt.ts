import type { Atlas, Ctx, Frame } from './atlas';

const INK = '#2a1a2e';
const CAP = '#4a2b3f';
const TAU = Math.PI * 2;

type Pt = [number, number];
interface Pose {
  /** Body centre, half-size and tilt. */
  x?: number;
  y?: number;
  rx?: number;
  ry?: number;
  rot?: number;
  feet?: [Pt, Pt];
  hands?: [Pt, Pt];
  eyes?: 'open' | 'shut' | 'wide' | 'happy' | 'up' | 'down';
  tool?: { kind: 'pick' | 'spade' | 'strip'; at: Pt; rot: number };
  ribs?: number;
  burner?: boolean;
  /** 0..1, how far the light has gone out. */
  dim?: number;
}

/** One paper lantern on legs, facing right, drawn in cells with the feet at 0,0. */
function wick(glass: Ctx, ink: Ctx, p: Pose): void {
  const x = p.x ?? 0;
  const y = p.y ?? -7;
  const rx = p.rx ?? 4.1;
  const ry = p.ry ?? 3.9;
  const rot = p.rot ?? 0;
  const feet = p.feet ?? [[-1.6, 0], [1.8, 0]];

  const limb = (from: Pt, to: Pt, bend: number, w: number) => {
    const mx = (from[0] + to[0]) / 2 + bend;
    const my = (from[1] + to[1]) / 2;
    ink.lineWidth = w;
    ink.strokeStyle = INK;
    ink.beginPath();
    ink.moveTo(...from);
    ink.quadraticCurveTo(mx, my, ...to);
    ink.stroke();
  };
  const local = (lx: number, ly: number): Pt => [x + lx * Math.cos(rot) - ly * Math.sin(rot), y + lx * Math.sin(rot) + ly * Math.cos(rot)];

  feet.forEach((f, i) => {
    limb(local(i ? 1.2 : -1.2, ry), [f[0], f[1] - 0.7], 0.5, 1);
    ink.fillStyle = INK;
    ink.beginPath();
    ink.ellipse(f[0] + 0.45, f[1] - 0.55, 1.25, 0.62, 0, 0, TAU);
    ink.fill();
  });

  const shape = (g: Ctx) => {
    g.beginPath();
    g.moveTo(-rx * 0.5, -ry);
    g.bezierCurveTo(-rx * 1.18, -ry * 0.85, -rx * 1.18, ry * 0.85, -rx * 0.5, ry);
    g.lineTo(rx * 0.5, ry);
    g.bezierCurveTo(rx * 1.18, ry * 0.85, rx * 1.18, -ry * 0.85, rx * 0.5, -ry);
    g.closePath();
  };
  for (const g of [glass, ink]) {
    g.save();
    g.translate(x, y);
    g.rotate(rot);
  }
  const lit = 1 - (p.dim ?? 0) * 0.75;
  const grad = glass.createRadialGradient(0, ry * 0.25, 0.3, 0, 0, Math.max(rx, ry) * 1.15);
  const grey = (v: number) => `rgb(${[v, v, v].map((n) => Math.round(n * lit)).join()})`;
  grad.addColorStop(0, grey(255));
  grad.addColorStop(0.5, grey(240));
  grad.addColorStop(1, grey(172));
  shape(glass);
  glass.fillStyle = grad;
  glass.fill();

  // Paper ribs, then a thin inked outline.
  ink.save();
  shape(ink);
  ink.clip();
  ink.lineWidth = 0.28;
  ink.strokeStyle = 'rgba(90,40,40,.34)';
  const ribs = p.ribs ?? 4;
  for (let i = 1; i < ribs; i++) {
    const ly = -ry + (2 * ry * i) / ribs;
    ink.beginPath();
    ink.moveTo(-rx, ly - 0.25);
    ink.quadraticCurveTo(0, ly + 0.55, rx, ly - 0.25);
    ink.stroke();
  }
  ink.restore();
  shape(ink);
  ink.lineWidth = 0.42;
  ink.strokeStyle = 'rgba(42,26,46,.85)';
  ink.stroke();

  ink.fillStyle = CAP;
  for (const [cy, w, h] of [[-ry - 0.35, rx * 1.12, 0.95], [ry + 0.1, rx * 1.05, 0.7]] as const) {
    ink.beginPath();
    ink.roundRect(-w / 2, cy - h / 2, w, h, 0.35);
    ink.fill();
  }
  ink.lineWidth = 0.42;
  ink.strokeStyle = CAP;
  ink.beginPath();
  ink.arc(0, -ry - 1.35, 0.72, 0, TAU);
  ink.stroke();
  if (p.burner) {
    glass.fillStyle = '#fff';
    glass.beginPath();
    glass.ellipse(0, ry + 1.2, 0.8, 1.1, 0, 0, TAU);
    glass.fill();
  }

  // Face
  const ex = rx * 0.28;
  const ey = -ry * 0.12;
  const eyes = p.eyes ?? 'open';
  for (const off of [0, 1]) {
    const cx = ex + off * rx * 0.42;
    ink.fillStyle = ink.strokeStyle = INK;
    ink.lineWidth = 0.42;
    ink.beginPath();
    if (eyes === 'shut' || eyes === 'happy') {
      const up = eyes === 'happy' ? 1 : -1;
      ink.arc(cx, ey + 0.3 * up, 0.55, up > 0 ? Math.PI * 1.1 : 0.1 * Math.PI, up > 0 ? Math.PI * 1.9 : 0.9 * Math.PI);
      ink.stroke();
      continue;
    }
    const big = eyes === 'wide' ? 1.3 : 1;
    const dy = eyes === 'up' ? -0.5 : eyes === 'down' ? 0.6 : 0;
    ink.ellipse(cx, ey + dy, 0.5 * big, 0.82 * big, 0, 0, TAU);
    ink.fill();
    ink.fillStyle = 'rgba(255,255,255,.9)';
    ink.beginPath();
    ink.arc(cx + 0.14, ey + dy - 0.32, 0.18, 0, TAU);
    ink.fill();
  }
  ink.fillStyle = 'rgba(235,80,90,.32)';
  ink.beginPath();
  ink.ellipse(ex - 0.35, ey + 1.35, 0.62, 0.4, 0, 0, TAU);
  ink.fill();
  for (const g of [glass, ink]) g.restore();

  if (p.tool) {
    ink.save();
    ink.translate(...p.tool.at);
    ink.rotate(p.tool.rot);
    ink.lineWidth = 0.62;
    ink.strokeStyle = '#a8683d';
    ink.fillStyle = '#e8edf2';
    ink.beginPath();
    if (p.tool.kind === 'strip') {
      ink.fillStyle = '#ffdf9e';
      ink.roundRect(-0.5, -0.6, 7, 1.3, 0.2);
      ink.fill();
      ink.lineWidth = 0.25;
      ink.strokeStyle = INK;
      ink.stroke();
    } else {
      ink.moveTo(-1, 0);
      ink.lineTo(4.4, 0);
      ink.stroke();
      ink.beginPath();
      if (p.tool.kind === 'pick') {
        ink.moveTo(3.5, -2.7);
        ink.quadraticCurveTo(5.9, 0, 3.5, 2.7);
        ink.quadraticCurveTo(4.6, 0, 3.5, -2.7);
      } else {
        ink.moveTo(3.6, -1.2);
        ink.lineTo(5.6, -1.2);
        ink.quadraticCurveTo(7.4, 0, 5.6, 1.2);
        ink.lineTo(3.6, 1.2);
        ink.closePath();
      }
      ink.fill();
      ink.lineWidth = 0.28;
      ink.strokeStyle = INK;
      ink.stroke();
    }
    ink.restore();
  }

  (p.hands ?? [[-2.6, -5.2], [3.4, -5.2]]).forEach((h, i) => {
    limb(local((i ? 0.55 : -0.75) * rx, ry * 0.3), h, i ? 0.3 : -0.5, 0.72);
    ink.fillStyle = INK;
    ink.beginPath();
    ink.arc(h[0], h[1], 0.72, 0, TAU);
    ink.fill();
  });
}

export type Anim =
  | 'walk' | 'fall' | 'drift' | 'flight' | 'climb' | 'hoist' | 'beacon' | 'bouncer' | 'sproing'
  | 'bridge' | 'shrug' | 'wait' | 'tunnel' | 'carve' | 'delve' | 'fuse' | 'home' | 'splat' | 'sink';

const s = Math.sin;
const c = Math.cos;

/** Every animation as a function of its phase, 0..1. */
const ANIMS: Record<Anim, [frames: number, pose: (k: number) => Pose]> = {
  walk: [12, (k) => {
    const a = k * TAU;
    const foot = (p: number): Pt => [2.7 * c(p), Math.min(0, -1.7 * s(p))];
    return {
      y: -7.1 - Math.abs(s(a)) * 0.75, rot: 0.05 + 0.06 * s(a), feet: [foot(a), foot(a + Math.PI)],
      hands: [[-2.9 - 1.1 * c(a), -5.4], [3 - 1.1 * c(a), -5.4]], eyes: k > 0.9 ? 'shut' : 'open',
    };
  }],
  fall: [4, (k) => ({
    y: -7.6, ry: 4.3, rx: 3.7, eyes: 'wide', feet: [[-1.9, -0.6 + 0.6 * s(k * TAU)], [2, -0.6 - 0.6 * s(k * TAU)]],
    hands: [[-4.6, -11 + s(k * TAU)], [4.8, -11 - s(k * TAU)]],
  })],
  drift: [6, (k) => ({
    y: -8.6, rx: 5.5, ry: 4.7, ribs: 6, rot: 0.1 * s(k * TAU), burner: true, eyes: 'happy',
    feet: [[-1.2 + 0.7 * s(k * TAU), -0.4], [1.2 + 0.7 * s(k * TAU), -0.2]], hands: [[-5, -5], [5, -5]],
  })],
  flight: [4, (k) => ({
    y: -7.5, rot: 0.25 * s(k * TAU), eyes: 'happy', feet: [[-3, -2], [2.6, -1]], hands: [[-4.8, -10.5], [5.2, -10]],
  })],
  climb: [8, (k) => {
    const a = s(k * TAU);
    return {
      x: -0.6, y: -7 + 0.4 * Math.abs(a), rot: -0.12, eyes: 'up', feet: [[2, -1 - a], [2.4, -1 + a]],
      hands: [[3.4, -9.5 - 1.8 * a], [3.6, -9.5 + 1.8 * a]],
    };
  }],
  hoist: [4, (k) => ({ x: k * 1.4, y: -6 - k * 1.6, rot: 0.35 * (1 - k), eyes: 'shut', feet: [[-0.6, 0], [2.2, -k]], hands: [[3.6, -4], [4, -3.4]] })],
  beacon: [8, (k) => {
    const b = 0.18 * s(k * TAU);
    return { y: -7.4 - b, ry: 4.3 + b, rx: 4.4 - b * 0.5, eyes: k > 0.8 ? 'shut' : 'open', feet: [[-2.6, 0], [2.6, 0]], hands: [[-5.6, -9.4 - b * 3], [5.6, -9.4 - b * 3]] };
  }],
  bouncer: [6, (k) => ({ y: -3.6 + 0.12 * s(k * TAU), rx: 5.7, ry: 2.4, ribs: 6, eyes: k > 0.8 ? 'shut' : 'open', feet: [[-3.6, 0], [3.4, 0]], hands: [[-5.8, -1.4], [5.8, -1.4]] })],
  sproing: [6, (k) => {
    const e = s(k * Math.PI * 2.5) * (1 - k);
    return { y: -3.6 - 3.4 * Math.max(0, e), rx: 5.6 - 1.6 * e, ry: 2.4 + 2.8 * e, ribs: 6, eyes: 'happy', feet: [[-3.4, 0], [3.4, 0]], hands: [[-5.4, -2 - 5 * e], [5.4, -2 - 5 * e]] };
  }],
  bridge: [8, (k) => {
    const down = s(k * Math.PI);
    return {
      y: -6.9 + 0.7 * down, rot: 0.34 * down, eyes: 'down', hands: [[1.6, -5.4 + 2.4 * down], [3.6, -5.2 + 2.6 * down]],
      tool: { kind: 'strip', at: [0.6, -5.4 + 3 * down], rot: 0.5 * (1 - down) - 0.25 },
    };
  }],
  shrug: [8, (k) => {
    const up = s(k * Math.PI);
    return { y: -7 - 0.5 * up, eyes: up > 0.4 ? 'up' : 'open', rot: -0.14 * up, hands: [[-4.8, -5.4 - 3 * up], [4.8, -5.4 - 3 * up]] };
  }],
  // Sitting in the dark, hugging its knees, looking about for a light.
  wait: [12, (k) => {
    const shiver = 0.09 * s(k * TAU * 6);
    return {
      x: -0.6 + shiver, y: -4.7, ry: 3.6, rx: 4.1, rot: -0.08, dim: 0.42, eyes: k < 0.4 ? 'wide' : k < 0.5 ? 'shut' : k < 0.85 ? 'up' : 'shut',
      feet: [[2.6, 0], [4.2, 0]], hands: [[3.2, -2.6], [4, -2.9]],
    };
  }],
  tunnel: [8, (k) => {
    const a = -1.15 + 1.7 * Math.pow(s(k * Math.PI), 2);
    return { x: 0.3 * k, y: -6.9, rot: 0.1 + 0.12 * a, eyes: 'open', feet: [[-2.6, 0], [2, 0]], hands: [[1.8, -5.4], [2.9 + 0.4 * c(a), -5.8 + s(a)]], tool: { kind: 'pick', at: [2.2, -5.8], rot: a } };
  }],
  carve: [8, (k) => {
    const a = -0.7 + 1.8 * Math.pow(s(k * Math.PI), 2);
    return { y: -6.5, rot: 0.24, eyes: 'down', feet: [[-2.4, -1], [2.2, 0.6]], hands: [[1.6, -4.6], [2.8, -4.4 + s(a)]], tool: { kind: 'pick', at: [2, -5], rot: a } };
  }],
  delve: [8, (k) => {
    const d = s(k * Math.PI);
    return { y: -7 + 1.1 * d, rot: 0.1, eyes: 'down', feet: [[-2.6, 0], [2.4, 0]], hands: [[1.4, -6.6 + 2 * d], [2.8, -4.4 + 2 * d]], tool: { kind: 'spade', at: [2.6, -6.4 + 2 * d], rot: 1.45 } };
  }],
  fuse: [8, (k) => {
    const w = 0.5 * s(k * TAU * 2);
    return { x: w * 0.6, y: -7.3, rx: 4.3 + k * 1.1, ry: 4.1 + k * 0.9, ribs: 5, eyes: 'wide', rot: 0.08 * w, hands: [[-3.8, -11], [4.6, -11]] };
  }],
  home: [8, (k) => {
    const j = Math.abs(s(k * TAU));
    return { y: -7.2 - 2.4 * j, eyes: 'happy', feet: [[-1.8, -2.2 * j], [1.8, -2.2 * j]], hands: [[-4.4, -10 - 2 * j], [4.8, -10 - 2 * j]] };
  }],
  splat: [5, (k) => ({ y: -3.4 + 1.7 * k, rx: 5 + k, ry: 2.6 - 1.5 * k, ribs: 3, eyes: 'shut', dim: k, feet: [[-4, 0], [4, 0]], hands: [[-6, -1], [6, -1]] })],
  sink: [4, (k) => ({ y: -7, eyes: 'wide', dim: k * 0.8, rot: 0.2 * s(k * TAU), hands: [[-4.4, -11.5], [4.6, -11.5]] })],
};

export type WickFrames = Record<Anim, Frame[]>;

export function drawWicks(atlas: Atlas): WickFrames {
  const out = {} as WickFrames;
  for (const name of Object.keys(ANIMS) as Anim[]) {
    const [n, pose] = ANIMS[name];
    out[name] = Array.from({ length: n }, (_, i) => atlas.add(18, 18, 0.5, 0.87, (g, k) => wick(g, k, pose(i / n))));
  }
  return out;
}

/** The hero lantern for menus, on its own canvas. */
export function portrait(canvas: HTMLCanvasElement, anim: Anim, k: number, tint: string): void {
  const g = canvas.getContext('2d')!;
  const glass = document.createElement('canvas');
  glass.width = canvas.width;
  glass.height = canvas.height;
  const b = glass.getContext('2d')!;
  const sc = canvas.height / 18;
  g.clearRect(0, 0, canvas.width, canvas.height);
  for (const x of [g, b]) {
    x.setTransform(sc, 0, 0, sc, canvas.width / 2, canvas.height * 0.87);
    x.lineCap = x.lineJoin = 'round';
  }
  wick(b, g, ANIMS[anim][1](k));
  b.setTransform(1, 0, 0, 1, 0, 0);
  b.globalCompositeOperation = 'multiply';
  b.fillStyle = tint;
  b.fillRect(0, 0, glass.width, glass.height);
  g.setTransform(1, 0, 0, 1, 0, 0);
  g.globalCompositeOperation = 'destination-over';
  // Multiply also painted the empty area, so clip the tint back to the lantern's shape.
  const mask = document.createElement('canvas');
  mask.width = canvas.width;
  mask.height = canvas.height;
  const m = mask.getContext('2d')!;
  m.setTransform(sc, 0, 0, sc, canvas.width / 2, canvas.height * 0.87);
  m.lineCap = m.lineJoin = 'round';
  wick(m, document.createElement('canvas').getContext('2d')!, ANIMS[anim][1](k));
  m.setTransform(1, 0, 0, 1, 0, 0);
  m.globalCompositeOperation = 'source-in';
  m.drawImage(glass, 0, 0);
  g.drawImage(mask, 0, 0);
  g.globalCompositeOperation = 'source-over';
}
