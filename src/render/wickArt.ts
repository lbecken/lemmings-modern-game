import type { Atlas, Frame } from './atlas';
import { type Cloak, type Foot, type Pose, type Pt, type Wing, drawWick } from './wickRig';

export type Anim =
  | 'walk' | 'fall' | 'drift' | 'flight' | 'climb' | 'hoist' | 'beacon' | 'bouncer' | 'sproing'
  | 'bridge' | 'shrug' | 'wait' | 'tunnel' | 'carve' | 'delve' | 'fuse' | 'home' | 'splat' | 'sink';

const TAU = Math.PI * 2;
const s = Math.sin;
const c = Math.cos;
const ease = (t: number) => t * t * (3 - 2 * t);
const ramp = (t: number, a: number, b: number) => ease(Math.max(0, Math.min(1, (t - a) / (b - a))));

/** Cells a wick covers in one loop of the walk. Feet on the ground go back exactly this fast, so they never slide. */
export const STRIDE = 12.6;

/** One foot through the walk. First half: on the ground, heel first, then off the toe. Second half: swinging forward. */
export function step(k: number): Foot {
  const t = ((k % 1) + 1) % 1;
  const half = STRIDE / 4;
  if (t < 0.5) return [half * (1 - 4 * t), 0, -0.42 * (1 - ramp(t, 0, 0.09)) + 0.75 * ramp(t, 0.27, 0.5)];
  const u = (t - 0.5) * 2;
  return [half * (2 * ease(u) - 1), -1.5 * s(Math.PI * u), 0.75 * (1 - ramp(u, 0, 0.7)) - 0.42 * ramp(u, 0.6, 1)];
}

/** The wing folded down the back. `sway` swings the tail back, `lift` raises it, `x` and `y` follow the body. */
const cape = (sway = 0, lift = 0, x = 0, y = 0): Cloak => ({
  tail: [-6 - sway * 1.4 + x, -1.3 - lift * 1.5 + y], front: [-0.2 - sway * 0.35 + x, -2.6 - lift * 0.5 + y], ripple: sway * 0.5,
});
/** The far side of the cloak, seen past the lantern. */
const lapel = (x = 0, y = 0): Wing => ({ tip: [3.7 + x, -3 + y], end: [2.8 + x, -2 + y], hem: [0.8 + x, -3.6 + y], plain: true, lit: 1 });

/** Both wings spread to the sides. `up` is the angle of the fore wings, `span` how far they reach. */
function spread(up: number, span = 8, x = 0, y = 0, lit = 1): [Wing, Wing] {
  const at = (side: number, a: number, r: number): Pt => [x + 0.6 + side * r * c(a), y - 8.2 - r * s(a)];
  const one = (side: number): Wing => ({ tip: at(side, up, span), end: at(side, up - 1.15, span * 0.8), hem: at(side, up - 2, span * 0.42), notch: 0.2, lit, spot: span / 9 });
  return [one(1), one(-1)];
}

