import * as K from './constants';
import { buildTerrain } from './raster';
import type { Terrain } from './terrain';
import { type Command, type Dir, type Echo, type Job, JOBS, type LevelDef, Mat, type SimEvent, type State, type Wick } from './types';

const GROUNDED: ReadonlySet<State> = new Set(['walk', 'wait', 'bridge', 'shrug', 'tunnel', 'carve', 'delve']);
const AIRBORNE: ReadonlySet<State> = new Set(['fall', 'drift', 'flight', 'climb', 'hoist']);
const ENDED: ReadonlySet<State> = new Set(['home', 'splat', 'sink', 'gone']);

export const isActive = (w: Wick) => !ENDED.has(w.state);
export const isPost = (w: Wick) => w.state === 'beacon' || w.state === 'bouncer';

const STATE_OF: Partial<Record<Job, State>> = {
  beacon: 'beacon',
  bouncer: 'bouncer',
  bridger: 'bridge',
  tunneler: 'tunnel',
  carver: 'carve',
  delver: 'delve',
  popper: 'fuse',
};

/**
 * The whole game state and its rules. No clock, no randomness, no browser: the same
 * level and the same commands always give the same result. Rewind, replays, previews
 * and the level tests all rest on that.
 */
export class World {
  tick = 0;
  terrain: Terrain;
  wicks: Wick[] = [];
  jobs: Record<Job, number>;
  used = 0;
  spawned = 0;
  saved = 0;
  lost = 0;
  nextSpawn = K.HATCH_OPENS + 12;
  rush = false;
  finale = 0;
  over = false;
  /** Set on forks that only predict one wick. */
  spawning = true;
  events: SimEvent[] = [];
  /** Turns left, and the tick the current run began. */
  turns: number;
  epoch = 0;
  /** Finished runs, one list of lanterns per tick. They replay beside the current run. */
  private echoes: Echo[][][] = [];
  /** The current run, kept in case it becomes an echo. Copies share the list until one of them adds to it. */
  private past: Echo[][] = [];
  private pastLen = 0;
  /** Which lamps burn, in the order of the level's list. */
  burning: boolean[];
  private lights: { x: number; y: number }[] = [];

  constructor(
    readonly def: LevelDef,
    from?: World,
  ) {
    if (from) {
      this.tick = from.tick;
      this.terrain = from.terrain.clone();
      this.wicks = from.wicks.map((w) => ({ ...w }));
      this.jobs = { ...from.jobs };
      this.used = from.used;
      this.spawned = from.spawned;
      this.saved = from.saved;
      this.lost = from.lost;
      this.nextSpawn = from.nextSpawn;
      this.rush = from.rush;
      this.finale = from.finale;
      this.over = from.over;
      this.spawning = from.spawning;
      this.lights = from.lights.slice();
      this.burning = from.burning;
      this.turns = from.turns;
      this.epoch = from.epoch;
      this.echoes = from.echoes;
      this.past = from.past;
      this.pastLen = from.pastLen;
    } else {
      this.terrain = buildTerrain(def);
      this.turns = def.turns ?? 0;
      this.burning = (def.lamps ?? []).map((l) => !l.cold);
      this.jobs = Object.fromEntries(JOBS.map((j) => [j, def.jobs[j] ?? 0])) as Record<Job, number>;
      this.findLights();
    }
  }

  clone(): World {
    return new World(this.def, this);
  }

  get won(): boolean {
    return this.saved >= this.def.need;
  }
  /** Wicks out in the level right now. */
  get out(): number {
    return this.wicks.reduce((n, w) => n + (isActive(w) ? 1 : 0), 0);
  }
  /** Ticks since the current run began. */
  get age(): number {
    return this.tick - this.epoch;
  }
  /** Everyone from earlier runs, where they were at this point of theirs. An echo ends when its run did. */
  get ghosts(): Echo[] {
    return this.echoes.flatMap((e) => e[this.age - 1] ?? []);
  }
  /** The tick at which each echo comes to an end, counted in the current run. */
  get echoEnds(): number[] {
    return this.echoes.map((e) => this.epoch + e.length);
  }
  /** Nobody is coming and nobody but beacons and bouncers is out, but time can still be turned back. */
  get stranded(): boolean {
    return !this.over && !this.won && this.turns > 0 && !this.finale && this.spawned >= this.def.count && !this.wicks.some((w) => isActive(w) && !isPost(w));
  }

