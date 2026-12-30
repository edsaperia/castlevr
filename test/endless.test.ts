import { describe, expect, it } from 'vitest';
import { makeSection, type Made } from '../src/endless/make';
import { FACTIONS, factionOf } from '../src/endless/factions';
import { themeOf } from '../src/endless/section';
import { fitWidth, LENGTH, WIDTH } from '../src/endless/settings';
import { createBridgeWorld, startOf, widthOf } from '../src/endless/world';
import { stepsFrom, type Spot } from '../src/maze/walking';
import { createRng } from '../src/rng';
import { createFoes } from '../src/vr/foes';
import { createHaunts } from '../src/vr/haunts';

const made = new Map<string, Made>();
/** A run of sections, each made as the game makes it. */
function sections(seed: number, width: number, from: number, many: number): Made[] {
  return Array.from({ length: many }, (_, k) => {
    const number = from + k;
    const key = [seed, width, number].join();
    if (!made.has(key)) made.set(key, makeSection({ seed, number, width: widthOf(seed, number, width), before: number ? widthOf(seed, number - 1, width) : 0, after: widthOf(seed, number + 1, width) }, {}));
    return made.get(key)!;
  });
}
/** How many ways there are from some spots to others that share no spot, up to `most`. */
function waysThrough(spots: readonly Spot[], from: number[], to: Set<number>, most: number): number {
  const [taken, before] = [new Map<number, number>(), new Map<number, number>()];
  let ways = 0;
  while (ways < most) {
    // One step of the usual search: into a spot, and out of it, are two places.
    const seen = new Map<number, number>();
    const queue: number[] = [];
    for (const s of from) if (!before.has(s) && !taken.has(s)) { seen.set(s * 2, -1); queue.push(s * 2); }
    let end = -1;
    for (let k = 0; k < queue.length && end < 0; k++) {
      const at = queue[k];
      const [spot, isOut] = [at >> 1, at & 1];
      const go = (next: number) => { if (!seen.has(next)) { seen.set(next, at); queue.push(next); } };
      if (isOut) {
        if (to.has(spot) && !taken.has(spot)) { end = at; break; }
        for (const n of spots[spot].next) if (taken.get(spot) !== n && spots[n].size >= 0) go(n * 2);
        if (taken.has(spot)) go(spot * 2);
      } else if (!taken.has(spot)) go(spot * 2 + 1);
      else if (before.get(spot)! >= 0) go(before.get(spot)! * 2 + 1);
    }
    if (end < 0) break;
    ways++;
    const trail = [end];
    while (seen.get(trail[0])! >= 0) trail.unshift(seen.get(trail[0])!);
    const [added, dropped]: [[number, number][], [number, number][]] = [[], []];
    for (let k = 0; k + 1 < trail.length; k++) {
      const [a, b] = [trail[k], trail[k + 1]];
      if (a >> 1 === b >> 1) continue;
      if (a & 1) added.push([a >> 1, b >> 1]);
      else dropped.push([b >> 1, a >> 1]);
    }
    const edges = new Set([...taken].filter(([, n]) => n >= 0).map(([a, b]) => `${a} ${b}`));
    const ends = [...taken].filter(([, n]) => n < 0).map(([a]) => a).concat(end >> 1);
    for (const [a, b] of dropped) edges.delete(`${a} ${b}`);
    for (const [a, b] of added) edges.add(`${a} ${b}`);
    const starts = [...before].filter(([, n]) => n < 0).map(([a]) => a).concat(trail[0] >> 1);
    taken.clear();
    before.clear();
    for (const s of starts) before.set(s, -1);
    for (const s of ends) taken.set(s, -1);
    for (const one of edges) { const [a, b] = one.split(' ').map(Number); taken.set(a, b); before.set(b, a); }
  }
  return ways;
}

