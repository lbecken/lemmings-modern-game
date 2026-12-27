import type { Job, State } from './types';
import { Timeline } from './timeline';
import { World } from './world';
import type { LevelDef } from './types';

/**
 * One line of a scripted playthrough: wait until wick `id` meets the condition, then act.
 * Lines run in order. Used by the level tests, the title screen demo and "show me".
 */
export interface Cue {
  id: number;
  /** For 'turnback' only `t` counts, and `id` is ignored. Ids start from 0 again afterwards. */
  job: Job | 'recall' | 'turnback';
  /** Horizontal position to wait for, in the direction the wick is facing. */
  x?: number;
  dir?: 1 | -1;
  /** Vertical range the wick must be in. */
  y?: [number, number];
  state?: State;
  /** Earliest tick. */
  t?: number;
}

export class Player {
  private i = 0;
  constructor(readonly cues: Cue[]) {}
  get done(): boolean {
    return this.i >= this.cues.length;
  }
  /** Issue every cue that is ready. Call once before each step. */
  act(tl: Pick<Timeline, 'tick' | 'world' | 'issue'>): void {
    while (!this.done) {
      const c = this.cues[this.i]!;
      if (c.job === 'turnback') {
        if (tl.tick < (c.t ?? 0) || !tl.issue({ kind: 'turnback' })) return;
        this.i++;
        continue;
      }
      const w = tl.world.wicks[c.id];
      if (!w || tl.tick < (c.t ?? 0)) return;
      if (c.state && w.state !== c.state) return;
      if (c.dir && w.dir !== c.dir) return;
      if (c.x !== undefined && (w.x - c.x) * w.dir < 0) return;
      if (c.y && (w.y < c.y[0] || w.y > c.y[1])) return;
      const ok = tl.issue(c.job === 'recall' ? { kind: 'recall', id: c.id } : { kind: 'assign', id: c.id, job: c.job });
      if (!ok) return;
      this.i++;
    }
  }
}

export function runScript(def: LevelDef, cues: Cue[], maxTicks = 6000): { timeline: Timeline; finished: boolean; cuesDone: boolean } {
  const timeline = new Timeline(new World(def));
  const p = new Player(cues);
  while (!timeline.world.over && timeline.tick < maxTicks) {
    p.act(timeline);
    timeline.step();
  }
  return { timeline, finished: timeline.world.over, cuesDone: p.done };
}
