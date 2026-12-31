import { describe, expect, it } from 'vitest';
import { GENERATION, WIDTHS } from '../src/endless/settings';
import { createSharpness } from '../src/vr/sharpness';
import { nameOf, SEEDS, spotOf } from '../src/vr/spotName';
import { WORDS } from '../src/vr/words';

describe('the name of a spot', () => {
  it('is three words up to a kilometre along, and says where that was', () => {
    expect(new Set(WORDS.map((word) => word.slice(0, 4))).size).toBe(2048);
    for (let k = 0; k < 400; k++) {
      const spot = { seed: (k * 977) % SEEDS, width: WIDTHS[k % 4], far: (k * 37) % 1020, x: ((k * 13) % 104) - 52, up: ((k % 7) - 2) * 6, turn: ((k % 8) / 8) * 2 * Math.PI };
      const name = nameOf(spot)!;
      expect(name.split(' ')).toHaveLength(3);
      const got = spotOf(name)!;
      expect([got.seed, got.width, got.up]).toEqual([spot.seed, spot.width, spot.up]);
      expect(got.turn).toBeCloseTo(spot.turn);
      expect(Math.abs(got.far - spot.far)).toBeLessThanOrEqual(2);
      expect(Math.abs(got.x - spot.x)).toBeLessThanOrEqual(3.75);
    }
    expect(nameOf({ seed: 3, width: 108, far: 30000, x: 0, up: 0, turn: 0 })!.split(' ')).toHaveLength(4);
  });
  it('tells which generation of bridges it is from', () => {
    const spot = { seed: 7, width: 108, far: 420, x: 0, up: 0, turn: 0 };
    expect(spotOf(nameOf(spot)!)!.generation).toBe(GENERATION);
    for (let back = 1; back < Math.min(8, GENERATION + 1); back++) expect(spotOf(nameOf(spot, undefined, GENERATION - back)!)!.generation).toBe(GENERATION - back);
  });
  it('has one more word for how smoothly it went', () => {
    for (const far of [420, 5000]) for (const rate of [0, 30, 71.6, 90, 200]) for (const sharpness of [0.65, 0.85, 1]) for (const isJerky of [true, false]) {
      const spot = { seed: 7, width: 108, far, x: 0, up: 0, turn: 0 };
      const [place, whole] = [nameOf(spot)!, nameOf(spot, { rate, sharpness, isJerky })!];
      expect(whole.startsWith(`${place} `)).toBe(true);
      const { going, ...at } = spotOf(whole)!;
      expect(at.far).toBe(far);
      expect(going!.rate).toBe(Math.min(127, Math.round(rate)));
      expect(going!.sharpness).toBeCloseTo(sharpness);
      expect(going!.isJerky).toBe(isJerky);
    }
    expect(spotOf(nameOf({ seed: 7, width: 108, far: 420, x: 0, up: 0, turn: 0 })!)!.going).toBeUndefined();
  });
  it('can be read from the first letters, and is nothing for what is no name', () => {
    const name = nameOf({ seed: 7, width: 108, far: 420, x: 12, up: 6, turn: 0 })!;
    expect(spotOf(name.split(' ').map((word) => word.slice(0, 4)).join('-').toUpperCase())).toEqual(spotOf(name));
    expect(spotOf('hello')).toBeUndefined();
    expect(spotOf('qqqq wwww zzzz')).toBeUndefined();
    expect(nameOf({ seed: 76989, width: 60, far: 0, x: 0, up: 0, turn: 0 })).toBeUndefined();
  });
});

describe('how sharp the picture is', () => {
  const run = (sharpness: ReturnType<typeof createSharpness>, seconds: number, tookAt: (scale: number) => number) => {
    let least = 1;
    for (let past = 0; past < seconds;) { const took = tookAt(sharpness.scale()); past += took; least = Math.min(least, sharpness.pass(took, 1 / 72)); }
    return least;
  };
  it('goes down until the pictures come in time, and up again once there is time', () => {
    const sharpness = createSharpness();
    expect(run(sharpness, 20, (scale) => (scale > 0.85 ? 1 / 36 : 1 / 72))).toBeLessThan(0.85);
    expect(sharpness.scale()).toBeGreaterThanOrEqual(0.65);
    run(sharpness, 400, () => 1 / 72);
    expect(sharpness.scale()).toBe(1);
  });
  it('stays as it is where all goes well, and gives up where fewer dots are no help', () => {
    expect(run(createSharpness(), 60, () => 1 / 72)).toBe(1);
    const sharpness = createSharpness();
    run(sharpness, 30, () => 1 / 30);
    expect(sharpness.scale()).toBe(1);
  });
});
