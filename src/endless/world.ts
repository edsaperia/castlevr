// The bridge as a world to walk and fight on: the solid things, spots and treasures of those sections that are there now. In
// metres, and the bridge goes on towards -z for ever.
import { hash01 } from '../materials/noise';
import type { Solid } from '../maze/solid';
import { APART, createWalking, MARGIN, spotBy, type Place, type Spot, type World } from '../maze/walking';
import type { Made } from './make';
import { besideCastle } from './rise';
import { castlePart, fitWidth, LENGTH, VARIES } from './settings';

/** Where it starts: far from the castle, and on the walkers' net. */
export const START = -900;
export const startOf = (number: number) => START - number * LENGTH;
export const numberAt = (z: number) => Math.floor((START - z) / LENGTH);
/** Mechs and clouds come at least this far ahead of the player. */
const AHEAD = 5;
/** One falls this far before the clouds take them, and lands on whatever is no deeper under the lowest ground than `CATCHES`. */
export const DEEP = 17;
const CATCHES = 3.4;

/** Has as many as are needed of something that varies from section to section, the same each time. */
export const widthOf = (seed: number, number: number, width: number) => fitWidth(width * (number < 1 || castlePart(number) !== undefined || besideCastle(number) ? 1 : VARIES[Math.floor(hash01(seed % 65521, number + 7) * VARIES.length)]));

interface Standing { made: Made; solids: Solid[]; cells: number[]; spots: number[]; treasures: Place[] }

