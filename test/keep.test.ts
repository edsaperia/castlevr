import { describe, expect, it } from 'vitest';
import { bulging, deadEndsOf, keepOf, netOf, pocketsOf, prism, ramp, stepsIn, type Keep } from '../src/endless/keep';
import { layoutOf, setWidth } from '../src/endless/layout';
import { covers, isSloped, shareUp } from '../src/maze/solid';

const castles = (seed: number, width: number, many: number): Keep[] => {
  setWidth(width);
  return Array.from({ length: many }, (_, k) => keepOf(seed, k + 1, width, (stretch) => layoutOf(seed).stretch(stretch)));
};

describe('a castle from the original generator', () => {
  it('has the shape that was asked for, gates at both ends, and rooms that can all be got to', () => {
    for (const [seed, width] of [[1, 108], [2, 84]]) for (const [k, { plan, shape, wings, enter, leave }] of castles(seed, width, 3).entries()) {
      const { shape: asked, step } = layoutOf(seed).stretch(k + 1);
      expect(shape).toEqual(asked);
      expect(leave - enter).toBe(step);
      expect(wings.length).toBe(2);
      const steps = stepsIn(netOf(plan), [`1 ${plan.gate.cell}`]);
      const shut = plan.rooms.filter((room) => room.kind !== 'stairwell' && room.cells.every((cell) => !steps.has(`${room.floor} ${cell}`)));
      expect(shut.map(({ kind, floor }) => `${kind} ${floor}`)).toEqual([]);
    }
  }, 180_000);
  it('is not like the one before it, and is mostly large rooms', () => {
    const all = castles(3, 108, 4);
    for (let k = 1; k < all.length; k++) expect(Math.hypot(...all[k].likeness.map((v, i) => v - all[k - 1].likeness[i]))).toBeGreaterThan(0.2);
    for (const { plan } of all) {
      const cells = plan.rooms.reduce((sum, room) => sum + room.cells.length, 0);
      const large = plan.rooms.filter((room) => room.cells.length >= 4).reduce((sum, room) => sum + room.cells.length, 0);
      expect(large / cells).toBeGreaterThan(0.5);
    }
    // And few corridors, and little that lies behind a single way in.
    const inside = all.flatMap(({ plan }) => plan.rooms.filter((room) => !room.openToSky && !['stairTower', 'straightStair', 'stairwell', 'bridge', 'towerRoom'].includes(room.kind)));
    expect(inside.filter(({ kind }) => kind === 'corridor').length / inside.length).toBeLessThan(0.3);
    for (const { plan } of all) expect(pocketsOf(deadEndsOf(plan, netOf(plan)).beside).reduce((most, { size }) => Math.max(most, size), 0) / plan.rooms.length).toBeLessThan(0.34);
  }, 180_000);
  it('knows what lies behind a single way in, whatever ways there are in there', () => {
    const beside = new Map(Object.entries({ out: ['a'], a: ['out', 'b'], b: ['a', 'c', 'd'], c: ['b', 'd'], d: ['b', 'c'] }).map(([room, others]) => [room, new Set(others)]));
    expect(pocketsOf(beside).map((one) => [...one].sort().join(''))).toEqual(['abcd', 'bcd']);
  });
});

describe('what a castle stands on', () => {
  it('is cut into pieces that bulge everywhere, and cover the whole', () => {
    const star: [number, number][] = [[0, 0], [2, 1], [4, 0], [3, 2], [4, 4], [2, 3], [0, 4], [1, 2]];
    const area = (outline: readonly (readonly [number, number])[]) => Math.abs(outline.reduce((sum, [x, z], k) => { const [u, v] = outline[(k + 1) % outline.length]; return sum + x * v - u * z; }, 0)) / 2;
    const pieces = bulging(star);
    expect(pieces.reduce((sum, piece) => sum + area(piece), 0)).toBeCloseTo(area(star));
    for (const piece of pieces) {
      const turns = piece.map(([x, z], k) => { const [a, b] = [piece[(k + 1) % piece.length], piece[(k + 2) % piece.length]]; return Math.sign((a[0] - x) * (b[1] - a[1]) - (a[1] - z) * (b[0] - a[0])); });
      expect(new Set(turns.filter((turn) => turn)).size).toBe(1);
    }
  });
  it('may slant and slope', () => {
    const wedge = prism([[0, 0], [4, 0], [0, 4]], 0, 2);
    expect([covers(wedge, 1, 1), covers(wedge, 3, 3), covers(wedge, 5, 1)]).toEqual([true, false, false]);
    const way = ramp([[0, 0], [4, 0], [4, 2], [0, 2]], [0, 1], [4, 1], 0, 2);
    expect(isSloped(way)).toBe(true);
    expect([shareUp(way, 0, 1), shareUp(way, 2, 1), shareUp(way, 4, 1)].map((share) => Math.round(share * 10) / 10)).toEqual([0, 0.5, 1]);
  });
});
