// The bridge as a world to walk and fight on: the solid things, spots and treasures of those sections that are there now. In
// metres, and the bridge goes on towards -z for ever.
import { hash01 } from '../materials/noise';
import type { Solid } from '../maze/solid';
import { APART, createWalking, MARGIN, packSpots, spotBy, type Hold, type Place, type Spot, type Works, type World } from '../maze/walking';
import type { Made } from './make';
import { castlePart, layoutOf, numberAt, partOf, startOf, stretchOf } from './layout';
import { fitWidth, VARIES } from './settings';
import { roomAt } from './sights';

/** Mechs and clouds come at least this far ahead of the player. */
const AHEAD = 5;
/** Within a castle they come from no nearer ahead than this, in metres. */
const WITHIN = 9;
/** One falls this far before the clouds take them, and lands on whatever is no deeper under the lowest ground than `CATCHES`. */
export const DEEP = 17;
const CATCHES = 3.4;

/** Has as many as are needed of something that varies from section to section, the same each time. */
export const widthOf = (seed: number, number: number, width: number) => fitWidth(width * (number < 1 || castlePart(seed, number) !== undefined || partOf(seed, number).side ? 1 : VARIES[Math.floor(hash01(seed % 65521, number + 7) * VARIES.length)]));

interface Standing { made: Made; solids: Solid[]; cells: number[]; slates: { solids: Set<Solid>; cells: number[] }; spots: number[]; treasures: Place[] }

/** How far behind the middle of the rotunda one wakes, in metres: still in the innermost ring of its circle. */
const WAKES_BY = 3;

