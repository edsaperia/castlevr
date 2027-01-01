// Makes a whole section ready to be shown and walked on, as plain arrays, so that another thread can do it and hand it over.
import type { Sights } from './sights';
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { deriveSeed } from '../materials/noise';
import type { MaterialName } from '../materials/library';
import { covers, isSloped, type Solid } from '../maze/solid';
import { APART, MARGIN, createWalking, findSpots, joinSpots, SIZES, stepsFrom, type PackedSpots, type Place, type Spot } from '../maze/walking';
import { weld } from '../maze/weld';
import { createRng } from '../rng';
import type { Flame } from './builder';
import { buildSection, type Order } from './section';
import { partOf, setWidth } from './layout';
import { WORKS } from './settings';

/** The length that one repeat of each material covers, in grid units: all that a maker needs to know of them. */
export type Spans = Partial<Record<MaterialName | 'Dyed', number>>;
/** What is drawn at once. That which is too fine to be seen from afar is in one of the strips of its section, from its start. */
export interface Lot { name: MaterialName | 'Dyed' | 'Flowers' | 'Water' | 'Glass' | 'Cloth'; strip?: number; /** In a room with a roof, and no part of its walls. */ isIndoors?: boolean; /** The rooms that it is in, if that is known: by their numbers in `sights`. */ rooms?: number[]; /** Nothing in it is larger than a lamp. */ isSmall?: boolean; attributes: { name: string; array: Float32Array | Uint8Array; size: number; normalized: boolean }[]; index: Uint16Array | Uint32Array }
export interface Made {
  number: number;
  width: number;
  /** Metres from its start to its end. */
  long: number;
  /** How high up it goes: everything in it is as if it started at 0. How low one can stand in it is from there too. */
  base: number;
  low: number;
  solids: Solid[];
  flames: Flame[];
  lots: Lot[];
  /** Which rooms of a castle can be seen from where. */
  sights?: Sights;
  /** The corners of all that throws a shadow. */
  shadow: Lot;
  spots: Spot[];
  /** The spots as they come from another thread: a list of thousands would halt the picture while it is read. */
  packed?: PackedSpots;
  /** Those of its spots that mechs defend a castle from, or come out of. */
  gates: number[];
  posts: { spot: number; isBalcony: boolean; isRear: boolean; /** Which castle's it is. */ castle: number }[];
  /** Those on the upper floors of a castle, where the rest of its guards are. */
  upstairs: number[];
  /** The ground of a castle, for more to come from while the player is in it. */
  inside: number[];
  /** Machines that mechs come out of, the spots before them, and the largest size that gets from there to where the section goes on. */
  works: { at: Place; turn: number; mouth: number; most: number }[];
  /** Where there is room for a giant, in the halls and courts of a castle. */
  halls: number[];
  /** Where treasures lie, from the same seed each time. */
  treasures: Place[];
}

