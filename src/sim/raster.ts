import { Terrain } from './terrain';
import { type LevelDef, Mat, type Shape } from './types';

/** Repeatable noise in -1..1. Integer maths only, so every machine builds the same level. */
function noise(x: number, seed: number): number {
  const at = (i: number) => {
    let h = Math.imul(i ^ (seed * 374761393), 668265263);
    h = Math.imul(h ^ (h >>> 13), 1274126177);
    return ((h ^ (h >>> 16)) >>> 0) / 2147483648 - 1;
  };
  const i = Math.floor(x);
  const f = x - i;
  const s = f * f * (3 - 2 * f);
  return at(i) * (1 - s) + at(i + 1) * s;
}

function inside(pts: [number, number][], x: number, y: number): boolean {
  let hit = false;
  for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
    const [xi, yi] = pts[i]!;
    const [xj, yj] = pts[j]!;
    if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) hit = !hit;
  }
  return hit;
}

function draw(t: Terrain, s: Shape, seed: number): void {
  const m = s.cut ? Mat.Air : (s.mat ?? Mat.Earth);
  switch (s.kind) {
    case 'rect': {
      const r = s.r ?? 0;
      for (let y = s.y; y < s.y + s.h; y++)
        for (let x = s.x; x < s.x + s.w; x++) {
          const dx = Math.max(s.x + r - x - 0.5, x + 0.5 - (s.x + s.w - r), 0);
          const dy = Math.max(s.y + r - y - 0.5, y + 0.5 - (s.y + s.h - r), 0);
          if (dx * dx + dy * dy <= r * r || r === 0) t.set(x, y, m);
        }
      break;
    }
    case 'ellipse':
      for (let y = s.y - s.ry; y <= s.y + s.ry; y++)
        for (let x = s.x - s.rx; x <= s.x + s.rx; x++) {
          const dx = (x - s.x) / s.rx;
          const dy = (y - s.y) / s.ry;
          if (dx * dx + dy * dy <= 1) t.set(x, y, m);
        }
      break;
    case 'poly': {
      const xs = s.pts.map((p) => p[0]);
      const ys = s.pts.map((p) => p[1]);
      for (let y = Math.min(...ys); y <= Math.max(...ys); y++)
        for (let x = Math.min(...xs); x <= Math.max(...xs); x++)
          if (inside(s.pts, x + 0.5, y + 0.5)) t.set(x, y, m);
      break;
    }
    case 'ground': {
      const rough = s.rough ?? 1.5;
      for (let i = 0; i + 1 < s.pts.length; i++) {
        const [x0, y0] = s.pts[i]!;
        const [x1, y1] = s.pts[i + 1]!;
        for (let x = x0; x < x1; x++) {
          const top = Math.round(y0 + ((y1 - y0) * (x - x0)) / (x1 - x0) + noise(x / 17, seed) * rough);
          for (let y = top; y < (s.to ?? t.h); y++) t.set(x, y, m);
        }
      }
    }
  }
}

export function buildTerrain(def: LevelDef): Terrain {
  const t = new Terrain(def.size[0], def.size[1]);
  def.terrain.forEach((s, i) => draw(t, s, i + 1));
  return t;
}
