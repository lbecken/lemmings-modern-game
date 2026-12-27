/**
 * How far does blind luck get you? Plays every level many times with random orders and
 * reports how often that wins. A high share means a level is trial and error, not a puzzle.
 *
 *   npm run luck -- [runs per level] [level ids...]
 *
 * With no ids it splits the levels over several processes, so the whole set takes about a minute.
 */
import { spawn } from 'node:child_process';
import { availableParallelism } from 'node:os';
import { LEVELS } from '../src/levels';
import { JOBS } from '../src/sim/types';
import { World, isPost } from '../src/sim/world';

const runs = Number(process.argv[2] ?? 300);
const only = process.argv.slice(3);

/** Repeatable, so two reports can be compared. */
function dice(seed: number): () => number {
  let a = seed;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function play(def: (typeof LEVELS)[number], seed: number, mayTurn: boolean): World {
  const r = dice(seed);
  const w = new World(def);
  const limit = 2600 * (1 + (mayTurn ? (def.turns ?? 0) : 0));
  // Each run has its own temper: some give orders quickly, some wait.
  const eager = 0.004 + r() * 0.03;
  while (!w.over && w.tick < limit) {
    if (r() < eager && w.wicks.length) {
      const wick = w.wicks[Math.floor(r() * w.wicks.length)]!;
      if (isPost(wick)) {
        if (r() < 0.3) w.apply({ t: w.tick, kind: 'recall', id: wick.id });
      } else {
        const can = JOBS.filter((j) => w.canAssign(wick, j));
        if (can.length) w.apply({ t: w.tick, kind: 'assign', id: wick.id, job: can[Math.floor(r() * can.length)]! });
      }
    }
    if (mayTurn && w.turns > 0 && (w.stranded || (w.age > 200 && r() < 0.0012))) w.apply({ t: w.tick, kind: 'turnback' });
    if (!mayTurn && w.stranded) break;
    w.step();
    w.events = [];
  }
  return w;
}

function report(def: (typeof LEVELS)[number]): void {
  const line = [def.id.padEnd(10)];
  for (const mayTurn of def.turns ? [false, true] : [false]) {
    let won = 0;
    let all = 0;
    let best = 0;
    for (let i = 0; i < runs; i++) {
      const w = play(def, i * 7919 + def.id.length, mayTurn);
      if (w.won) won++;
      if (w.saved >= def.best) all++;
      best = Math.max(best, w.saved);
    }
    line.push(`${def.turns ? (mayTurn ? 'turning back: ' : 'never turning back: ') : ''}wins ${((won / runs) * 100).toFixed(1)}%, everyone ${((all / runs) * 100).toFixed(1)}%, best ${best} (need ${def.need}, top ${def.best})`);
  }
  console.log(line.join(' | '));
}

if (only.length) for (const l of LEVELS) if (only.includes(l.id)) report(l);
if (!only.length) {
  const queue = LEVELS.map((l) => l.id);
  const next = (): void => {
    const id = queue.shift();
    if (id) spawn('npx', ['vite-node', 'tools/luck.ts', String(runs), id], { stdio: 'inherit' }).on('exit', next);
  };
  for (let i = 0; i < Math.max(1, availableParallelism() - 1); i++) next();
}
