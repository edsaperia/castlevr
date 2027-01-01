import { describe, expect, it } from 'vitest';
import { layoutOf } from '../src/endless/layout';
import { createLooker, OUTDOORS } from '../src/endless/sights';
import { sections } from './endlessSections';

describe('What is seen of a castle', () => {
  it('is the room that one is in and those through its doors, and never all of them', () => {
    sections(3, 108, 0, 0);
    const [{ sights, spots, lots }] = sections(3, 108, layoutOf(3).stretch(1).first, 1);
    const look = createLooker(sights!);
    expect(lots.some(({ rooms }) => rooms?.length)).toBe(true);
    let [inside, share] = [0, 0];
    for (let k = 0; k < spots.length; k += 97) {
      const { x, y, z } = spots[k];
      const seen = [...look(x, y + 1.6, z)];
      expect(seen.some((one) => one)).toBe(true);
      if (seen[OUTDOORS]) continue;
      inside++;
      share += seen.reduce((sum, one) => sum + one, 0) / seen.length;
    }
    expect(inside).toBeGreaterThan(3);
    expect(share / inside).toBeLessThan(0.5);
  });
  it('is not what lies round a corner', () => {
    // Two rooms with a door between them, and a third behind a wall of the second.
    const cell = (x: number, rooms: number[]) => ({ outline: [x, 0, x + 6, 0, x + 6, 6, x, 6], rooms });
    const look = createLooker({
      many: 4, lowest: 0, cells: [cell(0, [1]), cell(6, [2]), cell(12, [3])],
      ways: [{ rooms: [1, 2], x0: 6, z0: 2.8, x1: 6, z1: 3.2, isStair: false }, { rooms: [2, 3], x0: 12, z0: 5.9, x1: 12, z1: 6, isStair: false }],
    });
    expect([...look(3, 1.6, 3)]).toEqual([0, 1, 1, 0]);
    expect([...look(9, 1.6, 3)]).toEqual([0, 1, 1, 1]);
    expect([...look(15, 1.6, 3)]).toEqual([0, 0, 1, 1]);
  });

  it('has a place for every room, also where two go by the same name', () => {
    // These castles were left out of the bridge once, as their last rooms had none.
    for (const seed of [422, 203]) {
      const [{ sights }] = sections(seed, 108, 2, 1);
      const rooms = [...sights!.ways.flatMap((way) => way.rooms), ...sights!.cells.flatMap((cell) => cell.rooms)];
      expect(Math.max(...rooms), `${seed}`).toBeLessThan(sights!.many);
      expect(createLooker(sights!)(0, 1.7, -10)).toHaveLength(sights!.many);
    }
  });
});
