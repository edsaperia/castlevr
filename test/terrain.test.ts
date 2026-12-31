import { describe, expect, it } from 'vitest';
import { createRng } from '../src/rng';
import { terrainOf, type Terrain } from '../src/endless/terrain';

const [z0, z1] = [-81, -3];
const some = Array.from({ length: 24 }, (_, k) => ({ half: [15, 30, 50][k % 3], climb: [0, 6, -6, 3][k % 4], land: terrainOf({ rng: createRng(k * 31 + 5), half: [15, 30, 50][k % 3], z0, z1, climb: [0, 6, -6, 3][k % 4] }) }));
const each = ({ across, along }: Terrain, told: (i: number, j: number) => void) => { for (let j = 0; j < along; j++) for (let i = 0; i < across; i++) told(i, j); };

describe('the lie of the land in wild country', () => {
  it('is all of one piece with what is before it and after it', () => {
    for (const { half, climb, land } of some) for (let x = -half; x <= half; x += 1) {
      expect(land.heightAt(x, z1)).toBeCloseTo(0, 5);
      expect(land.heightAt(x, z0)).toBeCloseTo(climb, 5);
    }
  });
  it('has trails from end to end that are never too steep', () => {
    for (const { land } of some) {
      expect(land.trails.length).toBeGreaterThan(1);
      for (const line of land.trails) {
        expect([line[0].z, line[line.length - 1].z].map(Math.round)).toEqual([z1, z0]);
        for (let k = 2; k < line.length; k++) expect(Math.abs(land.heightAt(line[k].x, line[k].z) - land.heightAt(line[k - 2].x, line[k - 2].z))).toBeLessThan(1.05);
      }
    }
  });
  it('is hills here and cliffs there, and now and then has ways side by side at heights of their own', () => {
    let [soft, steep, lanes] = [0, 0, 0];
    for (const { half, land } of some) {
      let cliffs = 0;
      each(land, (i, j) => { if (land.isCliff(i, j)) cliffs++; });
      if (cliffs < 25) soft++;
      if (cliffs > 70) steep++;
      const middle = (z0 + z1) / 2;
      const heights = Array.from({ length: Math.floor(half) }, (_, k) => land.heightAt(-half + 1 + 2 * k, middle));
      if (Math.max(...heights) - Math.min(...heights) > 5) lanes++;
    }
    expect(soft).toBeGreaterThan(1);
    expect(steep).toBeGreaterThan(3);
    expect(lanes).toBeGreaterThan(4);
  });
  it('has streams that go down all the way, and fall over some brinks', () => {
    let falls = 0;
    for (const { half, land: { stream } } of some) {
      if (!stream.length) continue;
      expect(Math.abs(stream[stream.length - 1].x)).toBeCloseTo(half, 5);
      for (let k = 1; k < stream.length; k++) { expect(stream[k].y).toBeLessThanOrEqual(stream[k - 1].y); if (stream[k - 1].y - stream[k].y > 1.5) falls++; }
    }
    expect(falls).toBeGreaterThan(2);
  });
});