export function createBridgeWorld() {
  const PART = 2;
  const keyOf = (a: number, b: number) => b * 4096 + a;
  const cells = new Map<number, Solid[]>();
  const none: Solid[] = [];
  const near = (x: number, z: number) => cells.get(keyOf(Math.floor(x / PART), Math.floor(z / PART))) ?? none;
  const walking = createWalking(near);
  const spots: Spot[] = [];
  /** Those numbers that may be given out again. */
  let free: number[] = [];
  const standing = new Map<number, Standing>();

  /** The spots along one side of a border, by their place across it: at several heights in a castle. */
  const along = (number: number, z: number) => {
    const found = new Map<number, number[]>();
    for (const k of standing.get(number)?.spots ?? []) {
      if (Math.abs(spots[k].z - z) > 0.1) continue;
      const a = Math.round(spots[k].x / APART);
      found.set(a, [...(found.get(a) ?? []), k]);
    }
    return found;
  };
  function join(number: number) {
    const border = startOf(number);
    const [mine, theirs] = [along(number, border), along(number - 1, border + APART)];
    const isLevel = (y: number, k: number) => Math.abs(spots[k].y - y) <= 1.1;
    for (const [a, all] of mine) for (const k of all) {
      const { y } = spots[k];
      for (const da of [0, -1, 1]) for (const n of theirs.get(a + da) ?? []) {
        if (!isLevel(y, n) || (da && (!mine.get(a + da)?.some((one) => isLevel(y, one)) || !theirs.get(a)?.some((one) => isLevel(y, one))))) continue;
        if (!walking.canPass(spots[k], spots[n])) continue;
        if (!spots[k].next.includes(n)) spots[k].next.push(n);
        if (!spots[n].next.includes(k)) spots[n].next.push(k);
      }
    }
  }

  const baseAt = (number: number) => standing.get(number)?.made.base ?? 0;
  const world: World = {
    walkBy: walking.walkBy, isSolid: walking.isSolid, canSee: walking.canSee, strikes: walking.strikes,
    spots,
    isUnderSky: (at) => !walking.isCovered(at),
    comesHere: (at, player) => at.z < player.z - AHEAD,
    defence(player) {
      const here = Math.max(0, numberAt(player.z));
      let gate = here;
      while (castlePart(gate) !== 0) gate++;
      // Once inside there is no more to come out of it.
      const own = (number: number) => standing.get(number);
      const [castle, before] = [gate > here ? own(gate) : undefined, gate > here ? own(gate - 1) : undefined];
      return {
        gates: castle?.made.gates.map((k) => castle.spots[k]) ?? [],
        posts: [castle, before].flatMap((one) => one?.made.posts.map(({ spot, isBalcony }) => ({ spot: one.spots[spot], isBalcony })) ?? []),
      };
    },
  };
  return {
    world,
    walkOff: walking.walkOff,
    /** How high the highest thing here goes, or far down if there is none. */
    topAt: (x: number, z: number) => Math.max(-1e3, ...walking.topsAt(x, z)),
    standing: standing as ReadonlyMap<number, Standing>,
    /** Puts a section where it belongs. */
    add(made: Made) {
      if (standing.has(made.number)) this.remove(made.number);
      const from = startOf(made.number);
      const solids = made.solids.map((solid) => ({ ...solid, y0: solid.y0 + made.base, y1: solid.y1 + made.base, z0: solid.z0 + from, z1: solid.z1 + from }));
      const used = new Set<number>();
      for (const solid of solids) {
        for (let a = Math.floor((solid.x0 - MARGIN) / PART); a <= Math.floor((solid.x1 + MARGIN) / PART); a++) {
          for (let b = Math.floor((solid.z0 - MARGIN) / PART); b <= Math.floor((solid.z1 + MARGIN) / PART); b++) {
            const key = keyOf(a, b);
            const cell = cells.get(key);
            if (cell) cell.push(solid);
            else cells.set(key, [solid]);
            used.add(key);
          }
        }
      }
      const own = made.spots.map(() => free.pop() ?? spots.push({ x: 0, y: 0, z: 0, size: -2, next: [] }) - 1);
      made.spots.forEach(({ x, y, z, size, next }, k) => Object.assign(spots[own[k]], { x, y: y + made.base, z: z + from, size, next: next.map((n) => own[n]) }));
      standing.set(made.number, { made, solids, cells: [...used], spots: own, treasures: made.treasures.map(({ x, y, z }) => ({ x, y: y + made.base, z: z + from })) });
      join(made.number);
      join(made.number + 1);
    },
    remove(number: number) {
      const old = standing.get(number);
      if (!old) return;
      standing.delete(number);
      const gone = new Set(old.solids);
      for (const key of old.cells) {
        const left = cells.get(key)!.filter((solid) => !gone.has(solid));
        if (left.length) cells.set(key, left);
        else cells.delete(key);
      }
      const lost = new Set(old.spots);
      for (const k of old.spots) Object.assign(spots[k], { size: -2, next: [] });
      for (const beside of [number - 1, number + 1]) for (const k of standing.get(beside)?.spots ?? []) if (spots[k].next.some((n) => lost.has(n))) spots[k].next = spots[k].next.filter((n) => !lost.has(n));
      free = free.concat(old.spots);
    },
    /** What stops somebody who falls from here, if anything does that they can walk on from. */
    lands(at: Place): number | undefined {
      const y = walking.groundUnder(at);
      const here = standing.get(numberAt(at.z))?.made;
      return y !== undefined && y > (here ? here.base + here.low : 0) - CATCHES ? y : undefined;
    },
    /** Where to put somebody back: a spot near here with room round it. */
    safeBy({ x, z }: Place): Place | undefined {
      let [best, least] = [undefined as Place | undefined, Infinity];
      for (const { spots: own } of standing.values()) {
        for (const k of own) {
          const spot = spots[k];
          if (spot.size < 1 || spot.next.length < 8) continue;
          const far = Math.hypot(spot.x - x, spot.z - z);
          // Well away from the edge that they went over.
          if (far > 2.5 && far < least) [best, least] = [spot, far];
        }
      }
      return best && { x: best.x, y: best.y, z: best.z };
    },
    /** The start of a section, in the open. */
    entryOf(number: number): Place {
      const row = (standing.get(number)?.spots ?? []).map((k) => spots[k]).filter(({ size, z, y }) => size > 0 && Math.abs(y - baseAt(number)) < 0.2 && Math.abs(z - (startOf(number) - 3)) < 1.6);
      const { x, y, z } = row.sort((p, q) => Math.abs(p.x) - Math.abs(q.x))[0] ?? { x: 0, y: baseAt(number), z: startOf(number) - 3 };
      return { x, y, z };
    },
    spotBy: (at: Place) => spotBy(spots, at),
  };
}
export type BridgeWorld = ReturnType<typeof createBridgeWorld>;
