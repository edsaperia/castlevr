import { expect, it } from 'vitest';
import * as Exact from '../src/exact';
import { createRng } from '../src/rng';

it('has the sums that are the same everywhere come out as they should', () => {
  const rng = createRng(1);
  const near = (a: number, b: number) => expect(Math.abs(a - b)).toBeLessThan(1e-14 * Math.max(1, Math.abs(b)));
  for (let k = 0; k < 4000; k++) {
    const [x, y] = [(rng() - 0.5) * 40, (rng() - 0.5) * 40];
    near(Exact.sin(x), Math.sin(x));
    near(Exact.cos(x), Math.cos(x));
    near(Exact.atan2(y, x), Math.atan2(y, x));
    near(Exact.asin(x / 20), Math.asin(x / 20));
    near(Exact.acos(x / 20), Math.acos(x / 20));
    near(Exact.log(Math.abs(x)), Math.log(Math.abs(x)));
    near(Exact.exp(y / 4), Math.exp(y / 4));
    near(Exact.pow(Math.abs(x) / 9, y / 10), (Math.abs(x) / 9) ** (y / 10));
  }
  for (const [y, x] of [[0, 1], [0, -1], [1, 0], [-1, 0], [0, 0], [-0, -1], [1, 1], [-1, -1]]) expect(Exact.atan2(y, x)).toBe(Math.atan2(y, x));
  expect([Exact.sin(0), Exact.cos(0), Exact.sin(Math.PI / 2), Exact.cos(Math.PI), Exact.log(1), Exact.exp(0), Exact.pow(3, 2)]).toEqual([0, 1, 1, -1, 0, 1, 9]);
});