/** Every animation as a function of its phase, 0..1. */
const ANIMS: Record<Anim, [frames: number, pose: (k: number) => Pose]> = {
  walk: [24, (k) => {
    const a = c(k * TAU);
    // Lowest when both feet are down, highest when one passes the other.
    const up = 0.5 - 0.5 * c(2 * k * TAU);
    const late = s(2 * k * TAU - 0.9);
    return {
      y: 0.2 - 0.75 * up, rot: 0.08, head: [0.1 * late, 0.18 * late, -0.05 + 0.03 * late], feathers: [0.1 + 0.1 * late, 0.1 + 0.1 * late],
      feet: [step(k + 0.5), step(k)], hands: [[3 + 1.1 * a, -4.7 - 0.5 * Math.max(0, a)], null],
      wings: [lapel(0.2, 0.2 - 0.7 * up), null], cloak: cape(0.25 + 0.3 * late, 0.25 + 0.3 * late, 0, 0.1 - 0.7 * up), eyes: k > 0.93 ? 'shut' : 'open',
    };
  }],
  fall: [4, (k) => {
    const w = s(k * TAU);
    return {
      y: -0.6, rot: 0.06 * w, eyes: 'wide', feathers: [-0.35, -0.3], feet: [[2, 0.1 + 0.5 * w, 0.5], [-1.4, 0.1 - 0.5 * w, 0.5]],
      hands: [[4.6, -11.2 - w], [-3.6, -11 + w]],
      wings: [{ tip: [3.6 + 0.4 * w, -15.4], end: [4.6, -11.6], hem: [2.6, -7.6], spot: 0.5 }, { tip: [-3.8 - 0.4 * w, -15.6], end: [-5, -11.4], hem: [-1, -7], spot: 0.7 }],
    };
  }],
  // Gliding down on open wings.
  drift: [8, (k) => {
    const w = s(k * TAU);
    return {
      y: -1, rot: 0.05 * w, eyes: 'happy', feathers: [-0.15, -0.1], head: [0, 0, 0.05 * w],
      feet: [[1.5 + 0.5 * w, -0.6, 0.7], [-0.7 + 0.6 * w, -0.3, 0.8]], wings: spread(0.6 + 0.16 * w, 10, 0, -1),
    };
  }],
  flight: [6, (k) => {
    const w = s(k * TAU);
    return {
      y: -0.8, rot: 0.22, head: [0, 0, -0.12], eyes: 'happy', feathers: [0.4, 0.45], feet: [[0.4, -0.8, 1], [-2.2, -1, 1.1]], hands: [[5, -9], [3.4, -6.4]],
      wings: [{ tip: [-0.2, -15.4 - 1.5 * w], end: [-3.4, -12.6 - w], hem: [-1, -8.4], spot: 0.6, lit: 0.8 }, { tip: [-4.6, -13.6 - 3.5 * w], end: [-6.6, -8.8 - 2.6 * w], hem: [-2, -6], notch: 0.15, spot: 0.85 }],
    };
  }],
  climb: [8, (k) => {
    const a = s(k * TAU);
    return {
      x: -0.9, y: -0.2 - 0.35 * Math.abs(a), rot: -0.1, head: [0, 0, -0.16], eyes: 'up', feathers: [0.35, 0.35],
      feet: [[2.1, -1.2 + 1.1 * a, -1], [1.9, -1.2 - 1.1 * a, -1]], hands: [[3.9, -9.6 + 1.9 * a], [3.7, -9.6 - 1.9 * a]], cloak: cape(-0.5 + 0.12 * a, -0.2, -1, -0.2),
    };
  }],
  hoist: [6, (k) => ({
    x: -0.6 + k * 1.2, y: 1.6 - k * 1.8, rot: 0.5 * (1 - k) * k * 2 + 0.16, eyes: k < 0.6 ? 'shut' : 'open', feathers: [0.3, 0.3],
    feet: [[2.4, 0.4 - k * 0.4], [-0.4 - 0.4 * k, 0, 0.5 * (1 - k)]], hands: [[4.4, -2.8 - k], [3.6, -2.6 - k]], cloak: cape(0.1, 0.5 * (1 - k), 0, 0.6 - k * 0.6),
  })],
  // Wings wide open, the whole lantern on show.
  beacon: [12, (k) => {
    const b = s(k * TAU);
    return {
      y: 0.1 - 0.12 * b, eyes: k > 0.9 ? 'shut' : 'open', feathers: [-0.12 + 0.04 * b, -0.08 + 0.04 * b], swell: 1.22 + 0.06 * b, feet: [[2.5, 0], [-2.1, 0]],
      wings: spread(0.7 + 0.06 * b, 10.6, 0, 0),
    };
  }],
  // Crouching with its wings stretched tight overhead.
  bouncer: [6, (k) => canopy(0.12 * s(k * TAU), k > 0.85 ? 'shut' : 'up')],
  sproing: [8, (k) => canopy(2.6 * s(k * Math.PI * 2.5) * (1 - k), 'happy')],
  bridge: [10, (k) => {
    const d = s(k * Math.PI);
    return {
      x: -0.3, y: 0.2 + 0.9 * d, rot: 0.1 + 0.34 * d, head: [0, 0, 0.1 * d], eyes: 'down', feathers: [0.2, 0.2], feet: [[2, 0], [-1.8, 0, 0.3 * d]],
      hands: [[4.2, -5.6 + 3 * d], [2, -5.4 + 2.8 * d]], cloak: cape(0.1 + 0.3 * d, 0.3 * d, -0.3, 0.5 * d),
      tool: { kind: 'strip', at: [1.4, -5.8 + 3.3 * d], rot: 0.5 * (1 - d) - 0.25 },
    };
  }],
  shrug: [8, (k) => {
    const up = s(k * Math.PI);
    return {
      y: -0.3 * up, head: [0, 0.35 * up, 0.14 * up], eyes: up > 0.4 ? 'up' : 'open', feathers: [0.2 * up, -0.2 * up], hands: [[3.6 + 1.8 * up, -5 - 3 * up], [-1.8 - 2.2 * up, -5 - 3 * up]],
      wings: [lapel(0.4 * up, -0.8 * up), null], cloak: cape(0.6 * up, 1.3 * up),
    };
  }],
  // Sitting in the dark, wrapped in its wings, looking about for a light.
  wait: [12, (k) => {
    const shiver = 0.09 * s(k * TAU * 6);
    return {
      x: -0.6 + shiver, y: 3, rot: 0.02, dim: 0.5, feathers: [0.75, 0.8], head: [0.1, 0.3, k > 0.5 && k < 0.85 ? -0.14 : 0.04],
      eyes: k < 0.4 ? 'wide' : k < 0.5 ? 'shut' : k < 0.85 ? 'up' : 'shut', feet: [[3.6, 0], [2.4, 0]], hands: [[3.4, -2.2], null],
      cloak: { tail: [-4.6 + shiver, -0.1], front: [1.9 + shiver, -0.2] },
    };
  }],
  tunnel: [8, (k) => {
    const a = -1.15 + 1.7 * Math.pow(s(k * Math.PI), 2);
    const h: Pt = [3.3, -6.8];
    return {
      x: 0.3 * k, y: 0.5, rot: 0.14 + 0.1 * a, head: [0, 0, 0.04], feathers: [0.8, 0.8], feet: [[2.3, 0], [-2.3, 0, 0.2]],
      hands: [[h[0] + 1.6 * c(a), h[1] + 1.6 * s(a)], h], tool: { kind: 'pick', at: h, rot: a }, cloak: cape(0.1 - 0.25 * a, 0.3 - 0.2 * a, 0, 0.4),
    };
  }],
  carve: [8, (k) => {
    const a = -0.7 + 1.8 * Math.pow(s(k * Math.PI), 2);
    const h: Pt = [3, -5.8];
    return {
      y: 0.9, rot: 0.3 + 0.06 * a, eyes: 'down', feathers: [0.7, 0.7], feet: [[2.2, 0.7, 0.2], [-2.2, -0.9]],
      hands: [[h[0] + 1.6 * c(a), h[1] + 1.6 * s(a)], h], tool: { kind: 'pick', at: h, rot: a }, cloak: cape(0.3 - 0.2 * a, 0.7 - 0.2 * a, 0, 0.6),
    };
  }],
  delve: [8, (k) => {
    const d = s(k * Math.PI);
    return {
      y: 0.2 + 1.2 * d, rot: 0.16 + 0.08 * d, head: [0, 0, 0.08], eyes: 'down', feathers: [0.3, 0.3], feet: [[2.4, 0], [-2.1, 0]],
      hands: [[3.5, -4.6 + 2 * d], [2.7, -6.9 + 2 * d]], tool: { kind: 'spade', at: [2.8, -6.7 + 2.1 * d], rot: 1.42 }, cloak: cape(0.1 + 0.3 * d, 0.2 + 0.4 * d, 0, 0.7 * d),
    };
  }],
  // The light grows too big for its cage.
  fuse: [10, (k) => {
    const w = 0.5 * s(k * TAU * 2.5);
    return {
      x: w * 0.6, y: -0.3, rot: 0.05 * w, eyes: 'wide', feathers: [-0.3 - 0.1 * w, -0.3 + 0.1 * w], swell: 1.15 + 0.75 * k, head: [0, -1.1 * k, 0.06 * w],
      wings: spread(0.1 + 0.5 * k, 5 + 2.5 * k, 0, 0.5, 0.8),
    };
  }],
  home: [8, (k) => {
    const j = Math.abs(s(k * TAU));
    const beat = s(k * TAU * 2);
    return {
      y: -2.4 * j, eyes: 'happy', feathers: [-0.1, -0.1 + 0.2 * j], feet: [[1.7, -2.2 * j, 0.5 * j], [-0.9, -2.2 * j, 0.5 * j]], hands: [[4.6, -11.6 - 2.4 * j], [-3.2, -11.6 - 2.4 * j]],
      wings: spread(0.45 + 0.35 * beat, 8.6, 0, -2.4 * j),
    };
  }],
  splat: [5, (k) => ({
    y: 2.6 + 0.5 * k, rot: 0.1 + 0.2 * k, head: [0.4, 0.6 + 1.2 * k, 0.3 * k], eyes: 'shut', dim: k, feathers: [1.1, 1.1], feet: [[3.6, 0], [-3.2, 0]], hands: [[5.6, -0.8], [-5, -0.8]],
    wings: [{ tip: [7.5 + k, -2.4 + 1.4 * k], end: [6, -0.2], hem: [1.6, -0.4], spot: 0.5 }, { tip: [-6.6 - k, -2.6 + 1.5 * k], end: [-5.4, -0.2], hem: [-0.6, -0.4], spot: 0.6 }],
  })],
  sink: [4, (k) => ({
    y: -0.2, rot: 0.12 * s(k * TAU), eyes: 'wide', dim: k * 0.8, feathers: [-0.3, -0.3], hands: [[4, -12.4], [-2.6, -12.4]], wings: spread(-0.05 + 0.2 * s(k * TAU), 6.4, 0, 0.4, 0.5),
  })],
};

