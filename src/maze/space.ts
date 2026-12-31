// Where one can stand, walk, see and shoot in the labyrinth. In metres.
import { CELL, NORTH, ROOM, roomAt, ROOMS, WEST } from './plan';
import type { Solid } from './solid';
import { SOLIDS } from './solids';
import { APART, createWalking, findSpots, joinSpots, MARGIN, spotBy as spotIn, stepsFrom as stepsIn, type Place, type Spot, type World } from './walking';

export { SIZES, type Place, type Spot } from './walking';

const [LEFT, BACK] = [(WEST - 0.5) * CELL - 2, (NORTH - 0.5) * CELL - 2];
const PART = 2;
const ACROSS = (ROOMS[0].length * CELL + 4) / PART;
const squares: Solid[][] = Array.from({ length: ACROSS * ACROSS }, () => []);
const NONE: Solid[] = [];
const indexOf = (v: number, from: number) => Math.min(ACROSS - 1, Math.max(0, Math.floor((v - from) / PART)));
for (const solid of SOLIDS) {
  for (let a = indexOf(solid.x0 - MARGIN, LEFT); a <= indexOf(solid.x1 + MARGIN, LEFT); a++) {
    for (let b = indexOf(solid.z0 - MARGIN, BACK); b <= indexOf(solid.z1 + MARGIN, BACK); b++) squares[b * ACROSS + a].push(solid);
  }
}
const near = (x: number, z: number): Solid[] => {
  const [a, b] = [Math.floor((x - LEFT) / PART), Math.floor((z - BACK) / PART)];
  return a < 0 || b < 0 || a >= ACROSS || b >= ACROSS ? NONE : squares[b * ACROSS + a];
};
const walking = createWalking(near);
export const { standAt, walkBy, isSolid, canSee, strikes } = walking;

/** Whether there is sky over this place, and not a roof. */
export function isUnderSky({ x, y, z }: Place): boolean {
  const room = ROOM[roomAt(Math.round(x / CELL), Math.round(z / CELL))];
  return !room || room.kind === 'court' || room.kind === 'ruin' || (room.kind !== 'church' && y > room.top - 0.5);
}

export const SPOTS: readonly Spot[] = (() => {
  const spots = findSpots(walking, [LEFT + 2, -LEFT - 2 + CELL], [BACK + 2, BACK + 2 + ROOMS.length * CELL], 2);
  const at = new Map<string, number[]>();
  spots.forEach(({ x, z }, k) => {
    const key = `${Math.round(x / APART)} ${Math.round(z / APART)}`;
    at.set(key, [...(at.get(key) ?? []), k]);
  });
  joinSpots(walking, spots, spots.keys(), (a, b) => at.get(`${a} ${b}`) ?? []);
  return spots;
})();
export const spotBy = (at: Place) => spotIn(SPOTS, at);
export const stepsFrom = (start: number, size: number, most?: number) => stepsIn(SPOTS, start, size, most);

export const LABYRINTH: World = { walkBy, isSolid, canSee, strikes, spots: SPOTS, isUnderSky, comesHere: () => true, tallest: () => 2.4 };
