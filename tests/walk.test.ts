import { describe, expect, it } from 'vitest';
import { LOOP } from '../src/render/stage';
import { STRIDE, step } from '../src/render/wickArt';
import { World } from '../src/sim/world';
import { LEVELS } from '../src/levels';

const N = 240;
const phases = Array.from({ length: N }, (_, i) => i / N);

describe('the walk', () => {
  it('keeps a foot still on the ground while the body passes over it', () => {
    // In the level, a foot is where the body is plus where the pose puts it.
    const at = (k: number) => k * STRIDE + step(k)[0];
    for (const k of phases.filter((k) => k < 0.5)) {
      expect(step(k)[1]).toBe(0);
      expect(at(k)).toBeCloseTo(at(0), 9);
    }
  });

  it('swings the other foot forward, off the ground', () => {
    const air = phases.filter((k) => k > 0.5);
    for (const k of air) expect(step(k)[1]).toBeLessThan(0);
    for (let i = 1; i < air.length; i++) expect(step(air[i]!)[0]).toBeGreaterThanOrEqual(step(air[i - 1]!)[0]);
  });

  it('always has a foot down, and has no jump where the loop starts again', () => {
    for (const k of phases) expect(Math.max(step(k)[1], step(k + 0.5)[1])).toBe(0);
    for (const k of phases) for (const i of [0, 1, 2] as const) expect(Math.abs((step(k + 1 / N)[i] ?? 0) - (step(k)[i] ?? 0))).toBeLessThan(0.16);
  });

  it('goes at the speed the simulation walks', () => {
    const w = new World(LEVELS[0]!);
    while (w.wicks[0]?.state !== 'walk') w.step();
    const x = w.wicks[0]!.x;
    for (let i = 0; i < 30; i++) w.step();
    expect(Math.abs(w.wicks[0]!.x - x)).toBeCloseTo(STRIDE / LOOP.walk, 5);
  });
});
