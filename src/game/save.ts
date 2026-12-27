export interface Settings {
  music: number;
  sfx: number;
  /** Less shake, flash and swaying. */
  calm: boolean;
  previews: boolean;
  follow: boolean;
}
/** 1: enough home. 2: everyone who can be saved. 4: fewest orders. 8: won without rewinding. */
export const MEDALS = [1, 2, 4, 8];

interface Data {
  /** Medals per level, added up. See MEDALS. */
  medals: Record<string, number>;
  settings: Settings;
}

const KEY = 'lantern-game.v1';

function load(): Data {
  const calm = typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;
  const base: Data = { medals: {}, settings: { music: 0.7, sfx: 0.8, calm, previews: true, follow: true } };
  try {
    const d = JSON.parse(localStorage.getItem(KEY) ?? '{}') as Partial<Data>;
    return { medals: { ...d.medals }, settings: { ...base.settings, ...d.settings } };
  } catch {
    return base;
  }
}

/** Progress lives in this browser only. Without storage the game still runs, it just forgets. */
export const save = {
  data: load(),
  write(): void {
    try {
      localStorage.setItem(KEY, JSON.stringify(this.data));
    } catch {
      /* private window */
    }
  },
  /** Returns the medals that are new. */
  award(id: string, medals: number): number {
    const had = this.data.medals[id] ?? 0;
    this.data.medals[id] = had | medals;
    this.write();
    return medals & ~had;
  },
  reset(): void {
    this.data.medals = {};
    this.write();
  },
};