  // ---- Terrain queries ----

  lit(x: number, y: number): boolean {
    for (const l of this.lights) {
      const dx = x - l.x;
      const dy = y - l.y;
      if (dx * dx + dy * dy <= K.LIGHT_RADIUS * K.LIGHT_RADIUS) return true;
    }
    return false;
  }

  solid(x: number, y: number): boolean {
    const m = this.terrain.get(x, y);
    return m !== Mat.Air && (m !== Mat.Glimmer || this.lit(x, y));
  }

  /** Too dark to walk for someone with their feet at `x, y`. */
  dark(x: number, y: number): boolean {
    const at = y - 6;
    return (this.def.dark ?? []).some((r) => x >= r.x && x < r.x + r.w && at >= r.y && at < r.y + r.h) && !this.lit(x, at);
  }

  private findLights(): void {
    this.lights = (this.def.lamps ?? []).filter((_, i) => this.burning[i]).map((l) => ({ x: l.x, y: l.y }));
    for (const w of this.wicks) if (w.state === 'beacon') this.lights.push({ x: w.x, y: w.y - 6 });
    if (this.echoes.length) for (const e of this.ghosts) if (e.state === 'beacon') this.lights.push({ x: e.x, y: e.y - 6 });
  }

  // ---- Turning back ----

  private record(): void {
    if (!this.spawning || !this.turns) return;
    if (this.past.length !== this.pastLen) this.past = this.past.slice(0, this.pastLen);
    this.past.push(this.wicks.filter((w) => w.state !== 'gone').map(({ id, x, y, px, py, dir, state, t }) => ({ id, x, y, px, py, dir, state, t })));
    this.pastLen++;
  }

  /** What was dug and built stays, and so do the orders spent on it. The lanterns start over. */
  private turnBack(): boolean {
    if (this.turns <= 0 || this.finale || !this.spawned) return false;
    this.turns--;
    this.used++;
    this.events.push({ kind: 'turnback', from: this.wicks.filter((w) => w.state !== 'gone').map((w) => ({ x: w.x, y: w.y })) });
    this.echoes = [...this.echoes, this.past.slice(0, this.pastLen)];
    this.past = [];
    this.pastLen = 0;
    this.wicks = [];
    this.spawned = this.saved = this.lost = 0;
    this.rush = false;
    this.epoch = this.tick;
    this.nextSpawn = this.tick + K.HATCH_OPENS + 12;
    this.findLights();
    return true;
  }

  // ---- Commands ----

  canAssign(w: Wick, job: Job): boolean {
    if (this.jobs[job] <= 0 || !isActive(w) || w.state === 'fuse') return false;
    if (job === 'climber') return !w.climber;
    if (job === 'drifter') return !w.drifter;
    if (job === 'popper') return GROUNDED.has(w.state) || isPost(w);
    if (AIRBORNE.has(w.state)) return w.next === null;
    return GROUNDED.has(w.state) && w.state !== STATE_OF[job];
  }

