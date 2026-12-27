import * as K from '../sim/constants';
import type { Preview } from '../sim/preview';
import { type Job, type LevelDef, type SimEvent, type Wick } from '../sim/types';
import { type World, isActive } from '../sim/world';
import { seeded } from './backdrop';
import { JOB_COLOR, PLAIN, type RGB, THEMES, hex } from './palette';
import { Particles } from './particles';
import type { Camera, Glow, Renderer } from './renderer';
import type { Anim } from './wickArt';

const TINTS = Object.fromEntries(Object.entries(JOB_COLOR).map(([k, v]) => [k, hex(v)])) as Record<Job, RGB>;
const PLAIN_TINT = hex(PLAIN);
const RED: RGB = hex('#ff5a4f');
const WHITE: RGB = [1, 1, 1];

const STATE_JOB: Partial<Record<Wick['state'], Job>> = {
  beacon: 'beacon', bouncer: 'bouncer', bridge: 'bridger', shrug: 'bridger', tunnel: 'tunneler',
  carve: 'carver', delve: 'delver', fuse: 'popper', climb: 'climber', hoist: 'climber', drift: 'drifter',
};
/** Seconds one loop of each animation takes. */
const LOOP: Record<Anim, number> = {
  walk: 0.42, fall: 0.35, drift: 1.6, flight: 0.5, climb: 0.55, hoist: 0.27, beacon: 1.8, bouncer: 2.2, sproing: 0.4,
  bridge: K.PLANK_TICKS / K.TPS, shrug: 0.73, tunnel: 0.42, carve: 0.42, delve: 0.42, fuse: K.POP_FUSE / K.TPS, home: 0.5, splat: 0.3, sink: 1,
};
const ONCE = new Set<Anim>(['hoist', 'shrug', 'fuse', 'splat', 'sproing']);

interface Plant {
  x: number;
  y: number;
  kind: number;
  scale: number;
  flip: boolean;
  sway: number;
  alive: boolean;
  push: number;
}

export interface Overlay {
  hover: number | null;
  /** Whether the hovered wick can take the selected job. */
  ok: boolean;
  job: Job | null;
  preview: Preview | null;
}

/** Turns the state of the simulation into pictures: poses, light, plants, sparks. Reads the world, never writes it. */
export class Stage {
  readonly fx = new Particles();
  private plants: Plant[] = [];
  private time = 0;
  private shake = 0;
  private flash = 0;
  private dawn = 0;
  private hearthPulse = 0;
  private sproing = new Map<number, number>();
  private squash = new Map<number, number>();
  private rnd = seeded(7);
  private def!: LevelDef;
  /** Turned down by the reduced motion setting. */
  motion = 1;

  constructor(readonly r: Renderer) {}

  load(world: World): void {
    this.def = world.def;
    this.fx.clear();
    this.sproing.clear();
    this.squash.clear();
    this.dawn = this.flash = this.shake = this.hearthPulse = 0;
    this.r.setWorld(world.def.world);
    this.r.resetTerrain();
    this.r.syncTerrain(world.terrain);
    this.plant(world);
  }

  private plant(world: World): void {
    const rnd = seeded(this.def.id.length * 31 + this.def.size[0]);
    const [w, h] = this.def.size;
    this.plants = [];
    let last = -20;
    for (let x = 4; x < w - 4; x += 3) {
      for (let y = 14; y < h - 8; y++) {
        if (world.terrain.get(x, y) !== 1 || world.terrain.get(x, y - 1) !== 0) continue;
        if (world.terrain.get(x - 3, y + 2) !== 1 || world.terrain.get(x + 3, y + 2) !== 1) continue;
        if (rnd() < 0.3 && x - last > 7 && !this.def.hearths.some((e) => Math.abs(e.x - x) < 20 && Math.abs(e.y - y) < 20)) {
          const kind = [0, 1, 1, 1, 2][Math.floor(rnd() * 5)]!;
          this.plants.push({ x, y: y + 0.8, kind, scale: 0.75 + rnd() * 0.6, flip: rnd() > 0.5, sway: rnd() * 6, alive: true, push: 0 });
          last = x;
        }
        y += 14;
      }
    }
  }