/** `seed` is the one that its sections are made from. */
export function createBridgeWorld(seed = 1, isNight: () => boolean = () => false) {
  const PART = 2;
  const keyOf = (a: number, b: number) => b * 4096 + a;
  const cells = new Map<number, Solid[]>();
  const none: Solid[] = [];
  const near = (x: number, z: number) => cells.get(keyOf(Math.floor(x / PART), Math.floor(z / PART))) ?? none;
  const walking = createWalking(near);
  /** The same with the slates of the roofs, for the player: each part is put together as it is asked for. The flat slab under slates is lower than they are. */
  const slateCells = new Map<number, Solid[]>();
  const withSlates = new Map<number, Solid[]>();
  const player = createWalking((x, z) => {
    const key = keyOf(Math.floor(x / PART), Math.floor(z / PART));
    const slates = slateCells.get(key);
    if (!slates) return cells.get(key) ?? none;
    let all = withSlates.get(key);
    if (!all) withSlates.set(key, all = [...(cells.get(key) ?? none).map((one) => (one.isRoof && Math.abs(one.y1 - one.y0 - 1.1) < 0.01 ? { ...one, y1: one.y1 - 0.8 } : one)), ...slates]);
    return all;
  });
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
    const border = startOf(seed, number);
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

  let works: Works[] = [];
  const listWorks = () => {
    works = [...standing.values()].flatMap(({ made, spots: own }) => made.works.map(({ at, turn, mouth, most, which }, k) => ({
      key: `${made.number} ${k}`, which, castle: stretchOf(seed, made.number), turn, most, mouth: own[mouth],
      at: { x: at.x, y: at.y + made.base, z: at.z + startOf(seed, made.number) },
    })));
  };
  const baseAt = (number: number) => standing.get(number)?.made.base ?? 0;
  const world: World = {
    walkBy: walking.walkBy, isSolid: walking.isSolid, canSee: walking.canSee, strikes: walking.strikes,
    spots,
    works: () => works,
    isUnderSky: (at) => !walking.isCovered(at),
    isDark(at) {
      const number = numberAt(seed, at.z);
      const made = standing.get(number)?.made;
      const room = made?.sights ? roomAt(made.sights, at.x, at.y + 0.5 - made.base, at.z - startOf(seed, number)) : 0;
      return made?.sights?.dark ? made.sights.dark[isNight() ? 'night' : 'day'][room] : isNight();
    },
    comesHere: (at, player) => at.z < player.z - AHEAD,
    defence(player) {
      const here = Math.max(0, numberAt(seed, player.z));
      const [castle, isInside] = [stretchOf(seed, here), castlePart(seed, here) !== undefined];
      const postsOf = (of: number, isRear: boolean) => [...standing.values()].flatMap(({ made, spots: own }) => made.posts.filter((one) => one.castle === of && one.isRear === isRear).map(({ spot, isBalcony }) => ({ spot: own[spot], isBalcony, isRear })));
      const hallsOf = (of: number) => [...standing.values()].flatMap(({ made, spots: own }) => (stretchOf(seed, made.number) === of ? made.halls.map((k) => own[k]) : []));
      const holds: Hold[] = [{ castle: castle + 1, halls: hallsOf(castle + 1), posts: postsOf(castle + 1, false), isInside: false }];
      // Whoever still holds the castle that the player is in, or has left.
      if (castle && isInside) holds.unshift({ castle, halls: hallsOf(castle), isInside, posts: [...standing.values()].flatMap(({ made, spots: own }) => (stretchOf(seed, made.number) === castle ? made.upstairs.map((k) => ({ spot: own[k], isBalcony: false, isRear: false })) : [])) });
      else if (castle) holds.unshift({ castle, halls: [], isInside, posts: postsOf(castle, true) });
      // Inside, they come from the rooms ahead, for as long as there are any.
      const gates = isInside ? [...standing.values()].flatMap(({ made, spots: own }) => (stretchOf(seed, made.number) === castle ? made.inside.map((k) => own[k]).filter((k) => spots[k].z < player.z - WITHIN) : [])) : [...standing.values()].flatMap(({ made, spots: own }) => (stretchOf(seed, made.number) === castle + 1 ? made.gates.map((k) => own[k]) : []));
      return { gates, isInside, castle, end: isInside ? startOf(seed, here - castlePart(seed, here)! + layoutOf(seed).stretch(castle).parts) : player.z, holds };
    },
  };
  function remove(number: number) {
    const old = standing.get(number);
    if (!old) return;
    standing.delete(number);
    listWorks();
    const gone = new Set(old.solids);
    for (const key of old.cells) {
      const left = cells.get(key)!.filter((solid) => !gone.has(solid));
      if (left.length) cells.set(key, left);
      else cells.delete(key);
    }
    for (const key of old.slates.cells) {
      const left = slateCells.get(key)!.filter((solid) => !old.slates.solids.has(solid));
      if (left.length) slateCells.set(key, left);
      else slateCells.delete(key);
    }
    withSlates.clear();
    const lost = new Set(old.spots);
    for (const k of old.spots) Object.assign(spots[k], { size: -2, next: [] });
    for (const beside of [number - 1, number + 1]) for (const k of standing.get(beside)?.spots ?? []) if (spots[k].next.some((n) => lost.has(n))) spots[k].next = spots[k].next.filter((n) => !lost.has(n));
    free = free.concat(old.spots);
  }
  function* adding(made: Made): Generator<void, void, void> {
    if (standing.has(made.number)) remove(made.number);
    const from = startOf(seed, made.number);
    const solids = made.solids.map((solid) => ({ ...solid, y0: solid.y0 + made.base, y1: solid.y1 + made.base, z0: solid.z0 + from, z1: solid.z1 + from }));
    const used = new Set<number>();
    let since = 0;
    for (const solid of solids) {
      for (let a = Math.floor((solid.x0 - MARGIN) / PART); a <= Math.floor((solid.x1 + MARGIN) / PART); a++) {
        for (let b = Math.floor((solid.z0 - MARGIN) / PART); b <= Math.floor((solid.z1 + MARGIN) / PART); b++) {
          const key = keyOf(a, b);
          const cell = cells.get(key);
          if (cell) cell.push(solid);
          else cells.set(key, [solid]);
          used.add(key);
          if (++since % 400 === 0) yield;
        }
      }
    }
    const roofed = new Set<number>();
    const slates = new Set<Solid>();
    for (const slate of made.slates) {
      const solid = { ...slate, y0: slate.y0 + made.base, y1: slate.y1 + made.base, z0: slate.z0 + from, z1: slate.z1 + from };
      slates.add(solid);
      for (let a = Math.floor((solid.x0 - MARGIN) / PART); a <= Math.floor((solid.x1 + MARGIN) / PART); a++) {
        for (let b = Math.floor((solid.z0 - MARGIN) / PART); b <= Math.floor((solid.z1 + MARGIN) / PART); b++) {
          const key = keyOf(a, b);
          const cell = slateCells.get(key);
          if (cell) cell.push(solid);
          else slateCells.set(key, [solid]);
          roofed.add(key);
          if (++since % 400 === 0) yield;
        }
      }
    }
    withSlates.clear();
    const { at, starts, next } = made.packed ?? packSpots(made.spots);
    const many = starts.length - 1;
    const own = Array.from({ length: many }, () => free.pop() ?? spots.push({ x: 0, y: 0, z: 0, size: -2, next: [] }) - 1);
    yield;
    for (let k = 0; k < many; k++) {
      const joined: number[] = [];
      for (let n = starts[k]; n < starts[k + 1]; n++) joined.push(own[next[n]]);
      Object.assign(spots[own[k]], { x: at[4 * k], y: at[4 * k + 1] + made.base, z: at[4 * k + 2] + from, size: at[4 * k + 3], next: joined });
      if (k % 200 === 199) yield;
    }
    standing.set(made.number, { made, solids, cells: [...used], slates: { solids: slates, cells: [...roofed] }, spots: own, treasures: made.treasures.map(({ x, y, z }) => ({ x, y: y + made.base, z: z + from })) });
    yield;
    join(made.number);
    yield;
    join(made.number + 1);
    listWorks();
  }
  return {
    /** From now on it is made from another seed: nothing of the old one may stand. */
    use(next: number) { seed = next; },
    world,
    /** As one walks who may be on a roof, or over an edge. */
    walkBy: player.walkBy, walkOff: player.walkOff, fly: player.fly, standAt: player.standAt, isSolid: player.isSolid, canSee: player.canSee,
    /** Whether somebody here has fallen so far that nothing is left to catch them. */
    isLost: (at: Place) => at.y < baseAt(numberAt(seed, at.z)) + (standing.get(numberAt(seed, at.z))?.made.low ?? 0) - DEEP,
    /** How high the highest thing here goes, or far down if there is none. */
    topAt: (x: number, z: number) => Math.max(-1e3, ...walking.topsAt(x, z, true)),
    standing: standing as ReadonlyMap<number, Standing>,
    /** Puts a section where it belongs. */
    add(made: Made) { const work = adding(made); while (!work.next().done); },
    /** The same a little at a time. Nothing else may be put there or taken away meanwhile, and nobody can walk there before it is done. */
    adding,
    remove,
    /** What stops somebody who falls from here, if anything does that they can walk on from. */
    lands(at: Place): number | undefined {
      const y = player.groundUnder(at);
      const here = standing.get(numberAt(seed, at.z))?.made;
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
      // It all starts in the middle of the rotunda, but for a step or two: the bolt that wakes one strikes right there.
      if (number === 0) return { x: 0, y: baseAt(0), z: startOf(seed, 0) - partOf(seed, 0).long / 2 + WAKES_BY };
      const row = (standing.get(number)?.spots ?? []).map((k) => spots[k]).filter(({ size, z, y }) => size > 0 && Math.abs(y - baseAt(number)) < 0.2 && Math.abs(z - (startOf(seed, number) - 3)) < 1.6);
      const { x, y, z } = row.sort((p, q) => Math.abs(p.x) - Math.abs(q.x))[0] ?? { x: 0, y: baseAt(number), z: startOf(seed, number) - 3 };
      return { x, y, z };
    },
    spotBy: (at: Place) => spotBy(spots, at),
  };
}
export type BridgeWorld = ReturnType<typeof createBridgeWorld>;
