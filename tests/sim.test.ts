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
