import { describe, expect, it } from 'vitest';
import * as K from '../src/sim/constants';
import { preview } from '../src/sim/preview';
import { Timeline } from '../src/sim/timeline';
import { type LevelDef, Mat } from '../src/sim/types';
import { World } from '../src/sim/world';

const flat = (over: Partial<LevelDef> = {}): LevelDef => ({
  id: 't', name: 't', world: 'fern', hint: '', size: [400, 200], count: 1, need: 1, every: 30,
  jobs: { climber: 9, drifter: 9, beacon: 9, bridger: 9, tunneler: 9, carver: 9, delver: 9, bouncer: 9, popper: 9 },
  best: 1, par: 1,
  terrain: [{ kind: 'rect', x: 0, y: 150, w: 400, h: 50 }],
  hatches: [{ x: 50, y: 130, dir: 1 }], hearths: [{ x: 390, y: 150 }],
  ...over,
});
const until = (tl: Timeline, f: () => boolean, max = 2000) => {
  for (let i = 0; i < max && !f(); i++) tl.step();
  expect(f()).toBe(true);
};
const start = (over: Partial<LevelDef> = {}) => {
  const tl = new Timeline(new World(flat(over)));
  until(tl, () => tl.world.wicks[0]?.state === 'walk');
  return tl;
};

describe('movement', () => {
  it('walks to the hearth unaided on flat ground', () => {
    const tl = start();
    until(tl, () => tl.world.over);
    expect(tl.world.saved).toBe(1);
  });
  it('turns at a wall and steps over a low ledge', () => {
    const wall = start({ terrain: [...flat().terrain, { kind: 'rect', x: 120, y: 150 - K.STEP_UP - 1, w: 9, h: 20 }] });
    until(wall, () => wall.world.wicks[0]!.dir === -1);
    const ledge = start({ terrain: [...flat().terrain, { kind: 'rect', x: 120, y: 150 - K.STEP_UP, w: 60, h: 20 }] });
    until(ledge, () => ledge.world.wicks[0]!.x > 130);
    expect(ledge.world.wicks[0]!.y).toBe(150 - K.STEP_UP);
  });
  it('survives the safe drop and not one cell more', () => {
    for (const [extra, alive] of [[0, true], [1, false]] as const) {
      const tl = new Timeline(new World(flat({ hatches: [{ x: 50, y: 150 - K.SAFE_FALL - extra, dir: 1 }] })));
      until(tl, () => ['walk', 'splat'].includes(tl.world.wicks[0]?.state ?? ''));
      expect(tl.world.wicks[0]!.state === 'walk').toBe(alive);
    }
  });
});

describe('jobs', () => {
  it('a beacon turns walkers and can be recalled', () => {
    const tl = start({ count: 2 });
    until(tl, () => tl.world.wicks[0]!.x > 65);
    tl.issue({ kind: 'assign', id: 0, job: 'beacon' });
    until(tl, () => tl.world.wicks[1]?.state === 'walk' && tl.world.wicks[1]!.dir === -1);
    expect(tl.issue({ kind: 'recall', id: 0 })).toBe(true);
    expect(tl.world.wicks[0]!.state).toBe('walk');
  });
  it('a bridger lays every plank and climbs', () => {
    const tl = start();
    const y = tl.world.wicks[0]!.y;
    tl.issue({ kind: 'assign', id: 0, job: 'bridger' });
    until(tl, () => tl.world.wicks[0]!.state === 'shrug');
    expect(y - tl.world.wicks[0]!.y).toBe(K.PLANKS * K.PLANK_RISE);
  });
  it('a delver stops at basalt', () => {
    const tl = start({ terrain: [...flat().terrain, { kind: 'rect', x: 0, y: 170, w: 400, h: 30, mat: Mat.Basalt }] });
    tl.issue({ kind: 'assign', id: 0, job: 'delver' });
    until(tl, () => tl.world.wicks[0]!.state === 'walk');
    expect(tl.world.wicks[0]!.y).toBe(170);
  });
  it('an order given in mid-air starts on landing', () => {
    const tl = new Timeline(new World(flat({ count: 2 })));
    until(tl, () => tl.world.wicks.length === 1);
    expect(tl.issue({ kind: 'assign', id: 0, job: 'bouncer' })).toBe(true);
    until(tl, () => tl.world.wicks[0]!.state === 'bouncer');
    expect(tl.world.wicks[0]!.x).toBe(50);
  });
  it('glimmerstone holds only in the light', () => {
    const def = flat({ terrain: [{ kind: 'rect', x: 0, y: 150, w: 400, h: 50, mat: Mat.Glimmer }], hatches: [{ x: 50, y: 130, dir: 1 }] });
    const dark = new Timeline(new World(def));
    until(dark, () => dark.world.over);
    expect(dark.world.lost).toBe(1);
    const lit = new Timeline(new World({ ...def, lamps: [{ x: 60, y: 130 }] }));
    until(lit, () => lit.world.wicks[0]?.state === 'walk');
  });
});

