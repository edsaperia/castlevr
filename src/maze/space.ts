// Where one can stand, walk, see and shoot in the labyrinth. In metres.
import { CELL, NORTH, ROOM, roomAt, ROOMS, WEST } from './plan';
import { SOLIDS, type Solid } from './solids';

export interface Place { x: number; y: number; z: number }
const [LEFT, BACK] = [(WEST - 0.5) * CELL - 2, (NORTH - 0.5) * CELL - 2];
const PART = 2;
const ACROSS = (ROOMS[0].length * CELL + 4) / PART;
const squares: Solid[][] = Array.from({ length: ACROSS * ACROSS }, () => []);
const NONE: Solid[] = [];
/** Whatever is over or under one place, and as far as this round it. */
const MARGIN = 1.6;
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
function topOf(solid: Solid, x: number, z: number): number {
  const { x0, x1, y0, y1, z0, z1, rises } = solid;
  if (!rises) return y1;
  const part = rises === 'e' ? (x - x0) / (x1 - x0) : rises === 'w' ? (x1 - x) / (x1 - x0) : rises === 's' ? (z - z0) / (z1 - z0) : (z1 - z) / (z1 - z0);
  return y0 + (y1 - y0) * Math.min(1, Math.max(0, part));
}
const bottomOf = (solid: Solid, top: number) => (solid.rises ? (solid.thick ? top - solid.thick : solid.y0) : solid.y0);

/** The highest that a foot is lifted at once. */
const STEP = 0.6;
/** What is under this place, within a step of `y`. */
function footing(x: number, z: number, y: number): number | undefined {
  let best: number | undefined;
  for (const solid of near(x, z)) {
    if (x < solid.x0 || x > solid.x1 || z < solid.z0 || z > solid.z1) continue;
    const top = topOf(solid, x, z);
    if (Math.abs(top - y) <= STEP && (best === undefined || top > best)) best = top;
  }
  return best;
}
/** Whether a body so broad, from its knees to its head, would be in something. */
function isBlocked(x: number, z: number, y: number, room: number, tall: number): boolean {
  for (const solid of near(x, z)) {
    if (x + room <= solid.x0 || x - room >= solid.x1 || z + room <= solid.z0 || z - room >= solid.z1) continue;
    const top = topOf(solid, x, z);
    if (top > y + STEP + 0.05 && bottomOf(solid, top) < y + tall) return true;
  }
  return false;
}

/** The height that somebody at about `y` stands at here, or nothing where they cannot. They keep `room` from edges and walls. */
export function standAt(x: number, z: number, y: number, room = 0.35, tall = 1.75): number | undefined {
  const at = footing(x, z, y);
  if (at === undefined || isBlocked(x, z, at, room, tall)) return undefined;
  const edge = Math.min(room, 1.5);
  // A slope falls away under a broad foot.
  for (const [a, b] of [[edge, 0], [-edge, 0], [0, edge], [0, -edge]]) if (footing(x + a, z + b, at) === undefined && footing(x + a, z + b, at + Math.sign(a + b) * edge * 0.6) === undefined && footing(x + a, z + b, at - Math.sign(a + b) * edge * 0.6) === undefined) return undefined;
  return at;
}

/** Takes a step, or as much of it as there is room for, sliding along what is in the way. */
export function walkBy(from: Place, step: { x: number; z: number }): Place {
  // In short pieces, so that nobody gets through a wall however far they go at once.
  const pieces = Math.max(1, Math.ceil(Math.hypot(step.x, step.z) / 0.2));
  let here = from;
  for (let k = 0; k < pieces; k++) {
    const [a, b] = [step.x / pieces, step.z / pieces];
    const next = [[a, b], [a, 0], [0, b]].flatMap(([p, q]) => {
      if (!p && !q) return [];
      const y = standAt(here.x + p, here.z + q, here.y);
      return y === undefined ? [] : [{ x: here.x + p, y, z: here.z + q }];
    })[0];
    if (!next) break;
    here = next;
  }
  return here;
}

/** Whether a small thing in the air here would be in something. */
export function isSolid(x: number, y: number, z: number, room = 0): boolean {
  for (const solid of near(x, z)) {
    if (x + room <= solid.x0 || x - room >= solid.x1 || z + room <= solid.z0 || z - room >= solid.z1) continue;
    const top = topOf(solid, x, z);
    if (y - room < top && y + room > bottomOf(solid, top)) return true;
  }
  return false;
}

/** Whether nothing is between two places. */
export function canSee(from: Place, to: Place): boolean {
  const steps = Math.ceil(Math.hypot(to.x - from.x, to.y - from.y, to.z - from.z) / 0.3);
  for (let k = 1; k < steps; k++) {
    const part = k / steps;
    if (isSolid(from.x + (to.x - from.x) * part, from.y + (to.y - from.y) * part, from.z + (to.z - from.z) * part)) return false;
  }
  return true;
}

