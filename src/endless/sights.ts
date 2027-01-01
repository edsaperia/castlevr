// Which rooms of a castle can be seen from a place: the one that it is in, and through each of its doors and arches whatever lies that
// way, and so on. Heights are left out of it, so that now and then a room counts as seen that is not, but never the other way round.
import * as Exact from '../exact';
import type { DressedCastle, Filling, Point, Room } from '../original/castle.js';
import type { Lie } from './keep';
import { RISE } from './layout';

/** Everything under the open sky is one room, the first: courts, walks on walls and the land outside. */
export const OUTDOORS = 0;
/** No room here: stone, or nothing. */
const NONE = -1;
export interface Sights {
  many: number;
  /** The corners of each cell, x and z in turn, and the room that is there on each floor, from the lowest on. */
  cells: { outline: number[]; rooms: number[] }[];
  /** How high the lowest floor is. */
  lowest: number;
  /** Of each room whether little light gets there by day, and by night. */
  dark?: { day: boolean[]; night: boolean[] };
  /** A way to see from one room into another: between two places, or up and down a stair, all round a place. */
  ways: { rooms: [number, number]; x0: number; z0: number; x1: number; z1: number; isStair: boolean }[];
}

export function sightsOf({ storeys, peeps, windows }: DressedCastle, { to, level }: Lie): { sights: Sights; numberOf: (room: Room) => number } {
  const { plan } = storeys;
  // Now and then two parts of a castle go by the same id: those count as one room, so that the numbers have no gaps.
  const numbers = new Map([...new Set(plan.rooms.filter(({ openToSky }) => !openToSky).map(({ id }) => id))].map((id, k) => [id, k + 1]));
  const numberOf = (room: Room) => numbers.get(room.id) ?? OUTDOORS;
  const roomOf = (one: Filling) => (one === 'solid' ? NONE : one ? numberOf(one) : OUTDOORS);
  const ways = new Map<string, Sights['ways'][number]>();
  const add = (a: number, b: number, from: Point, until: Point, isStair: boolean) => {
    if (a === b || a === NONE || b === NONE) return;
    const rooms: [number, number] = [Math.min(a, b), Math.max(a, b)];
    const [[x0, z0], [x1, z1]] = [to(from), to(until)];
    const at = [(x0 + x1) / 2, (z0 + z1) / 2].map((v) => Math.round(v * 5)).join(' ');
    ways.set(`${rooms.join(' ')} ${at} ${isStair}`, { rooms, x0, z0, x1, z1, isStair });
  };
  const cells: Sights['cells'] = [];
  for (const { id, cell: { outline }, sides } of storeys.cells.values()) {
    const rooms: number[] = [];
    for (let floor = 1; floor <= storeys.highest; floor++) {
      const here = storeys.at(floor, id);
      rooms.push(here && here !== 'solid' ? numberOf(here) : NONE);
      if (!here || here === 'solid') continue;
      for (const side of sides) {
        const stand = storeys.standing(floor, id, side);
        if (stand.kind !== 'wall' || stand.opening) add(numberOf(here), roomOf(storeys.at(floor, side.beyond)), side.from, side.to, false);
      }
    }
    if (rooms.some((one) => one !== NONE)) cells.push({ outline: outline.flatMap(to), rooms });
  }
  // Slits that one looks through from a stair, and windows between two rooms.
  for (const { floor, cell, side } of [...peeps, ...windows]) {
    const { from, to: until, beyond } = storeys.cells.get(cell)!.sides[side];
    const [here, there] = [storeys.at(floor, cell), storeys.at(floor, beyond)];
    if (here && here !== 'solid' && there && there !== 'solid') add(numberOf(here), numberOf(there), from, until, false);
  }
  for (const { bottom, top, over = [] } of plan.stairs) {
    const [low, high] = [roomOf(storeys.at(bottom.floor, bottom.cell)), roomOf(storeys.at(top.floor, top.cell))];
    for (const id of [bottom.cell, top.cell, ...over]) { const { centre } = storeys.cells.get(id)!; add(low, high, centre, centre, true); }
  }
  return { sights: { many: numbers.size + 1, cells, lowest: level(1), ways: [...ways.values()] }, numberOf };
}

