// What is solid in the labyrinth and the church, as boxes and slopes: for whoever walks, shoots or looks. In metres.
import { ALTAR, CANDELABRA, CHANCEL, GALLERY, HALF, NAVE, PIER, WALLS } from '../vr/plan';
import {
  BORDERS, BUTTRESSES, CELL, CELLS, DIRS, goesOn, HALF_PLATFORM, HALF_WAY, isStair, LANDING, LEVEL, PIECES, ROOM, roomAt, STEP_OF, WALL, WAYS, wayAt, type Dir,
} from './plan';

export interface Solid {
  x0: number; x1: number; y0: number; y1: number; z0: number; z1: number;
  /** A slope: its top is at `y0` at the other end and at `y1` at this one, and it is `thick`, or solid down to `y0`. */
  rises?: Dir;
  thick?: number;
}
export const boxAt = (x: number, z: number, wide: number, deep: number, y0: number, y1: number): Solid => ({ x0: x - wide / 2, x1: x + wide / 2, y0, y1, z0: z - deep / 2, z1: z + deep / 2 });

/** The middles of the columns that carry a platform or a bridge, down to `y`. */
export function columnsOf(level: number, i: number, j: number): { x: number; z: number; y: number }[] {
  const way = wayAt(level, i, j);
  if (way === '.') return [];
  const [x, z, y] = [i * CELL, j * CELL, ROOM[roomAt(i, j)].floor];
  const at = HALF_PLATFORM - 0.3;
  const found = way === '+' ? [[-at, -at], [at, -at], [at, at], [-at, at]].map(([a, b]) => ({ x: x + a, z: z + b, y })) : [];
  // Where two of them meet in one room there is no wall to rest on.
  for (const dir of ['e', 's'] as const) {
    const [a, b] = STEP_OF[dir];
    if (roomAt(i + a, j + b) !== roomAt(i, j) || !(goesOn(level, i, j, dir) || goesOn(level, i + a, j + b, dir === 'e' ? 'w' : 'n'))) continue;
    for (const side of [-1, 1]) found.push({ x: x + (a * CELL) / 2 + b * side * (HALF_WAY + 0.4), z: z + (b * CELL) / 2 + a * side * (HALF_WAY + 0.4), y });
  }
  return found;
}
/** Every column of a forest, but not those that the walls take the place of. */
export function forestColumns(i: number, j: number): { x: number; z: number }[] {
  const mine = roomAt(i, j);
  const isMine = (a: number, b: number) => roomAt(i + a, j + b) === mine;
  return [-2, 2, 6].flatMap((a) => [-2, 2, 6].flatMap((b) => {
    if ((a === 6 && !isMine(1, 0)) || (b === 6 && !isMine(0, 1)) || (a === 6 && b === 6 && !isMine(1, 1))) return [];
    return [{ x: i * CELL + a, z: j * CELL + b }];
  }));
}
/** The piers inside a nave with more than one row of vaults, by their north-west cells. */
export const navePiers = CELLS.filter(([i, j]) => ROOM[roomAt(i, j)].kind === 'nave' && [[1, 0], [0, 1], [1, 1]].every(([a, b]) => roomAt(i + a, j + b) === roomAt(i, j)))
  .map(([i, j]) => ({ x: (i + 0.5) * CELL, z: (j + 0.5) * CELL, room: roomAt(i, j) }));

const solids: Solid[] = [];
const add = (...more: Solid[]) => { solids.push(...more); };
const [A, B] = [CELL / 2, CELL];

for (const [i, j] of CELLS) {
  const room = ROOM[roomAt(i, j)];
  const [x, z] = [i * CELL, j * CELL];
  add(boxAt(x, z, B, B, room.floor - 1, room.floor));
  if (room.top > room.floor && room.kind !== 'church') add(boxAt(x, z, B, B, room.top - 0.5, room.top));
  if (room.kind === 'church') add(boxAt(x, z, B, B, room.top - 1.2, room.top + 4));
  if (room.kind === 'forest') for (const column of forestColumns(i, j)) add(boxAt(column.x, column.z, 0.5, 0.5, room.floor, room.top));
  WAYS.forEach((_, level) => {
    const way = wayAt(level, i, j);
    if (way === '.') return;
    const y = level * LEVEL;
    for (const column of columnsOf(level, i, j)) add(boxAt(column.x, column.z, 0.4, 0.4, column.y, y));
    if (isStair(way)) {
      const [a, b] = STEP_OF[way];
      const run = B - 2 * LANDING;
      const slope = boxAt(x, z, a ? run : HALF_WAY * 2, b ? run : HALF_WAY * 2, y - LEVEL, y);
      add({ ...slope, rises: way, thick: 0.6 });
      // Its landings, of which the lower may be the floor itself.
      const landing = (end: 1 | -1, top: number) => boxAt(x + a * end * (A - LANDING / 2), z + b * end * (A - LANDING / 2), a ? LANDING : HALF_WAY * 2, b ? LANDING : HALF_WAY * 2, top - 0.5, top);
      add(landing(1, y));
      if (room.floor !== y - LEVEL) add(landing(-1, y - LEVEL));
      return;
    }
    if (way === '+') add(boxAt(x, z, HALF_PLATFORM * 2, HALF_PLATFORM * 2, y - 0.5, y));
    for (const dir of DIRS) {
      if (!goesOn(level, i, j, dir)) continue;
      const [a, b] = STEP_OF[dir];
      add(boxAt(x + a * A / 2, z + b * A / 2, a ? A : HALF_WAY * 2, b ? A : HALF_WAY * 2, y - 0.5, y));
    }
  });
}