  private spread(n: number, f: (r: () => number) => void): void {
    for (let i = 0; i < Math.ceil(n * (0.4 + 0.6 * this.motion)); i++) f(this.rnd);
  }

  /** Scraps of the ground's own paper. */
  private scraps(x: number, y: number, n: number, power: number, dir = 0): void {
    const colors = THEMES[this.def.world].scraps;
    this.spread(n, (r) =>
      this.fx.emit({
        f: this.r.props.scrap, x, y, vx: (r() - 0.5) * power + dir * power * 0.5, vy: -r() * power * 0.9, g: 150, drag: 1.4,
        rot: r() * 6, spin: (r() - 0.5) * 12, life: 0.7 + r() * 0.8, s0: 0.5 + r() * 0.6, s1: 0.4, tint: hex(colors[Math.floor(r() * colors.length)]!), flutter: 10, flat: 0.55,
      }),
    );
  }
  private sparks(x: number, y: number, n: number, power: number, tint: RGB, to?: { x: number; y: number }): void {
    this.spread(n, (r) => {
      const a = r() * 6.28;
      this.fx.emit({ f: this.r.props.dot, x, y, vx: Math.cos(a) * power * r(), vy: Math.sin(a) * power * r() - power * 0.3, g: to ? 0 : 60, drag: 2, life: 0.5 + r() * 0.7, s0: 0.5 + r() * 0.5, s1: 0.1, tint, glow: 1.8, flat: 1, add: true, to });
    });
  }
  private ring(x: number, y: number, s0: number, s1: number, tint: RGB, life = 0.45): void {
    this.fx.emit({ f: this.r.props.ring, x, y, life, s0, s1, tint, glow: 1.6, flat: 1, add: true, alpha: 0.8 });
  }

  event(e: SimEvent): void {
    const hearth = this.def.hearths[0]!;
    switch (e.kind) {
      case 'spawn':
        return this.sparks(e.x, e.y - 14, 5, 30, PLAIN_TINT);
      case 'assign':
        this.ring(e.x, e.y - 6, 1.5, 0.45, TINTS[e.job], 0.3);
        return this.sparks(e.x, e.y - 7, 12, 60, TINTS[e.job]);
      case 'recall':
        return this.ring(e.x, e.y - 6, 0.4, 1.6, PLAIN_TINT);
      case 'plank':
        this.fx.emit({ f: this.r.props.puff, x: e.x + e.dir * 5, y: e.y - 1, life: 0.3, s0: 0.2, s1: 0.5, alpha: 0.4 });
        return;
      case 'dig':
        return this.scraps(e.x, e.y, 5, 70, e.how === 'tunnel' ? -0.6 : 0);
      case 'clink':
        return this.sparks(e.x, e.y - 6, 14, 90, WHITE);
      case 'land':
        if (e.drop > 20) {
          this.squash.set(e.id, this.time);
          this.fx.emit({ f: this.r.props.puff, x: e.x, y: e.y - 1, life: 0.35, s0: 0.3, s1: 0.9, alpha: 0.35 });
        }
        return;
      case 'launch':
        this.sproing.set(e.pad, this.time);
        this.ring(e.x, e.y + 4, 0.3, 1, TINTS.bouncer, 0.3);
        return;
      case 'open-drift':
        return this.ring(e.x, e.y - 9, 0.5, 1.1, TINTS.drifter, 0.35);
      case 'splat':
      case 'lost':
      case 'sink': {
        // The paper is spent, but the little light gets away.
        this.fx.emit({ f: this.r.props.puff, x: e.x, y: e.y - 4, life: 0.6, s0: 0.5, s1: 1.3, alpha: 0.45 });
        this.fx.emit({ f: this.r.props.dot, x: e.x, y: e.y - 6, vy: -26, life: 2, s0: 1, s1: 0.4, tint: PLAIN_TINT, glow: 2, flat: 1, add: true, flutter: 9 });
        if (e.kind === 'splat') this.scraps(e.x, e.y - 2, 9, 60);
        if (e.kind === 'sink')
          this.spread(9, (r) => this.fx.emit({ f: this.r.props.dot, x: e.x + (r() - 0.5) * 8, y: e.y, vx: (r() - 0.5) * 40, vy: -40 - r() * 50, g: 190, life: 0.7, s0: 0.45, s1: 0.2, tint: hex(THEMES[this.def.world].water), glow: 1.4 }));
        return;
      }
      case 'pop': {
        this.shake = 1;
        this.flash = 0.5;
        this.ring(e.x, e.y, 0.6, 3.4, WHITE, 0.4);
        this.scraps(e.x, e.y, 46, 190);
        // Confetti in every job's colour.
        const all = Object.values(TINTS);
        this.spread(34, (r) => {
          const a = r() * 6.28;
          this.fx.emit({ f: this.r.props.leaf, x: e.x, y: e.y, vx: Math.cos(a) * 170 * r(), vy: Math.sin(a) * 170 * r() - 60, g: 70, drag: 2.2, rot: a, spin: 6, life: 1.6 + r(), s0: 0.6, s1: 0.5, tint: all[Math.floor(r() * all.length)], flutter: 26, flat: 0.9 });
        });
        return this.sparks(e.x, e.y, 24, 150, PLAIN_TINT);
      }
      case 'home':
        this.hearthPulse = 1;
        return this.sparks(e.x, e.y - 8, 14, 60, PLAIN_TINT, { x: hearth.x, y: hearth.y - 22 });
      case 'goal':
        this.flash = 0.35;
        this.ring(e.x, e.y - 18, 1, 12, hex(THEMES[this.def.world].glow), 1.1);
        this.ring(e.x, e.y - 18, 0.5, 7, PLAIN_TINT, 0.8);
        return this.sparks(e.x, e.y - 20, 60, 190, PLAIN_TINT);
    }
  }

