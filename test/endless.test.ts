import { describe, expect, it } from 'vitest';
import { makeSection } from '../src/endless/make';
import { FACTIONS, factionOf } from '../src/endless/factions';
import { fitWidth, LENGTH, WIDTH } from '../src/endless/settings';
import { createBridgeWorld, startOf } from '../src/endless/world';
import { MATERIAL_NAMES } from '../src/materials/library';
import { stepsFrom } from '../src/maze/walking';
import { createRng } from '../src/rng';
import { createFoes } from '../src/vr/foes';
import { createHaunts } from '../src/vr/haunts';
import { sections } from './endlessSections';

describe('the endless bridge', () => {
  it('is the same again from the same seed', () => {
    const order = { seed: 5, number: 3, width: 60, before: 60, after: 60 };
    const [a, b] = [makeSection(order, {}), makeSection(order, {})];
    expect(JSON.stringify(b.solids)).toBe(JSON.stringify(a.solids));
    expect(b.treasures).toEqual(a.treasures);
    expect(b.lots.map(({ index }) => index.length)).toEqual(a.lots.map(({ index }) => index.length));
    expect(JSON.stringify(makeSection({ ...order, seed: 6 }, {}).solids)).not.toBe(JSON.stringify(a.solids));
  }, 20_000);
  it('can be as narrow or as wide as asked', () => {
    expect([fitWidth(60), fitWidth(1), fitWidth(1e9), fitWidth(NaN)]).toEqual([60, WIDTH.least, WIDTH.most, 60]);
    for (const width of [24, 60, 120]) {
      const [one] = sections(2, width, 1, 1);
      const [least, most] = [Math.min(...one.solids.map(({ x0 }) => x0)), Math.max(...one.solids.map(({ x1 }) => x1))];
      expect(most - least).toBeCloseTo(one.width, 0);
    }
  });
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
  it('is made only of materials that the page has', () => {
    const known = new Set<string>([...MATERIAL_NAMES, 'Dyed', 'Flowers', 'Water', 'Glass', 'Cloth']);
    for (const { lots } of [...sections(1, 60, 0, 4), ...sections(3, 60, 2, 2)]) for (const { name } of lots) expect(known).toContain(name);
  });
  it('gives each stretch a faction, all of them before any comes again', () => {
    expect(new Set(FACTIONS.map((_, k) => factionOf(3, Math.max(0, k * 5 - 3)).name)).size).toBe(FACTIONS.length);
    expect(factionOf(3, 6)).toBe(factionOf(3, 2));
  });
});