export const TREASURES = 2;
/** Of whatever has fewer corners than this in a section, there is one piece and not one for each block: each piece costs as much to ask for as a thousand corners. */
const LITTLE = 6000;
/** Where in a castle there is room for some of them, apart from each other: on the open floor of a hall if there is any, and in a court if not. */
function placeWorks(solids: readonly Solid[], spots: readonly Spot[], long: number, climb: number, rng: () => number, many: number): { at: Place; turn: number }[] {
  const near = nearIn(solids, 0);
  const isFree = (x: number, y: number, z: number, high: number) => !near(x, z).some((one) => covers(one, x, z) && one.y1 > y + 0.15 && one.y0 < y + high);
  const isFloor = (x: number, y: number, z: number) => near(x, z).some((one) => !isSloped(one) && covers(one, x, z) && Math.abs(one.y1 - y) < 0.05);
  const steps = stepsFrom(spots, spots.findIndex(({ y, z, size }) => z === 0 && size >= 0 && Math.abs(y) < 0.1), -1);
  const could = spots.filter(({ x, y, z, size, next }, k) => size >= 2 && next.length === 8 && z < -14 && z > -long + 10 && (steps[k] < 0 || steps[k] > 8) && [0, -6, climb].some((level) => Math.abs(level - y) < 0.05) && isFloor(x, y, z));
  const all: { at: Place; turn: number }[] = [];
  for (let n = 0; n < many; n++) {
    let [best, most] = [undefined as { at: Place; turn: number } | undefined, 0];
    for (let tries = 0; tries < 900 && could.length; tries++) {
      // Where there is little room it has to do with less.
      if (best && tries > 400) break;
      const free = tries < 400 ? WORKS.free : 1.9;
      const { x, y, z } = could[Math.floor(rng() * could.length)];
      if (all.some(({ at }) => Math.hypot(at.x - x, at.z - z) < 24)) continue;
      const quarter = Math.floor(rng() * 4);
      const [w, d] = quarter % 2 ? [WORKS.deep, WORKS.wide] : [WORKS.wide, WORKS.deep];
      let isGood = true;
      for (let a = -w / 2 - free; isGood && a <= w / 2 + free + 0.01; a += 0.7) for (let c = -d / 2 - free; isGood && c <= d / 2 + free + 0.01; c += 0.7) {
        const isUnder = Math.abs(a) <= w / 2 + 0.3 && Math.abs(c) <= d / 2 + 0.3;
        isGood = isFloor(x + a, y, z + c) && isFree(x + a, y, z + c, isUnder ? WORKS.high + 0.4 : 3);
      }
      if (!isGood) continue;
      const isIndoors = near(x, z).some((one) => covers(one, x, z) && one.y0 > y + WORKS.high);
      const good = 1 + (isIndoors ? 2 : 0) + rng();
      if (good > most) [best, most] = [{ at: { x, y, z }, turn: (quarter * Math.PI) / 2 }, good];
      if (most > 3) break;
    }
    if (best) all.push(best);
  }
  return all;
}

const lotOf = (name: Lot['name'], shape: THREE.BufferGeometry, strip?: number): Lot => ({
  name, strip, index: shape.index!.array as Uint16Array | Uint32Array,
  attributes: Object.entries(shape.attributes).map(([own, { array, itemSize, normalized }]) => ({ name: own, array: array as Float32Array | Uint8Array, size: itemSize, normalized })),
});
const joined = (shapes: readonly THREE.BufferGeometry[]) => weld(mergeGeometries(shapes.map((shape) => (shape.index ? shape.toNonIndexed() : shape))));

/** Finds solid things among those of one section. */
export function nearIn(solids: readonly Solid[], margin: number) {
  const PART = 2;
  const cells = new Map<number, Solid[]>();
  const keyOf = (a: number, b: number) => b * 4096 + a;
  for (const solid of solids) {
    for (let a = Math.floor((solid.x0 - margin) / PART); a <= Math.floor((solid.x1 + margin) / PART); a++) {
      for (let b = Math.floor((solid.z0 - margin) / PART); b <= Math.floor((solid.z1 + margin) / PART); b++) {
        const cell = cells.get(keyOf(a, b));
        if (cell) cell.push(solid);
        else cells.set(keyOf(a, b), [solid]);
      }
    }
  }
  const none: Solid[] = [];
  return (x: number, z: number) => cells.get(keyOf(Math.floor(x / PART), Math.floor(z / PART))) ?? none;
}

const keyOf = (a: number, b: number) => b * 4096 + a;
/** Finds the spots at a place on their net. */
function netOf(spots: readonly Spot[]) {
  const at = new Map<number, number[]>();
  spots.forEach(({ x, z }, k) => {
    const key = keyOf(Math.round(x / APART), Math.round(z / APART));
    const those = at.get(key);
    if (those) those.push(k);
    else at.set(key, [k]);
  });
  return (a: number, b: number) => at.get(keyOf(a, b)) ?? [];
}
function walkingOf(solids: readonly Solid[], width: number, beside: readonly Solid[], climb: number, long: number) {
  // The pavement goes on at both ends.
  const beyond = [[0, 4.5, 0], [-long - 4.5, -long, climb]].map(([z0, z1, y]) => ({ x0: -width / 2, x1: width / 2, y0: y - 1, y1: y, z0, z1 }));
  // Most of what is asked is about what is right there, and the whole neighbourhood only matters to giants.
  const all = [...solids, ...beside, ...beyond];
  const finders = [0, 0.5, MARGIN, SIZES[SIZES.length - 1].half + 0.1].map((margin) => ({ margin, near: undefined as ReturnType<typeof nearIn> | undefined }));
  return createWalking((x, z, room) => { const one = finders.find(({ margin }) => room <= margin)!; return (one.near ??= nearIn(all, one.margin))(x, z); });
}

