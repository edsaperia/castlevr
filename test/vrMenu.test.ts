import { describe, expect, it } from 'vitest';
import { buttonAt, wantsPause } from '../src/vr/menu';

const pad = (count: number, ...pressed: number[]) => ({ buttons: Array.from({ length: count }, (_, k) => ({ pressed: pressed.includes(k), touched: false, value: 0 })) });

describe('the pause', () => {
  it('is on A, B, X and Y of either hand, and on the stick only where there are none of those', () => {
    for (const k of [4, 5]) expect(wantsPause([undefined, pad(6, k)])).toBe(true);
    for (const k of [0, 1, 3]) expect(wantsPause([pad(6, k), pad(6)])).toBe(false);
    expect(wantsPause([pad(4, 3)])).toBe(true);
    expect(wantsPause([])).toBe(false);
  });
  it('has its buttons one over the other', () => {
    const half = 1.42 / 1.5 / 2;
    expect([0.27, 0.43, 0.59, 0.75].map((down) => buttonAt(0.3, half - down))).toEqual([0, 1, 2, 3]);
    expect(buttonAt(0, half - 0.1)).toBe(-1);
    expect(buttonAt(0, half - 0.35)).toBe(-1);
    expect(buttonAt(0.45, half - 0.27)).toBe(-1);
  });
});