it('posts go home by themselves once nobody is left to guide', () => {
  const tl = start();
  tl.issue({ kind: 'assign', id: 0, job: 'beacon' });
  until(tl, () => tl.world.over);
  expect(tl.world.saved).toBe(1);
});

describe('time', () => {
  it('rewinding and replaying gives exactly the same world', () => {
    const tl = start({ count: 8 });
    tl.issue({ kind: 'assign', id: 0, job: 'bridger' });
    for (let i = 0; i < 60; i++) tl.step();
    tl.issue({ kind: 'assign', id: 1, job: 'tunneler' });
    tl.issue({ kind: 'assign', id: 2, job: 'delver' });
    for (let i = 0; i < 200; i++) tl.step();
    const at = tl.tick;
    const hash = tl.world.hash();
    for (const back of [at - 1, 100, 0]) {
      tl.seek(back);
      expect(tl.tick).toBe(back);
      tl.seek(at);
      expect(tl.world.hash()).toBe(hash);
    }
  });
  it('a new order after a rewind drops the old future', () => {
    const tl = start({ count: 3 });
    const t = tl.tick;
    for (let i = 0; i < 50; i++) tl.step();
    tl.issue({ kind: 'assign', id: 0, job: 'delver' });
    for (let i = 0; i < 50; i++) tl.step();
    tl.seek(t);
    expect(tl.replaying).toBe(true);
    tl.issue({ kind: 'assign', id: 0, job: 'bridger' });
    expect(tl.commands.map((c) => c.kind === 'assign' && c.job)).toEqual(['bridger']);
    expect(tl.end).toBe(t);
  });
  it('orders given on the tick you rewind to survive a second order', () => {
    const tl = start({ count: 3 });
    until(tl, () => tl.world.wicks[1]?.state === 'walk');
    const t = tl.tick;
    tl.issue({ kind: 'assign', id: 0, job: 'climber' });
    tl.issue({ kind: 'assign', id: 1, job: 'delver' });
    for (let i = 0; i < 90; i++) tl.step();
    const h = tl.world.hash();
    tl.seek(10);
    tl.seek(t + 90);
    expect(tl.world.hash()).toBe(h);
  });
  it('a preview never changes the real game', () => {
    const tl = start({ count: 4 });
    const h = tl.world.hash();
    const p = preview(tl.world, 0, 'delver');
    expect(p.end).toBe('lost');
    expect(tl.world.hash()).toBe(h);
    for (let i = 0; i < 100; i++) tl.step();
    expect(tl.world.terrain.get(60, 151)).toBe(Mat.Earth);
  });
});