/** The spots of a section, joined to each other: those along its start are its own, and those along its end the next one's. */
export function spotsOf(solids: readonly Solid[], width: number, beside: readonly Solid[] = [], climb = 0, long = 72): Spot[] {
  const walking = walkingOf(solids, width, beside, climb, long);
  const spots = findSpots(walking, [-width / 2, width / 2], [-long + APART, 0]);
  joinSpots(walking, spots, spots.keys(), netOf(spots));
  return spots;
}
/** The same spots once there are more things among them, which only changes those near these. */
export function spotsAround(spots: readonly Spot[], more: readonly Solid[], solids: readonly Solid[], width: number, beside: readonly Solid[], climb: number, long: number): Spot[] {
  const walking = walkingOf(solids, width, beside, climb, long);
  let all = [...spots];
  for (const { x0, x1, z0, z1 } of more) {
    const far = SIZES[SIZES.length - 1].half + 1.5 * APART;
    const [xs, zs] = [[Math.max(-width / 2, x0 - far), Math.min(width / 2, x1 + far)], [Math.max(-long + APART, z0 - far), Math.min(0, z1 + far)]] as const;
    const isNear = ({ x, z }: Spot) => x >= xs[0] && x <= xs[1] && z >= zs[0] && z <= zs[1];
    const kept: Spot[] = [];
    const places = all.map((spot) => (isNear(spot) ? -1 : kept.push(spot) - 1));
    const edge: number[] = [];
    kept.forEach((spot, k) => {
      if (spot.next.some((n) => places[n] < 0)) edge.push(k);
      else spot.next = spot.next.map((n) => places[n]);
    });
    all = [...kept, ...findSpots(walking, xs, zs)];
    joinSpots(walking, all, [...edge, ...all.keys()].filter((k, n) => n < edge.length || k >= kept.length), netOf(all));
  }
  return all;
}