/** `push` is how far the wings spring up. */
function canopy(push: number, eyes: Pose['eyes']): Pose {
  const y = -7.4 - push;
  const half = (side: number): Wing => ({
    tip: [0.6 + side * 10.6, y - 1.2 - push * 0.3], end: [0.6 + side * 9, y + 3.6], hem: [0.6 + side * 3, y + 4.4 + push * 0.3], notch: 0.03, lit: 0.9, spot: 0.8,
  });
  return {
    y: 2.9 - Math.max(-0.4, push) * 0.7, head: [0.2, 0.5, 0], eyes, feathers: [1.25, 1.3], feet: [[3.6, 0], [-2.8, 0]], wings: [half(1), half(-1)],
  };
}

export type WickFrames = Record<Anim, Frame[]>;

/** Every frame's height in cells, and how much of it is above the feet. */
const TALL = 23;
const ABOVE = 0.88;
const OPEN = new Set<Anim>(['fall', 'drift', 'flight', 'beacon', 'bouncer', 'sproing', 'fuse', 'home', 'splat', 'sink']);
const widthOf = (a: Anim) => (OPEN.has(a) ? 24 : 18);

export function drawWicks(atlas: Atlas): WickFrames {
  const out = {} as WickFrames;
  for (const name of Object.keys(ANIMS) as Anim[]) {
    const [n, pose] = ANIMS[name];
    out[name] = Array.from({ length: n }, (_, i) => atlas.add(widthOf(name), TALL, 0.5, ABOVE, (g, k) => drawWick(g, k, pose(i / n))));
  }
  return out;
}