describe('turning back', () => {
  const twice = (over: Partial<LevelDef> = {}) => start({ count: 2, need: 2, turns: 2, ...over });

  it('returns everyone to the hatch, keeps the ground and does not refund orders', () => {
    const tl = twice();
    tl.issue({ kind: 'assign', id: 0, job: 'bridger' });
    until(tl, () => tl.world.wicks[0]!.state === 'shrug');
    const ground = tl.world.terrain.hash();
    expect(tl.issue({ kind: 'turnback' })).toBe(true);
    const w = tl.world;
    expect([w.out, w.saved, w.lost, w.spawned, w.turns, w.used, w.jobs.bridger]).toEqual([0, 0, 0, 0, 1, 2, 8]);
    expect(w.terrain.hash()).toBe(ground);
  });
  it('brings back the lost, so a popper can still get home', () => {
    const tl = twice({ count: 1, need: 1 });
    tl.issue({ kind: 'assign', id: 0, job: 'popper' });
    until(tl, () => tl.world.stranded);
    for (let i = 0; i < 200; i++) tl.step();
    expect(tl.world.over).toBe(false);
    tl.issue({ kind: 'turnback' });
    until(tl, () => tl.world.over);
    expect(tl.world.won).toBe(true);
  });
  it('replays the last run as an echo, step for step, until that run ended', () => {
    const tl = twice();
    const seen: string[] = [];
    const first = new Timeline(new World(tl.world.def));
    while (first.tick < 150) {
      first.step();
      seen.push(first.world.wicks.map((w) => `${w.id}:${w.x},${w.y}`).join());
    }
    first.issue({ kind: 'turnback' });
    for (const was of seen) {
      first.step();
      expect(first.world.ghosts.map((w) => `${w.id}:${w.x},${w.y}`).join()).toBe(was);
    }
    first.step();
    expect(first.world.ghosts).toEqual([]);
  });
  it('an echo of a beacon shines but does not block', () => {
    const tl = twice({ terrain: [{ kind: 'rect', x: 0, y: 150, w: 90, h: 50 }, { kind: 'rect', x: 90, y: 150, w: 60, h: 50, mat: Mat.Glimmer }, { kind: 'rect', x: 150, y: 150, w: 250, h: 50 }] });
    until(tl, () => tl.world.wicks[0]!.x === 80);
    tl.issue({ kind: 'assign', id: 0, job: 'beacon' });
    for (let i = 0; i < 400; i++) tl.step();
    expect(tl.world.saved).toBe(0);
    tl.issue({ kind: 'turnback' });
    until(tl, () => tl.world.over);
    expect(tl.world.saved).toBe(2);
  });
  it('can be rewound like any other order, and seeks to the same world', () => {
    const tl = twice();
    for (let i = 0; i < 100; i++) tl.step();
    const before = tl.world.hash();
    const t = tl.tick;
    tl.issue({ kind: 'turnback' });
    for (let i = 0; i < 130; i++) tl.step();
    const after = tl.world.hash();
    const ghosts = JSON.stringify(tl.world.ghosts);
    tl.seek(t - 1);
    expect(tl.world.turns).toBe(2);
    tl.step();
    expect(tl.world.hash()).toBe(before);
    tl.seek(t + 130);
    expect(tl.world.hash()).toBe(after);
    expect(JSON.stringify(tl.world.ghosts)).toBe(ghosts);
  });
  it('previews and copies never write into the recorded run', () => {
    const tl = twice();
    for (let i = 0; i < 60; i++) {
      preview(tl.world, 0, 'bridger', 40);
      const fork = tl.world.clone();
      fork.apply({ t: fork.tick, kind: 'assign', id: 0, job: 'delver' });
      for (let k = 0; k < 5; k++) fork.step();
      tl.step();
    }
    const x = tl.world.wicks[0]!.x;
    const age = tl.world.age;
    tl.issue({ kind: 'turnback' });
    while (tl.world.age < age) tl.step();
    expect(tl.world.ghosts[0]).toMatchObject({ x, state: 'walk' });
  });
});

