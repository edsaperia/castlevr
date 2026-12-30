import { expect, it } from 'vitest';
import { lightThriftily } from '../src/render/thriftyLights';

it('still finds its places in the lighting of this three.js, and changes them once', () => {
  expect(lightThriftily()).toBe(true);
  expect(lightThriftily()).toBe(true);
});
