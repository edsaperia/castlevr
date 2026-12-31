import { describe, expect, it } from 'vitest';
import { FACTIONS } from '../src/endless/factions';
import { BUILDERS, landOf, skyOn } from '../src/endless/lands';
import { boundsOf, castlePart, stretchOf } from '../src/endless/layout';
import { stoneOf, USUAL_STONE } from '../src/materials/houseStone';
import { mixSky } from '../src/sky/mixSky';
import { createSky } from '../src/sky/sky';
import { SEASONS, WEATHERS } from '../src/sky/settings';

describe('the lands of the bridge', () => {
  it('have the seasons follow each other, and every house build before any builds again', () => {
    for (const seed of [1, 2, 7, 40]) {
      const lands = Array.from({ length: 28 }, (_, k) => landOf(seed, k));
      lands.slice(1).forEach(({ season, house }, k) => {
        expect(SEASONS.indexOf(season)).toBe((SEASONS.indexOf(lands[k].season) + 1) % 4);
        expect(house).not.toBe(lands[k].house);
      });
      expect(new Set(lands.slice(0, 7).map(({ house }) => house)).size).toBe(BUILDERS.length);
    }
    for (const house of BUILDERS) expect(stoneOf(house)).not.toBe(USUAL_STONE);
  });
  it('start on a fine day, and have snow in winter alone and no rain then', () => {
    const seen = new Set<string>();
    for (let seed = 1; seed < 30; seed++) {
      expect(skyOn(seed, 0).weather).toBe('clear');
      for (let number = 0; number < 60; number++) {
        const { season, weather } = skyOn(seed, number);
        seen.add(weather);
        expect(weather === 'snow' && season !== 'winter').toBe(false);
        expect(season === 'winter' && (weather === 'rain' || weather === 'storm')).toBe(false);
      }
    }
    expect(seen.size).toBe(WEATHERS.length);
  });
  it('change at a castle\'s gate', () => {
    for (let number = 0; number < 40; number++) {
      const [first, past] = boundsOf(3, stretchOf(3, number));
      expect(number >= first && number < past).toBe(true);
      expect(first === 0 || castlePart(3, first) === 0).toBe(true);
      expect(castlePart(3, past)).toBe(0);
    }
  });
  it('have a sky that turns from one into another without a jump', () => {
    for (let hour = 0; hour < 24; hour += 0.5) {
      const [a, b] = [createSky({ hour, season: 'summer', weather: 'clear' }), createSky({ hour, season: 'autumn', weather: 'storm' })];
      let before = mixSky(a, b, 0);
      expect(before).toBe(a);
      for (let k = 1; k <= 50; k++) {
        const now = mixSky(a, b, k / 50);
        // As much light as it brings, and from where, all in one.
        const push = (['x', 'y', 'z'] as const).map((axis) => now.direct.direction[axis] * now.direct.strength - before.direct.direction[axis] * before.direct.strength);
        expect(Math.hypot(...push), `${hour} ${k}`).toBeLessThan(0.2);
        expect(Math.abs(now.ambient.strength - before.ambient.strength)).toBeLessThan(0.1);
        before = now;
      }
      expect(before).toBe(b);
    }
  });
});

describe('the factions', () => {
  it('are each unlike all the others', () => {
    expect(new Set(FACTIONS.map(({ known }) => known)).size).toBe(FACTIONS.length);
    expect(new Set(FACTIONS.map(({ ways: { hue: _, ...ways } }) => JSON.stringify(ways))).size).toBe(FACTIONS.length);
    // Not so wide that it cannot be read.
    for (const { known } of FACTIONS) expect(known.length).toBeLessThan(28);
  });
  it('shoot a hundred metres far, more or less, and those that do not come fast', () => {
    const ranges = FACTIONS.map(({ ways }) => ways.range!);
    const mean = ranges.reduce((sum, one) => sum + one, 0) / ranges.length;
    expect(mean).toBeGreaterThan(90);
    expect(mean).toBeLessThan(115);
    expect(Math.max(...ranges)).toBe(200);
    for (const { ways } of FACTIONS) if (ways.range! < 75) expect(ways.dashes).toBeDefined();
  });
});
