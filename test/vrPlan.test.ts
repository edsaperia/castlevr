import { describe, expect, it } from 'vitest';
import { GALLERY } from '../src/vr/plan';
import { CELL, CELLS, ROOM, ROOMS, roomAt, STEP_OF, WAYS, wayAt, LEVEL } from '../src/maze/plan';
import { canSee, isSolid, SPOTS, spotBy, standAt, stepsFrom, strikes, walkBy, type Place } from '../src/maze/space';

const start = { x: 0, y: 0, z: -9 };
const go = (from: Place, ways: readonly (readonly [number, number])[]) => ways.reduce<Place>((at, [x, z]) => walkBy(at, { x, z }), from);

describe('the church', () => {
  it('has a floor, piers and walls', () => {
    expect(standAt(0, 0, 0)).toBe(0);
    expect(standAt(GALLERY.inner, GALLERY.end, 0)).toBeUndefined();
    expect(standAt(7, -24, 0)).toBeUndefined();
  });
  it('has a stair up to its gallery, from which one goes on over the long hall', () => {
    const up = go(start, [[0, 4], [-4.75, 0], [0, -20], [0, -15], [4.75, 0], [0, -12]]);
    expect(up.y).toBeCloseTo(6);
    expect(up.z).toBeLessThan(-46);
  });
  it('lets nobody through its walls, however far they step', () => {
    expect(walkBy({ x: 0, y: 0, z: 3 }, { x: 0, z: 100 }).z).toBeLessThan(18);
  });
});

describe('the labyrinth', () => {
  it('is a square of rooms that are all known', () => {
    for (const plan of [ROOMS, ...WAYS]) {
      expect(plan).toHaveLength(ROOMS.length);
      for (const row of plan) expect(row).toHaveLength(ROOMS[0].length);
    }
    for (const [i, j] of CELLS) expect(ROOM[roomAt(i, j)]).toBeDefined();
  });

  const steps = stepsFrom(spotBy(start), -1);
  const cellOf = ({ x, z }: Place) => [Math.round(x / CELL), Math.round(z / CELL)] as const;
  it('can be walked to every room and every way, and never out of it', () => {
    const [rooms, ways] = [new Set<string>(), new Set<string>()];
    SPOTS.forEach((spot, k) => {
      if (steps[k] < 0) return;
      const [i, j] = cellOf(spot);
      expect(roomAt(i, j), JSON.stringify(spot)).not.toBe('');
      const room = roomAt(i, j);
      if (Math.abs(spot.y - ROOM[room].floor) < 0.1) rooms.add(room);
      WAYS.forEach((_, level) => { if (wayAt(level, i, j) in STEP_OF ? spot.y > (level - 0.9) * LEVEL && spot.y < (level - 0.1) * LEVEL : Math.abs(spot.y - level * LEVEL) < 0.1) ways.add(`${level} ${i} ${j}`); });
    });
    expect([...rooms].sort()).toEqual(Object.keys(ROOM).sort());
    for (const [i, j] of CELLS) WAYS.forEach((_, level) => { if (wayAt(level, i, j) !== '.') expect(ways.has(`${level} ${i} ${j}`), `${level} ${i} ${j}`).toBe(true); });
  });
  it('has nowhere to fall or step out to, from any edge of the world', () => {
    const edge = 5.5 * CELL;
    for (const [k, spot] of SPOTS.entries()) {
      if (steps[k] < 0) continue;
      for (const way of [{ x: 30, z: 0 }, { x: -30, z: 0 }, { x: 0, z: 30 }, { x: 0, z: -30 }]) {
        if (Math.min(edge - Math.abs(spot.x), spot.z + 78, 54 - spot.z) > 6) continue;
        const { x, z } = walkBy(spot, way);
        expect(Math.abs(x)).toBeLessThan(edge);
        expect(z).toBeGreaterThan(-78);
        expect(z).toBeLessThan(54);
      }
    }
  });
  it('has few ends that lead nowhere: every room has two ways out or more', () => {
    const out = new Map<string, Set<string>>();
    SPOTS.forEach((spot, k) => {
      if (steps[k] < 0) return;
      const mine = roomAt(...cellOf(spot));
      for (const n of spot.next) {
        const other = roomAt(...cellOf(SPOTS[n]));
        if (other !== mine) out.set(mine, (out.get(mine) ?? new Set()).add(other));
      }
    });
    for (const room of Object.keys(ROOM)) expect(out.get(room)?.size, room).toBeGreaterThan(1);
  });
  it('stops shots and looks at its walls, and not in the open', () => {
    expect(canSee({ x: 0, y: 1.6, z: -20 }, { x: 0, y: 1.6, z: 5 })).toBe(true);
    expect(canSee({ x: 0, y: 1.6, z: -20 }, { x: -20, y: 1.6, z: -20 })).toBe(false);
    expect(isSolid(0, 5.9, -40)).toBe(true);
    const hit = strikes({ x: 0, y: 1.6, z: 0 }, { x: 0, y: -1, z: 0 })!;
    expect(hit.far).toBeCloseTo(1.6, 0);
    expect(hit.facing.y).toBe(1);
  });
});