/** Whoever is so near a door, in metres, sees all there is behind it. */
const AT_DOOR = 1.1;
/** How much broader each opening counts, for two eyes, and for a head that moves before it is asked again. */
const SPARE = 0.4;
const TURN = 2 * Math.PI;
const isIn = (outline: readonly number[], x: number, z: number) => {
  let isInside = false;
  for (let k = 0, n = outline.length - 2; k < outline.length; n = k, k += 2) if ((outline[k + 1] > z) !== (outline[n + 1] > z) && x < ((outline[n] - outline[k]) * (z - outline[k + 1])) / (outline[n + 1] - outline[k + 1]) + outline[k]) isInside = !isInside;
  return isInside;
};

/** The room that a place is in, in metres from where the section starts, or the open. */
export function roomAt({ cells, lowest }: Sights, x: number, y: number, z: number): number {
  const room = cells.find(({ outline }) => isIn(outline, x, z))?.rooms[Math.floor((y - lowest) / RISE)] ?? OUTDOORS;
  return room === NONE ? OUTDOORS : room;
}

/** Looks about in one castle: it gives for each room whether it can be seen, from a place in metres from where the section starts. */
export function createLooker({ many, cells, lowest, ways }: Sights) {
  const waysOf: { to: number; way: number }[][] = Array.from({ length: many }, () => []);
  ways.forEach(({ rooms: [a, b] }, way) => { waysOf[a].push({ to: b, way }); waysOf[b].push({ to: a, way }); });
  const seen = new Uint8Array(many);
  /** For each way the middle of what it takes up of the view, and half of it: all of it if that is half a turn. */
  const [middles, halves] = [new Float32Array(ways.length), new Float32Array(ways.length)];
  /** What has been looked at of each room, as pairs of a middle and a half. */
  const done: number[][] = Array.from({ length: many }, () => []);
  const off = (a: number, b: number) => { const by = (a - b) % TURN; return by > Math.PI ? by - TURN : by < -Math.PI ? by + TURN : by; };

  function look(room: number, middle: number, half: number) {
    const own = done[room];
    for (let k = 0; k < own.length; k += 2) if (own[k + 1] >= Math.PI || Math.abs(off(middle, own[k])) + half <= own[k + 1] + 1e-6) return;
    own.push(middle, half);
    seen[room] = 1;
    for (const { to, way } of waysOf[room]) {
      if (half >= Math.PI) { look(to, middles[way], halves[way]); continue; }
      if (halves[way] >= Math.PI) { look(to, middle, half); continue; }
      const by = off(middles[way], middle);
      const [from, until] = [Math.max(-half, by - halves[way]), Math.min(half, by + halves[way])];
      if (until > from) look(to, middle + (from + until) / 2, (until - from) / 2);
    }
  }
  return (x: number, y: number, z: number): Uint8Array => {
    seen.fill(0);
    for (const one of done) one.length = 0;
    ways.forEach(({ x0, z0, x1, z1, isStair }, k) => {
      const [dx, dz] = [x1 - x0, z1 - z0];
      const part = Math.min(1, Math.max(0, ((x - x0) * dx + (z - z0) * dz) / (dx * dx + dz * dz || 1)));
      const far = Math.hypot(x0 + dx * part - x, z0 + dz * part - z);
      // One sees up and down a stair from anywhere near it.
      const broad = isStair ? 4.5 : SPARE;
      if (far < Math.max(AT_DOOR, broad)) { halves[k] = Math.PI; return; }
      const [from, until] = [Exact.atan2(z0 - z, x0 - x), Exact.atan2(z1 - z, x1 - x)];
      const by = off(until, from);
      middles[k] = from + by / 2;
      halves[k] = Math.abs(by) / 2 + Exact.asin(Math.min(1, broad / far));
    });
    // A head may be a little over the floor above, on a stair.
    const cell = cells.find(({ outline }) => isIn(outline, x, z));
    for (const at of [y - 0.5, y + 0.6]) {
      const room = cell?.rooms[Math.floor((at - lowest) / RISE)] ?? OUTDOORS;
      look(room === NONE ? OUTDOORS : room, 0, Math.PI);
    }
    return seen;
  };
}