export function makeSection(order: Order, spans: Spans): Made {
  setWidth(order.bridge);
  const { long, castle, stretch, base } = partOf(order.seed, order.number);
  const { solids, flames, mason, flowers, waters, glass, cloth, beside, climb, low, lookouts, sights, groups } = buildSection(order, (name) => spans[name] ?? 1);
  const lots = mason.shapes(LITTLE).map(([key, shape]) => {
    const [strip, name, block] = key.split('|');
    if (strip === 'small') return { ...lotOf(name as MaterialName, shape), isSmall: true };
    // Walls and floors are seen through doors from afar, and carving is not.
    if (strip === 'room') return { ...lotOf(name as MaterialName, shape), rooms: groups.get(block) };
    return strip === 'in' ? { ...lotOf(name as MaterialName, shape), isIndoors: true, rooms: groups.get(block) } : lotOf(name as MaterialName, shape, strip ? Number(strip) : undefined);
  });
  if (flowers.length) lots.push(lotOf('Flowers', joined(flowers)));
  if (waters.length) lots.push(lotOf('Water', joined(waters)));
  if (cloth.length) lots.push(lotOf('Cloth', joined(cloth)));
  if (glass.length) lots.push(lotOf('Glass', joined(glass)));
  let spots = spotsOf(solids, order.width, beside, climb, long);
  const works: Made['works'] = [];
  // As many as there is castle for.
  const many = castle === undefined ? 1 : Math.max(1, Math.round((order.bridge * long) / 6300));
  const placed = castle === undefined ? [] : placeWorks(solids, spots, long, climb, createRng(deriveSeed(order.seed, `works ${order.number}`)), many);
  if (placed.length) {
    const more = placed.map(({ at, turn }) => {
      const [w, d] = Math.abs(Math.sin(turn)) > 0.5 ? [WORKS.deep, WORKS.wide] : [WORKS.wide, WORKS.deep];
      return { x0: at.x - w / 2, x1: at.x + w / 2, z0: at.z - d / 2, z1: at.z + d / 2, y0: at.y, y1: at.y + WORKS.high };
    });
    solids.push(...more);
    spots = spotsAround(spots, more, solids, order.width, beside, climb, long);
  }
  for (const { at, turn } of placed) {
    const out = WORKS.deep / 2 + 2;
    const [mx, mz] = [at.x + Math.sin(turn) * out, at.z + Math.cos(turn) * out];
    let [mouth, least] = [-1, Infinity];
    spots.forEach(({ x, y, z, size }, k) => { const far = Math.hypot(x - mx, z - mz) - size * 0.3; if (size >= 0 && Math.abs(y - at.y) < 0.1 && far < least) [mouth, least] = [k, far]; });
    // None is made that would be shut in.
    let most = mouth < 0 ? -1 : Math.min(spots[mouth].size, SIZES.filter(({ tall }) => tall <= WORKS.lets).length - 1);
    const getsOut = (size: number) => { const from = stepsFrom(spots, mouth, size); return spots.filter(({ z }, k) => from[k] >= 0 && (z > -1 || z < -long + 2)).length > 3; };
    while (most >= 0 && !getsOut(most)) most--;
    works.push({ at, turn, mouth, most });
  }
  // Off the way in, and where one can get to.
  const start = spots.findIndex(({ y, z }) => z === 0 && Math.abs(y) < 0.1);
  const steps = stepsFrom(spots, start, -1);
  const free = spots.filter(({ z }, k) => steps[k] > 0 && z < -8 && z > -long + 8);
  const rng = createRng(deriveSeed(order.seed, `treasure ${order.number}`));
  const treasures: Place[] = [];
  for (let tries = 0; tries < 60 && treasures.length < TREASURES * many && free.length; tries++) {
    const { x, y, z } = free[Math.floor(rng() * free.length)];
    if (treasures.every((other) => Math.hypot(other.x - x, other.z - z) > 18)) treasures.push({ x, y, z });
  }
  // Just inside the gates, on the ground.
  const gates = castle === 0 ? spots.flatMap(({ z, y, size }, k) => (size >= 0 && Math.abs(y) < 0.1 && z < -7 && z > -14.5 && steps[k] > 0 ? [k] : [])) : [];
  const posts = lookouts.flatMap(({ x0, x1, z0, z1, y, isBalcony, isRear }) => spots.flatMap((spot, k) => (spot.size >= 0 && Math.abs(spot.y - y) < 0.1 && spot.x > x0 && spot.x < x1 && spot.z > z0 && spot.z < z1 && (!isBalcony || (isRear ? spot.z < (z0 + z1) / 2 : spot.z > (z0 + z1) / 2)) ? [{ spot: k, isBalcony, isRear, castle: castle === undefined && !isRear ? stretch + 1 : stretch }] : [])));
  // Those of a castle's that look out over the land, before it or behind it: all that are up on its roofs, and some along its walls.
  if (castle !== undefined && posts.length) {
    const { canSee } = walkingOf(solids, order.width, beside, climb, long);
    const looksOut = ({ spot, isRear }: Made['posts'][number]) => {
      const { x, y, z } = spots[spot];
      return [12, 25, 45].some((far) => [-15, 0, 15].some((by) => canSee({ x, y: y + 1.9, z }, { x: x * 0.6 + by, y: (isRear ? climb : 0) + 1.6, z: isRear ? -long - far : far })));
    };
    posts.splice(0, posts.length, ...posts.filter((post, k) => (post.isBalcony || k % 4 === 0) && looksOut(post)));
  }
  const upstairs = castle === undefined ? [] : spots.flatMap(({ y, z, x, size, next }, k) => (size >= 0 && next.length > 4 && y > 5.5 && y < 13 && z < -8 && z > -long + 8 && Math.abs(x) < order.width / 2 - 2 ? [k] : []));
  const halls = castle === undefined ? [] : spots.flatMap(({ z, size, next }, k) => (size >= 2 && next.length === 8 && z < -14 && z > -long + 3 ? [k] : []));
  const inside = castle === undefined ? [] : spots.flatMap(({ y, z, size, next }, k) => (size >= 0 && next.length === 8 && z < -7 && z > -long + 7 && y > -6.1 && y < Math.max(0, climb) + 0.1 ? [k] : []));
  return { sights, gates, posts, upstairs, inside, works, halls, long, number: order.number, width: order.width, base, low, solids, flames, lots, shadow: lotOf('Water', mason.shadows([])), spots, treasures };
}
