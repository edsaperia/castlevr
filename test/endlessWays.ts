import { describe, expect, it } from 'vitest';
import { baseOf, themeOf } from '../src/endless/rise';
import { LENGTH } from '../src/endless/settings';
import { createBridgeWorld, startOf } from '../src/endless/world';
import { stepsFrom } from '../src/maze/walking';
import { sections, waysThrough } from './endlessSections';

/** Walks a bridge of one width. They take a while, so each width has a file of its own, to run beside the others. */
export const walkTheBridge = (width: number) => describe(`a bridge ${width} m wide`, () => {
  it('has several ways forward everywhere, for mechs too', () => {
    const told: string[] = [];
    for (const seed of [1, 2, 3]) {
      for (const { spots, number } of sections(seed, width, 0, 8)) {
        const start = spots.flatMap(({ z, size }, k) => (z === (number ? 0 : -6) && size >= 0 ? [k] : []));
        const end = new Set(spots.flatMap(({ z, size }, k) => (z < -LENGTH + 2 && size >= 0 ? [k] : [])));
        const ways = waysThrough(spots, start, end, 4);
        if (ways < (width < 30 ? 2 : 4)) told.push(`${width} ${seed} ${number} ${themeOf(seed, number)}: ${ways}`);
      }
    }
    expect(told).toEqual([]);
  }, 120000);
  it('has castles from side to side, with stairs to floors above and below that can all be got to', () => {
    const told: string[] = [];
    let [below, above] = [0, 0];
    for (const seed of [1, 2, 3, 4, 5, 6]) {
      const { world, add, remove, entryOf, spotBy, lands } = createBridgeWorld();
      for (const one of sections(seed, width, 1, 4)) add.call({ remove }, one);
      // As a mech of the smallest size walks.
      const steps = stepsFrom(world.spots, spotBy(entryOf(1)), 0);
      const inside = world.spots.flatMap((spot, k) => (spot.z < startOf(2) - 8 && spot.z > startOf(4) + 8 && spot.size >= 0 && Math.abs(spot.x) < width / 2 - 1.5 ? [k] : []));
      const gate = baseOf(seed, 2);
      for (const by of [-12, -6, 0, 6, 12, 18, 24]) {
        const level = gate + by;
        const all = inside.filter((k) => Math.abs(world.spots[k].y - level) < 0.1 && !(world.isUnderSky(world.spots[k]) && steps[k] < 0));
        const lost = all.filter((k) => steps[k] < 0);
        if (all.length > 40 && lost.length > all.length * 0.08) told.push(`${width} ${seed} at ${level}: ${lost.length} of ${all.length}, by ${JSON.stringify(world.spots[lost[0]])}`);
        if (by === -6) {
          below += all.length;
          for (const k of all) if (lands(world.spots[k]) === undefined) told.push(`${width} ${seed}: one falls through a cellar`);
        }
        if (by === 6) above += all.length;
      }
      if (steps[spotBy(entryOf(4))] < 0) told.push(`${width} ${seed}: no way through`);
    }
    expect(told).toEqual([]);
    expect(below).toBeGreaterThan(40);
    expect(above).toBeGreaterThan(500);
  }, 60000);
});
