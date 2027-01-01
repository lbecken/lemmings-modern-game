import { Sound } from '../audio/audio';
import { LEVELS, levelById } from '../levels';
import { SOLUTIONS } from '../levels/solutions';
import { Renderer } from '../render/renderer';
import { Stage } from '../render/stage';
import { TPS } from '../sim/constants';
import { type Preview, preview } from '../sim/preview';
import { Player } from '../sim/script';
import { type Order, Timeline } from '../sim/timeline';
import { JOBS, type Job, type LevelDef, type Wick } from '../sim/types';
import { World, isActive, isPost } from '../sim/world';
import { View } from './camera';
import { save } from './save';

export type Mode = 'demo' | 'play' | 'watch';
export interface Result {
  won: boolean;
  saved: number;
  used: number;
  medals: number;
  fresh: number;
}

/** Everything the interface needs to know about. */
export interface GameEvents {
  loaded(): void;
  jobChanged(): void;
  finished(r: Result): void;
  /** Once per drawn frame. */
  frame(): void;
}

const DEMOS = ['fern-3', 'yester-7', 'kiln-1', 'yester-3', 'glimmer-3', 'fern-1', 'yester-4', 'kiln-4', 'glimmer-1'];

/** One running level: ties the simulation to picture, sound, time controls and the pointer. */
export class Game {
  readonly renderer: Renderer;
  readonly stage: Stage;
  readonly sound = new Sound();
  readonly view = new View();
  readonly on: Partial<GameEvents> = {};
  timeline!: Timeline;
  def!: LevelDef;
  mode: Mode = 'demo';
  job: Job | null = null;
  paused = false;
  /** A dialog is open: hold time without changing the player's own pause. */
  held = false;
  speed = 1;
  /** The player has undone something in this run, by rewinding. Turning back is a move and does not count. */
  rewound = false;
  hover: number | null = null;
  private ghost: Preview | null = null;
  private ghostKey = '';
  private ghostAt = 0;
  private pointer: { x: number; y: number; touch: boolean } | null = null;
  private script?: Player;
  private acc = 0;
  private last = 0;
  private rewinding = 0;
  private demo = 0;
  private endAt = 0;
  private slow = 0;
  private pace = 1 / 60;
  private paceAt = 0;

  constructor(readonly canvas: HTMLCanvasElement) {
    this.renderer = new Renderer(canvas);
    this.stage = new Stage(this.renderer);
    this.applySettings();
  }

  get world(): World {
    return this.timeline.world;
  }

  applySettings(): void {
    const s = save.data.settings;
    this.sound.setVolumes(s);
    this.stage.motion = s.calm ? 0.15 : 1;
  }

  // ---- Levels ----

  load(id: string, mode: Mode = 'play'): void {
    this.def = levelById(id) ?? LEVELS[0]!;
    this.mode = mode;
    this.rewound = false;
    this.script = mode === 'demo' ? new Player(SOLUTIONS[id] ?? []) : undefined;
    this.begin(new Timeline(new World(this.def)));
    this.view.bias = mode === 'demo' && this.canvas.clientWidth > 700 ? 0.2 : 0;
    this.view.load(this.def, save.data.settings.calm || mode === 'demo');
    this.view.auto = mode !== 'play' || save.data.settings.follow;
    this.speed = 1;
    this.job = mode === 'play' ? (this.available[0] ?? null) : null;
    this.sound.setWorld(this.def.world);
    this.on.loaded?.();
  }
  private begin(t: Timeline): void {
    this.timeline = t;
    this.stage.load(t.world);
    this.acc = 0;
    this.paused = false;
    this.hover = null;
    this.ghost = null;
    this.endAt = 0;
    this.rewinding = 0;
  }
  /** A clean level: no orders, no marks, every job back. Also ends watching, so orders can be given again. */
  restart(): void {
    if (this.mode === 'demo') return;
    this.mode = 'play';
    this.rewound = false;
    this.job = this.available[0] ?? null;
    this.begin(new Timeline(new World(this.def)));
    this.view.goTo(this.def.hatches[0]!.x);
    this.on.loaded?.();
  }
  nextDemo(): void {
    this.load(DEMOS[this.demo++ % DEMOS.length]!, 'demo');
  }
  /** Play the finished run back from the start. */
  watch(): void {
    this.mode = 'watch';
    this.begin(new Timeline(new World(this.def), this.timeline.commands));
    this.view.auto = true;
    this.on.loaded?.();
  }

