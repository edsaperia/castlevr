import { describe, expect, it } from 'vitest';
import { stickOf } from '../src/vr/desk';

describe('the keys', () => {
  it('push the stick as far as a thumb does, also aslant, and those against each other do nothing', () => {
    expect(stickOf(new Set(['KeyW']))).toEqual({ x: 0, y: -1 });
    const { x, y } = stickOf(new Set(['KeyS', 'KeyD']));
    expect([Math.hypot(x, y), x > 0, y > 0]).toEqual([expect.closeTo(1), true, true]);
    expect(stickOf(new Set(['KeyA', 'KeyD']))).toEqual({ x: 0, y: 0 });
  });
});
