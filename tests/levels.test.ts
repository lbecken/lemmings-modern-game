import { describe, expect, it } from 'vitest';
import { LEVELS } from '../src/levels';
import { SOLUTIONS } from '../src/levels/solutions';
import { runScript } from '../src/sim/script';
import { Timeline } from '../src/sim/timeline';
import { World } from '../src/sim/world';

describe.each(LEVELS.map((l) => [l.id, l] as const))('%s', (id, def) => {
  const { timeline, finished, cuesDone } = runScript(def, SOLUTIONS[id] ?? []);

  it('has a solution that reaches every medal', () => {
    expect(cuesDone).toBe(true);
    expect(finished).toBe(true);
    expect(timeline.world.saved).toBe(def.best);
    expect(timeline.world.used).toBe(def.par);
    expect(def.best).toBeGreaterThanOrEqual(def.need);
  });
  it('cannot be won by doing nothing', () => {
    expect(runScript(def, [], 3000).timeline.world.saved).toBeLessThan(def.need);
  });
  if (def.turns)
    it('needs time to be turned back', () => {
      const cues = (SOLUTIONS[id] ?? []).filter((c) => c.job !== 'turnback');
      expect(runScript(def, cues, 3000).timeline.world.saved).toBeLessThan(def.need);
    });
  it('replays from its command list alone', () => {
    const again = new Timeline(new World(def), timeline.commands);
    while (!again.world.over && again.tick < 6000) again.step();
    expect(again.world.hash()).toBe(timeline.world.hash());
  });
});

it('level ids are unique', () => {
  expect(new Set(LEVELS.map((l) => l.id)).size).toBe(LEVELS.length);
});
