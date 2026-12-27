export const Mat = { Air: 0, Earth: 1, Basalt: 2, Plank: 3, Glimmer: 4 } as const;
export type Mat = (typeof Mat)[keyof typeof Mat];

export const JOBS = [
  'climber',
  'drifter',
  'beacon',
  'bridger',
  'tunneler',
  'carver',
  'delver',
  'bouncer',
  'popper',
] as const;
export type Job = (typeof JOBS)[number];

export type State =
  | 'walk'
  | 'fall'
  | 'drift'
  | 'flight'
  | 'climb'
  | 'hoist'
  | 'beacon'
  | 'bouncer'
  | 'bridge'
  | 'shrug'
  | 'wait'
  | 'tunnel'
  | 'carve'
  | 'delve'
  | 'fuse'
  | 'home'
  | 'splat'
  | 'sink'
  | 'gone';

export type Dir = 1 | -1;

/** A wick. `x, y` is the foot: `y` is the row of ground it stands on. */
export interface Wick {
  id: number;
  x: number;
  y: number;
  /** Position one tick ago, for smooth drawing between ticks. */
  px: number;
  py: number;
  dir: Dir;
  state: State;
  /** Ticks spent in the current state. */
  t: number;
  climber: boolean;
  drifter: boolean;
  /** A job given in mid-air, started on landing. */
  next: Job | null;
  /** Highest row reached since leaving the ground. */
  fallFrom: number;
  /** Planks laid, or other per-state counter. */
  n: number;
  vx: number;
  vy: number;
  fx: number;
  fy: number;
}

/** One lantern in the echo of an earlier run: enough to draw it and to know whether it shines. */
export type Echo = Readonly<Pick<Wick, 'id' | 'x' | 'y' | 'px' | 'py' | 'dir' | 'state' | 't'>>;

export interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}
export interface Hatch {
  x: number;
  y: number;
  dir: Dir;
}
export interface Hearth {
  x: number;
  y: number;
}
export interface Lamp {
  x: number;
  y: number;
  /** Dark until the first lantern touches it. Then it burns for good, even when time is turned back. */
  cold?: boolean;
}

export type Shape = { mat?: Mat; cut?: boolean } & (
  | { kind: 'rect'; x: number; y: number; w: number; h: number; r?: number }
  | { kind: 'ellipse'; x: number; y: number; rx: number; ry: number }
  | { kind: 'poly'; pts: [number, number][] }
  /** Ground: a surface line filled down to `to` (default: the bottom of the level). */
  | { kind: 'ground'; pts: [number, number][]; to?: number; rough?: number }
);

export type WorldId = 'fern' | 'kiln' | 'glimmer' | 'yester';

export interface LevelDef {
  id: string;
  name: string;
  world: WorldId;
  hint: string;
  size: [number, number];
  count: number;
  need: number;
  /** Ticks between two wicks leaving the hatch. */
  every: number;
  jobs: Partial<Record<Job, number>>;
  /** Most wicks known to be savable, and fewest jobs known to win. */
  best: number;
  par: number;
  terrain: Shape[];
  hatches: Hatch[];
  hearths: Hearth[];
  water?: Rect[];
  updrafts?: Rect[];
  lamps?: Lamp[];
  /** Where it is pitch dark: nobody walks there unless a bright light reaches it. */
  dark?: Rect[];
  /** How often time can be turned back. */
  turns?: number;
}

export type Command =
  | { t: number; kind: 'assign'; id: number; job: Job }
  | { t: number; kind: 'recall'; id: number }
  | { t: number; kind: 'rush'; on: boolean }
  /** Everyone back to the hatch. The ground keeps its changes, and this run stays on as an echo. */
  | { t: number; kind: 'turnback' }
  | { t: number; kind: 'finale' };

/** What just happened, for sound and effects. The simulation never reads these back. */
export type SimEvent =
  | { kind: 'open'; x: number; y: number }
  | { kind: 'spawn'; x: number; y: number; id: number }
  | { kind: 'assign'; x: number; y: number; id: number; job: Job }
  | { kind: 'recall'; x: number; y: number; id: number }
  | { kind: 'plank'; x: number; y: number; id: number; n: number; dir: Dir }
  | { kind: 'shrug'; x: number; y: number; id: number }
  | { kind: 'sit'; x: number; y: number; id: number }
  | { kind: 'turnback'; from: { x: number; y: number }[] }
  /** An echo has reached the end of its run. Its light goes with it. */
  | { kind: 'fade'; from: { x: number; y: number }[] }
  | { kind: 'dig'; x: number; y: number; id: number; how: 'tunnel' | 'carve' | 'delve' }
  | { kind: 'clink'; x: number; y: number; id: number }
  | { kind: 'turn'; x: number; y: number; id: number }
  | { kind: 'launch'; x: number; y: number; id: number; pad: number }
  | { kind: 'land'; x: number; y: number; id: number; drop: number }
  | { kind: 'open-drift'; x: number; y: number; id: number }
  | { kind: 'splat'; x: number; y: number; id: number }
  | { kind: 'sink'; x: number; y: number; id: number }
  | { kind: 'lost'; x: number; y: number; id: number }
  | { kind: 'pop'; x: number; y: number; id: number }
  | { kind: 'lamp'; x: number; y: number; id: number }
  | { kind: 'home'; x: number; y: number; id: number; saved: number }
  | { kind: 'goal'; x: number; y: number }
  | { kind: 'over'; won: boolean };
