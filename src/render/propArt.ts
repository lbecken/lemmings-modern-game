import type { WorldId } from '../sim/types';
import type { Atlas, Ctx, Frame } from './atlas';
import { THEMES } from './palette';

const TAU = Math.PI * 2;
const INK = '#2a1a2e';

const fill = (g: Ctx, color: string, path: () => void) => {
  g.fillStyle = color;
  g.beginPath();
  path();
  g.fill();
};

function leaf(g: Ctx, x: number, y: number, len: number, wide: number, rot: number, color: string): void {
  g.save();
  g.translate(x, y);
  g.rotate(rot);
  fill(g, color, () => {
    g.moveTo(0, 0);
    g.quadraticCurveTo(len * 0.45, -wide, len, 0);
    g.quadraticCurveTo(len * 0.45, wide * 0.7, 0, 0);
  });
  g.restore();
}

function hatch(glass: Ctx, k: Ctx, open: boolean): void {
  k.strokeStyle = INK;
  k.lineWidth = 0.7;
  k.beginPath();
  k.moveTo(-8, -17);
  k.quadraticCurveTo(0, -30, 0, -60);
  k.moveTo(8, -17);
  k.quadraticCurveTo(0, -30, 0, -60);
  k.stroke();
  // A big square paper lantern with a floor that swings open.
  glass.fillStyle = '#fff';
  glass.beginPath();
  glass.roundRect(-13, -16, 26, 15, 2);
  glass.fill();
  k.fillStyle = 'rgba(60,20,40,.24)';
  for (const x of [-13, 6.5]) k.fillRect(x, -16, 6.5, 15);
  k.strokeStyle = '#5a2f45';
  k.lineWidth = 0.9;
  for (const x of [-6.5, 0, 6.5]) {
    k.beginPath();
    k.moveTo(x, -16);
    k.lineTo(x, -1);
    k.stroke();
  }
  k.beginPath();
  k.moveTo(-13, -8.5);
  k.lineTo(13, -8.5);
  k.stroke();
  fill(k, '#4a2b3f', () => {
    k.moveTo(-18, -15);
    k.quadraticCurveTo(-9, -17, -6, -22);
    k.lineTo(6, -22);
    k.quadraticCurveTo(9, -17, 18, -15);
    k.quadraticCurveTo(0, -17.5, -18, -15);
  });
  fill(k, '#6b3f56', () => k.roundRect(-14.5, -2, 29, 2.4, 0.8));
  k.strokeStyle = '#8a5570';
  k.lineWidth = 2;
  k.beginPath();
  if (open) {
    k.moveTo(-13, 0.6);
    k.lineTo(-14.5, 8);
    k.moveTo(13, 0.6);
    k.lineTo(14.5, 8);
  } else {
    k.moveTo(-12.5, 1);
    k.lineTo(-0.6, 1);
    k.moveTo(0.6, 1);
    k.lineTo(12.5, 1);
  }
  k.stroke();
}

function hearth(glass: Ctx, k: Ctx): void {
  // A round paper house: the biggest lantern of all.
  glass.fillStyle = '#c8c8c8';
  glass.beginPath();
  glass.moveTo(-9, -3);
  glass.bezierCurveTo(-22, -9, -20, -30, -8, -33);
  glass.lineTo(8, -33);
  glass.bezierCurveTo(20, -30, 22, -9, 9, -3);
  glass.closePath();
  glass.fill();
  k.strokeStyle = 'rgba(90,40,50,.38)';
  k.lineWidth = 0.55;
  for (let i = 1; i < 6; i++) {
    const y = -33 + i * 5;
    const w = 17.6 * Math.sqrt(1 - Math.pow((y + 18) / 18, 2) * 0.75);
    k.beginPath();
    k.moveTo(-w, y - 0.6);
    k.quadraticCurveTo(0, y + 2, w, y - 0.6);
    k.stroke();
  }
  // Doorway
  const door = (g: Ctx, grow: number) => {
    g.beginPath();
    g.moveTo(-5.4 - grow, 0);
    g.lineTo(-5.4 - grow, -11);
    g.bezierCurveTo(-5.4 - grow, -18 - grow, 5.4 + grow, -18 - grow, 5.4 + grow, -11);
    g.lineTo(5.4 + grow, 0);
    g.closePath();
  };
  k.fillStyle = '#5a2f45';
  door(k, 1.5);
  k.fill();
  k.save();
  k.globalCompositeOperation = 'destination-out';
  door(k, 0);
  k.fill();
  k.restore();
  glass.fillStyle = '#fff';
  door(glass, 0);
  glass.fill();
  fill(k, '#4a2b3f', () => {
    k.moveTo(-15, -31.5);
    k.quadraticCurveTo(-8, -34, -5, -38);
    k.lineTo(5, -38);
    k.quadraticCurveTo(8, -34, 15, -31.5);
    k.quadraticCurveTo(0, -35, -15, -31.5);
  });
  fill(k, '#6b3f56', () => k.roundRect(-11, -4, 5, 4, 0.8));
  fill(k, '#6b3f56', () => k.roundRect(6, -4, 5, 4, 0.8));
  k.strokeStyle = '#4a2b3f';
  k.lineWidth = 0.8;
  k.beginPath();
  k.arc(0, -40, 1.7, 0, TAU);
  k.stroke();
}

