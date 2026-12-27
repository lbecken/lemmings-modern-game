import { Mat } from './types';

export const CHUNK = 32;
let revision = 0;

/**
 * A grid of materials split into chunks. Copies share chunks until one side writes,
 * so snapshots for rewind and forks for previews cost almost nothing.
 *
 * Each write gives its chunk a globally unique revision. Equal revision means equal
 * content, which lets the renderer upload only what changed, even after a rewind.
 */
export class Terrain {
  readonly cols: number;
  readonly rows: number;
  private chunks: Uint8Array[];
  private owned: boolean[];
  readonly revs: number[];

  constructor(
    readonly w: number,
    readonly h: number,
    from?: Terrain,
  ) {
    this.cols = Math.ceil(w / CHUNK);
    this.rows = Math.ceil(h / CHUNK);
    const n = this.cols * this.rows;
    if (from) {
      this.chunks = from.chunks.slice();
      this.revs = from.revs.slice();
      this.owned = new Array<boolean>(n).fill(false);
      from.owned.fill(false);
    } else {
      this.chunks = Array.from({ length: n }, () => new Uint8Array(CHUNK * CHUNK));
      this.revs = new Array<number>(n).fill(0);
      this.owned = new Array<boolean>(n).fill(true);
    }
  }

  clone(): Terrain {
    return new Terrain(this.w, this.h, this);
  }

  /** The sides of a level are walls; above and below it is open. */
  get(x: number, y: number): Mat {
    if (x < 0 || x >= this.w) return Mat.Basalt;
    if (y < 0 || y >= this.h) return Mat.Air;
    const c = this.chunks[((y / CHUNK) | 0) * this.cols + ((x / CHUNK) | 0)]!;
    return c[(y % CHUNK) * CHUNK + (x % CHUNK)] as Mat;
  }

  set(x: number, y: number, m: Mat): void {
    if (x < 0 || x >= this.w || y < 0 || y >= this.h) return;
    const i = ((y / CHUNK) | 0) * this.cols + ((x / CHUNK) | 0);
    const at = (y % CHUNK) * CHUNK + (x % CHUNK);
    let c = this.chunks[i]!;
    if (c[at] === m) return;
    if (!this.owned[i]) {
      c = this.chunks[i] = c.slice();
      this.owned[i] = true;
    }
    c[at] = m;
    this.revs[i] = ++revision;
  }

  /** Remove a cell if it can be dug. Returns whether anything was removed. */
  dig(x: number, y: number): boolean {
    const m = this.get(x, y);
    if (m === Mat.Air || m === Mat.Basalt) return false;
    this.set(x, y, Mat.Air);
    return true;
  }

  chunkData(i: number): Uint8Array {
    return this.chunks[i]!;
  }

  hash(): number {
    let h = 2166136261;
    for (const c of this.chunks) for (let i = 0; i < c.length; i++) h = Math.imul(h ^ c[i]!, 16777619);
    return h >>> 0;
  }
}
