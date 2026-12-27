import type { Command, SimEvent } from './types';
import { World } from './world';

const SNAP_EVERY = 45;

type Distribute<T> = T extends Command ? Omit<T, 't'> : never;
export type Order = Distribute<Command>;

/**
 * A run of a level that can be moved through in time. It keeps the list of commands and
 * regular snapshots. Seeking restores the nearest snapshot and replays from there.
 *
 * After a rewind the old commands still play back. The first new order cuts off
 * everything after it, so looking back is always safe and changing your mind is one click.
 */
export class Timeline {
  world: World;
  commands: Command[] = [];
  /** Furthest tick reached on this branch. */
  end = 0;
  private snaps: World[] = [];

  constructor(world: World, commands: Command[] = []) {
    this.world = world;
    this.commands = commands.slice();
    this.end = commands.length ? commands[commands.length - 1]!.t : 0;
    this.snaps.push(world.clone());
  }

  get tick(): number {
    return this.world.tick;
  }
  get replaying(): boolean {
    return this.commands.some((c) => c.t >= this.tick);
  }

  issue(order: Order): boolean {
    const c = { ...order, t: this.tick } as Command;
    if (!this.world.clone().apply(c)) return false;
    this.commands = this.commands.filter((o) => o.t < this.tick);
    // Commands already given on this same tick have been applied, so put them back.
    this.commands.push(...this.pending, c);
    this.pending.push(c);
    this.world.apply(c);
    this.snaps = this.snaps.filter((s) => s.tick <= this.tick);
    this.end = this.tick;
    return true;
  }
  /** Commands given since the last step: applied to the world already. */
  private pending: Command[] = [];

  step(): SimEvent[] {
    const w = this.world;
    if (w.over) return [];
    for (const c of this.commands) if (c.t === w.tick && !this.pending.includes(c)) w.apply(c);
    this.pending = [];
    w.step();
    const events = w.events;
    w.events = [];
    if (w.tick % SNAP_EVERY === 0 && w.tick > this.snaps[this.snaps.length - 1]!.tick) this.snaps.push(w.clone());
    this.end = Math.max(this.end, w.tick);
    return events;
  }

  seek(tick: number): void {
    const target = Math.max(0, Math.min(tick, this.end));
    if (target === this.tick) return;
    const snap = this.snaps.filter((s) => s.tick <= target).pop()!;
    if (target < this.tick || snap.tick > this.tick) {
      this.world = snap.clone();
      this.pending = [];
    }
    while (this.tick < target && !this.world.over) this.step();
    this.world.events = [];
  }
}
