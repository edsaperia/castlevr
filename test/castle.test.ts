import { describe, expect, it } from 'vitest';
import { partOf, setWidth } from '../src/endless/layout';
import { stitch } from '../src/endless/stitch';
import type { MeshData } from '../src/original/castle';
import { onWheel } from '../src/vr/bearings';
import { takesOf } from '../src/vr/foes';
import { sections } from './endlessSections';

describe('a castle', () => {
  it('has two machines of each faction, and treasures in its dead ends; there are none of either in open country', () => {
    setWidth(108);
    let castles = 0;
    for (const seed of [1, 2]) for (const { number, works, treasures } of sections(seed, 108, 1, 4)) {
      if (partOf(seed, number).castle === undefined) { expect([works.length, treasures.length]).toEqual([0, 0]); continue; }
      castles++;
      expect(works.map(({ which }) => which).sort()).toEqual([0, 0, 1, 1]);
      expect(treasures.length).toBeGreaterThanOrEqual(3);
      // Some are high up, and one at least is not.
      const heights = works.map(({ at }) => at.y);
      expect(Math.max(...heights)).toBeGreaterThan(5);
      for (const [k, one] of works.entries()) for (const other of works.slice(k + 1)) expect(Math.hypot(one.at.x - other.at.x, one.at.y - other.at.y, one.at.z - other.at.z)).toBeGreaterThan(5);
    }
    expect(castles).toBeGreaterThan(1);
  }, 180_000);

  it('has no corner of one wall partway along the edge of another once it is stitched, and no more or less wall than before', () => {
    const wall = (corners: number[][]): MeshData => ({
      material: 'Ashlar wall', positions: Float32Array.from(corners.flat()), normals: new Int8Array(corners.length * 4), uvs: new Float32Array(corners.length * 2), light: new Uint8Array(corners.length * 4),
      index: Uint32Array.from([0, 1, 2, 0, 2, 3]),
    } as MeshData);
    // One large square, with two small ones on top of it and three to its right.
    const square = (x: number, y: number, size: number) => wall([[x, y, 0], [x + size, y, 0], [x + size, y + size, 0], [x, y + size, 0]]);
    const whole = [square(0, 0, 3), square(0, 3, 1.5), square(1.5, 3, 1.5), square(3, 0, 1), square(3, 1, 1), square(3, 2, 1)];
    const area = (meshes: readonly MeshData[]) => meshes.reduce((sum, { positions: p, index }) => {
      for (let k = 0; k < index.length; k += 3) {
        const [a, b, c] = [index[k] * 3, index[k + 1] * 3, index[k + 2] * 3];
        const one = ((p[b] - p[a]) * (p[c + 1] - p[a + 1]) - (p[b + 1] - p[a + 1]) * (p[c] - p[a])) / 2;
        expect(one).toBeGreaterThan(0.01);
        sum += one;
      }
      return sum;
    }, 0);
    const done = stitch(whole);
    expect(area(done)).toBeCloseTo(area(whole), 4);
    expect(done[0].index.length / 3).toBe(2 + 3);
    expect(stitch(done)).toEqual(done);
  });
});

it('takes one bolt to fell a small mech, and more the larger it is', () => {
  const takes = [1, 1.25, 1.5, 1.85, 2.35, 3.5, 5].map((tall) => takesOf({ tall }));
  expect(takes.slice(0, 3)).toEqual([1, 1, 1]);
  expect(takes).toEqual([...takes].sort((a, b) => a - b));
  expect(takes[takes.length - 1]).toBe(5);
});

it('shows the way on, to the side that one has to turn to, to whoever does not look along it already', () => {
  // Whoever goes the right way need not be told.
  expect(onWheel(0)).toEqual({ aside: 0, there: 0 });
  expect(Math.sign(onWheel(0.5).aside)).toBe(-Math.sign(onWheel(-0.5).aside));
  expect(onWheel(0.7).there).toBeLessThan(1);
  expect(onWheel(Math.PI).there).toBe(1);
  expect(Math.abs(onWheel(2).aside)).toBe(1);
});
