import { expect, it } from 'vitest';
import { GENERATION } from '../src/endless/settings';
import { sections } from './endlessSections';

// If this fails, bridges are no longer made as they were: raise `GENERATION`, and write it here with the new mark.
const MADE = { generation: 2, mark: 'e44cb8cf' };

it('makes the same bridges for as long as it says that it does', () => {
  let mark = 2166136261;
  for (const seed of [1, 2]) for (const { solids } of sections(seed, 108, 1, 4)) for (const { x0, x1, y0, y1, z0, z1 } of solids) {
    for (const value of [x0, x1, y0, y1, z0, z1]) mark = Math.imul(mark ^ Math.round(value * 10), 16777619);
  }
  expect({ generation: GENERATION, mark: (mark >>> 0).toString(16) }).toEqual(MADE);
}, 180_000);
