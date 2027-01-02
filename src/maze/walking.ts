// Where one can stand, walk, see and shoot among solid things, whatever they are and however they come and go. In metres.
import { covers, fieldAt, shareUp, type Solid } from './solid';

export interface Place { x: number; y: number; z: number }
/** Whatever is over or under one place, and as far as this round it. */
export const MARGIN = 1.6;
/** Finds it. Where no more is asked for than what is within `room` of the place, it may give no more. */
export type Near = (x: number, z: number, room: number) => readonly Solid[];

const isStair = ({ rises, slope, winds }: Solid) => !!(rises || slope || winds);
function topOf(solid: Solid, x: number, z: number): number {
  if (solid.field) return solid.y0 + fieldAt(solid, x, z);
  return isStair(solid) ? solid.y0 + (solid.y1 - solid.y0) * shareUp(solid, x, z) : solid.y1;
}
const bottomOf = (solid: Solid, top: number) => (isStair(solid) && solid.thick ? top - solid.thick : solid.y0);

/** The highest that a foot is lifted at once. */
const STEP = 0.6;
/** How far a body keeps from what is beside it, or less where it has come to be nearer, and the ways out from there. */
const ROOMS = [0.35, 0.2, 0.05] as const;
const EIGHT = [[1, 0], [-1, 0], [0, 1], [0, -1], [0.7, 0.7], [0.7, -0.7], [-0.7, 0.7], [-0.7, -0.7]] as const;

/** A step, and what is left of it along whatever may be in the way: a wall along x or z, or one that slants. */
function waysOn(a: number, b: number): [number, number][] {
  const [p, q] = [(a + b) / 2, (a - b) / 2];
  return [[a, b], [a, 0], [0, b], ...(Math.abs(p) > Math.abs(q) ? [[p, p], [q, -q]] : [[q, -q], [p, p]]) as [number, number][]];
}