function lamp(glass: Ctx, k: Ctx): void {
  glass.fillStyle = '#fff';
  glass.beginPath();
  glass.ellipse(0, 0, 4, 5, 0, 0, TAU);
  glass.fill();
  k.strokeStyle = INK;
  k.lineWidth = 0.5;
  k.beginPath();
  k.moveTo(0, -5);
  k.lineTo(0, -60);
  k.stroke();
  fill(k, '#4a2b3f', () => k.roundRect(-2.4, -5.8, 4.8, 1.4, 0.4));
  fill(k, '#4a2b3f', () => k.roundRect(-2.2, 4.4, 4.4, 1.1, 0.4));
}

/** Small paper plants and rocks that grow on the ground, a handful for each world. */
const DECOR: Record<WorldId, [w: number, h: number, draw: (k: Ctx, glass: Ctx) => void][]> = {
  fern: [
    [20, 15, (k) => {
      for (const [lean, len, tone] of [[-0.95, 9, '#3f9a63'], [0.95, 9, '#3f9a63'], [-0.45, 11, '#55b06a'], [0.5, 10.5, '#55b06a'], [0.02, 12, '#6cc472']] as const) {
        const at = (t: number): [number, number] => [Math.sin(lean) * len * t + lean * 2.6 * t * t, -Math.cos(lean) * len * t + Math.abs(lean) * 2.4 * t * t + 0.4];
        k.strokeStyle = tone;
        k.lineWidth = 0.45;
        k.beginPath();
        k.moveTo(...at(0));
        for (let t = 0.1; t <= 1; t += 0.1) k.lineTo(...at(t));
        k.stroke();
        for (let t = 0.2; t < 1; t += 0.115) {
          const [x, y] = at(t);
          const [nx, ny] = at(t + 0.05);
          const a = Math.atan2(ny - y, nx - x);
          for (const side of [-1, 1]) leaf(k, x, y, 3.3 * (1.12 - t), 0.75, a + side * 0.95, tone);
        }
      }
    }],
    [10, 8, (k) => { for (let i = -3; i <= 3; i++) leaf(k, i * 0.8, 0.4, 6.6 - Math.abs(i), 0.9, -Math.PI / 2 + i * 0.22, i % 2 ? '#8ed16a' : '#69b95f'); }],
    [8, 9, (k, g) => {
      fill(k, '#f3e3c4', () => k.roundRect(-0.7, -4.6, 1.4, 5, 0.5));
      fill(g, '#fff', () => { g.moveTo(-3.6, -4.2); g.bezierCurveTo(-3.2, -9, 3.2, -9, 3.6, -4.2); g.closePath(); });
    }],
  ],
  kiln: [
    [12, 11, (k) => { for (let i = -4; i <= 4; i++) leaf(k, i * 0.5, 0.4, 9.4 - Math.abs(i) * 0.9, 0.6, -Math.PI / 2 + i * 0.17, i % 2 ? '#ffab5e' : '#e8784f'); }],
    [10, 13, (k) => {
      fill(k, '#c7566b', () => k.roundRect(-1.6, -11, 3.2, 12, 1.6));
      fill(k, '#c7566b', () => k.roundRect(-4.4, -8, 2, 4.4, 1));
      fill(k, '#c7566b', () => k.roundRect(-4.4, -5, 4, 1.8, 0.9));
      fill(k, '#c7566b', () => k.roundRect(2.4, -9.6, 2, 4.8, 1));
      fill(k, '#c7566b', () => k.roundRect(0.6, -6.2, 3.8, 1.8, 0.9));
      fill(k, '#ffd37a', () => k.arc(0, -11, 1, 0, TAU));
    }],
    [10, 7, (k) => { fill(k, '#dc7d5f', () => { k.moveTo(-3, 0.5); k.bezierCurveTo(-4.6, -4, -2, -4.4, -1.8, -5.6); k.lineTo(1.8, -5.6); k.bezierCurveTo(2, -4.4, 4.6, -4, 3, 0.5); k.closePath(); }); fill(k, '#8c3556', () => k.rect(-3.4, -3, 6.8, 0.8)); }],
  ],
  yester: [
    // A cog left in the ground.
    [15, 9, (k) => {
      const teeth = 10;
      fill(k, '#b98a4a', () => {
        for (let i = 0; i < teeth * 4; i++) {
          const a = 0.2 + ((i - 0.5) / (teeth * 4)) * TAU;
          const d = i % 4 < 2 ? 6.4 : 5;
          k.lineTo(Math.cos(a) * d, Math.sin(a) * d - 1.2);
        }
        k.closePath();
        k.moveTo(2.1, -1.2);
        k.arc(0, -1.2, 2.1, 0, TAU, true);
      });
      k.strokeStyle = '#e4b86c';
      k.lineWidth = 0.4;
      k.beginPath();
      k.arc(0, -1.2, 3.6, 3.4, 5.9);
      k.stroke();
    }],
    [10, 9, (k) => { for (let i = -3; i <= 3; i++) leaf(k, i * 0.8, 0.4, 7 - Math.abs(i), 0.8, -Math.PI / 2 + i * 0.2, i % 2 ? '#f2c868' : '#cf9a4c'); }],
    // A dandelion clock.
    [9, 13, (k, g) => {
      k.strokeStyle = '#7fa06a';
      k.lineWidth = 0.6;
      k.beginPath();
      k.moveTo(0, 0.5);
      k.quadraticCurveTo(0.8, -4, 0, -7.6);
      k.stroke();
      g.strokeStyle = '#fff';
      g.lineWidth = 0.22;
      for (let i = 0; i < 17; i++) {
        const a = (i / 17) * TAU;
        const d = i % 2 ? 3.5 : 2.7;
        g.beginPath();
        g.moveTo(0, -8);
        g.lineTo(Math.cos(a) * d, -8 + Math.sin(a) * d);
        g.stroke();
        fill(g, '#fff', () => g.arc(Math.cos(a) * d, -8 + Math.sin(a) * d, 0.42, 0, TAU));
      }
      fill(k, '#c99a55', () => k.arc(0, -8, 0.8, 0, TAU));
    }],
  ],
  glimmer: [
    [12, 13, (_k, g) => {
      for (const [x, h, r, v] of [[-2.8, 7, -0.3, 0.55], [2.6, 8.5, 0.28, 0.7], [0, 11, 0, 1]] as const) {
        g.save();
        g.translate(x * 0.5, 0.5);
        g.rotate(r);
        const c = Math.round(v * 255);
        fill(g, `rgb(${c},${c},${c})`, () => { g.moveTo(-1.3, 0); g.lineTo(-1.5, -h * 0.75); g.lineTo(0, -h); g.lineTo(1.5, -h * 0.75); g.lineTo(1.3, 0); g.closePath(); });
        g.restore();
      }
    }],
    [10, 10, (k) => { for (let i = -2; i <= 2; i++) { leaf(k, i, 0.4, 7.5 - Math.abs(i), 0.7, -Math.PI / 2 + i * 0.25, '#6a5ac0'); fill(k, '#6fe0dc', () => k.arc(i * 2.4, -7 + Math.abs(i), 0.6, 0, TAU)); } }],
    [9, 6, (k) => { fill(k, '#5a4db0', () => { k.moveTo(-4, 0.5); k.lineTo(-2.6, -3.6); k.lineTo(0.4, -4.8); k.lineTo(3.4, -2.4); k.lineTo(4, 0.5); k.closePath(); }); }],
  ],
};