  private frameOf(w: Wick, alpha: number): { anim: Anim; k: number } {
    let anim = w.state as Anim;
    let t = (w.t + alpha) / K.TPS;
    if (w.state === 'bouncer') {
      const since = this.time - (this.sproing.get(w.id) ?? -9);
      if (since < LOOP.sproing) return { anim: 'sproing', k: since / LOOP.sproing };
    }
    if (w.state === 'gone') anim = 'walk';
    const loop = LOOP[anim];
    if (!ONCE.has(anim)) t += w.id * 0.137;
    return { anim, k: ONCE.has(anim) ? Math.min(0.999, t / loop) : (t / loop) % 1 };
  }

  tintOf(w: Wick): RGB {
    const j = STATE_JOB[w.state];
    return j ? TINTS[j] : PLAIN_TINT;
  }

  update(dt: number): void {
    this.time += dt;
    this.fx.update(dt);
    this.shake = Math.max(0, this.shake - dt * 2.6);
    this.flash = Math.max(0, this.flash - dt * 2.2);
    this.hearthPulse = Math.max(0, this.hearthPulse - dt * 1.8);
  }

  draw(world: World, cam: Camera, alpha: number, o: Overlay, dt: number): void {
    const { r } = this;
    const { props } = r;
    const def = this.def;
    const theme = THEMES[def.world];
    r.syncTerrain(world.terrain);

    // Every lantern that gets home turns the backlight up a little.
    const goal = Math.min(1, world.saved / def.need) * 0.75 + (world.saved / def.count) * 0.25;
    this.dawn += (goal - this.dawn) * Math.min(1, dt * 1.6);

    const glows: Glow[] = [];
    const warm = PLAIN_TINT;
    for (const e of def.hearths) glows.push({ x: e.x, y: e.y - 16, r: 64 + 40 * this.dawn + 14 * this.hearthPulse, color: warm, power: 0.55 + 0.5 * this.dawn + 0.5 * this.hearthPulse });
    for (const h of def.hatches) glows.push({ x: h.x, y: h.y - 22, r: 46, color: warm, power: 0.45 });
    for (const l of def.lamps ?? []) glows.push({ x: l.x, y: l.y, r: 90, color: warm, power: 0.7 });
    const beacons = (def.lamps ?? []).map((l) => ({ x: l.x, y: l.y }));
    const at = (w: Wick) => ({ x: w.px + (w.x - w.px) * alpha, y: w.py + (w.y - w.py) * alpha });
    for (const w of world.wicks) {
      if (w.state === 'gone') continue;
      const p = at(w);
      const tint = this.tintOf(w);
      if (w.state === 'beacon') {
        beacons.push({ x: w.x, y: w.y - 6 });
        glows.push({ x: p.x, y: p.y - 7, r: K.LIGHT_RADIUS * 1.12, color: tint, power: 0.55 + 0.05 * Math.sin(this.time * 3) });
      }
      const dying = w.state === 'splat' || w.state === 'sink' ? Math.max(0, 1 - w.t / 14) : 1;
      const fuse = w.state === 'fuse' ? 1 + 2 * (w.t / K.POP_FUSE) : 1;
      glows.push({ x: p.x, y: p.y - 6, r: 25 * Math.sqrt(fuse), color: tint, power: 0.34 * dying * fuse });
    }

    const sh = this.shake * this.shake * 3.2 * this.motion;
    const view: Camera = { ...cam, x: cam.x + Math.sin(this.time * 71) * sh, y: cam.y + Math.cos(this.time * 83) * sh };

    const clip = r.viewOf(view);
    const ambient = r.ambientOf(this.dawn);
    r.render({
      cam: view,
      time: this.time,
      dawn: this.dawn,
      glows,
      beacons,
      water: def.water ?? [],
      updrafts: def.updrafts ?? [],
      flash: this.flash * (0.3 + 0.7 * this.motion),
      behind: () => {
        for (const l of def.lamps ?? []) r.propBatch.add(props.lamp, l.x, l.y, { tint: warm, glow: 1.5 });
        for (const h of def.hatches) r.propBatch.add(props.hatch[world.tick >= K.HATCH_OPENS ? 1 : 0], h.x, h.y - 11, { tint: warm, glow: 1.25, rot: Math.sin(this.time * 0.9) * 0.012 * this.motion });
        for (const e of def.hearths) {
          const s = 1 + 0.05 * this.hearthPulse;
          r.propBatch.add(props.hearth, e.x, e.y + 0.6, { tint: warm, glow: 1.15 + 0.45 * this.dawn + 0.5 * this.hearthPulse, sx: 2 - s, sy: s });
        }
      },
      front: () => {
        for (const p of this.plants) {
          if (!p.alive) continue;
          if (world.terrain.get(Math.round(p.x), Math.round(p.y)) === 0) {
            p.alive = false;
            this.spread(5, (q) => this.fx.emit({ f: props.leaf, x: p.x, y: p.y - 5, vx: (q() - 0.5) * 40, vy: -20 * q(), g: 34, drag: 1, spin: 3, rot: q() * 6, life: 1.4 + q(), s0: 0.7, s1: 0.6, tint: hex(theme.top), flutter: 24 }));
            continue;
          }
          // Plants bend away from anyone brushing past.
          let push = 0;
          for (const w of world.wicks) if (isActive(w) && Math.abs(w.y - p.y) < 8 && Math.abs(w.x - p.x) < 7) push = w.dir * 2.4;
          p.push += (push - p.push) * Math.min(1, dt * 9);
          r.propBatch.add(props.decor[def.world][p.kind]!, p.x, p.y, {
            scale: p.scale, flip: p.flip, lean: p.push + Math.sin(this.time * 1.3 + p.sway) * 0.45 * this.motion, tint: hex(theme.top), glow: def.world === 'glimmer' ? 1.05 : 0.95,
          });
        }
        r.propBatch.flush(clip, ambient, this.lightTex());
        for (const w of world.wicks) {
          if (w.state === 'gone' || w.state === 'splat' || w.state === 'sink') continue;
          const p = at(w);
          r.propBatch.add(props.dot, p.x, p.y - 7, { tint: this.tintOf(w), scale: w.state === 'beacon' ? 7 : 4, alpha: 0.42, glow: 1.2, flat: 1 });
        }
        r.propBatch.flush(clip, ambient, this.lightTex());
        for (const w of world.wicks) {
          if (w.state === 'gone') continue;
          const { anim, k } = this.frameOf(w, alpha);
          const frames = r.wicks[anim];
          const p = at(w);
          const since = this.time - (this.squash.get(w.id) ?? -9);
          const sq = since < 0.22 ? Math.sin((since / 0.22) * Math.PI) * 0.26 : 0;
          const home = w.state === 'home' ? Math.min(1, w.t / 26) : 0;
          const hot = w.state === 'fuse' ? 1 + (w.t / K.POP_FUSE) * 1.5 : w.state === 'beacon' ? 1.75 : 1.42;
          r.wickBatch.add(frames[Math.floor(k * frames.length) % frames.length]!, p.x, p.y - home * 3, {
            flip: w.dir < 0, sx: 1 + sq, sy: 1 - sq, tint: this.tintOf(w), glow: hot, flat: 0.25, scale: 1 - home * 0.45, alpha: 1 - home * home,
          });
          // Pips over the head: lasting skills and queued jobs.
          const pips: RGB[] = [];
          if (w.climber && w.state !== 'climb') pips.push(TINTS.climber);
          if (w.drifter && w.state !== 'drift') pips.push(TINTS.drifter);
          if (w.next) pips.push(TINTS[w.next]);
          pips.forEach((c, i) => r.propBatch.add(props.scrap, p.x + (i - (pips.length - 1) / 2) * 3.4, p.y - 16.5, { tint: c, scale: 0.62, rot: 0.7, flat: 1, glow: 1.1 }));
        }
        r.wickBatch.flush(clip, ambient, this.lightTex());
        this.overlay(world, o, at);
      },
      sparks: () => {
        this.fx.draw(r.propBatch, false);
        r.propBatch.flush(clip, ambient, this.lightTex());
        this.fx.draw(r.propBatch, true);
      },
    });
  }
  private lightTex(): WebGLTexture {
    return this.r.lightTexture;
  }