/** The hero for menus, on its own canvas. */
export function portrait(canvas: HTMLCanvasElement, anim: Anim, k: number, tint: string): void {
  const g = canvas.getContext('2d')!;
  const glass = document.createElement('canvas');
  glass.width = canvas.width;
  glass.height = canvas.height;
  const b = glass.getContext('2d')!;
  const sc = canvas.height / TALL;
  g.clearRect(0, 0, canvas.width, canvas.height);
  for (const x of [g, b]) {
    x.setTransform(sc, 0, 0, sc, canvas.width / 2, canvas.height * ABOVE);
    x.lineCap = x.lineJoin = 'round';
  }
  drawWick(b, g, ANIMS[anim][1](k));
  // Colour the light without touching the empty area around it.
  b.setTransform(1, 0, 0, 1, 0, 0);
  const mask = document.createElement('canvas');
  mask.width = canvas.width;
  mask.height = canvas.height;
  mask.getContext('2d')!.drawImage(glass, 0, 0);
  b.globalCompositeOperation = 'multiply';
  b.fillStyle = tint;
  b.fillRect(0, 0, glass.width, glass.height);
  b.globalCompositeOperation = 'destination-in';
  b.drawImage(mask, 0, 0);
  g.setTransform(1, 0, 0, 1, 0, 0);
  g.globalCompositeOperation = 'destination-over';
  g.drawImage(glass, 0, 0);
  g.globalCompositeOperation = 'source-over';
}