  apply(c: Command): boolean {
    if (this.over) return false;
    if (c.kind === 'rush') {
      this.rush = c.on;
      return true;
    }
    if (c.kind === 'finale') {
      if (!this.finale) this.finale = this.tick || 1;
      return true;
    }
    if (c.kind === 'turnback') return this.turnBack();
    const w = this.wicks[c.id];
    if (!w) return false;
    if (c.kind === 'recall') {
      if (!isPost(w)) return false;
      this.enter(w, 'walk');
      this.findLights();
      this.events.push({ kind: 'recall', x: w.x, y: w.y, id: w.id });
      return true;
    }
    if (!this.canAssign(w, c.job)) return false;
    this.jobs[c.job]--;
    this.used++;
    if (c.job === 'climber') w.climber = true;
    else if (c.job === 'drifter') w.drifter = true;
    else if (AIRBORNE.has(w.state)) w.next = c.job;
    else this.enter(w, STATE_OF[c.job]!);
    if (c.job === 'beacon') this.findLights();
    this.events.push({ kind: 'assign', x: w.x, y: w.y, id: w.id, job: c.job });
    return true;
  }

  // ---- One tick ----

  step(): void {
    if (this.over) return;
    this.tick++;
    this.spawn();
    if (this.finale) {
      const next = this.wicks.find((w) => isActive(w) && w.state !== 'fuse');
      if (next && (this.tick - this.finale) % 3 === 0) this.enter(next, 'fuse');
    }
    for (const e of this.echoes) {
      const last = e.length === this.age - 1 ? e[e.length - 1]! : [];
      if (last.length) this.events.push({ kind: 'fade', from: last.map((w) => ({ x: w.x, y: w.y })) });
    }
    this.findLights();
    for (const w of this.wicks) {
      w.px = w.x;
      w.py = w.y;
      if (w.state === 'gone') continue;
      w.t++;
      this.move(w);
      if (isActive(w)) this.touch(w);
    }
    this.record();
    this.finish();
  }

  private spawn(): void {
    const { hatches, count, every } = this.def;
    if (this.age === K.HATCH_OPENS) for (const h of hatches) this.events.push({ kind: 'open', x: h.x, y: h.y });
    if (!this.spawning || this.finale || this.spawned >= count || this.tick < this.nextSpawn) return;
    const h = hatches[this.spawned % hatches.length]!;
    const id = this.spawned++;
    this.wicks.push({
      id,
      x: h.x,
      y: h.y,
      px: h.x,
      py: h.y,
      dir: h.dir,
      state: 'fall',
      t: 0,
      climber: false,
      drifter: false,
      next: null,
      fallFrom: h.y,
      n: 0,
      vx: 0,
      vy: 0,
      fx: 0,
      fy: 0,
    });
    this.nextSpawn = this.tick + (this.rush ? K.RUSH_INTERVAL : every);
    this.events.push({ kind: 'spawn', x: h.x, y: h.y, id });
  }

  private enter(w: Wick, s: State): void {
    w.state = s;
    w.t = 0;
    w.n = 0;
  }

  /** Back on firm ground: start the queued job, or walk on. */
  private settle(w: Wick): void {
    this.enter(w, w.next ? STATE_OF[w.next]! : 'walk');
    w.next = null;
  }

  private turn(w: Wick): void {
    w.dir = -w.dir as Dir;
    this.events.push({ kind: 'turn', x: w.x, y: w.y, id: w.id });
  }

  private drop(w: Wick): void {
    w.fallFrom = w.y;
    this.enter(w, 'fall');
  }

  private move(w: Wick): void {
    switch (w.state) {
      case 'walk':
        return this.walk(w);
      case 'fall':
      case 'drift':
        return this.fall(w);
      case 'flight':
        return this.fly(w);
      case 'climb':
        return this.climb(w);
      case 'hoist':
        if (w.t >= 8) {
          w.x += w.dir;
          this.settle(w);
        }
        return;
      case 'beacon':
      case 'bouncer':
        if (!this.solid(w.x, w.y)) this.drop(w);
        return;
      case 'bridge':
        return this.bridge(w);
      case 'shrug':
        if (!this.solid(w.x, w.y)) this.drop(w);
        else if (w.t >= 22) this.enter(w, 'walk');
        return;
      case 'wait':
        if (!this.solid(w.x, w.y)) this.drop(w);
        else if (!this.dark(w.x, w.y)) this.enter(w, 'walk');
        return;
      case 'tunnel':
        return this.tunnel(w);
      case 'carve':
        return this.carve(w);
      case 'delve':
        return this.delve(w);
      case 'fuse':
        if (!this.solid(w.x, w.y)) {
          // Keep the fuse lit while dropping, so removing the floor cannot cancel it.
          for (let i = 0; i < K.FALL_SPEED && !this.solid(w.x, w.y); i++) w.y++;
        }
        if (w.t >= K.POP_FUSE) this.pop(w);
        return;
      case 'home':
      case 'splat':
      case 'sink':
        if (w.t >= 30) w.state = 'gone';
    }
  }

