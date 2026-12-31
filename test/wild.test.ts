import { expect, it } from 'vitest';
import { PATH } from '../src/endless/builder';
import { partOf } from '../src/endless/layout';
import { sections } from './endlessSections';

it('closes every cliff that comes down to the pavement at an end of wild country', () => {
  const told: string[] = [];
  let looked = 0;
  // The first of these had a hole in its cliff that one saw the sky through.
  for (const [seed, number] of [[76989, 6], [76989, 5], ...[1, 2, 3, 4, 5, 6, 7, 8].flatMap((one) => [4, 5, 6, 9, 10].map((n) => [one, n]))]) {
    if (partOf(seed, number).theme !== 'wild') continue;
    const [made] = sections(seed, 60, number, 1);
    const { long, climb } = partOf(seed, number);
    for (const [z, y, way] of [[-PATH, 0, -1], [-long + PATH, climb, 1]] as const) {
      // Triangles that are just over the pavement's edge, or stand in it.
      const near: number[][][] = [];
      const ground: number[][][] = [];
      for (const { name: own, attributes, index } of made.lots) {
        const { array, size } = attributes.find(({ name }) => name === 'position')!;
        for (let t = 0; t < index.length; t += 3) {
          const corners = [0, 1, 2].map((k) => [0, 1, 2].map((n) => array[index[t + k] * size + n] * 2));
          const zs = corners.map((one) => (one[2] - z) * way);
          if (Math.max(...zs) > -1.2 && Math.min(...zs) < 7) { near.push(corners); if (own === 'Meadow grass') ground.push(corners); }
        }
      }
      // One who stands on the pavement and looks level into it at every metre sees something, not far under the ground's own height there.
      for (let x = -made.width / 2 + 2; x < made.width / 2 - 2; x += 1) {
        looked++;
        const top = Math.max(-Infinity, ...ground.map((c) => heightIn(c, x + 0.013, z + way * 0.4)));
        for (let up = y + 0.35; up < top - 0.3; up += 0.4) {
          if (!near.some((c) => isHit(c, x + 0.013, up, z - way * 1.1, way))) { told.push(`${seed}/${number} at ${x}, ${up.toFixed(1)}, ${z}`); break; }
        }
      }
    }
  }
  expect(looked).toBeGreaterThan(500);
  expect(told).toEqual([]);
}, 60000);

/** How high a triangle is at a place, if it is there. */
function heightIn([a, b, c]: number[][], x: number, z: number): number {
  const area = (b[0] - a[0]) * (c[2] - a[2]) - (c[0] - a[0]) * (b[2] - a[2]);
  if (Math.abs(area) < 1e-9) return -Infinity;
  const [p, q] = [((b[0] - x) * (c[2] - z) - (c[0] - x) * (b[2] - z)) / area, ((c[0] - x) * (a[2] - z) - (a[0] - x) * (c[2] - z)) / area];
  return p < 0 || q < 0 || p + q > 1 ? -Infinity : p * a[1] + q * b[1] + (1 - p - q) * c[1];
}
/** Whether one who looks along z from here comes on the front of a triangle within a few metres. */
function isHit([a, b, c]: number[][], x: number, y: number, z: number, way: number): boolean {
  const area = (b[0] - a[0]) * (c[1] - a[1]) - (c[0] - a[0]) * (b[1] - a[1]);
  if (area * way > -1e-9) return false;
  const [p, q] = [((b[0] - x) * (c[1] - y) - (c[0] - x) * (b[1] - y)) / area, ((c[0] - x) * (a[1] - y) - (a[0] - x) * (c[1] - y)) / area];
  const far = (p * a[2] + q * b[2] + (1 - p - q) * c[2] - z) * way;
  return p >= 0 && q >= 0 && p + q <= 1 && far > 0 && far < 6;
}