/** How far a straight bolt goes, and the way that what it strikes there faces. */
export function strikes(from: Place, way: Place, most = 140): { far: number; facing: Place } | undefined {
  const STRIDE = 0.12;
  let before: Place = from;
  for (let far = STRIDE; far < most; far += STRIDE) {
    const at = { x: from.x + way.x * far, y: from.y + way.y * far, z: from.z + way.z * far };
    if (isSolid(at.x, at.y, at.z)) {
      // Whichever way it can still go on by itself is not the one that it is stopped in.
      const facing = isSolid(before.x, at.y, before.z) ? { x: 0, y: -Math.sign(way.y), z: 0 }
        : isSolid(at.x, before.y, before.z) ? { x: -Math.sign(way.x), y: 0, z: 0 } : { x: 0, y: 0, z: -Math.sign(way.z) };
      return { far: far - STRIDE / 2, facing };
    }
    before = at;
  }
  return undefined;
}

/** Whether there is sky over this place, and not a roof. */
export function isUnderSky({ x, y, z }: Place): boolean {
  const room = ROOM[roomAt(Math.round(x / CELL), Math.round(z / CELL))];
  return !room || room.kind === 'court' || room.kind === 'ruin' || (room.kind !== 'church' && y > room.top - 0.5);
}

// ---------------------------------------------------------------- the ways of the mechs, from one spot to the next

export const APART = 1.5;
/** Sizes of walker, each by half its breadth and its height: a spot lets through all up to one of them. */
export const SIZES = [{ half: 0.5, tall: 2.3 }, { half: 1.05, tall: 3.4 }, { half: 1.5, tall: 4.3 }] as const;
export interface Spot extends Place { /** The largest size that has room here, or -1 for the player alone. */ size: number; next: number[] }

const spotKey = (a: number, b: number) => `${a} ${b}`;
export const SPOTS: readonly Spot[] = (() => {
  const spots: Spot[] = [];
  const at = new Map<string, number[]>();
  const [a0, b0] = [Math.ceil((LEFT + 2) / APART), Math.ceil((BACK + 2) / APART)];
  const many = (ROOMS[0].length * CELL) / APART;
  for (let a = a0; a <= a0 + many; a++) {
    for (let b = b0; b <= b0 + many; b++) {
      const [x, z] = [a * APART, b * APART];
      const heights = new Set(near(x, z).filter((s) => x >= s.x0 && x <= s.x1 && z >= s.z0 && z <= s.z1).map((s) => Math.round(topOf(s, x, z) * 100) / 100));
      const here: number[] = [];
      for (const y of heights) {
        if (standAt(x, z, y) === undefined || Math.abs(standAt(x, z, y)! - y) > 0.02) continue;
        let size = -1;
        while (size < SIZES.length - 1 && standAt(x, z, y, SIZES[size + 1].half, SIZES[size + 1].tall) !== undefined) size++;
        here.push(spots.push({ x, y, z, size, next: [] }) - 1);
      }
      at.set(spotKey(a, b), here);
    }
  }
  const climbs = (p: Spot, q: Spot) => Math.abs(p.y - q.y) <= 1.1;
  spots.forEach((spot, k) => {
    const [a, b] = [Math.round(spot.x / APART), Math.round(spot.z / APART)];
    const beside = (da: number, db: number) => (at.get(spotKey(a + da, b + db)) ?? []).filter((n) => climbs(spot, spots[n]));
    for (const [da, db] of [[1, 0], [0, 1], [-1, 0], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]]) {
      for (const n of beside(da, db)) {
        const middle = { x: (spot.x + spots[n].x) / 2, z: (spot.z + spots[n].z) / 2 };
        if (standAt(middle.x, middle.z, (spot.y + spots[n].y) / 2, 0.3) === undefined) continue;
        if (da && db && (!beside(da, 0).length || !beside(0, db).length)) continue;
        spots[k].next.push(n);
      }
    }
  });
  return spots;
})();

/** The spot nearest to somebody who stands here. */
export function spotBy({ x, y, z }: Place): number {
  let [best, least] = [-1, Infinity];
  SPOTS.forEach((spot, k) => {
    if (Math.abs(spot.y - y) > 1.5) return;
    const far = Math.hypot(spot.x - x, spot.z - z) + Math.abs(spot.y - y);
    if (far < least) [best, least] = [k, far];
  });
  return best;
}

/** How many steps every spot is from one of them, for walkers of a size; those further than `most`, or out of reach, are at -1. */
export function stepsFrom(start: number, size: number, most = Infinity): Int16Array {
  const steps = new Int16Array(SPOTS.length).fill(-1);
  if (start < 0) return steps;
  steps[start] = 0;
  let edge = [start];
  for (let k = 1; edge.length && k <= most; k++) {
    const further: number[] = [];
    for (const from of edge) {
      for (const n of SPOTS[from].next) {
        // The player may stand where a large one cannot come.
        if (steps[n] >= 0 || (SPOTS[n].size < size && k > 3)) continue;
        steps[n] = k;
        further.push(n);
      }
    }
    edge = further;
  }
  return steps;
}