  /** The selected lantern and a dotted trail of where an order would take it. */
  private overlay(world: World, o: Overlay, at: (w: Wick) => { x: number; y: number }): void {
    if (o.hover === null) return;
    const w = world.wicks[o.hover];
    if (!w || w.state === 'gone') return;
    const { props, propBatch: b } = this.r;
    const p = at(w);
    const tint = o.job ? (o.ok ? TINTS[o.job] : RED) : WHITE;
    b.add(props.reticle, p.x, p.y - 6.5, { tint, rot: this.time * 1.4 * this.motion, scale: 0.95, flat: 1, glow: 1.3 });
    if (!o.ok && o.job) b.add(props.cross, p.x, p.y - 20, { tint: RED, flat: 1, scale: 0.7 });
    if (o.ok && o.job) b.add(props.arrow, p.x, p.y - 20 - Math.abs(Math.sin(this.time * 5)) * 1.5, { tint, flat: 1, glow: 1.3, scale: 0.8 });
    const path = o.preview?.path;
    if (!path || !o.ok) return;
    path.forEach((q, i) => {
      if (i < 2) return;
      const run = (i * 0.12 - this.time * 1.6 * this.motion) % 1;
      b.add(props.dot, q.x, q.y - 5, { tint, flat: 1, glow: 1.5, alpha: (0.95 - (i / path.length) * 0.5) * (0.6 + 0.4 * Math.abs(run)), scale: 0.42 });
    });
    const last = path[path.length - 1]!;
    if (o.preview!.end === 'lost') b.add(props.cross, last.x, last.y - 5, { tint: RED, flat: 1, glow: 1.4, scale: 1.2 });
    if (o.preview!.end === 'home') b.add(props.ring, last.x, last.y - 6, { tint: PLAIN_TINT, flat: 1, glow: 1.6, scale: 0.7 });
  }
}