describe('the dark', () => {
  const night = (over: Partial<LevelDef> = {}) => start({ dark: [{ x: 120, y: 60, w: 60, h: 90 }], ...over });

  it('turns walkers round, and a bright light lets them through', () => {
    const tl = night();
    until(tl, () => tl.world.wicks[0]!.dir === -1);
    expect(tl.world.wicks[0]!.x).toBe(119);
    const lit = night({ lamps: [{ x: 150, y: 120 }] });
    until(lit, () => lit.world.over);
    expect(lit.world.saved).toBe(1);
  });
  it('does not stop anyone at work', () => {
    const tl = night();
    until(tl, () => tl.world.wicks[0]!.x === 110);
    tl.issue({ kind: 'assign', id: 0, job: 'bridger' });
    until(tl, () => tl.world.wicks[0]!.x > 130);
  });
  it('makes them sit when the light goes, and go on when it returns', () => {
    const tl = night({ count: 2, need: 2 });
    until(tl, () => tl.world.wicks[1]?.state === 'walk' && tl.world.wicks[0]!.dir === -1 && tl.world.wicks[0]!.x > tl.world.wicks[1]!.x && tl.world.wicks[1]!.x > 100);
    tl.issue({ kind: 'assign', id: 1, job: 'beacon' });
    until(tl, () => tl.world.wicks[0]!.x === 140);
    tl.issue({ kind: 'recall', id: 1 });
    until(tl, () => tl.world.wicks[0]!.state === 'wait', 5);
    for (let i = 0; i < 50; i++) tl.step();
    expect(tl.world.wicks[0]!.x).toBe(140);
    until(tl, () => tl.world.wicks[1]!.dir === 1 && tl.world.wicks[1]!.x === 110);
    tl.issue({ kind: 'assign', id: 1, job: 'beacon' });
    until(tl, () => tl.world.wicks[0]!.state === 'walk', 5);
  });
  it('ends the level when nobody can bring a light any more', () => {
    const tl = start({ jobs: { beacon: 1 }, dark: [{ x: 45, y: 60, w: 200, h: 90 }], count: 1 });
    until(tl, () => tl.world.wicks[0]!.state === 'wait');
    for (let i = 0; i < 100; i++) tl.step();
    expect(tl.world.over).toBe(false);
    tl.issue({ kind: 'assign', id: 0, job: 'beacon' });
    until(tl, () => tl.world.over);
    expect(tl.world.won).toBe(false);
  });
});

describe('cold lamps', () => {
  const lamps = [{ x: 118, y: 138, cold: true }];
  const dark = [{ x: 122, y: 60, w: 60, h: 90 }];

  it('stay dark until somebody touches them, then open the way', () => {
    const tl = start({ lamps, dark });
    expect(tl.world.dark(130, 150)).toBe(true);
    until(tl, () => tl.world.burning[0]!);
    expect(Math.abs(tl.world.wicks[0]!.x - 118)).toBeLessThanOrEqual(5);
    expect(tl.world.dark(130, 150)).toBe(false);
    until(tl, () => tl.world.over);
    expect(tl.world.saved).toBe(1);
  });
  it('burn on after turning back, and go out again on a rewind', () => {
    const tl = start({ lamps, dark, turns: 1 });
    const before = tl.tick;
    until(tl, () => tl.world.burning[0]!);
    tl.issue({ kind: 'turnback' });
    tl.step();
    expect(tl.world.wicks.length).toBe(0);
    expect(tl.world.dark(130, 150)).toBe(false);
    tl.seek(before);
    expect(tl.world.burning[0]).toBe(false);
    expect(tl.world.dark(130, 150)).toBe(true);
  });
  it('are not lit for real by a preview or a copy', () => {
    const tl = start({ lamps, dark });
    preview(tl.world, 0, 'drifter');
    const copy = tl.world.clone();
    for (let i = 0; i < 120; i++) copy.step();
    expect(copy.burning[0]).toBe(true);
    expect(tl.world.burning[0]).toBe(false);
  });
  it('a lone beacon keeps shining while time can still be turned back', () => {
    const tl = start({ turns: 1, hearths: [{ x: 300, y: 150 }] });
    tl.issue({ kind: 'assign', id: 0, job: 'beacon' });
    for (let i = 0; i < 200; i++) tl.step();
    expect(tl.world.wicks[0]!.state).toBe('beacon');
    expect(tl.world.stranded).toBe(true);
    tl.issue({ kind: 'turnback' });
    until(tl, () => tl.world.over);
    expect(tl.world.saved).toBe(1);
  });
});
