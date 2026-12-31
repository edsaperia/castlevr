// Makes a whole section ready to be shown and walked on, as plain arrays, so that another thread can do it and hand it over.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { deriveSeed } from '../materials/noise';
import type { MaterialName } from '../materials/library';
import type { Solid } from '../maze/solid';
import { APART, createWalking, findSpots, joinSpots, SIZES, stepsFrom, type PackedSpots, type Place, type Spot } from '../maze/walking';
import { weld } from '../maze/weld';
import { createRng } from '../rng';
import type { Flame } from './builder';
import { buildSection, type Order } from './section';
import { partOf } from './layout';
import { WORKS } from './settings';

/** The length that one repeat of each material covers, in grid units: all that a maker needs to know of them. */
export type Spans = Partial<Record<MaterialName | 'Dyed', number>>;
/** What is drawn at once. That which is too fine to be seen from afar is in one of the strips of its section, from its start. */
export interface Lot { name: MaterialName | 'Dyed' | 'Flowers' | 'Water' | 'Glass' | 'Cloth'; strip?: number; /** In a room with a roof, and no part of its walls. */ isIndoors?: boolean; /** Nothing in it is larger than a lamp. */ isSmall?: boolean; attributes: { name: string; array: Float32Array | Uint8Array; size: number; normalized: boolean }[]; index: Uint16Array | Uint32Array }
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
/** Where in a part of a castle there is room for one of them: on the open floor of a hall if there is any, and in a court if not. */
function placeWorks(solids: readonly Solid[], spots: readonly Spot[], long: number, climb: number, rng: () => number): { at: Place; turn: number } | undefined {
  const near = nearIn(solids, 0);
  const isFree = (x: number, y: number, z: number, high: number) => !near(x, z).some((one) => one.x0 < x && one.x1 > x && one.z0 < z && one.z1 > z && one.y1 > y + 0.15 && one.y0 < y + high);
  const isFloor = (x: number, y: number, z: number) => near(x, z).some((one) => !one.rises && one.x0 <= x && one.x1 >= x && one.z0 <= z && one.z1 >= z && Math.abs(one.y1 - y) < 0.05);
  const steps = stepsFrom(spots, spots.findIndex(({ y, z, size }) => z === 0 && size >= 0 && Math.abs(y) < 0.1), -1);
  const could = spots.filter(({ x, y, z, size, next }, k) => size >= 2 && next.length === 8 && z < -14 && z > -long + 10 && (steps[k] < 0 || steps[k] > 8) && [0, -6, climb].some((level) => Math.abs(level - y) < 0.05) && isFloor(x, y, z));
  let [best, most] = [undefined as { at: Place; turn: number } | undefined, 0];
  for (let tries = 0; tries < 900 && could.length; tries++) {
    // Where there is little room it has to do with less.
    if (best && tries > 400) break;
    const free = tries < 400 ? WORKS.free : 1.9;
    const { x, y, z } = could[Math.floor(rng() * could.length)];
    const quarter = Math.floor(rng() * 4);
    const [w, d] = quarter % 2 ? [WORKS.deep, WORKS.wide] : [WORKS.wide, WORKS.deep];
    let isGood = true;
    for (let a = -w / 2 - free; isGood && a <= w / 2 + free + 0.01; a += 0.7) for (let c = -d / 2 - free; isGood && c <= d / 2 + free + 0.01; c += 0.7) {
      const isUnder = Math.abs(a) <= w / 2 + 0.3 && Math.abs(c) <= d / 2 + 0.3;
      isGood = isFloor(x + a, y, z + c) && isFree(x + a, y, z + c, isUnder ? WORKS.high + 0.4 : 3);
    }
    if (!isGood) continue;
    const isIndoors = near(x, z).some((one) => one.x0 < x && one.x1 > x && one.z0 < z && one.z1 > z && one.y0 > y + WORKS.high);
    const good = 1 + (isIndoors ? 2 : 0) + rng();
    if (good > most) [best, most] = [{ at: { x, y, z }, turn: (quarter * Math.PI) / 2 }, good];
    if (most > 3) break;
  }
  return best;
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

/** The spots of a section, joined to each other: those along its start are its own, and those along its end the next one's. */
export function spotsOf(solids: readonly Solid[], width: number, beside: readonly Solid[] = [], climb = 0, long = 72): Spot[] {
  // The pavement goes on at both ends.
  const beyond = [[0, 4.5, 0], [-long - 4.5, -long, climb]].map(([z0, z1, y]) => ({ x0: -width / 2, x1: width / 2, y0: y - 1, y1: y, z0, z1 }));
  const walking = createWalking(nearIn([...solids, ...beside, ...beyond], SIZES[SIZES.length - 1].half + 0.1));
  const spots = findSpots(walking, [-width / 2, width / 2], [-long + APART, 0]);
  const at = new Map<number, number[]>();
  const keyOf = (a: number, b: number) => b * 4096 + a;
  spots.forEach(({ x, z }, k) => {
    const key = keyOf(Math.round(x / APART), Math.round(z / APART));
    at.set(key, [...(at.get(key) ?? []), k]);
  });
  joinSpots(walking, spots, spots.keys(), (a, b) => at.get(keyOf(a, b)) ?? []);
  return spots;
}

export function makeSection(order: Order, spans: Spans): Made {
  const { long, castle, stretch, base } = partOf(order.seed, order.number);
  const { solids, flames, mason, flowers, waters, glass, cloth, beside, climb, low, lookouts } = buildSection(order, (name) => spans[name] ?? 1);
  const lots = mason.shapes(LITTLE).map(([key, shape]) => {
    const [strip, name] = key.split('|');
    if (strip === 'small') return { ...lotOf(name as MaterialName, shape), isSmall: true };
    return strip === 'in' ? { ...lotOf(name as MaterialName, shape), isIndoors: true } : lotOf(name as MaterialName, shape, strip ? Number(strip) : undefined);
  });
  if (flowers.length) lots.push(lotOf('Flowers', joined(flowers)));
  if (waters.length) lots.push(lotOf('Water', joined(waters)));
  if (cloth.length) lots.push(lotOf('Cloth', joined(cloth)));
  if (glass.length) lots.push(lotOf('Glass', joined(glass)));
  let spots = spotsOf(solids, order.width, beside, climb, long);
  const works: Made['works'] = [];
  const placed = castle === undefined ? undefined : placeWorks(solids, spots, long, climb, createRng(deriveSeed(order.seed, `works ${order.number}`)));
  if (placed) {
    const { at, turn } = placed;
    const isAcross = Math.abs(Math.sin(turn)) > 0.5;
    const [w, d] = isAcross ? [WORKS.deep, WORKS.wide] : [WORKS.wide, WORKS.deep];
    solids.push({ x0: at.x - w / 2, x1: at.x + w / 2, z0: at.z - d / 2, z1: at.z + d / 2, y0: at.y, y1: at.y + WORKS.high });
    spots = spotsOf(solids, order.width, beside, climb, long);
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
  for (let tries = 0; tries < 60 && treasures.length < TREASURES && free.length; tries++) {
    const { x, y, z } = free[Math.floor(rng() * free.length)];
    if (treasures.every((other) => Math.hypot(other.x - x, other.z - z) > 18)) treasures.push({ x, y, z });
  }
  // Just inside the gates, on the ground.
  const gates = castle === 0 ? spots.flatMap(({ z, y, size }, k) => (size >= 0 && Math.abs(y) < 0.1 && z < -7 && z > -14.5 && steps[k] > 0 ? [k] : [])) : [];
  const posts = lookouts.flatMap(({ x0, x1, z0, z1, y, isBalcony, isRear }) => spots.flatMap((spot, k) => (spot.size >= 0 && Math.abs(spot.y - y) < 0.1 && spot.x > x0 && spot.x < x1 && spot.z > z0 && spot.z < z1 && (!isBalcony || (isRear ? spot.z < (z0 + z1) / 2 : spot.z > (z0 + z1) / 2)) ? [{ spot: k, isBalcony, isRear, castle: castle === undefined && !isRear ? stretch + 1 : stretch }] : [])));
  const upstairs = castle === undefined ? [] : spots.flatMap(({ y, z, x, size, next }, k) => (size >= 0 && next.length > 4 && y > 5.5 && y < 13 && z < -8 && z > -long + 8 && Math.abs(x) < order.width / 2 - 2 ? [k] : []));
  const halls = castle === undefined ? [] : spots.flatMap(({ z, size, next }, k) => (size >= 2 && next.length === 8 && z < -14 && z > -long + 3 ? [k] : []));
  const inside = castle === undefined ? [] : spots.flatMap(({ y, z, size, next }, k) => (size >= 0 && next.length === 8 && z < -7 && z > -long + 7 && y > -6.1 && y < Math.max(0, climb) + 0.1 ? [k] : []));
  return { gates, posts, upstairs, inside, works, halls, long, number: order.number, width: order.width, base, low, solids, flames, lots, shadow: lotOf('Water', mason.shadows([])), spots, treasures };
}