/** A wall from `from` to `to` along x or z, solid but for its openings. `out` is how far it reaches to each side of its line. */
function wall(x: number, z: number, isAlongX: boolean, length: number, [near, far]: readonly [number, number], [y0, y1]: readonly [number, number], openings: readonly { along: number; y: number; width: number; height: number }[]) {
  const part = (a0: number, a1: number, b0: number, b1: number) => {
    if (a1 - a0 < 0.01 || b1 - b0 < 0.01) return;
    add(isAlongX ? { x0: x + a0, x1: x + a1, y0: b0, y1: b1, z0: z + near, z1: z + far } : { x0: x + near, x1: x + far, y0: b0, y1: b1, z0: z + a0, z1: z + a1 });
  };
  // In upright strips, each with what is left between the openings in it.
  const stops = [...new Set([-length / 2, length / 2, ...openings.flatMap(({ along, width }) => [along - width / 2, along + width / 2])])].sort((p, q) => p - q);
  for (let k = 0; k + 1 < stops.length; k++) {
    const middle = (stops[k] + stops[k + 1]) / 2;
    let from = y0;
    for (const { y, height } of openings.filter(({ along, width }) => Math.abs(middle - along) < width / 2).sort((p, q) => p.y - q.y)) {
      part(stops[k], stops[k + 1], from, y);
      from = y + height;
    }
    part(stops[k], stops[k + 1], from, y1);
  }
}
for (const { i, j, dir, from, to, openings } of BORDERS) {
  const [a, b] = STEP_OF[dir];
  // Glass stops a walker and a shot, so a window counts as wall.
  wall(i * CELL + a * A, j * CELL + b * A, !a, B, [-WALL, WALL], [from, to], openings.filter(({ kind }) => kind !== 'window'));
  // Nobody gets out over the edge of the world.
  if (!roomAt(i + a, j + b)) add(boxAt(i * CELL + a * (A + 0.3), j * CELL + b * (A + 0.3), a ? 0.6 : B, b ? 0.6 : B, to, to + 1.2));
}
for (const { x, z } of navePiers) add(boxAt(x, z, 1.3, 1.3, -6, 24));
for (const { x, z, dir, foot, top, reach } of BUTTRESSES) {
  const [a, b] = STEP_OF[dir];
  add(boxAt(x + a * reach, z + b * reach, a ? 1.8 : 1.1, b ? 1.8 : 1.1, foot, top - 6));
}
for (const { what, x, z, y, wide, high } of PIECES) add(boxAt(x, z, wide * (what === 'tree' ? 0.7 : 1), what === 'hedge' ? 1 : wide * (what === 'tree' ? 0.7 : 1), y, y + (what === 'fountain' || what === 'basin' ? 1.2 : high)));

// The church.
for (const { x, z, turn, width, doors = [] } of WALLS) {
  const [a, b] = [Math.round(Math.sin(turn)), Math.round(Math.cos(turn))];
  // Its right, as seen from inside, is where its doors are measured to.
  const right = b || -a;
  wall(x, z, !a, width, a + b > 0 ? [-0.8, 0] : [0, 0.8], [0, 21], doors.map((door) => ({ ...door, along: door.along * right, y: door.sill })));
}
{
  const { height, thick, inner, end, stairTop, stairFoot } = GALLERY;
  add({ x0: -HALF, x1: HALF, y0: height - thick, y1: height, z0: NAVE, z1: end });
  for (const side of [-1, 1]) {
    const [x0, x1] = side < 0 ? [-HALF, -inner] : [inner, HALF];
    add({ x0, x1, y0: height - thick, y1: height, z0: end, z1: stairTop }, { x0, x1, y0: 0, y1: height, z0: stairTop, z1: stairFoot, rises: 'n' });
    for (let k = 0; k < 6; k++) add(boxAt(side * inner, end + k * PIER.every, PIER.thick, PIER.wide, 0, height));
  }
  add(boxAt(0, CHANCEL - ALTAR.depth / 2, ALTAR.width, ALTAR.depth, 0, 1.6));
  for (const { x, z } of CANDELABRA) add(boxAt(x, z, 0.3, 0.3, 0, 1.6));
}

export const SOLIDS: readonly Solid[] = solids;
