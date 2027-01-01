import { describe, expect, it } from 'vitest';
import { frontSteps } from '../src/endless/stitch';
import type { MeshData } from '../src/original/castle';

/** A square of floor, seen from above. */
const floor = (x: number, y: number): MeshData => ({
  material: 'Flagstone floor', positions: Float32Array.from([x, y, 0, x, y, 1, x + 1, y, 1, x + 1, y, 0]), normals: Int8Array.from([0, 1, 2, 3].flatMap(() => [0, 127, 0, 0])),
  uvs: new Float32Array(8), light: new Uint8Array(16), index: Uint32Array.from([0, 1, 2, 0, 2, 3]),
});
describe('two floors that meet', () => {
  it('have a front between them where one is a little higher', () => {
    const [low, high] = frontSteps([floor(0, 0), floor(1, 0.01)]);
    expect(low.index).toHaveLength(6);
    expect(high.index).toHaveLength(12);
    const own = [...high.index.slice(6)].map((k) => [...high.positions.slice(k * 3, k * 3 + 3)]);
    for (const [x, y] of own) { expect(x).toBe(1); expect(y).toBeGreaterThan(-0.003); }
    // It faces the lower one.
    const [a, b, c] = own;
    expect((b[1] - a[1]) * (c[2] - a[2]) - (b[2] - a[2]) * (c[1] - a[1])).toBeLessThan(0);
    expect(high.normals[4 * 4]).toBe(-127);
  });
  it('have none where they are level, or one is a storey higher', () => {
    for (const y of [0, 2]) for (const { index } of frontSteps([floor(0, 0), floor(1, y)])) expect(index).toHaveLength(6);
  });
});