describe('the endless bridge', () => {
  it('is the same again from the same seed', () => {
    const order = { seed: 5, number: 3, width: 60, before: 60, after: 60 };
    const [a, b] = [makeSection(order, {}), makeSection(order, {})];
    expect(b.solids).toEqual(a.solids);
    expect(b.treasures).toEqual(a.treasures);
    expect(b.lots.map(({ index }) => index.length)).toEqual(a.lots.map(({ index }) => index.length));
    expect(makeSection({ ...order, seed: 6 }, {}).solids).not.toEqual(a.solids);
  });
  it('can be as narrow or as wide as asked', () => {
    expect([fitWidth(60), fitWidth(1), fitWidth(1e9), fitWidth(NaN)]).toEqual([60, WIDTH.least, WIDTH.most, 60]);
    for (const width of [24, 60, 120]) {
      const [one] = sections(2, width, 1, 1);
      const [least, most] = [Math.min(...one.solids.map(({ x0 }) => x0)), Math.max(...one.solids.map(({ x1 }) => x1))];
      expect(most - least).toBeCloseTo(one.width, 0);
    }
  });
  it('has several ways forward everywhere, for mechs too', () => {
    const told: string[] = [];
    for (const width of [24, 60, 108]) for (const seed of [1, 2, 3]) {
      for (const { spots, number } of sections(seed, width, 0, 8)) {
        const start = spots.flatMap(({ z, size }, k) => (z === (number % 5 ? 0 : -6) && size >= 0 ? [k] : []));
        const end = new Set(spots.flatMap(({ z, size }, k) => (z < -LENGTH + 2 && size >= 0 ? [k] : [])));
        const ways = waysThrough(spots, start, end, 4);
        if (ways < (width < 30 ? 2 : 4)) told.push(`${width} ${seed} ${number} ${themeOf(seed, number)}: ${ways}`);
      }
    }
    expect(told).toEqual([]);
  }, 120000);
  it('goes on from one section to the next, and forgets those that are gone', () => {
    const { world, add, remove, standing, entryOf, spotBy } = createBridgeWorld();
    const all = sections(1, 60, 0, 4);
    for (const one of all) add.call({ remove }, one);
    const from = entryOf(0);
    const steps = stepsFrom(world.spots, spotBy(from), 0);
    const last = entryOf(3);
    expect(steps[spotBy(last)]).toBeGreaterThan(3 * LENGTH / 1.5 - 5);
    const many = world.spots.length;
    remove(0);
    expect(world.isSolid(0, -1, startOf(0) - 3)).toBe(false);
    expect(world.isSolid(0, -1, startOf(1) - 3)).toBe(true);
    expect(world.spots.every(({ next }) => next.every((n) => world.spots[n].size > -2))).toBe(true);
    add.call({ remove }, all[0]);
    expect(world.spots.length).toBe(many);
    expect(stepsFrom(world.spots, spotBy(from), 0)[spotBy(last)]).toBe(steps[spotBy(last)]);
    expect([...standing.keys()].sort()).toEqual([0, 1, 2, 3]);
  });
  it('can be fallen off, though not through its parapets', () => {
    const { add, remove, walkOff, world, lands, safeBy } = createBridgeWorld();
    for (const one of sections(1, 60, 0, 6)) add.call({ remove }, one);
    let [held, fell] = [0, 0];
    for (let z = startOf(0) - 5; z > startOf(6); z -= 1.5) {
      const spot = world.spots.filter((one) => one.size >= 0 && Math.abs(one.z - z) < 0.8 && Math.abs(one.y) < 0.3).sort((a, b) => b.x - a.x)[0];
      if (!spot) continue;
      const { place, falling } = walkOff(spot, { x: 40, z: 0 });
      if (!falling) { held++; continue; }
      if (lands(place) !== undefined) continue;
      fell++;
      const back = safeBy(place)!;
      expect(world.walkBy(back, { x: 0.5, z: 0 }).x).toBeCloseTo(back.x + 0.5, 1);
    }
    expect(held).toBeGreaterThan(fell * 3);
    expect(fell).toBeGreaterThan(0);
  });
  it('has clouds and mechs come from the front alone, and small mechs first', () => {
    const { add, remove, world } = createBridgeWorld();
    for (const one of sections(1, 60, 0, 4)) add.call({ remove }, one);
    world.tallest = () => 1.4;
    const eye = { x: 0, y: 1.6, z: startOf(1) - 3 };
    const haunts = createHaunts(createRng(1), () => world.spots, world.isSolid, 4);
    const clouds = Array.from({ length: 200 }, () => haunts.placeOne(eye, [])).filter((at) => at !== undefined);
    expect(clouds.length).toBeGreaterThan(50);
    for (const at of clouds) expect(at.z).toBeLessThan(eye.z - 3.9);
    const kinds = [1, 1.25, 1.35, 2.2].map((tall) => ({ tall, across: 0.7, muzzle: [0.2, 0.6, -0.3], gun: 'shells' as const }));
    const { foes, pass } = createFoes(createRng(2), kinds, world);
    const seen = new Set<number>();
    for (let k = 0; k < 40 * 30; k++) {
      const before = foes.map(({ state }) => state);
      pass(1 / 30, { eye, floor: 0, look: { x: 0, y: 0, z: -1 } });
      foes.forEach((foe, i) => { if (foe.state === 'walking' && before[i] === 'none') { seen.add(foe.kind); expect(foe.at.z).toBeLessThan(eye.z - 4.9); } });
    }
    expect([...seen].sort()).toEqual([0, 1, 2]);
    for (const { kind, state, drop, at } of foes) if (kind < 3) { expect(state).toBe('walking'); expect(drop).toBe(0); expect(at.y).toBeLessThan(5); }
  });
  it('gives each stretch a faction, all of them before any comes again', () => {
    expect(new Set(FACTIONS.map((_, k) => factionOf(3, k * 5).name)).size).toBe(FACTIONS.length);
    expect(factionOf(3, 4)).toBe(factionOf(3, 0));
  });
});