  private walk(w: Wick): void {
    if (w.drifter && this.inUpdraft(w)) {
      w.y--;
      this.enter(w, 'drift');
      this.events.push({ kind: 'open-drift', x: w.x, y: w.y, id: w.id });
      return;
    }
    if (!this.solid(w.x, w.y) && !this.solid(w.x, w.y + 1)) return this.drop(w);
    for (const o of this.wicks) {
      if (o.state !== 'beacon' || Math.abs(o.y - w.y) > K.BODY_H) continue;
      const gap = (o.x - w.x) * w.dir;
      if (gap > 0 && gap <= 7) return this.turn(w);
    }
    // Caught in the dark they sit down until a light comes. They never walk into it.
    if (this.dark(w.x, w.y)) {
      this.enter(w, 'wait');
      this.events.push({ kind: 'sit', x: w.x, y: w.y, id: w.id });
      return;
    }
    const nx = w.x + w.dir;
    if (this.dark(nx, w.y)) return this.turn(w);
    let up = 0;
    while (up <= K.STEP_UP && this.solid(nx, w.y - 1 - up)) up++;
    if (up > K.STEP_UP) {
      const edge = nx < 0 || nx >= this.def.size[0];
      if (w.climber && !edge && !this.solid(w.x, w.y - K.BODY_H)) this.enter(w, 'climb');
      else this.turn(w);
      return;
    }
    w.x = nx;
    w.y -= up;
    if (up) return;
    let down = 0;
    while (down <= K.STEP_DOWN && !this.solid(nx, w.y + down)) down++;
    if (down > K.STEP_DOWN) this.drop(w);
    else w.y += down;
  }

  private padAt(x: number, y: number, self: Wick): Wick | undefined {
    return this.wicks.find((o) => o !== self && o.state === 'bouncer' && Math.abs(o.x - x) <= 5 && y >= o.y - 7 && y <= o.y + 1);
  }

  private launch(w: Wick, pad: Wick): void {
    this.enter(w, 'flight');
    w.x = pad.x;
    w.y = pad.y - 7;
    w.vx = K.LAUNCH_VX * w.dir;
    w.vy = K.LAUNCH_VY;
    w.fx = w.fy = 0;
    w.fallFrom = w.y;
    this.events.push({ kind: 'launch', x: w.x, y: w.y, id: w.id, pad: pad.id });
  }

  private land(w: Wick): void {
    const drop = w.y - w.fallFrom;
    if (w.state !== 'drift' && drop > K.SAFE_FALL) {
      this.enter(w, 'splat');
      this.lost++;
      this.events.push({ kind: 'splat', x: w.x, y: w.y, id: w.id });
    } else {
      this.settle(w);
      this.events.push({ kind: 'land', x: w.x, y: w.y, id: w.id, drop });
    }
  }

  private inUpdraft(w: Wick): boolean {
    return (this.def.updrafts ?? []).some((u) => w.x >= u.x && w.x < u.x + u.w && w.y > u.y && w.y <= u.y + u.h);
  }

