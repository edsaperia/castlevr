import { describe, expect, it } from 'vitest';
import { castlePart, layoutOf, partOf, startOf } from '../src/endless/layout';
import { createBridgeWorld } from '../src/endless/world';
import { stepsFrom } from '../src/maze/walking';
import { sections, waysThrough } from './endlessSections';

/** Walks a bridge of one width. They take a while, so each width has a file of its own, to run beside the others. */
export const walkTheBridge = (width: number, seeds: readonly number[]) => describe(`a bridge ${width} m wide`, () => {
  it('has several ways forward everywhere, for mechs too', () => {
    const told: string[] = [];
    for (const seed of seeds) {
      for (const { spots, number, long } of sections(seed, width, 0, 8)) {
        const start = spots.flatMap(({ z, size }, k) => (z === (number ? 0 : -6) && size >= 0 ? [k] : []));
        const end = new Set(spots.flatMap(({ z, size }, k) => (z < -long + 2 && size >= 0 ? [k] : [])));
        const ways = waysThrough(spots, start, end, 4);
        // In a castle, where one may have to go over a floor above, there is one less.
        if (ways < (partOf(seed, number).castle === undefined ? 4 : 3)) told.push(`${width} ${seed} ${number} ${partOf(seed, number).theme} ${partOf(seed, number).side} ${long}: ${ways}`);
      }
    }
    expect(told).toEqual([]);
  }, 240_000);
  it('has castles from side to side, with stairs to floors above and below that can all be got to', () => {
    const told: string[] = [];
    let [below, above] = [0, 0];
    for (const seed of seeds) {
      const { world, add, remove, entryOf, spotBy, lands } = createBridgeWorld(seed);
      const first = Array.from({ length: 9 }, (_, k) => k).find((k) => castlePart(seed, k) === 0)!;
      for (const one of sections(seed, width, first - 1, 3)) add.call({ remove }, one);
      // As the player walks. The smallest mechs get nearly everywhere too, but for a gallery now and then that is narrow by its piers.
      const steps = stepsFrom(world.spots, spotBy(entryOf(first - 1)), -1);
      const mechs = stepsFrom(world.spots, spotBy(entryOf(first - 1)), 0);
      const inside = world.spots.flatMap((spot, k) => (spot.z < startOf(seed, first) - 8 && spot.z > startOf(seed, first + 1) + 8 && spot.size >= 0 && Math.abs(spot.x) < width / 2 - 1.5 ? [k] : []));
      const shut = inside.filter((k) => mechs[k] < 0 && !world.isUnderSky(world.spots[k])).length;
      if (shut > inside.length * 0.12) told.push(`${width} ${seed}: mechs are shut out of ${shut} of ${inside.length}`);
      const gate = partOf(seed, first).base;
      for (const by of [-12, -6, 0, 6, 12, 18, 24]) {
        const level = gate + by;
        const all = inside.filter((k) => Math.abs(world.spots[k].y - level) < 0.1 && !(world.isUnderSky(world.spots[k]) && steps[k] < 0));
        const lost = all.filter((k) => steps[k] < 0);
        if (all.length > 40 && lost.length > all.length * 0.03) told.push(`${width} ${seed} at ${level}: ${lost.length} of ${all.length}, by ${JSON.stringify(world.spots[lost[0]])}`);
        if (by === -6) {
          below += all.length;
          for (const k of all) if (lands(world.spots[k]) === undefined) told.push(`${width} ${seed}: one falls through a cellar`);
        }
        if (by === 6) above += all.length;
      }
      if (steps[spotBy(entryOf(first + 1))] < 0) told.push(`${width} ${seed}: no way through`);
    }
    expect(told).toEqual([]);
    if (seeds.some((seed) => layoutOf(seed).stretch(1).step < 0)) expect(below).toBeGreaterThan(40);
    expect(above).toBeGreaterThan(500);
  }, 180_000);
});
