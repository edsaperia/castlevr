import { describe, expect, it } from 'vitest';
import { makeSection } from '../src/endless/make';
import { FACTIONS, factionsOf } from '../src/endless/factions';
import { boundsOf, castlePart, layoutOf, numberAt, partOf, setWidth, startOf, stretchOf } from '../src/endless/layout';
import { fitWidth, GAPS, WIDTH } from '../src/endless/settings';
import { createBridgeWorld } from '../src/endless/world';
import { MATERIAL_NAMES } from '../src/materials/library';
import { stepsFrom } from '../src/maze/walking';
import { createRng } from '../src/rng';
import { createFoes } from '../src/vr/foes';
import { createHaunts } from '../src/vr/haunts';
import { sections } from './endlessSections';

describe('the endless bridge', () => {
  it('is the same again from the same seed', () => {
    const order = { seed: 5, bridge: 84, number: 2, width: 84, before: 84, after: 84 };
    const [a, b] = [makeSection(order, {}), makeSection(order, {})];
    expect(JSON.stringify(b.solids)).toBe(JSON.stringify(a.solids));
    expect(b.treasures).toEqual(a.treasures);
    expect(b.lots.map(({ index }) => index.length)).toEqual(a.lots.map(({ index }) => index.length));
    expect(JSON.stringify(makeSection({ ...order, seed: 6 }, {}).solids)).not.toBe(JSON.stringify(a.solids));
  }, 180_000);
  it('can be as narrow or as wide as asked', () => {
    expect([fitWidth(88), fitWidth(1), fitWidth(1e9), fitWidth(NaN)]).toEqual([84, WIDTH.least, WIDTH.most, WIDTH.usual]);
    for (const width of [84, 96, 120]) {
      const [one] = sections(2, width, 1, 1);
      const [least, most] = [Math.min(...one.solids.map(({ x0 }) => x0)), Math.max(...one.solids.map(({ x1 }) => x1))];
      // The towers beside its castles' wings lean out a little.
      expect(most - least).toBeGreaterThanOrEqual(one.width - 0.1);
      expect(most - least).toBeLessThan(one.width + 6);
    }
  });
  it('goes on from one section to the next, and forgets those that are gone', () => {
    const { world, add, remove, standing, entryOf, spotBy } = createBridgeWorld();
    const all = sections(1, 84, 0, 4);
    for (const one of all) add.call({ remove }, one);
    const from = entryOf(0);
    const steps = stepsFrom(world.spots, spotBy(from), 0);
    const last = entryOf(3);
    expect(steps[spotBy(last)]).toBeGreaterThan((partOf(1, 3).far - partOf(1, 0).long / 2) / 1.5 - 5);
    const many = world.spots.length;
    remove(0);
    expect(world.isSolid(0, all[0].base - 1, startOf(1, 0) - 3)).toBe(false);
    expect(world.isSolid(0, all[1].base - 1, startOf(1, 1) - 3)).toBe(true);
    expect(world.spots.every(({ next }) => next.every((n) => world.spots[n].size > -2))).toBe(true);
    add.call({ remove }, all[0]);
    expect(world.spots.length).toBe(many);
    expect(stepsFrom(world.spots, spotBy(from), 0)[spotBy(last)]).toBe(steps[spotBy(last)]);
    expect([...standing.keys()].sort()).toEqual([0, 1, 2, 3]);
  });
  it('can be fallen off, though not through its parapets', () => {
    const { add, remove, walkOff, world, lands, safeBy } = createBridgeWorld();
    for (const one of sections(1, 84, 0, 6)) add.call({ remove }, one);
    let [held, fell] = [0, 0];
    for (let z = startOf(1, 0) - 5; z > startOf(1, 6); z -= 1.5) {
      const spot = world.spots.filter((one) => one.size >= 0 && Math.abs(one.z - z) < 0.8 && one.y < 14).sort((a, b) => b.x - a.x)[0];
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
    for (const one of sections(1, 84, 0, 4)) add.call({ remove }, one);
    world.tallest = () => 1.4;
    const floor = partOf(1, 1).base;
    const eye = { x: 0, y: floor + 1.6, z: startOf(1, 1) - 3 };
    const haunts = createHaunts(createRng(1), () => world.spots, world.isSolid, 4);
    const clouds = Array.from({ length: 200 }, () => haunts.placeOne(eye, [])).filter((at) => at !== undefined);
    expect(clouds.length).toBeGreaterThan(50);
    for (const at of clouds) expect(at.z).toBeLessThan(eye.z - 3.9);
    const kinds = [1, 1.25, 1.35, 2.2].map((tall) => ({ tall, across: 0.7, muzzle: [0.2, 0.6, -0.3], gun: 'shells' as const }));
    const { foes, pass } = createFoes(createRng(2), kinds, world);
    const seen = new Set<number>();
    for (let k = 0; k < 40 * 30; k++) {
      const before = foes.map(({ state }) => state);
      pass(1 / 30, { eye, floor, look: { x: 0, y: 0, z: -1 } });
      foes.forEach((foe, i) => { if (foe.state === 'walking' && before[i] === 'none') { seen.add(foe.kind); expect(foe.at.z).toBeLessThan(eye.z - 4.9); } });
    }
    expect([...seen].sort()).toEqual([0, 1, 2]);
    for (const { kind, state, below } of foes) if (kind < 3) { expect(state).toBe('walking'); expect(below).toBe(0); }
  });
  it('always has a cloud in the sky ahead to be seen from under it, however many are taken', () => {
    const { add, remove, world } = createBridgeWorld();
    for (const one of sections(1, 108, 1, 2)) add.call({ remove }, one);
    const haunts = createHaunts(createRng(5), () => world.spots, world.isSolid, 4);
    const open = world.spots.filter((spot) => world.isUnderSky({ ...spot, y: spot.y + 1.6 }));
    let none = 0;
    for (let k = 0; k < 200; k++) {
      const spot = open[Math.floor((k * open.length) / 200)];
      const eye = { x: spot.x, y: spot.y + 1.6, z: spot.z };
      const at = haunts.placeNeeded(eye, [], [], world.canSee);
      if (!at) { none++; continue; }
      expect(world.canSee(eye, at)).toBe(true);
      expect(haunts.isLost({ at, size: at.size }, eye)).toBe(false);
      // No other is needed then, if it is ahead.
      if (Math.abs(Math.atan2(at.x - eye.x, eye.z - at.z)) <= 1) expect(haunts.placeNeeded(eye, [at], [at], world.canSee)).toBeUndefined();
    }
    expect(none).toBeLessThan(6);
  }, 180_000);
  it('goes up and down, has castles on several levels, and has some that one leaves by another storey than one came in by', () => {
    const [gates, leaves] = [new Set<number>(), new Set<number>()];
    // A narrow bridge has no castles that climb by two storeys.
    setWidth(108);
    for (let seed = 1; seed < 12; seed++) for (let number = 0; number < 40; number++) {
      const { climb, base, theme, long, far } = partOf(seed, number);
      expect(partOf(seed, number + 1).far).toBe(far + long);
      expect([long % 1.5, numberAt(seed, startOf(seed, number) - 1)]).toEqual([0, number]);
      expect(partOf(seed, number + 1).base).toBe(base + climb);
      if (theme === 'lake' || theme === 'spans') expect(climb).toBe(0);
      expect(Math.abs(climb)).toBeLessThanOrEqual(12);
      if (castlePart(seed, number) === 0) gates.add(base);
      if (theme === 'castle' && castlePart(seed, number + 1) === undefined) leaves.add(climb);
    }
    expect([...gates].sort((a, b) => a - b)).toEqual([-6, 0, 6, 12]);
    expect([...leaves].sort((a, b) => a - b)).toEqual([-12, -6, 0, 6, 12]);
    // Open ground is hardly ever level all through.
    for (const { spots, number } of sections(1, 84, 0, 6)) if (partOf(1, number).theme === 'land') {
      const heights = spots.map(({ y }) => y);
      expect(Math.max(...heights) - Math.min(...heights)).toBeGreaterThan(2.5);
    }
  });
  it('has castles that are defended: from up on them, and by mechs that walk out of their gates and never fall from the sky', () => {
    const { add, remove, world } = createBridgeWorld();
    const all = sections(1, 84, 0, 4);
    for (const one of all) add.call({ remove }, one);
    const gate = startOf(1, 2);
    const kinds = [1, 1.25, 1.35].map((tall) => ({ tall, across: 0.7, muzzle: [0.2, 0.6, -0.3], gun: 'shells' as const }));
    const { foes, pass } = createFoes(createRng(3), [...kinds, ...kinds], world);
    const stand = world.spots.filter(({ z, size, y }) => Math.abs(z - gate - 34) < 1 && size >= 0 && y < all[2].base + 4).sort((a, b) => Math.abs(a.x) - Math.abs(b.x))[0];
    const eye = { x: stand.x, y: stand.y + 1.6, z: stand.z };
    let [guards, sorties, shots, hits] = [0, 0, 0, 0];
    for (let k = 0; k < 60 * 30; k++) {
      const before = foes.map(({ state }) => state);
      for (const told of pass(1 / 30, { eye, floor: stand.y, look: { x: 0, y: 0, z: -1 } })) {
        if (told.kind === 'shoots' && told.foe.isPosted) shots++;
        if (told.kind === 'hurts') hits++;
      }
      foes.forEach((foe, i) => {
        if (foe.state !== 'walking' || before[i] !== 'none') return;
        if (foe.isPosted) { guards++; expect(foe.at.y + foe.below).toBeGreaterThan(all[2].base + 4); }
        else { sorties++; expect(foe.at.z).toBeLessThan(gate); }
      });
    }
    expect(guards).toBeGreaterThan(0);
    expect(sorties).toBeGreaterThan(0);
    expect(shots).toBeGreaterThan(3);
    expect(hits).toBeGreaterThan(0);
  });
  it('is made only of materials that the page has', () => {
    const known = new Set<string>([...MATERIAL_NAMES, 'Dyed', 'Flowers', 'Water', 'Glass', 'Cloth']);
    for (const { lots } of [...sections(1, 84, 0, 4), ...sections(3, 84, 2, 2)]) for (const { name } of lots) expect(known).toContain(name);
  });
  it('gives each stretch a faction, all of them before any comes again', () => {
    const all = FACTIONS.map((_, k) => factionsOf(3, boundsOf(3, k)[0]));
    expect(new Set(all.map(([one]) => one.name)).size).toBe(FACTIONS.length);
    for (const [one, other] of all) expect(other).not.toBe(one);
    const [first, past] = boundsOf(3, 1);
    expect(factionsOf(3, past - 1)).toEqual(factionsOf(3, first));
  });
  it('has gaps between its castles from a court to a long way, and never two short ones in a row', () => {
    const gaps: number[] = [];
    for (let seed = 1; seed < 40; seed++) {
      let before = GAPS.first;
      for (let k = 1; k < 12; k++) {
        const { gap } = layoutOf(seed).stretch(k);
        gaps.push(gap);
        expect(Math.min(before, gap) < GAPS.apart && Math.max(before, gap) < GAPS.apart).toBe(false);
        before = gap;
      }
    }
    expect([Math.min(...gaps), Math.max(...gaps)]).toEqual([30, 300]);
    setWidth(108);
    const long = new Set(Array.from({ length: 40 }, (_, k) => { const { isRound, across, along } = layoutOf(2).stretch(k + 1).shape; return `${isRound} ${along - across}`; }));
    expect([...long].sort()).toEqual(['false -2', 'false 0', 'false 2', 'true 0']);
  });
  it('has the guards who are left upstairs shoot after whoever goes by, and none if they were all destroyed', () => {
    const { add, remove, world } = createBridgeWorld(1);
    const [first] = boundsOf(1, 1);
    const all = sections(1, 84, first, 4);
    for (const one of all) add.call({ remove }, one);
    const kinds = [1, 1.25, 1.35, 1, 1.25, 1.35].map((tall) => ({ tall, across: 0.7, muzzle: [0.2, 0.6, -0.3], gun: 'shells' as const }));
    const { foes, pass, guardsOf, breakUp } = createFoes(createRng(3), kinds, world);
    const end = startOf(1, first + 1);
    const stand = world.spots.filter(({ z, size, y }) => Math.abs(z - end + 26) < 1 && size >= 0 && y < all[1].base + 5).sort((a, b) => Math.abs(a.x) - Math.abs(b.x))[0];
    const player = { eye: { x: stand.x, y: stand.y + 1.6, z: stand.z }, floor: stand.y, look: { x: 0, y: 0, z: -1 } };
    let shots = 0;
    const run = (seconds: number, isDeadly: boolean) => {
      let behind = 0;
      for (let k = 0; k < seconds * 30; k++) {
        for (const told of pass(1 / 30, player)) if (told.kind === 'shoots' && told.foe.isRear) shots++;
        for (const foe of foes) if (foe.state === 'walking' && foe.isRear) { behind++; expect(foe.at.z).toBeGreaterThan(player.eye.z); if (isDeadly) breakUp(foe, { x: 0, y: 0, z: 1 }); }
      }
      return behind;
    };
    const many = guardsOf(stretchOf(1, first));
    expect(many).toBeGreaterThan(2);
    expect(run(30, false)).toBeGreaterThan(30);
    expect(shots).toBeGreaterThan(2);
    run(60, true);
    expect(guardsOf(stretchOf(1, first))).toBe(0);
    run(2, true);
    expect(run(15, false)).toBe(0);
  });
});