  private fall(w: Wick): void {
    if (w.state === 'drift' && this.inUpdraft(w)) {
      // Rising air carries an open lantern up, and it keeps drifting the way it faces.
      if (!this.solid(w.x, w.y - K.BODY_H - 1)) w.y--;
      if (w.t % 3 === 0) this.slide(w);
      w.fallFrom = w.y;
      return;
    }
    const speed = w.state === 'drift' ? K.DRIFT_SPEED : K.FALL_SPEED;
    for (let i = 0; i < speed; i++) {
      if (this.solid(w.x, w.y)) return this.land(w);
      w.y++;
      const pad = this.padAt(w.x, w.y, w);
      if (pad) return this.launch(w, pad);
    }
    if (this.solid(w.x, w.y)) return this.land(w);
    if (w.state === 'fall' && w.drifter && w.y - w.fallFrom >= K.DRIFT_AFTER) {
      this.enter(w, 'drift');
      this.events.push({ kind: 'open-drift', x: w.x, y: w.y, id: w.id });
    }
  }

  /** Move one cell sideways in the air, or turn at a wall. */
  private slide(w: Wick): void {
    const nx = w.x + w.dir;
    for (let i = 1; i < K.BODY_H; i += 2) if (this.solid(nx, w.y - i)) return this.turn(w);
    w.x = nx;
  }

  private fly(w: Wick): void {
    w.fx += Math.abs(w.vx);
    for (; w.fx >= 1; w.fx--) this.slide(w);
    w.vy = Math.min(w.vy + K.GRAVITY, K.FALL_SPEED + 1);
    w.fy += w.vy;
    while (w.fy <= -1) {
      w.fy++;
      if (this.solid(w.x, w.y - K.BODY_H)) {
        w.vy = 0;
        w.fy = 0;
        break;
      }
      w.y--;
      w.fallFrom = w.y;
    }
    while (w.fy >= 1) {
      w.fy--;
      if (this.solid(w.x, w.y)) return this.land(w);
      w.y++;
      const pad = this.padAt(w.x, w.y, w);
      if (pad) return this.launch(w, pad);
    }
    if (w.vy > 0 && this.solid(w.x, w.y)) return this.land(w);
    if (w.drifter && w.vy > 0 && w.y - w.fallFrom >= K.DRIFT_AFTER) {
      this.enter(w, 'drift');
      this.events.push({ kind: 'open-drift', x: w.x, y: w.y, id: w.id });
    }
  }

  private climb(w: Wick): void {
    if (w.t % 2) return;
    if (!this.solid(w.x + w.dir, w.y - 1)) {
      this.enter(w, 'hoist');
      return;
    }
    if (w.y <= K.BODY_H || this.solid(w.x, w.y - K.BODY_H - 1)) {
      this.turn(w);
      if (!this.solid(w.x + w.dir, w.y - 1)) w.x += w.dir;
      return this.drop(w);
    }
    w.y--;
  }

  private bridge(w: Wick): void {
    if (!this.solid(w.x, w.y) && !this.solid(w.x, w.y + 1)) return this.drop(w);
    if (w.t % K.PLANK_TICKS) return;
    for (let i = 0; i < K.PLANK_LEN; i++)
      for (let j = 1; j <= K.PLANK_RISE; j++) {
        const x = w.x + i * w.dir;
        if (this.terrain.get(x, w.y - j) === Mat.Air) this.terrain.set(x, w.y - j, Mat.Plank);
      }
    w.n++;
    this.events.push({ kind: 'plank', x: w.x, y: w.y, id: w.id, n: w.n, dir: w.dir });
    // Climb onto the new plank, unless a wall or ceiling is in the way.
    const ny = w.y - K.PLANK_RISE;
    for (let i = 1; i <= K.PLANK_RUN; i++) {
      const x = w.x + w.dir;
      let blocked = false;
      for (let h = 1; h <= K.BODY_H; h++) if (this.solid(x, ny - h)) blocked = true;
      if (blocked) {
        w.y = this.solid(w.x, ny) ? ny : w.y;
        this.enter(w, 'walk');
        return this.turn(w);
      }
      w.x = x;
    }
    w.y = ny;
    if (w.n >= K.PLANKS) {
      this.enter(w, 'shrug');
      this.events.push({ kind: 'shrug', x: w.x, y: w.y, id: w.id });
    }
  }

