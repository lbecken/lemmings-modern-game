/**
 * How exact does the timing have to be? Gives each order of a solution to other lanterns
 * and at other moments, and reports how long the best and all chances last, in seconds.
 * Under a quarter of a second at best is unfair, even with a pause button.
 *
 *   npm run slack -- [level ids...]
 *
 * With no ids it splits the levels over several processes.
 */
import { spawn } from 'node:child_process';
import { availableParallelism } from 'node:os';
import { LEVELS } from '../src/levels';
import { SOLUTIONS } from '../src/levels/solutions';
import { type Cue, Player, runScript } from '../src/sim/script';
import type { LevelDef } from '../src/sim/types';
import { World } from '../src/sim/world';

const REACH = 300;
const STEP = 2;

const hand = (w: World) => ({
  world: w,
  get tick() {
    return w.tick;
  },
  issue: (c: Parameters<Parameters<Player['act']>[0]['issue']>[0]) => w.apply({ ...c, t: w.tick }),
});

/** Play on from `w`. Later orders wait for their place, as a player would. */
function wins(w: World, cues: Cue[], end: number): boolean {
  const p = new Player(cues);
  const h = hand(w);
  while (!w.over && w.tick < end) {
    p.act(h);
    if (w.won) return true;
    // Too many lost, and no turn coming that would bring them back.
    if (w.def.count - w.lost < w.def.need && (p.done || !cues.some((c) => c.job === 'turnback'))) return false;
    w.step();
    w.events = [];
  }
  return w.won;
}

function report(def: LevelDef): void {
  const cues = SOLUTIONS[def.id] ?? [];
  const { commands, tick } = runScript(def, cues).timeline;
  const parts = cues.flatMap((cue, k) => {
    const { job } = cue;
    if (job === 'recall' || job === 'turnback') return [];
    const at = commands[k]!.t;
    const next = commands.slice(k + 1).find((o) => o.kind === 'turnback')?.t ?? Infinity;
    const w = new World(def);
    const p = new Player(cues.slice(0, k));
    const run = new Map<number, number>();
    let best = 0;
    let all = 0;
    while (!w.over && w.tick <= Math.min(at + REACH, next)) {
      p.act(hand(w));
      if (p.done && w.tick >= at - REACH && (w.tick - at) % STEP === 0) {
        let any = false;
        for (const o of w.wicks) {
          let ok = false;
          if (w.canAssign(o, job)) {
            const trial = w.clone();
            trial.apply({ kind: 'assign', t: w.tick, id: o.id, job });
            ok = wins(trial, cues.slice(k + 1), tick + 500);
          }
          const n = ok ? (run.get(o.id) ?? 0) + STEP : 0;
          run.set(o.id, n);
          best = Math.max(best, n);
          any ||= ok;
        }
        if (any) all += STEP;
      }
      w.step();
      w.events = [];
    }
    return [`${job} ${(best / 30).toFixed(1)}s (${(all / 30).toFixed(1)}s in all)${best < 8 ? ' TIGHT' : ''}`];
  });
  console.log(`${def.id.padEnd(10)} ${parts.join(', ')}`);
}

const only = process.argv.slice(2);
if (only.length) for (const l of LEVELS) if (only.includes(l.id)) report(l);
if (!only.length) {
  const queue = LEVELS.map((l) => l.id);
  const next = (): void => {
    const id = queue.shift();
    if (id) spawn('npx', ['vite-node', 'tools/slack.ts', id], { stdio: 'inherit' }).on('exit', next);
  };
  for (let i = 0; i < Math.max(1, availableParallelism() - 1); i++) next();
}