export function createWalking(near: Near) {
  /** What is under this place, within a step of `y`. */
  function footing(x: number, z: number, y: number): number | undefined {
    let best: number | undefined;
    for (const solid of near(x, z, 0)) {
      if (!covers(solid, x, z)) continue;
      const top = topOf(solid, x, z);
      if (Math.abs(top - y) <= STEP && (best === undefined || top > best)) best = top;
    }
    return best;
  }
  /** Whether a body so broad, from its knees to its head, would be in something. */
  function isBlocked(x: number, z: number, y: number, room: number, tall: number): boolean {
    for (const solid of near(x, z, room)) {
      if (!covers(solid, x, z, room - 1e-9)) continue;
      const top = topOf(solid, x, z);
      if (top > y + STEP + 0.05 && bottomOf(solid, top) < y + tall) return true;
    }
    return false;
  }

  /** The height that somebody at about `y` stands at here, or nothing where they cannot. They keep `room` from edges and walls. */
  function standAt(x: number, z: number, y: number, room = 0.35, tall = 1.75): number | undefined {
    const at = footing(x, z, y);
    if (at === undefined || isBlocked(x, z, at, room, tall)) return undefined;
    const edge = Math.min(room, 1.5);
    // A slope falls away under a broad foot.
    for (const [a, b] of [[edge, 0], [-edge, 0], [0, edge], [0, -edge]]) if (footing(x + a, z + b, at) === undefined && footing(x + a, z + b, at + Math.sign(a + b) * edge * 0.6) === undefined && footing(x + a, z + b, at - Math.sign(a + b) * edge * 0.6) === undefined) return undefined;
    return at;
  }

  /** Takes a step, or as much of it as there is room for, sliding along what is in the way. */
  function walkBy(from: Place, step: { x: number; z: number }): Place {
    // In short pieces, so that nobody gets through a wall however far they go at once.
    const pieces = Math.max(1, Math.ceil(Math.hypot(step.x, step.z) / 0.2));
    let here = from;
    for (let k = 0; k < pieces; k++) {
      const [a, b] = [step.x / pieces, step.z / pieces];
      const next = waysOn(a, b).flatMap(([p, q]) => {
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
  function isSolid(x: number, y: number, z: number, room = 0): boolean {
    for (const solid of near(x, z, room)) {
      if (!covers(solid, x, z, room - 1e-9)) continue;
      const top = topOf(solid, x, z);
      if (y - room < top && y + room > bottomOf(solid, top)) return true;
    }
    return false;
  }

  /** Whether nothing is between two places. */
  function canSee(from: Place, to: Place): boolean {
    const steps = Math.ceil(Math.hypot(to.x - from.x, to.y - from.y, to.z - from.z) / 0.3);
    for (let k = 1; k < steps; k++) {
      const part = k / steps;
      if (isSolid(from.x + (to.x - from.x) * part, from.y + (to.y - from.y) * part, from.z + (to.z - from.z) * part)) return false;
    }
    return true;
  }

  /** How far a straight bolt goes, and the way that what it strikes there faces. */
  function strikes(from: Place, way: Place, most = 230): { far: number; facing: Place } | undefined {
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

  /** As `walkBy`, but over an edge too, if nothing stands at it: then whoever walks there is `falling`. */
  function walkOff(from: Place, step: { x: number; z: number }): { place: Place; falling: boolean } {
    const pieces = Math.max(1, Math.ceil(Math.hypot(step.x, step.z) / 0.2));
    // Whoever came down in a narrow place gets out of it as they are.
    const room = ROOMS.find((one) => !isBlocked(from.x, from.z, from.y, one, 1.75)) ?? 0;
    let here = from;
    for (let k = 0; k < pieces; k++) {
      const [a, b] = [step.x / pieces, step.z / pieces];
      const next = waysOn(a, b).flatMap(([p, q]) => {
        const [x, z] = [here.x + p, here.z + q];
        const y = footing(x, z, here.y);
        return (p || q) && !isBlocked(x, z, y ?? here.y, room, 1.75) ? [{ x, y: y ?? here.y, z }] : [];
      })[0];
      if (!next) break;
      here = next;
      if (footing(here.x, here.z, here.y) === undefined) return { place: here, falling: true };
    }
    return { place: here, falling: false };
  }
  /** The height of whatever lies under this place, if anything does. */
  function groundUnder({ x, y, z }: Place): number | undefined {
    let best: number | undefined;
    for (const solid of near(x, z, 0)) {
      if (!covers(solid, x, z)) continue;
      const top = topOf(solid, x, z);
      if (top <= y + 0.05 && (best === undefined || top > best)) best = top;
    }
    return best;
  }
  /** Whether a body in the air would be in something: its feet at `y`, and nothing that it can step up on counts. */
  const isInside = (x: number, z: number, y: number, room: number, tall: number, lift = 0) => near(x, z, room).some((solid) => {
    if (!covers(solid, x, z, room - 1e-9)) return false;
    const top = topOf(solid, x, z);
    return top > y + lift + 0.02 && bottomOf(solid, top) < y + tall;
  });
  /**
   * Takes a body through the air, as far as there is room for it, sliding along what is in its way and up on what is no higher than a step.
   * It says what stopped it: something beside it, over it, or the ground, on which it then stands.
   */
  function fly(from: Place, step: Place, tall = 1.75, over = 0.35): { place: Place; struck: boolean; bumped: boolean; landed: boolean } {
    const pieces = Math.max(1, Math.ceil(Math.hypot(step.x, step.y, step.z) / 0.2));
    const [a, up, b] = [step.x / pieces, step.y / pieces, step.z / pieces];
    let [{ x, y, z }, struck, bumped] = [from, false, false];
    for (let k = 0; k < pieces; k++) {
      // One that is half over an edge as it sinks past it is pushed off it.
      const room = ROOMS.find((one) => !isInside(x, z, y, one, tall, STEP)) ?? 0;
      if (room < ROOMS[0]) {
        const way = EIGHT.find(([p, q]) => !isInside(x + p * 0.06, z + q * 0.06, y, Math.min(ROOMS[0], room + 0.05), tall, STEP));
        if (way) [x, z] = [x + way[0] * 0.06, z + way[1] * 0.06];
      }
      if (a || b) {
        const way = waysOn(a, b).find(([p, q]) => (p || q) && !isInside(x + p, z + q, y, room, tall, STEP));
        if (way?.[0] !== a || way[1] !== b) struck = true;
        if (way) [x, z] = [x + way[0], z + way[1]];
      }
      if (up > 0 && near(x, z, 0.2).some((solid) => {
        if (!covers(solid, x, z, 0.2)) return false;
        const under = bottomOf(solid, topOf(solid, x, z));
        return under > y + tall - 0.3 && under < y + up + tall + over;
      })) bumped = true;
      else y += up;
      const ground = groundUnder({ x, y: Math.max(y, y - up) + STEP, z });
      // On the way up nothing but what one is pushed against is stepped on.
      if (ground !== undefined && ground >= y && (up <= 0 || ground > y + 0.05)) return { place: { x, y: ground, z }, struck, bumped, landed: true };
      if (bumped) break;
    }
    return { place: { x, y, z }, struck, bumped, landed: false };
  }
  /** Whether something hangs over this place. */
  const isCovered = ({ x, y, z }: Place) => near(x, z, 0).some((solid) => covers(solid, x, z) && bottomOf(solid, topOf(solid, x, z)) > y);
  /** The heights that something ends at here. */
  const topsAt = (x: number, z: number, isWithRoofs = false) => new Set(near(x, z, 0).filter((s) => (isWithRoofs || !s.isRoof) && covers(s, x, z)).map((s) => Math.round(topOf(s, x, z) * 100) / 100));

  /** Whether there is footing half way between two places next to each other. */
  const canPass = (a: Place, b: Place) => standAt((a.x + b.x) / 2, (a.z + b.z) / 2, (a.y + b.y) / 2, 0.3) !== undefined;

  return { standAt, canPass, walkBy, walkOff, fly, groundUnder, isCovered, isSolid, canSee, strikes, topsAt };
}
export type Walking = ReturnType<typeof createWalking>;

// ---------------------------------------------------------------- the ways of the mechs, from one spot to the next

export const APART = 1.5;
/** Sizes of walker, each by half its breadth and its height: a spot lets through all up to one of them. */
export const SIZES = [{ half: 0.5, tall: 2.3 }, { half: 1.05, tall: 3.4 }, { half: 1.5, tall: 4.3 }, { half: 2.2, tall: 5.9 }, { half: 3.4, tall: 9 }] as const;
export interface Spot extends Place { /** The largest size that has room here, or -1 for the player alone. */ size: number; next: number[] }


/** Four numbers for each spot, x, y, z and its size, and then those that it goes on to, from one start to the next. */
export interface PackedSpots { at: Float64Array; starts: Uint32Array; next: Uint32Array }
export function packSpots(spots: readonly Spot[]): PackedSpots {
  const starts = new Uint32Array(spots.length + 1);
  spots.forEach(({ next }, k) => { starts[k + 1] = starts[k] + next.length; });
  return { at: Float64Array.from(spots.flatMap(({ x, y, z, size }) => [x, y, z, size])), starts, next: Uint32Array.from(spots.flatMap(({ next }) => next)) };
}

/** All the spots between two corners of the map, not joined yet. */
export function findSpots({ standAt, topsAt }: Walking, [x0, x1]: readonly [number, number], [z0, z1]: readonly [number, number], largest = SIZES.length - 1): Spot[] {
  const spots: Spot[] = [];
  for (let a = Math.ceil(x0 / APART); a * APART <= x1; a++) {
    for (let b = Math.ceil(z0 / APART); b * APART <= z1; b++) {
      const [x, z] = [a * APART, b * APART];
      for (const y of topsAt(x, z)) {
        const at = standAt(x, z, y);
        if (at === undefined || Math.abs(at - y) > 0.02) continue;
        let size = -1;
        while (size < largest && standAt(x, z, y, SIZES[size + 1].half, SIZES[size + 1].tall) !== undefined) size++;
        spots.push({ x, y, z, size, next: [] });
      }
    }
  }
  return spots;
}
/** Joins each of `mine` to those beside it. `at` gives the numbers of the spots at a place on their net. */
export function joinSpots({ canPass }: Walking, spots: readonly Spot[], mine: Iterable<number>, at: (a: number, b: number) => readonly number[]): void {
  /** What was found from the other end: it is the same either way. */
  const known = new Map<number, boolean>();
  const passes = (k: number, n: number) => {
    const key = Math.min(k, n) * spots.length + Math.max(k, n);
    const before = known.get(key);
    if (before !== undefined) { known.delete(key); return before; }
    const now = canPass(spots[k], spots[n]);
    known.set(key, now);
    return now;
  };
  for (const k of mine) {
    const spot = spots[k];
    const [a, b] = [Math.round(spot.x / APART), Math.round(spot.z / APART)];
    const beside = (da: number, db: number) => at(a + da, b + db).filter((n) => Math.abs(spot.y - spots[n].y) <= 1.1);
    spot.next.length = 0;
    for (const [da, db] of [[1, 0], [0, 1], [-1, 0], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]]) {
      for (const n of beside(da, db)) {
        if (da && db && (!beside(da, 0).length || !beside(0, db).length)) continue;
        if (!passes(k, n)) continue;
        spot.next.push(n);
      }
    }
  }
}

/** A castle that is held against the player, by a guard that does not grow, and where they stand: on its upper floors if the player is inside it. */
export interface Hold { castle: number; isInside: boolean; /** Those on a balcony can only come up into it from inside, and those in the rear shoot after whoever has gone by. */ posts: readonly { spot: number; isBalcony: boolean; isRear: boolean }[]; /** Where there is room for a giant to wait, in its halls and courts. */ halls: readonly number[] }
/** A machine that mechs come out of, until it is destroyed: where it stands, which way its mouth faces, the spot before that, and the largest size of mech that finds its way out from there. */
export interface Works { key: string; castle: number; at: Place; turn: number; mouth: number; most: number; /** Which of the two factions of its castle it makes mechs for. */ which: 0 | 1 }
export interface Defence { gates: readonly number[]; /** Whether the player is in the castle that the gates are of: then they are any place on its ground ahead, and that castle ends at `end`. */ isInside: boolean; end: number; /** The castle that the player is in, or has left last. */ castle: number; holds: readonly Hold[] }
/** A world to walk, shoot and be hunted in. Its spots may change: one that is gone has a `size` of -2. */
export interface World extends Pick<Walking, 'walkBy' | 'isSolid' | 'canSee' | 'strikes'> {
  readonly spots: readonly Spot[];
  isUnderSky(at: Place): boolean;
  /** Whether mechs may come here, for a player who is there. */
  comesHere(at: Place, player: Place): boolean;
  /** Where there is a castle to be defended against a player who is here: the spots inside its gates that mechs come out of, and the castles that are held. */
  defence?(player: Place): Defence;
  works?(): readonly Works[];
  /** Whether what is here stands already, and is not still on its way up. */
  isUpAt?(at: Place): boolean;
  /** Whether this is in a room that the player surely cannot see into, from where they were last. */
  isShut?(at: Place): boolean;
  /** Whether it is dark here by day too: far from windows, fires and the open sky. */
  isDark?(at: Place): boolean;
  /** The tallest mechs that come yet, against the player, where they get bigger as one goes on. */
  tallest?(player: Place): number;
}

/** The spot nearest to somebody who stands here. */
export function spotBy(spots: readonly Spot[], { x, y, z }: Place): number {
  let [best, least] = [-1, Infinity];
  spots.forEach((spot, k) => {
    if (spot.size < -1 || Math.abs(spot.y - y) > 1.5) return;
    const far = Math.hypot(spot.x - x, spot.z - z) + Math.abs(spot.y - y);
    if (far < least) [best, least] = [k, far];
  });
  return best;
}

/** How many steps every spot is from one of them, for walkers of a size; those further than `most`, or out of reach, are at -1. */
export function stepsFrom(spots: readonly Spot[], start: number, size: number, most = Infinity): Int16Array {
  const work = stepsBy(spots, start, size, most);
  for (;;) { const { done, value } = work.next(); if (done) return value; }
}
/** The same a little at a time: it rests after every hundred spots or so. */
export function* stepsBy(spots: readonly Spot[], start: number, size: number, most = Infinity): Generator<void, Int16Array, void> {
  const steps = new Int16Array(spots.length).fill(-1);
  if (start < 0) return steps;
  let since = 0;
  steps[start] = 0;
  let edge = [start];
  for (let k = 1; edge.length && k <= most; k++) {
    const further: number[] = [];
    for (const from of edge) {
      if (++since % 100 === 0) yield;
      for (const n of spots[from].next) {
        // The player may stand where a large one cannot come. Others may have come since it began.
        if (n >= steps.length || steps[n] >= 0 || (spots[n].size < size && k > 3)) continue;
        steps[n] = k;
        further.push(n);
      }
    }
    edge = further;
  }
  return steps;
}