  /** Stop digging at basalt: spark, turn round and walk off. */
  private clink(w: Wick, turn: boolean): void {
    this.events.push({ kind: 'clink', x: w.x, y: w.y, id: w.id });
    this.enter(w, 'walk');
    if (turn) this.turn(w);
  }

  private tunnel(w: Wick): void {
    if (!this.solid(w.x, w.y)) return this.drop(w);
    if (w.t % K.DIG_TICKS) return;
    let ahead = false;
    for (let i = 1; i <= K.TUNNEL_REACH && !ahead; i++)
      for (let h = 1; h <= K.TUNNEL_H; h++) if (this.solid(w.x + i * w.dir, w.y - h)) ahead = true;
    if (!ahead) return this.enter(w, 'walk');
    const face = w.x + 4 * w.dir;
    for (let h = 1; h <= K.BODY_H; h++) if (this.terrain.get(face, w.y - h) === Mat.Basalt) return this.clink(w, true);
    let dug = false;
    for (let h = 1; h <= K.TUNNEL_H; h++) {
      // A rounded face: the corners trail behind the middle.
      const back = h === 1 ? 0 : h >= K.TUNNEL_H - 1 ? 2 : h >= K.TUNNEL_H - 3 ? 1 : 0;
      for (let i = 0; i <= 4 - back; i++) if (this.terrain.dig(w.x + i * w.dir, w.y - h)) dug = true;
    }
    w.x += w.dir;
    if (dug && w.t % 8 === 0) this.events.push({ kind: 'dig', x: face, y: w.y - 6, id: w.id, how: 'tunnel' });
  }

  private carve(w: Wick): void {
    if (!this.solid(w.x, w.y) && !this.solid(w.x, w.y + 1)) return this.drop(w);
    if (w.t % K.CARVE_TICKS) return;
    for (let i = 0; i <= 5; i++)
      for (const h of [-1, 0, 4, 8]) if (this.terrain.get(w.x + i * w.dir, w.y - h) === Mat.Basalt) return this.clink(w, true);
    let dug = false;
    for (let s = 1; s <= 2; s++) {
      const x = w.x + s * w.dir;
      for (let i = 0; i <= 4; i++)
        for (let h = i === 4 ? 2 : 0; h <= K.TUNNEL_H - (i > 2 ? 2 : 0); h++)
          if (this.terrain.dig(x + i * w.dir, w.y - h)) dug = true;
    }
    w.x += 2 * w.dir;
    w.y += 1;
    if (dug && w.t % 10 === 0) this.events.push({ kind: 'dig', x: w.x + 4 * w.dir, y: w.y - 3, id: w.id, how: 'carve' });
    if (!dug && w.t > K.CARVE_TICKS * 2) this.enter(w, 'walk');
  }

  private delve(w: Wick): void {
    if (w.t % K.DIG_TICKS) return;
    let dug = false;
    for (let i = -K.DELVE_HALF_W; i <= K.DELVE_HALF_W; i++) {
      const x = w.x + i;
      if (Math.abs(i) <= 3 && this.terrain.get(x, w.y) === Mat.Basalt) return this.clink(w, false);
    }
    for (let i = -K.DELVE_HALF_W; i <= K.DELVE_HALF_W; i++) if (this.terrain.dig(w.x + i, w.y)) dug = true;
    w.y++;
    if (dug && w.t % 8 === 0) this.events.push({ kind: 'dig', x: w.x, y: w.y, id: w.id, how: 'delve' });
    if (!dug && !this.solid(w.x, w.y)) this.drop(w);
  }