export interface Props {
  dial: Frame;
  hand: Frame;
  hatch: [Frame, Frame];
  hearth: Frame;
  lamp: Frame;
  decor: Record<WorldId, Frame[]>;
  dot: Frame;
  scrap: Frame;
  leaf: Frame;
  puff: Frame;
  ring: Frame;
  reticle: Frame;
  arrow: Frame;
  cross: Frame;
}

export function drawProps(a: Atlas): Props {
  const glassOnly = (w: number, h: number, f: (g: Ctx) => void) => a.add(w, h, 0.5, 0.5, (g) => { g.fillStyle = g.strokeStyle = '#fff'; f(g); });
  const decor = {} as Props['decor'];
  for (const w of Object.keys(THEMES) as WorldId[]) decor[w] = DECOR[w].map(([dw, dh, f]) => a.add(dw + 2, dh + 2, 0.5, 0.92, (g, k) => f(k, g)));
  return {
    hatch: [a.add(40, 72, 0.5, 0.86, (g, k) => hatch(g, k, false)), a.add(40, 72, 0.5, 0.86, (g, k) => hatch(g, k, true))],
    hearth: a.add(46, 46, 0.5, 0.96, hearth),
    lamp: a.add(12, 70, 0.5, 0.9, lamp),
    decor,
    dot: glassOnly(8, 8, (g) => {
      const r = g.createRadialGradient(0, 0, 0, 0, 0, 4);
      r.addColorStop(0, '#fff');
      r.addColorStop(0.3, 'rgba(255,255,255,.55)');
      r.addColorStop(1, 'rgba(255,255,255,0)');
      g.fillStyle = r;
      g.fillRect(-4, -4, 8, 8);
    }),
    scrap: glassOnly(4, 4, (g) => { g.beginPath(); g.moveTo(-1.6, -1); g.lineTo(1.2, -1.5); g.lineTo(1.7, 0.9); g.lineTo(-1, 1.5); g.closePath(); g.fill(); }),
    leaf: glassOnly(5, 4, (g) => leaf(g, -2.2, 0, 4.4, 1.6, 0, '#fff')),
    puff: glassOnly(10, 10, (g) => { g.beginPath(); for (const [x, y, r] of [[-2, 0.6, 2.4], [1.8, 0.8, 2.6], [0, -1.6, 2.8]] as const) { g.moveTo(x + r, y); g.arc(x, y, r, 0, TAU); } g.fill(); }),
    ring: glassOnly(22, 22, (g) => { g.lineWidth = 0.7; g.beginPath(); g.arc(0, 0, 10, 0, TAU); g.stroke(); }),
    reticle: glassOnly(22, 22, (g) => { g.lineWidth = 1; for (let i = 0; i < 4; i++) { g.beginPath(); g.arc(0, 0, 9, i * TAU / 4 + 0.4, i * TAU / 4 + 1.17); g.stroke(); } }),
    dial: glassOnly(48, 48, (g) => {
      g.lineWidth = 0.5;
      g.beginPath();
      g.arc(0, 0, 22, 0, TAU);
      g.stroke();
      for (let i = 0; i < 60; i++) {
        const a = (i / 60) * TAU;
        const from = i % 15 === 0 ? 15.5 : i % 5 === 0 ? 17.5 : 19.6;
        g.lineWidth = i % 5 === 0 ? 0.9 : 0.35;
        g.beginPath();
        g.moveTo(Math.cos(a) * from, Math.sin(a) * from);
        g.lineTo(Math.cos(a) * 20.6, Math.sin(a) * 20.6);
        g.stroke();
      }
    }),
    hand: a.add(4, 20, 0.5, 0.95, (g) => { g.fillStyle = '#fff'; g.beginPath(); g.moveTo(-0.7, 0); g.lineTo(-0.9, -12); g.lineTo(0, -17.5); g.lineTo(0.9, -12); g.lineTo(0.7, 0); g.closePath(); g.fill(); }),
    arrow: glassOnly(8, 6, (g) => { g.beginPath(); g.moveTo(-3, -2); g.lineTo(3, -2); g.lineTo(0, 2.4); g.closePath(); g.fill(); }),
    cross: glassOnly(8, 8, (g) => { g.lineWidth = 1.3; g.beginPath(); g.moveTo(-2.4, -2.4); g.lineTo(2.4, 2.4); g.moveTo(2.4, -2.4); g.lineTo(-2.4, 2.4); g.stroke(); }),
  };
}
