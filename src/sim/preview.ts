import type { Job } from './types';
import { type World, isActive, isPost } from './world';

export interface Preview {
  path: { x: number; y: number }[];
  end: 'home' | 'lost' | 'moving';
  /** Where the job itself finishes, if it does within the window. */
  done?: { x: number; y: number };
}

/** Run the real rules ahead on a private copy to show what one order would do. */
export function preview(world: World, id: number, job: Job | null, ticks = 240): Preview {
  const w = world.clone();
  w.spawning = false;
  w.events = [];
  if (job && !w.apply({ t: w.tick, kind: 'assign', id, job })) return { path: [], end: 'moving' };
  // Only this wick and the posts that steer it matter; dropping the rest keeps this fast.
  for (const o of w.wicks) if (o.id !== id && !isPost(o)) o.state = 'gone';
  const me = w.wicks[id]!;
  const busy = me.state;
  const out: Preview = { path: [{ x: me.x, y: me.y }], end: 'moving' };
  for (let i = 0; i < ticks; i++) {
    w.step();
    if (!out.done && me.state !== busy && busy !== 'walk') out.done = { x: me.x, y: me.y };
    if (!isActive(me)) {
      out.path.push({ x: me.x, y: me.y });
      out.end = me.state === 'home' ? 'home' : 'lost';
      break;
    }
    if (i % 3 === 0) out.path.push({ x: me.x, y: me.y });
  }
  return out;
}