  private pop(w: Wick): void {
    const r = K.POP_RADIUS;
    const cy = w.y - 4;
    for (let y = -r; y <= r; y++)
      for (let x = -r; x <= r; x++) if (x * x + y * y <= r * r) this.terrain.dig(w.x + x, cy + y);
    w.state = 'gone';
    this.lost++;
    this.events.push({ kind: 'pop', x: w.x, y: w.y - 5, id: w.id });
  }

  /** Things a wick can walk or fall into. */
  private touch(w: Wick): void {
    if (w.y > this.def.size[1] + 16) {
      w.state = 'gone';
      this.lost++;
      this.events.push({ kind: 'lost', x: w.x, y: this.def.size[1], id: w.id });
      return;
    }
    (this.def.lamps ?? []).forEach((l, i) => {
      if (this.burning[i] || Math.abs(l.x - w.x) > 5 || l.y > w.y + 2 || l.y < w.y - 16) return;
      this.burning = this.burning.map((on, k) => on || k === i);
      this.findLights();
      this.events.push({ kind: 'lamp', x: l.x, y: l.y, id: w.id });
    });
    for (const r of this.def.water ?? [])
      if (w.x >= r.x && w.x < r.x + r.w && w.y > r.y + 4 && w.y <= r.y + r.h + 16) {
        this.enter(w, 'sink');
        this.lost++;
        this.events.push({ kind: 'sink', x: w.x, y: r.y, id: w.id });
        return;
      }
    if (w.state === 'walk') {
      const pad = this.padAt(w.x, w.y, w);
      if (pad && Math.abs(pad.x - w.x) <= 3) return this.launch(w, pad);
    }
    if (w.state === 'walk' || w.state === 'fall' || w.state === 'drift' || w.state === 'flight')
      for (const e of this.def.hearths)
        if (Math.abs(w.x - e.x) <= 3 && w.y <= e.y + 3 && w.y >= e.y - 14) {
          const drop = w.y - w.fallFrom;
          if (w.state === 'fall' && drop > K.SAFE_FALL) continue;
          this.enter(w, 'home');
          this.saved++;
          this.events.push({ kind: 'home', x: e.x, y: e.y, id: w.id, saved: this.saved });
          if (this.saved === this.def.need) this.events.push({ kind: 'goal', x: e.x, y: e.y });
          return;
        }
  }

  private finish(): void {
    if (!this.spawning || (this.spawned < this.def.count && !this.finale)) return;
    const waiting = this.wicks.some((w) => w.state === 'wait');
    const busy = this.wicks.some((w) => w.state !== 'gone' && w.state !== 'wait' && !isPost(w));
    if (busy) return;
    const posts = this.wicks.filter(isPost);
    // Someone in the dark needs a light: a post may be theirs, an echo may still bring one, or an order can.
    if (waiting && !this.won && (posts.length || this.ghosts.length || this.turns || JOBS.some((j) => this.jobs[j] > 0))) return;
    // With a turn in hand a post may be shining for the next run, so it stays until told otherwise.
    if (posts.length && this.turns && !this.won && !this.finale) return;
    if (posts.length) {
      // Nobody left to guide: beacons and bouncers get up and head home too.
      for (const w of posts) {
        this.enter(w, 'walk');
        this.events.push({ kind: 'recall', x: w.x, y: w.y, id: w.id });
      }
      return;
    }
    if (this.turns && !this.won && !this.finale) return;
    this.over = true;
    this.events.push({ kind: 'over', won: this.won });
  }

  hash(): string {
    const w = this.wicks.map((c) => `${c.x},${c.y},${c.dir},${c.state},${c.t}`).join('|');
    let h = 5381;
    for (let i = 0; i < w.length; i++) h = (Math.imul(h, 33) ^ w.charCodeAt(i)) >>> 0;
    return `${this.tick}:${this.epoch}:${this.burning.map(Number).join('')}:${this.saved}:${this.lost}:${h}:${this.terrain.hash()}`;
  }
}