  get available(): Job[] {
    return JOBS.filter((j) => (this.def.jobs[j] ?? 0) > 0);
  }
  selectJob(j: Job): void {
    this.job = j;
    this.sound.jobPick(j);
    this.ghostKey = '';
    this.on.jobChanged?.();
  }

  // ---- Orders ----

  /** Nearest lantern to the pointer that can take the current order, else the nearest of all. */
  private pick(): number | null {
    if (!this.pointer || this.mode !== 'play') return null;
    const p = this.view.toCell(this.pointer.x, this.pointer.y);
    const reach = Math.max(11, (this.pointer.touch ? 34 : 22) / this.view.zoom);
    let best: Wick | null = null;
    let score = Infinity;
    for (const w of this.world.wicks) {
      if (!isActive(w)) continue;
      // Anywhere from the feet to the face is a hit.
      const d = Math.hypot(w.x - p.x, Math.max(0, Math.abs(w.y - 7 - p.y) - 5));
      if (d > reach) continue;
      const able = this.can(w);
      // Stay with the current one unless another is clearly closer: no flicker in a crowd.
      const s = d + (able ? 0 : 100) - (w.id === this.hover ? 3 : 0);
      if (s < score) {
        score = s;
        best = w;
      }
    }
    return best ? best.id : null;
  }
  private can(w: Wick): boolean {
    if (this.isRecall(w)) return true;
    return this.job !== null && this.world.canAssign(w, this.job);
  }
  isRecall(w: Wick): boolean {
    return isPost(w) && this.job !== 'popper';
  }

  setPointer(p: { x: number; y: number; touch: boolean } | null): void {
    this.pointer = p;
  }
  /** Give the selected order to whoever is under the pointer. */
  act(): boolean {
    this.hover = this.pick();
    if (this.hover === null) return false;
    const w = this.world.wicks[this.hover]!;
    if (!this.can(w)) {
      this.sound.ui('no');
      return true;
    }
    this.issue(this.isRecall(w) ? { kind: 'recall', id: w.id } : { kind: 'assign', id: w.id, job: this.job! });
    return true;
  }
  issue(o: Order): boolean {
    if (this.mode !== 'play' || !this.timeline.issue(o)) return false;
    for (const e of this.world.events) this.emit(e);
    this.world.events = [];
    this.ghostKey = '';
    if (this.job && this.world.jobs[this.job] <= 0) {
      const next = this.available.find((j) => this.world.jobs[j] > 0);
      if (next) this.job = next;
    }
    this.on.jobChanged?.();
    return true;
  }
  /** Everyone starts over. The ground keeps its changes and this run stays on as an echo. */
  turnBack(): void {
    if (this.mode !== 'play') return;
    if (!this.issue({ kind: 'turnback' })) return this.sound.ui('no');
    this.hover = null;
    this.acc = 0;
    this.view.goTo(this.def.hatches[0]!.x);
  }
  private emit(e: Parameters<Stage['event']>[0]): void {
    this.stage.event(e);
    if (this.mode !== 'demo') this.sound.event(e);
    if (e.kind === 'goal' && this.mode !== 'demo') this.slow = 0.7;
  }

  // ---- Time ----

  togglePause(): void {
    this.paused = !this.paused;
    this.sound.ui('tick');
  }
  cycleSpeed(): void {
    this.speed = this.speed >= 4 ? 1 : this.speed * 2;
    this.sound.ui('tick');
  }
  holdRewind(on: boolean): void {
    this.rewinding = on && this.mode !== 'demo' ? 1 : 0;
  }
  seek(tick: number): void {
    if (this.mode === 'play' && Math.round(tick) < this.timeline.tick) this.rewound = true;
    this.timeline.seek(Math.round(tick));
    this.endAt = 0;
    this.acc = 0;
    this.ghostKey = '';
    this.sound.ui('rewind');
  }
  stepOnce(): void {
    this.paused = true;
    this.tick();
  }
  /** After a failed run: go back a little and carry on from there, paused. */
  rewindToFix(): void {
    const lastOrder = this.timeline.commands[this.timeline.commands.length - 1];
    this.seek(Math.max(0, (lastOrder?.t ?? this.timeline.tick) - TPS * 2));
    this.stage.fx.clear();
    this.paused = true;
  }

