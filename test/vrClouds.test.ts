import { describe, expect, it } from 'vitest';
import { createRng } from '../src/rng';
import { isSolid, SPOTS, spotBy, stepsFrom } from '../src/maze/space';
import { CLOUDS, createClouds, DRAINS, isApart, type Gap } from '../src/vr/clouds';
import { COMES_BACK, createHaunts, FRESH } from '../src/vr/haunts';

const anywhere = (seed: number) => {
  const rng = createRng(seed);
  return createClouds(rng, () => ({ x: rng() * 30, y: 9, z: rng() * 30, size: 1 }));
};
const passing = (clouds: ReturnType<typeof createClouds>, seconds: number) => { for (let i = 0; i < seconds * 20; i++) clouds.pass(0.05); };
const isThere = ({ state }: { state: string }) => state !== 'gone';

describe('the clouds in the church', () => {
  it('come one at a time, and never more than there may be', () => {
    const clouds = anywhere(1);
    expect(clouds.clouds.filter(isThere)).toHaveLength(0);
    passing(clouds, 3);
    expect(clouds.clouds.filter(isThere).length).toBeLessThan(16);
    passing(clouds, 22);
    expect(clouds.clouds.filter(isThere)).toHaveLength(CLOUDS);
  });
  it('are pointed at from below, and not from the other way', () => {
    const clouds = anywhere(1);
    passing(clouds, 5);
    const cloud = clouds.clouds.find(isThere)!;
    const from = { ...cloud.at, y: 1 };
    expect(clouds.pointedAt(from, { x: 0, y: 1, z: 0 })).toBe(cloud);
    expect(clouds.pointedAt(from, { x: 0, y: -1, z: 0 })).toBeUndefined();
    expect(clouds.pointedAt(from, { x: 1, y: 0, z: 0 })).toBeUndefined();
  });
  it('are drained in a moment, once, and then puff away', () => {
    const clouds = anywhere(1);
    passing(clouds, 4);
    const cloud = clouds.clouds.find(isThere)!;
    clouds.drain(cloud);
    expect(clouds.pointedAt({ ...cloud.at, y: 1 }, { x: 0, y: 1, z: 0 })).not.toBe(cloud);
    passing(clouds, DRAINS - 0.5);
    expect(cloud.state).toBe('draining');
    passing(clouds, 1);
    expect(cloud.state).toBe('puffing');
    passing(clouds, 0.6);
    expect(cloud.puffed).toBeGreaterThanOrEqual(1);
  });
});

describe('where clouds gather', () => {
  const start = { x: 0, y: 0, z: -9 };
  const steps = stepsFrom(spotBy(start), -1);
  const floors = SPOTS.filter((_, k) => steps[k] >= 0);
  /** Takes every cloud that comes, for so many seconds. */
  const harvest = (haunts: ReturnType<typeof createHaunts>, player: typeof start, seconds: number) => {
    let many = 0;
    for (let t = 0; t < seconds; t += 0.5) {
      haunts.pass(0.5);
      const at = haunts.placeOne(player, []);
      if (!at || Math.hypot(at.x - player.x, at.z - player.z) > 16) continue;
      expect(isSolid(at.x, at.y, at.z, 0.5)).toBe(false);
      haunts.take(at);
      many++;
    }
    return many;
  };
  it('is under the ceiling or high in the sky, larger the higher it is, and never over another', () => {
    for (const player of [{ x: 0, y: 1.6, z: -20 }, { x: -36, y: 7.6, z: -24 }, { x: -24, y: 13.6, z: -24 }, { x: 48, y: 1.6, z: 42 }]) {
      const haunts = createHaunts(createRng(3), floors, isSolid);
      const found: Gap[] = [];
      for (let k = 0; k < 400 && found.length < 24; k++) {
        const at = haunts.placeOne(player, found);
        if (at) found.push(at);
      }
      expect(found.length).toBeGreaterThan(17);
      found.forEach((at, k) => {
        expect(isApart(at, found.slice(0, k))).toBe(true);
        const highs = floors.filter((floor) => floor.x === at.x && floor.z === at.z && floor.y < at.y).map(({ y }) => at.y - y);
        // Either there is a ceiling right over it, or none at all for a long way.
        const isNear = (up: number) => isSolid(at.x, at.y + up, at.z, 0.1);
        const isUnderCeiling = Array.from({ length: 12 }, (_, n) => at.size * 0.5 + n * 0.1).some(isNear);
        expect(isUnderCeiling || highs.some((high) => high >= 14)).toBe(true);
        expect(highs.some((high) => at.size <= 0.31 + 0.2 * high)).toBe(true);
      });
    }
  });
  it('runs dry where the player takes them, and not elsewhere', () => {
    const haunts = createHaunts(createRng(4), floors, isSolid);
    const here = { x: 0, y: 1.6, z: -20 };
    const first = harvest(haunts, here, 200);
    const later = harvest(haunts, here, 60);
    expect(first).toBeGreaterThan(FRESH * 2);
    expect(later).toBeLessThan(first / 2);
    expect(harvest(haunts, { x: 48, y: 1.6, z: 30 }, 60)).toBeGreaterThan(later * 2);
    haunts.pass(COMES_BACK + 1);
    expect(haunts.leftIn({ x: 0, y: 3, z: -24 })).toBeGreaterThan(0);
  });
});
