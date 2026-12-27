import type { WorldId } from '../sim/types';
import { type GL, canvasTexture } from './gl';

type Ctx = CanvasRenderingContext2D;
const W = 1024;
const H = 512;

/** Repeatable random numbers, so a world always looks the same. */
export function seeded(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Draw a shape three times so the sheet repeats without a seam. */
const wrap = (g: Ctx, f: () => void) => {
  for (const dx of [-W, 0, W]) {
    g.save();
    g.translate(dx, 0);
    f();
    g.restore();
  }
};

/** A ridge that joins up at both ends. */
function ridge(g: Ctx, base: number, amp: number, rnd: () => number, sharp = false): void {
  const waves = [1, 2, 3, 5, 8].map((n) => ({ n, a: (amp / n ** 0.7) * (0.5 + rnd()), p: rnd() * 6.28 }));
  g.beginPath();
  g.moveTo(0, H);
  for (let x = 0; x <= W; x += 4) {
    let y = base;
    for (const w of waves) {
      const v = Math.sin((x / W) * Math.PI * 2 * w.n + w.p);
      y += w.a * (sharp ? Math.abs(v) * 2 - 1 : v);
    }
    g.lineTo(x, y);
  }
  g.lineTo(W, H);
  g.closePath();
  g.fill();
}

function frond(g: Ctx, x: number, y: number, len: number, bend: number): void {
  const n = 16;
  for (let i = 1; i < n; i++) {
    const t = i / n;
    const px = x + bend * t * t * len;
    const py = y - Math.sin(t * 1.5) * len;
    const l = len * 0.36 * Math.sin(Math.min(1, t * 1.6 + 0.15) * Math.PI * 0.86);
    for (const side of [-1, 1]) {
      const a = Math.atan2(-Math.cos(t * 1.5), bend * 2 * t) + side * 1.05;
      g.beginPath();
      g.moveTo(px, py);
      g.quadraticCurveTo(px + Math.cos(a - 0.35 * side) * l * 0.6, py + Math.sin(a - 0.35 * side) * l * 0.6, px + Math.cos(a) * l, py + Math.sin(a) * l);
      g.quadraticCurveTo(px + Math.cos(a + 0.25 * side) * l * 0.5, py + Math.sin(a + 0.25 * side) * l * 0.5, px, py);
      g.fill();
    }
  }
}

const PAINT: Record<WorldId, ((g: Ctx, rnd: () => number) => void)[]> = {
  fern: [
    (g, r) => {
      ridge(g, 300, 46, r);
      for (let i = 0; i < 9; i++) {
        const x = i * 114 + r() * 50;
        const w = 9 + r() * 10;
        wrap(g, () => {
          g.fillRect(x, 0, w, H);
          g.beginPath();
          g.ellipse(x + w / 2, 30 + r() * 40, 60 + r() * 30, 34, 0, 0, 7);
          g.fill();
        });
      }
    },
    (g, r) => {
      ridge(g, 372, 40, r);
      for (let i = 0; i < 5; i++) {
        const x = i * 205 + r() * 70;
        const w = 26 + r() * 18;
        const lean = r() * 40 - 20;
        wrap(g, () => {
          g.beginPath();
          g.moveTo(x - w, H);
          g.quadraticCurveTo(x - w * 0.2, 300, x + lean, 0);
          g.lineTo(x + lean + w, 0);
          g.quadraticCurveTo(x + w * 1.1, 300, x + w * 2, H);
          g.fill();
          g.beginPath();
          for (let j = 0; j < 4; j++) g.ellipse(x + lean + w / 2 + (j - 1.5) * 46, 18 + (j % 2) * 16, 50, 30, 0, 0, 7);
          g.fill();
        });
      }
    },
    (g, r) => {
      ridge(g, 452, 20, r);
      for (let i = 0; i < 12; i++) {
        const x = i * 86 + r() * 40;
        const len = 80 + r() * 90;
        const bend = r() * 1.3 - 0.65;
        wrap(g, () => frond(g, x, 480, len, bend));
      }
      for (let i = 0; i < 16; i++) {
        const x = i * 64 + r() * 30;
        const len = 30 + r() * 90;
        wrap(g, () => {
          g.fillRect(x, 0, 3, len);
          for (let y = 12; y < len; y += 13) {
            g.beginPath();
            g.ellipse(x + (y % 26 ? 8 : -5), y, 8, 4, 0.5, 0, 7);
            g.fill();
          }
        });
      }
    },
  ],
  kiln: [
    (g, r) => {
      for (let i = 0; i < 6; i++) {
        const x = i * 175 + r() * 50;
        const w = 60 + r() * 80;
        const top = 170 + r() * 120;
        wrap(g, () => {
          for (let k = 0; k < 7; k++) {
            const e = k * k * 2.4;
            g.fillRect(x - e, top + k * 26, w + e * 2, 60);
          }
        });
      }
      ridge(g, 410, 24, r);
    },
    (g, r) => {
      for (let i = 0; i < 4; i++) {
        const x = i * 260 + r() * 70;
        const w = 130 + r() * 50;
        const top = 210 + r() * 60;
        wrap(g, () => {
          g.beginPath();
          g.moveTo(x - 24, H);
          g.lineTo(x, top + 34);
          g.quadraticCurveTo(x + 6, top, x + 40, top);
          g.lineTo(x + w - 30, top - 14);
          g.quadraticCurveTo(x + w, top - 8, x + w + 4, top + 40);
          g.lineTo(x + w + 34, H);
          g.closePath();
          g.moveTo(x + 44, H);
          g.lineTo(x + w - 34, H);
          g.lineTo(x + w - 44, top + 96);
          g.quadraticCurveTo(x + w / 2, top + 26, x + 48, top + 100);
          g.closePath();
          g.fill('evenodd');
        });
      }
      ridge(g, 440, 20, r);
    },
    (g, r) => {
      ridge(g, 468, 16, r);
      g.save();
      g.translate(0, H);
      g.scale(1, -1);
      ridge(g, 474, 26, r, true);
      g.restore();
      for (let i = 0; i < 7; i++) {
        const x = i * 146 + r() * 60;
        const h = 60 + r() * 90;
        const w = 12 + r() * 6;
        wrap(g, () => {
          g.beginPath();
          g.roundRect(x, 480 - h, w, h + 20, w / 2);
          g.roundRect(x - w * 1.5, 480 - h * 0.7, w * 0.8, h * 0.34, w / 2);
          g.roundRect(x - w * 1.5, 480 - h * 0.44, w * 2, w * 0.8, w / 3);
          g.roundRect(x + w * 1.7, 480 - h * 0.86, w * 0.8, h * 0.4, w / 2);
          g.roundRect(x + w * 0.4, 480 - h * 0.54, w * 2, w * 0.8, w / 3);
          g.fill();
        });
      }
    },
  ],
  glimmer: [0, 1, 2].map((k) => (g: Ctx, r: () => number) => {
    ridge(g, 380 + k * 40, 26, r, true);
    g.save();
    g.translate(0, H);
    g.scale(1, -1);
    ridge(g, 430 + k * 22, 26, r, true);
    g.restore();
    for (let i = 0; i < 9 + k * 3; i++) {
      const x = (i * W) / (9 + k * 3) + r() * 60;
      const up = r() > 0.42;
      const h = (90 + r() * 150) * (1 - k * 0.18);
      const w = h * (0.13 + r() * 0.08);
      const tilt = (r() - 0.5) * 0.5;
      wrap(g, () => {
        g.save();
        g.translate(x, up ? 470 : 20);
        g.rotate(tilt + (up ? 0 : Math.PI));
        for (const [dx, s] of [[0, 1], [-w * 0.9, 0.62], [w * 0.85, 0.5]] as const) {
          g.beginPath();
          g.moveTo(dx - w * 0.5 * s, 20);
          g.lineTo(dx - w * 0.56 * s, -h * s * 0.8);
          g.lineTo(dx + w * 0.08 * s, -h * s);
          g.lineTo(dx + w * 0.56 * s, -h * s * 0.72);
          g.lineTo(dx + w * 0.5 * s, 20);
          g.fill();
        }
        g.restore();
      });
    }
  }),
};

export function drawLayers(gl: GL, world: WorldId): WebGLTexture[] {
  return PAINT[world].map((paint, i) => {
    const c = document.createElement('canvas');
    c.width = W;
    c.height = H;
    const g = c.getContext('2d')!;
    g.fillStyle = '#fff';
    paint(g, seeded(world.length * 97 + i * 13 + 5));
    return canvasTexture(gl, c, gl.REPEAT);
  });
}

/** Paper fibre: soft speckle plus a few long strands. Tiles in both directions. */
export function drawPaper(gl: GL): WebGLTexture {
  const n = 256;
  const c = document.createElement('canvas');
  c.width = c.height = n;
  const g = c.getContext('2d')!;
  const r = seeded(4);
  const img = g.createImageData(n, n);
  for (let i = 0; i < n * n; i++) {
    const v = 128 + (r() - 0.5) * 46;
    img.data.set([v, v, v, 255], i * 4);
  }
  g.putImageData(img, 0, 0);
  g.lineWidth = 0.7;
  for (let i = 0; i < 260; i++) {
    const x = r() * n;
    const y = r() * n;
    const a = r() * 6.28;
    const l = 6 + r() * 18;
    g.strokeStyle = r() > 0.5 ? 'rgba(255,255,255,.2)' : 'rgba(0,0,0,.16)';
    for (const dx of [-n, 0, n])
      for (const dy of [-n, 0, n]) {
        g.beginPath();
        g.moveTo(x + dx, y + dy);
        g.quadraticCurveTo(x + dx + Math.cos(a) * l * 0.5 + 3, y + dy + Math.sin(a) * l * 0.5, x + dx + Math.cos(a) * l, y + dy + Math.sin(a) * l);
        g.stroke();
      }
  }
  const t = canvasTexture(gl, c, gl.REPEAT);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.REPEAT);
  return t;
}