  private tick(): void {
    this.script?.act(this.timeline);
    if (this.script) {
      for (const e of this.world.events) this.emit(e);
      this.world.events = [];
    }
    for (const e of this.timeline.step()) this.emit(e);
  }

  private refreshGhost(now: number): void {
    const w = this.hover === null ? undefined : this.world.wicks[this.hover];
    if (!w || !this.job || !save.data.settings.previews || this.isRecall(w) || !this.can(w)) {
      this.ghost = null;
      this.ghostKey = '';
      return;
    }
    // Recalculate on a new target, or ten times a second while time runs.
    const key = `${w.id}/${this.job}/${this.paused ? this.world.tick : ''}`;
    if (key === this.ghostKey && (this.paused || now - this.ghostAt < 100)) return;
    this.ghostKey = key;
    this.ghostAt = now;
    this.ghost = preview(this.world, w.id, this.job);
  }

  /** Draw fewer pixels on devices that can't keep up. Never goes back up, to avoid flicker. */
  private keepPace(dt: number, now: number): void {
    this.pace += (Math.min(dt, 0.25) - this.pace) * 0.04;
    if (now - this.paceAt < 2500) return;
    this.paceAt = now;
    if (this.pace > 1 / 42 && this.renderer.quality > 0.45) this.renderer.quality *= 0.8;
  }

  frame(now: number): void {
    const dt = Math.min(0.1, (now - this.last) / 1000 || 0);
    this.last = now;
    if (dt) this.keepPace(dt, now);
    const frozen = this.paused || this.held;
    if (this.rewinding && this.timeline.tick > 0 && !this.held) {
      this.rewinding = Math.min(4, this.rewinding + dt * 1.6);
      this.seek(this.timeline.tick - Math.max(1, Math.round(this.rewinding * 60 * dt)));
      this.paused = true;
    } else if (!frozen && !this.world.over) {
      this.slow = Math.max(0, this.slow - dt);
      this.acc += dt * TPS * this.speed * (this.slow ? 0.45 : 1);
      for (; this.acc >= 1 && !this.world.over; this.acc--) this.tick();
    }
    this.stage.update(frozen ? dt * 0.35 : dt);

    this.hover = this.pick();
    this.refreshGhost(now);
    this.canvas.style.cursor = this.hover !== null ? 'pointer' : '';

    const out = this.world.wicks.filter((w) => isActive(w) && !isPost(w));
    const focus = out.length ? out.reduce((s, w) => s + w.x, 0) / out.length : null;
    if (!this.held) this.view.update(dt, frozen ? null : focus);
    this.renderer.resize();
    const w = this.hover === null ? undefined : this.world.wicks[this.hover];
    this.stage.draw(this.world, this.view.camera(this.canvas.width / this.canvas.clientWidth), frozen || this.world.over ? 1 : Math.min(1, this.acc), {
      hover: this.hover, ok: !!w && this.can(w), job: w && this.isRecall(w) ? null : this.job, preview: this.ghost,
    }, dt);

    const d = this.def;
    this.sound.setIntensity(this.mode === 'demo' || this.held ? 0.24 : 0.22 + 0.5 * Math.min(1, this.world.out / 6) + 0.3 * (this.world.saved / d.count));
    this.sound.duck(frozen && this.mode !== 'demo');
    if (this.world.over) this.end(now);
    this.on.frame?.();
  }

  private end(now: number): void {
    if (!this.endAt) this.endAt = now;
    if (this.endAt < 0 || now - this.endAt < (this.mode === 'demo' ? 1800 : 900)) return;
    this.endAt = -1;
    if (this.mode === 'demo') return this.nextDemo();
    const w = this.world;
    const toy = this.def.par > 99;
    const medals = !w.won || toy ? 0 : 1 | (w.saved >= this.def.best ? 2 : 0) | (w.used <= this.def.par ? 4 : 0) | (this.rewound ? 0 : 8);
    const fresh = this.mode === 'play' && medals ? save.award(this.def.id, medals) : 0;
    this.on.finished?.({ won: w.won, saved: w.saved, used: w.used, medals, fresh });
  }
}
