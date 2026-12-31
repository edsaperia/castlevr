// A castle across the whole bridge, one to four sections long. First a plan of its rooms as plain numbers, on a chequer of cells about 12 metres
// wide and in levels of 6: which rooms there are, what one can walk on at which level, and the stairs and doors between them. Then
// its stone.
//
// Both sections make the whole plan, and each keeps only what stands on it. In metres, from z = 0 at the start of the first of them.
import * as THREE from 'three';
import type { MaterialName } from '../materials/library';
import type { Solid } from '../maze/solid';
import type { Sky } from '../maze/stone';
import type { Rgb } from '../maze/plan';
import { slab } from '../props/arches';
import { chandelier, floorCandelabrum } from '../props/candles';
import { altar as holyTable, font, pew, pulpit } from '../props/church';
import { box } from '../props/parts';
import { createRng, type Rng } from '../rng';
import { metres } from '../scale';
import { Builder, PARAPET, PATH, spread, type Area, type Way } from './builder';
import { TALL, WINDOWS, type Spot2 } from './pictures';
import { furnish, NAMES_ONLY } from './props';
import { centrepiece, KINDS, LEAST, maze } from './places';
import { viaduct, WING, type Wing } from './ground';
import { flight, octagon, spire, tower } from './pieces';
import { RISE } from './layout';
import { LENGTH } from './settings';

/** How far down its foot goes from its lowest ground: under its cellars. */
const UNDER = -9;
const ROWS_EACH = 6;
const THICK = 1.2;
const FRONT = 2.4;
/** A gallery along the walls of a room, from the middle of the wall. */
const GALLERY = 4.2;
/** How wide a parapet is open where one goes from one terrace to the next. */
const TERRACE_GATE = 4.4;
/** Stairs along a wall: how long and how wide, and the landings below and above them. */
const FLIGHT = { run: 10.5, wide: 3.6, foot: 2.2, head: 4.2 };
/** The levels of the wall round it all. */
const CURTAIN = 5;
/** The highest level that anybody gets to. */
const HIGHEST = 3;

export type RoomKind = 'court' | 'hall' | 'great' | 'church' | 'forest' | 'storeys';
export interface Room {
  kind: RoomKind;
  /** Its cells: `i` goes from the left to the right and `j` forwards, and the second of each is past its end. */
  i0: number; i1: number; j0: number; j1: number;
  /** The levels of its floor and of its roof, which are the same for a court. */
  floor: number; top: number;
  /** The levels that have a gallery round it, and those with a whole floor, its roof too if one can walk there. */
  galleries: number[];
  floors: number[];
  /** The level of the ground in its part of the castle. */
  base: number;
  /** How one gets from its floor to its galleries, if one does so here: `isMany` has broad stairs side by side. */
  stairs?: { first: 'grand' | 'side'; isTwin: boolean; isMany?: boolean; way: Way; lane: Way };
}
export interface Edge { isAlongX: boolean; i: number; j: number; a?: Room; b?: Room; doors: number[] }
export interface CastlePlan { across: number; rows: number; rooms: Room[]; edges: Edge[]; /** The levels outside its two ends. */ ends: readonly [number, number]; /** The cells at each end that a wing goes out from. */ wings: readonly [number[], number[]] }

const isOpenAt = (room: Room | undefined, level: number) => !room || level >= room.top;
export const walksAt = (room: Room | undefined, level: number) => (!room ? false : level === room.floor || room.galleries.includes(level) || room.floors.includes(level));
const levelsOf = (room: Room) => [room.floor, ...room.galleries, ...room.floors];

/** What one gets to from the gates, by stairs and through doors: rooms by their number, and levels of them. */
export function reachOf(rooms: readonly Room[], edges: readonly Edge[], isAllowed: (room: Room, level: number) => boolean = () => true): Set<string> {
  const doors = new Map<string, string[]>();
  const starts: string[] = [];
  const link = (p: string, q: string) => { for (const [from, to] of [[p, q], [q, p]]) doors.set(from, [...(doors.get(from) ?? []), to]); };
  for (const { a, b, j, doors: levels } of edges) for (const level of levels) {
    if (a && b) { if (isAllowed(a, level) && isAllowed(b, level)) link(`${rooms.indexOf(a)} ${level}`, `${rooms.indexOf(b)} ${level}`); } else if (!j) starts.push(`${rooms.indexOf((a ?? b)!)} ${level}`);
  }
  rooms.forEach((room, k) => { if (room.stairs) for (const level of room.galleries) if (isAllowed(room, level) && isAllowed(room, room.floor)) link(`${k} ${room.floor}`, `${k} ${level}`); });
  const got = new Set(starts);
  for (const one of got) for (const next of doors.get(one) ?? []) got.add(next);
  return got;
}
/** So many ways at least lead over each line in a castle that its ground is parted by. */
const WAYS_OVER = 3;

/** `step` is how many storeys higher one leaves it than one came in. */
export function planCastle(rng: Rng, width: number, step = 0, parts = 2): CastlePlan {
  const rows = ROWS_EACH * parts;
  const across = Math.max(2, Math.round(width / 12));
  const chance = (share: number) => rng() < share;
  const pick = <T>(list: readonly T[]): T => list[Math.floor(rng() * list.length)];
  type Cells = Pick<Room, 'i0' | 'i1' | 'j0' | 'j1'>;
  const cut = (area: Cells): Cells[] => {
    const [w, d] = [area.i1 - area.i0, area.j1 - area.j0];
    if (w <= 4 && d <= 4 && w * d <= 12 && (w * d <= 3 || chance(w * d <= 6 ? 0.75 : 0.4))) return [area];
    const isAcross = w > d || (w === d && chance(0.5));
    const long = isAcross ? w : d;
    // Rarely one so narrow as a single cell.
    const at = pick(Array.from({ length: long - 1 }, (_, k) => k + 1).flatMap((k) => (k > 1 && long - k > 1 ? [k, k, k, k] : [k])));
    return (isAcross ? [{ ...area, i1: area.i0 + at }, { ...area, i0: area.i0 + at }] : [{ ...area, j1: area.j0 + at }, { ...area, j0: area.j0 + at }]).flatMap(cut);
  };
  /** So many cells in groups of two or three, and seldom one, from the left to the right. */
  const grouped = (from: number, to: number): [number, number][] => {
    const found: [number, number][] = [];
    for (let i = from; i < to;) { const wide = to - i <= 3 ? to - i : to - i === 4 ? 2 : pick([2, 3, 3]); found.push([i, i + wide]); i += wide; }
    return found;
  };
  // Halls and courts with broad stairs take one from the one ground to the other: side by side, but not in line.
  const middleOf = pick([0, 1, 2].map((k) => Math.max(2, rows / 2 - k)));
  const flanks = across < 4 ? [[0, across]] : across < 8 ? [[0, 2 + Math.floor(rng() * (across - 3))]] : [[0, 2 + Math.floor(rng() * 2)]];
  if (across >= 8) flanks.push([flanks[0][1], across - 2 - Math.floor(rng() * 2)]);
  if (flanks[flanks.length - 1][1] < across) flanks.push([flanks[flanks.length - 1][1], across]);
  let before = 0;
  const climbs = step ? flanks.map(([i0, i1]) => {
    const at = pick([-2, -1, 0, 1, 2].map((by) => middleOf + by).filter((row) => row >= 2 && row <= rows - 3 && row !== before));
    before = at;
    return { i0, i1, at };
  }) : [];
  const areas = step ? climbs.flatMap(({ i0, i1, at }) => [...cut({ i0, i1, j0: 1, j1: at }), ...cut({ i0, i1, j0: at + 2, j1: rows })]) : cut({ i0: 0, i1: across, j0: 1, j1: rows });
  const isHigh = ({ i0, j0 }: Cells) => climbs.some((one) => i0 >= one.i0 && i0 < one.i1 && j0 >= one.at + 2);
  // From side to side, once in each part of it, there is a line that one seldom crosses on the ground: one goes over it, or under it, or a good way round.
  const isBefore = ({ j0, j1 }: Cells, line: number) => (j0 + j1) / 2 <= line;
  const lines = Array.from({ length: parts }, (_, part) => {
    const could = [2, 3, 4].map((row) => part * ROWS_EACH + row);
    const good = could.filter((line) => areas.every((area) => (isBefore(area, line) ? area.j1 < rows : area.j0 > 1)));
    return pick(good.length ? good : could);
  });
  const touch = (p: Cells, q: Cells) => (Math.min(p.i1, q.i1) > Math.max(p.i0, q.i0) && (p.j0 === q.j1 || p.j1 === q.j0)) || (Math.min(p.j1, q.j1) > Math.max(p.j0, q.j0) && (p.i0 === q.i1 || p.i1 === q.i0));
  const isByLine = (area: Cells) => lines.some((line) => areas.some((other) => isBefore(area, line) !== isBefore(other, line) && touch(area, other)));
  const isBroad = ({ i0, i1, j0, j1 }: Cells) => i1 - i0 > 1 && j1 - j0 > 1;
  // One church, in the longest room that is neither too narrow nor too broad for it.
  const church = areas.filter((area) => isBroad(area) && area.i1 - area.i0 <= 3 && area.j1 - area.j0 >= 3).sort((a, b) => (b.j1 - b.j0) / (b.i1 - b.i0) - (a.j1 - a.j0) / (a.i1 - a.i0))[0];
  const used = new Map<RoomKind, number>();
  // The largest first, for a court to be one of them.
  const order = [...areas].sort((a, b) => (b.i1 - b.i0) * (b.j1 - b.j0) - (a.i1 - a.i0) * (a.j1 - a.j0));
  const rooms = order.map((area): Room => {
    const [w, d] = [area.i1 - area.i0, area.j1 - area.j0];
    let kind: RoomKind = 'church';
    // Beside such a line there are stairs up, wherever there is room for them.
    const isLined = isBroad(area) && isByLine(area);
    if (area !== church) {
      const weights: [RoomKind, number][] = isBroad(area)
        ? [['court', 4], ['hall', 4], ['great', w <= 3 && d <= 3 ? 3 : 0], ['forest', isLined ? 0 : 0.8], ['storeys', isLined ? 0 : 0.8]]
        : [['hall', 1], ['forest', 1.4], ['storeys', 2]];
      const fair = weights.map(([one, weight]) => [one, weight / (1 + 1.5 * (used.get(one) ?? 0))] as const);
      let left = rng() * fair.reduce((sum, [, weight]) => sum + weight, 0);
      kind = (fair.find(([, weight]) => (left -= weight) < 0) ?? fair[0])[0];
    }
    used.set(kind, (used.get(kind) ?? 0) + 1);
    const top = { court: 0, hall: pick([3, 4]), great: pick([4, 5]), church: 5, forest: pick([1, 2]), storeys: pick([2, 3]) }[kind];
    const room: Room = { kind, ...area, base: 0, floor: 0, top, galleries: [], floors: [] };
    if (kind === 'storeys') {
      room.floors = Array.from({ length: top }, (_, k) => k + 1);
      if (chance(0.45)) [room.floor, room.floors] = [-1, [0, ...room.floors]];
    } else if (kind === 'forest') room.floors = [top];
    else {
      if (isBroad(area) && kind !== 'church' && chance(0.28)) room.floor = -1;
      if (kind === 'court') room.top = room.floor;
      const highest = kind === 'church' ? 1 : isBroad(area) ? Math.min(pick([1, 1, 2, 2, 2, isLined ? 1 : 0]), kind === 'court' ? 2 : top - 1) : -1;
      for (let level = room.floor + 1; level <= Math.max(highest, isBroad(area) ? room.floor && 0 : -1); level++) room.galleries.push(level);
      if (kind === 'hall' && top === 3) room.floors = [top];
      if (room.galleries.length && !(kind === 'court' && !room.floor && !isLined && chance(0.5))) {
        const way = pick(['n', 's', 'e', 'w'] as const);
        room.stairs = { first: kind === 'church' ? 'side' : 'grand', isTwin: chance(0.5), way: kind === 'church' ? 'n' : way, lane: way === 'n' || way === 's' || kind === 'church' ? pick(['e', 'w'] as const) : pick(['n', 's'] as const) };
      }
    }
    if (isHigh(area)) Object.assign(room, { base: step, floor: room.floor + step, top: room.top + step, galleries: room.galleries.map((level) => level + step), floors: room.floors.map((level) => level + step) });
    return room;
  });
  for (const { i0, i1, at } of climbs) {
    const low = Math.min(0, step);
    const isCourt = chance(0.5);
    rooms.push({ kind: isCourt ? 'court' : 'hall', i0, i1, j0: at, j1: at + 2, base: low, floor: low, top: low + (isCourt ? 0 : 4), galleries: [low + 1], floors: [], stairs: { first: 'grand', isTwin: false, isMany: true, way: step > 0 ? 'n' : 's', lane: 'e' } });
  }
  // Halls behind the gates, side by side, between the corners, which have an upper floor for a wing to start from.
  const corners = across > 2 ? [0, across - 1] : [chance(0.5) ? 0 : 1];
  for (const i of corners) rooms.push({ kind: 'storeys', i0: i, i1: i + 1, j0: 0, j1: 1, base: 0, floor: 0, top: 4, galleries: [], floors: [1] });
  for (const [i0, i1] of grouped(corners.includes(0) ? 1 : 0, corners.includes(across - 1) ? across - 1 : across)) rooms.push({ kind: 'hall', i0, i1, j0: 0, j1: 1, base: 0, floor: 0, top: 4, galleries: [], floors: [] });

  const at = (i: number, j: number) => rooms.find((room) => i >= room.i0 && i < room.i1 && j >= room.j0 && j < room.j1);
  const edges: Edge[] = [];
  for (let j = 0; j <= rows; j++) for (let i = 0; i < across; i++) if (at(i, j - 1) !== at(i, j)) edges.push({ isAlongX: true, i, j, a: at(i, j - 1), b: at(i, j), doors: [] });
  for (let i = 0; i <= across; i++) for (let j = 0; j < rows; j++) if (at(i - 1, j) !== at(i, j)) edges.push({ isAlongX: false, i, j, a: at(i - 1, j), b: at(i, j), doors: [] });

  // Only what one can get to stays: from the ground, by stairs and through doors.
  const reached = new Set(rooms.flatMap((room, k) => (room.j0 ? [] : [`${k} 0`, ...room.floors.map((level) => `${k} ${level}`)])));
  const beside = rooms.map((room) => new Set(edges.flatMap(({ a, b }) => (a === room && b ? [b] : b === room && a ? [a] : []))));
  for (let hasMore = true; hasMore;) {
    hasMore = false;
    const reach = (k: number, level: number) => { const key = `${k} ${level}`; if (!reached.has(key)) { reached.add(key); hasMore = true; } };
    rooms.forEach((room, k) => {
      if (room.stairs && levelsOf(room).some((level) => reached.has(`${k} ${level}`))) for (const level of [room.floor, ...room.galleries]) reach(k, level);
      for (const level of levelsOf(room)) if (level <= HIGHEST + room.base && [...beside[k]].some((other) => walksAt(other, level) && reached.has(`${rooms.indexOf(other)} ${level}`))) reach(k, level);
    });
  }
  rooms.forEach((room, k) => {
    // What was dug out and never got a door is filled in again.
    while (room.floor < room.base && !reached.has(`${k} ${room.floor}`)) { room.floor++; if (room.kind === 'court') room.top = Math.max(room.top, room.floor); }
    room.galleries = room.galleries.filter((level) => level > room.floor && reached.has(`${k} ${level}`));
    room.floors = room.floors.filter((level) => level > room.floor && reached.has(`${k} ${level}`));
  });

  // Wings go out from the corners, wherever there is a floor to come from.
  const last = [...new Set([0, across - 1])].filter((i) => walksAt(at(i, rows - 1), step + 1));
  const wings = [corners, last] as const;

  // Doors: most of those that there could be, and at least one between any two rooms at every level.
  const met = new Set<string>();
  // Each room at an end has a gate, and those on which wings stand now and then.
  const gated = new Set<Edge>();
  for (const isFar of [false, true]) {
    const front = edges.filter(({ isAlongX, a, b, j }) => isAlongX && (!a || !b) && (j > 0) === isFar);
    const least = Math.min(front.length, 3);
    for (const room of rooms) { const own = front.filter(({ a, b }) => (a ?? b) === room); if (own.length && (own.length > 1 || chance(0.6))) gated.add(pick(own)); }
    for (const edge of [...front].sort((p, q) => Math.abs(q.i - across / 2) - Math.abs(p.i - across / 2))) if (front.filter((one) => gated.has(one)).length < least) gated.add(edge);
  }
  /** Doors on the ground that a line has closed, and the line. */
  const closed: { edge: Edge; level: number; line: number }[] = [];
  const crosses = ({ a, b }: Edge) => (a && b ? lines.find((line) => isBefore(a, line) !== isBefore(b, line)) : undefined);
  for (const edge of edges) {
    const { a, b, isAlongX } = edge;
    if (!a && !b) continue;
    if (!a || !b) { if (isAlongX) edge.doors = [...(gated.has(edge) ? [edge.j ? step : 0] : []), ...(wings[edge.j ? 1 : 0].includes(edge.i) ? [(edge.j ? step : 0) + 1] : [])]; continue; }
    for (let level = -2; level <= HIGHEST + 1; level++) {
      if (!walksAt(a, level) || !walksAt(b, level)) continue;
      const key = [rooms.indexOf(a), rooms.indexOf(b), level].join();
      if (met.has(key) && !chance(level > 0 ? 0.75 : isAlongX ? 0.92 : 0.7)) continue;
      const line = crosses(edge);
      if (line !== undefined && a.base === b.base && level === a.base) { closed.push({ edge, level, line }); continue; }
      met.add(key);
      edge.doors.push(level);
    }
  }
  // Some are opened again, for one to get everywhere, and to have a choice of ways over each line: those far to a side first.
  const open = (one: typeof closed[number]) => { one.edge.doors.push(one.level); one.edge.doors.sort((p, q) => p - q); closed.splice(closed.indexOf(one), 1); };
  const aside = ({ edge }: typeof closed[number]) => Math.abs(edge.i + 0.5 - across / 2);
  closed.sort((p, q) => aside(q) - aside(p));
  for (;;) {
    const got = reachOf(rooms, edges);
    const isMissing = rooms.some((room, k) => levelsOf(room).some((level) => !got.has(`${k} ${level}`)));
    const next = isMissing ? closed.find(({ edge: { a, b }, level }) => got.has(`${rooms.indexOf(a!)} ${level}`) !== got.has(`${rooms.indexOf(b!)} ${level}`)) : undefined;
    if (!next) break;
    open(next);
  }
  for (const line of lines) {
    // A stair leads one way over it, however many doors there are above, and a door on the ground another. In a broad castle there are stairs enough.
    const ways = () => {
      const over = edges.filter((edge) => crosses(edge) === line);
      if (across >= 7) return over.reduce((sum, { doors }) => sum + doors.length, 0) - 1;
      const stairs = new Set(over.flatMap(({ a, b, doors }) => [a!, b!].filter((room) => isBefore(room, line) && room.stairs && doors.some((level) => level !== room.floor))));
      return stairs.size + over.filter(({ a, doors }) => doors.includes(a!.base)).length;
    };
    for (let one = closed.find((other) => other.line === line); one && ways() < WAYS_OVER; one = closed.find((other) => other.line === line)) open(one);
  }
  return { across, rows, rooms, edges, ends: [0, step], wings };
}
const cellOf = (width: number, across: number) => (width - THICK) / across;
/** The wings that go out from the start of a castle, or from its end. */
export function wingsOf({ across, wings }: CastlePlan, width: number, end: 0 | 1): Wing[] {
  const cell = cellOf(width, across);
  return wings[end].map((i) => ({ x: -width / 2 + THICK / 2 + (i + 0.5) * cell, isRoofed: (i + end + across) % 3 !== 1 }));
}

/** Builds for both sections, and hands on what stands on one of them. */
class Half extends Builder {
  constructor(private readonly to: Builder, rng: Rng, private readonly part: number, private readonly parts: number) { super(rng, to.rubble, () => 1, to.season, LENGTH * parts); }
  private isMine(z: number) { return Math.min(this.parts - 1, Math.max(0, Math.floor(-z / LENGTH))) === this.part; }
  override shape(name: MaterialName | 'Dyed', geometry: THREE.BufferGeometry, look: Parameters<Builder['shape']>[2] = {}) {
    geometry.computeBoundingBox();
    const { min, max } = geometry.boundingBox!;
    if (this.isMine((min.z + max.z) / 2 - 0.001)) this.to.shape(name, geometry.translate(0, 0, this.part * LENGTH), look);
  }
  /** What is solid just over the borders of this section comes back. */
  finish(): Solid[] {
    const [from, by] = [-this.part * LENGTH, this.part * LENGTH];
    const beside: Solid[] = [];
    for (const solid of this.solids) {
      const { z0, z1 } = solid;
      const own = { ...solid, z0: z0 + by, z1: z1 + by };
      if (this.isMine((z0 + z1) / 2 - 0.001)) this.to.solids.push(own);
      else if (z1 > from - LENGTH - 4 && z0 < from + 4) beside.push(own);
    }
    for (const one of this.lookouts) if (this.isMine((one.z0 + one.z1) / 2)) this.to.lookouts.push({ ...one, z0: one.z0 + by, z1: one.z1 + by });
    for (const flame of this.flames) if (this.isMine(flame.z)) this.to.flames.push({ ...flame, z: flame.z + by });
    for (const lot of ['flowers', 'waters', 'glass', 'cloth'] as const) {
      for (const shape of this[lot]) {
        shape.computeBoundingBox();
        if (this.isMine((shape.boundingBox!.min.z + shape.boundingBox!.max.z) / 2 / metres(1))) this.to[lot].push(shape.translate(0, 0, metres(by)));
      }
    }
    return beside;
  }
}

/** How high a pointed arch is, from 0 at its foot to 1 at its point: `out` is how far from its middle, up to 1. */
const pointed = (out: number) => Math.sqrt(Math.max(0, 4 - (1 + out) ** 2)) / Math.sqrt(3);
const STEPS = 6;

/** A vault over a rectangle, seen from below: four webs that meet over its diagonals, and its ribs. */
function vault(b: Builder, { x0, x1, z0, z1 }: Area, spring: number, rise: number, tint: Rgb, sky: number, rib = 0.32) {
  const [x, z, w, d] = [(x0 + x1) / 2, (z0 + z1) / 2, (x1 - x0) / 2, (z1 - z0) / 2];
  const places: number[] = [];
  const stops = Array.from({ length: STEPS + 1 }, (_, k) => k / STEPS);
  const corner = (p: number, q: number, h: number) => [x + p * w, spring + rise * h, z + q * d];
  for (const isAcross of [true, false]) for (const side of [-1, 1]) for (let k = -STEPS; k < STEPS; k++) {
    // Between two stops, from the diagonal out to the edge.
    const [q0, q1] = [k / STEPS, (k + 1) / STEPS];
    const [h0, h1] = [pointed(Math.abs(q0)), pointed(Math.abs(q1))];
    const put = (out: number, q: number, h: number) => (isAcross ? corner(side * out, q, h) : corner(q, side * out, h));
    const four = [put(Math.abs(q0), q0, h0), put(1, q0, h0), put(1, q1, h1), put(Math.abs(q1), q1, h1)];
    const order = (side > 0) === isAcross ? [0, 1, 2, 0, 2, 3] : [0, 2, 1, 0, 3, 2];
    for (const n of order) places.push(...four[n]);
  }
  const web = new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(places, 3));
  web.computeVertexNormals();
  b.shape('Carved stone', web, { tint: tint.map((v) => 0.5 + v / 2) as unknown as Rgb, sky, shadow: false, isShell: true });
  const line = (points: number[][], broad: number, deep: number) => {
    const [first, last] = [points[0], points[points.length - 1]];
    const long = Math.hypot(last[0] - first[0], last[2] - first[2]);
    const [ax, az] = [(-(last[2] - first[2]) / long) * broad / 2, ((last[0] - first[0]) / long) * broad / 2];
    const out: number[] = [];
    for (let k = 0; k + 1 < points.length; k++) {
      const [p, q] = [points[k], points[k + 1]];
      const quad = (a: number[], c: number[], e: number[], f: number[]) => out.push(...a, ...c, ...e, ...a, ...e, ...f);
      const at = (from: number[], side: number, down: number) => [from[0] + side * ax, from[1] - down, from[2] + side * az];
      quad(at(p, -1, deep), at(q, -1, deep), at(q, 1, deep), at(p, 1, deep));
      quad(at(p, 1, deep), at(q, 1, deep), at(q, 1, -0.1), at(p, 1, -0.1));
      quad(at(p, -1, -0.1), at(q, -1, -0.1), at(q, -1, deep), at(p, -1, deep));
    }
    const shape = new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(out, 3));
    shape.computeVertexNormals();
    b.shape('Carved stone', shape, { tint, sky, shadow: false });
  };
  const all = [...stops.map((s) => -1 + s), ...stops.slice(1)];
  for (const turn of [-1, 1]) line(all.map((q) => corner(q, q * turn, pointed(Math.abs(q)))), rib, rib);
  for (const side of [-1, 1]) {
    line(all.map((q) => corner(q, side, pointed(Math.abs(q)))), rib * 1.6, rib * 1.1);
    line(all.map((q) => corner(side, q, pointed(Math.abs(q)))), rib * 1.6, rib * 1.1);
  }
}

/** The castle generator's compound pillar (its `compoundPier.ts`), as it has them under wide vaults: in metres, at a `size` of 1. */
const PILLAR = { core: 0.36, shaft: 0.16, plinth: 0.68, foot: 0.3, base: 0.24, head: 0.4, abacus: 0.11 };
/**
 * A core with a slender shaft against it under each rib and arch, on one plinth and under one abacus. Against a wall it has only those on
 * its near side, `facing` an angle from +z towards +x; and one that hangs there has a corbel for a foot.
 */
function pillar(b: Builder, x: number, z: number, y0: number, y1: number, size: number, sky: number, tint: Rgb, isFilleted: boolean, wall?: { facing: number; isHung: boolean }) {
  const { core, shaft, plinth, foot, base, head, abacus } = Object.fromEntries(Object.entries(PILLAR).map(([name, value]) => [name, value * size])) as typeof PILLAR;
  const turned = (cx: number, cz: number, line: [number, number][], many: number, from: number, long: number) =>
    b.shape('Carved stone', new THREE.LatheGeometry(line.map(([r, y]) => new THREE.Vector2(r, y)), many, from, long).translate(cx, 0, cz), { sky, tint, shadow: false });
  const reach = core + 0.4 * shaft;
  const over = reach + shaft + 0.09 * size;
  const top: [number, number][] = [[core, y1 - abacus], [over, y1 - abacus], [over, y1], [0, y1]];
  const start = wall?.isHung ? y0 : y0 + foot;
  turned(x, z, wall?.isHung ? [[0.02, y0 - 1.5 * size], [reach + shaft, y0], [core, y0 + 0.05], ...top] : [[plinth, y0], [plinth, y0 + foot - 0.1], [plinth - 0.04, y0 + foot], [core, y0 + foot], ...top], 8, Math.PI / 8, 2 * Math.PI);
  const SEEN = (100 / 180) * Math.PI;
  const neck = y1 - head;
  for (let k = 0; k < 8; k++) {
    const angle = (k * Math.PI) / 4;
    if (wall && Math.cos(angle - wall.facing) < -0.1) continue;
    const [cx, cz] = [x + reach * Math.sin(angle), z + reach * Math.cos(angle)];
    turned(cx, cz, [
      [shaft + 0.03, start], [shaft + 0.03, start + 0.09], [shaft + 0.01, start + 0.14], [shaft + 0.02, start + 0.18], [shaft, start + base],
      [shaft, neck], [shaft + 0.025, neck + 0.03], [shaft, neck + 0.06], [shaft + 0.06, y1 - abacus - 0.06], [shaft + 0.08, y1 - abacus],
    ], 5, angle - SEEN, 2 * SEEN);
    // A narrow flat band down its face.
    if (isFilleted) b.shape('Carved stone', box(shaft * 0.9, neck - start - base, 0.05, 0, (neck + start + base) / 2, shaft + 0.005).rotateY(angle).translate(cx, 0, cz), { sky, tint, shadow: false, isFine: true });
  }
  if (wall) return;
  b.solid(x, z, 2 * (reach + shaft), 2 * (reach + shaft), y0, y1);
}

/** Stone for a castle of one of the houses, and what is solid just over the borders of this part of it. */
export function castle(to: Builder, width: number, seed: number, part: number, banners: readonly [Spot2, Spot2], step: number, parts: number): { beside: Solid[]; deep: number } {
  const rng = createRng(seed);
  const plan = planCastle(rng, width, step, parts);
  const { across, rows, rooms, edges, ends: outside } = plan;
  const CASTLE_DEEP = Math.min(0, step) * RISE + UNDER;
  const b = new Half(to, rng, part, parts);
  const half = width / 2;
  const deepest = LENGTH * parts;
  const [x0, z0] = [-half + THICK / 2, -PATH - FRONT / 2];
  const [cellX, cellZ] = [cellOf(width, across), (deepest + 2 * z0) / rows];
  const xAt = (i: number) => x0 + i * cellX;
  const zAt = (j: number) => z0 - j * cellZ;
  const areaOf = (room: Pick<Room, 'i0' | 'i1' | 'j0' | 'j1'>): Area => ({ x0: xAt(room.i0), x1: xAt(room.i1), z0: zAt(room.j1), z1: zAt(room.j0) });
  const cellsOf = (room: Room) => Array.from({ length: (room.i1 - room.i0) * (room.j1 - room.j0) }, (_, k) => {
    const [i, j] = [room.i0 + (k % (room.i1 - room.i0)), room.j0 + Math.floor(k / (room.i1 - room.i0))];
    return { i, j, area: areaOf({ i0: i, i1: i + 1, j0: j, j1: j + 1 }) };
  });
  const WHITE: Rgb = [1, 1, 1];
  const DYES: Rgb[] = [WHITE, [1, 0.86, 0.74], [0.82, 0.9, 1], [0.9, 0.97, 0.86], [1, 0.93, 0.78]];
  const tints = new Map(rooms.map((room) => [room, room.kind === 'court' ? WHITE : b.pick(DYES)]));
  /** What gets in through the windows. */
  const skyIn = (room: Room | undefined) => (!room || room.kind === 'court' ? 1 : room.floor < room.base ? 0.1 : room.top - room.base > 3 ? 0.22 : 0.16);

  // ---------------------------------------------------------------- floors, vaults and roofs
  /** In each room all shafts are round, or all have a flat band. */
  const filleted = new Set(rooms.filter(() => b.chance(0.5)));
  const slabAt = (name: MaterialName, { x0: a, x1: c, z0: d, z1: e }: Area, y: number, thick: number, tint: Rgb, over: number, under: number) =>
    b.block(name, (a + c) / 2, (d + e) / 2, c - a, e - d, y - thick, y, { tint, sky: (_y, _nx, ny) => (ny > 0.5 ? over : under), shadow: over === 1 });
  for (const room of rooms) {
    const { kind, floor, top, galleries } = room;
    const tint = tints.get(room)!;
    const sky = skyIn(room);
    const area = areaOf(room);
    const isGarden = kind === 'court' && floor === room.base && !room.stairs;
    const ground: MaterialName = kind === 'church' || (kind !== 'court' && b.chance(0.4)) ? 'Chequered tile floor' : 'Flagstone floor';
    const reach = galleries.length ? GALLERY + 0.4 : 3.4;
    if (isGarden) {
      const inner = { x0: area.x0 + reach, x1: area.x1 - reach, z0: area.z0 + reach, z1: area.z1 - reach };
      const fits = KINDS.filter(([one]) => one !== maze && Math.min(inner.x1 - inner.x0, inner.z1 - inner.z0) >= (LEAST.get(one) ?? 0));
      b.lift = floor * RISE;
      let left = b.rng() * fits.reduce((sum, [, weight]) => sum + weight, 0);
      (fits.find(([, weight]) => (left -= weight) < 0) ?? fits[0])[0](b, inner);
      b.block('Rubble wall', (area.x0 + area.x1) / 2, (area.z0 + area.z1) / 2, area.x1 - area.x0, area.z1 - area.z0, CASTLE_DEEP - b.lift, -4, { shadow: false });
      for (const around of [{ ...area, z0: inner.z1 }, { ...area, z1: inner.z0 }, { ...area, z0: inner.z0, z1: inner.z1, x1: inner.x0 }, { ...area, z0: inner.z0, z1: inner.z1, x0: inner.x1 }]) b.floor('Flagstone floor', around);
      b.lift = 0;
    } else for (const { area: { x0: a, x1: c, z0: d, z1: e } } of cellsOf(room)) b.block(ground, (a + c) / 2, (d + e) / 2, c - a, e - d, CASTLE_DEEP, floor * RISE, { tint, sky, shadow: false });
    if (kind === 'court') {
      if (!isGarden && !room.stairs) centrepiece(b, (area.x0 + area.x1) / 2, (area.z0 + area.z1) / 2, floor * RISE);
      continue;
    }
    const whole = [...room.floors.filter((level) => level < top)].sort((p, q) => p - q);
    for (const level of whole) for (const { area: cell } of cellsOf(room)) slabAt('Flagstone floor', cell, level * RISE, 0.6, tint, sky, sky);
    for (const { area: cell } of cellsOf(room)) slabAt('Flagstone floor', cell, top * RISE, 0.6, tint, 1, sky);
    if (kind === 'hall' || kind === 'church') {
      // Half pillars on the walls, over the heads of whoever is in a gallery.
      const rise = kind === 'church' && (room.i1 - room.i0) % 2 === 0 ? 8.5 : Math.min(4.8, ((top - floor) * RISE - 0.6) * 0.45);
      const [y0, y1] = [galleries.length ? galleries[galleries.length - 1] * RISE + 3.4 : floor * RISE, top * RISE - 0.6 - rise + 0.1];
      const on = (x: number, z: number, facing: number, thick: number) => {
        if (y1 - y0 > 1.2) pillar(b, x + Math.sin(facing) * (thick / 2 + 0.2), z + Math.cos(facing) * (thick / 2 + 0.2), y0, y1, 1, sky, tint, filleted.has(room), { facing, isHung: galleries.length > 0 });
      };
      for (let j = room.j0 + 1; j < room.j1; j++) { on(area.x0, zAt(j), Math.PI / 2, THICK); on(area.x1, zAt(j), -Math.PI / 2, THICK); }
      for (let i = room.i0 + 1; i < room.i1 && (kind !== 'church' || (room.i1 - room.i0) % 2); i++) { on(xAt(i), area.z0, 0, room.j1 === rows ? FRONT : THICK); on(xAt(i), area.z1, Math.PI, room.j0 ? THICK : FRONT); }
    }
    // From each floor to the next.
    [floor, ...whole].forEach((from, k) => {
      const [y0, y1] = [from * RISE, (whole[k] ?? top) * RISE - 0.6];
      if (kind === 'great') {
        vault(b, area, y1 - Math.min(10, (y1 - y0) * 0.5), Math.min(10, (y1 - y0) * 0.5) - 0.05, tint, sky, 0.6);
        return;
      }
      if (kind === 'church' && (room.i1 - room.i0) % 2 === 0) {
        // From wall to wall, for no pier to stand in the way to the altar.
        for (let j = room.j0; j < room.j1; j++) vault(b, { ...area, z0: zAt(j + 1), z1: zAt(j) }, y1 - 8.5, 8.45, tint, sky, 0.4);
        return;
      }
      const isForest = kind === 'forest';
      const parts = isForest ? 2 : 1;
      const rise = Math.min(isForest ? 2.4 : 4.8, (y1 - y0) * 0.45);
      for (const { i, j, area: cell } of cellsOf(room)) {
        for (let p = 0; p < parts; p++) for (let q = 0; q < parts; q++) {
          const [w, d] = [cellX / parts, cellZ / parts];
          const one = { x0: cell.x0 + p * w, x1: cell.x0 + (p + 1) * w, z0: cell.z0 + q * d, z1: cell.z0 + (q + 1) * d };
          vault(b, one, y1 - rise, rise - 0.05, tint, sky, isForest ? 0.24 : 0.32);
          // Columns stand where vaults meet, but not in walls.
          const isEdge = (p === 0 && i === room.i0) || (q === parts - 1 && j === room.j0);
          if (isEdge) continue;
          if (kind === 'hall' || kind === 'church') pillar(b, one.x0, one.z1, y0, y1 - rise + 0.1, y1 - y0 > 12 ? 1.5 : 1.25, sky, tint, filleted.has(room));
          else b.column(one.x0, one.z1, y0, y1 - rise + 0.1, isForest ? 1.1 : 1.6, sky);
        }
      }
    });
  }

  // ---------------------------------------------------------------- stairs and galleries
  for (const room of rooms) {
    const { galleries, stairs, kind, floor } = room;
    if (!galleries.length) continue;
    const area = areaOf(room);
    const sky = skyIn(room);
    const tint = tints.get(room)!;
    const inner = { x0: area.x0 + GALLERY, x1: area.x1 - GALLERY, z0: area.z0 + GALLERY, z1: area.z1 - GALLERY };
    /** Openings in the rails of a level, by side, along x or z. */
    const gaps = new Map<string, [number, number][]>();
    const gap = (level: number, side: Way, from: number, to: number) => gaps.set(`${level} ${side}`, [...(gaps.get(`${level} ${side}`) ?? []), [Math.min(from, to), Math.max(from, to)]]);
    const hasPiers = kind === 'hall' || (kind === 'church' && (room.i1 - room.i0) % 2 === 1);
    const [mx, mz] = [(area.x0 + area.x1) / 2, (area.z0 + area.z1) / 2];
    /** Where the stairs along a wall end, from the wall that they start at. */
    const ends = GALLERY + FLIGHT.foot + FLIGHT.run + FLIGHT.head;
    if (stairs) {
      let from = floor;
      if (stairs.first === 'grand') {
        const isAlongX = stairs.way === 'e' || stairs.way === 'w';
        const broad = hasPiers ? 5.6 : 7.5;
        // Between two rows of piers, away from the other stairs.
        const off = hasPiers ? ((isAlongX ? room.j1 - room.j0 : room.i1 - room.i0) - 1) / 2 : 0;
        const at0 = isAlongX ? mz + (stairs.lane === 'n' ? 1 : -1) * off * cellZ : mx + (stairs.lane === 'e' ? -1 : 1) * off * cellX;
        const long = isAlongX ? area.x1 - area.x0 : area.z1 - area.z0;
        const opposite = { n: 's', s: 'n', e: 'w', w: 'e' } as const;
        const all: [Way, number][] = stairs.isMany ? Array.from({ length: room.i1 - room.i0 }, (_, n) => n).filter((n) => room.i1 - room.i0 < 3 || n % 2 === 0).map((n) => room.i0 + n).map((i) => [stairs.way, xAt(i + 0.5)]) : (stairs.isTwin && long > 33 ? [stairs.way, opposite[stairs.way]] : [stairs.way]).map((way) => [way, at0]);
        for (const [way, at] of all) {
          const [x, z] = way === 'n' ? [at, inner.z0 + FLIGHT.run / 2] : way === 's' ? [at, inner.z1 - FLIGHT.run / 2] : way === 'e' ? [inner.x1 - FLIGHT.run / 2, at] : [inner.x0 + FLIGHT.run / 2, at];
          flight(b, x, z, way, broad, FLIGHT.run, floor * RISE, sky, false);
          gap(floor + 1, way, at - broad / 2, at + broad / 2);
        }
        from = floor + 1;
      }
      // The rest go up beside the gallery, one over the other.
      const isAlongX = stairs.lane === 'n' || stairs.lane === 's';
      for (let level = from; level < galleries[galleries.length - 1]; level++) {
        const across2 = { n: inner.z0 + FLIGHT.wide / 2, s: inner.z1 - FLIGHT.wide / 2, e: inner.x1 - FLIGHT.wide / 2, w: inner.x0 + FLIGHT.wide / 2 }[stairs.lane];
        const along = (by: number) => (isAlongX ? area.x0 + by : area.z1 - by);
        const lane: [number, number] = [across2 - FLIGHT.wide / 2, across2 + FLIGHT.wide / 2];
        const [near, far]: Way[] = isAlongX ? ['w', 'e'] : ['s', 'n'];
        const room2 = (isAlongX ? area.x1 - area.x0 : area.z1 - area.z0) - GALLERY;
        const platform = (by: number, long: number, y: number, isBlind: boolean) => {
          const at = along(by + long / 2);
          const [x, z] = isAlongX ? [at, across2] : [across2, at];
          b.block('Flagstone floor', x, z, isAlongX ? long : FLIGHT.wide, isAlongX ? FLIGHT.wide : long, y - 0.5, y, { tint, sky, shadow: false });
          b.shape('Carved stone', new THREE.ConeGeometry(1.3, 2.4, 6).rotateX(Math.PI).translate(x, y - 1.7, z), { tint, sky, shadow: false });
          // Rails on the sides that go nowhere.
          const t = PARAPET.thick / 2;
          const outer = across2 + (stairs.lane === 'n' || stairs.lane === 'w' ? 1 : -1) * (FLIGHT.wide / 2 - t);
          const blind = along(by + long - t);
          const [from2, to2] = [across2 - FLIGHT.wide / 2, across2 + FLIGHT.wide / 2];
          if (isAlongX) { b.balustrade(along(by), outer, along(by + long), outer, y, sky); if (isBlind) b.balustrade(blind, from2, blind, to2, y, sky); }
          else { b.balustrade(outer, along(by), outer, along(by + long), y, sky); if (isBlind) b.balustrade(from2, blind, to2, blind, y, sky); }
        };
        const foot = GALLERY + FLIGHT.foot;
        if (level > floor) {
          platform(GALLERY, FLIGHT.foot, level * RISE, false);
          gap(level, near, ...lane);
          gap(level, stairs.lane, along(GALLERY), along(foot));
        }
        const middle = along(foot + FLIGHT.run / 2);
        flight(b, isAlongX ? middle : across2, isAlongX ? across2 : middle, isAlongX ? 'e' : 'n', FLIGHT.wide, FLIGHT.run, level * RISE, sky, true);
        // In a short room the gallery at the far end is all the landing that there is.
        const head = foot + FLIGHT.run;
        const isShort = head + FLIGHT.head > room2 - 1.5;
        const long = isShort ? room2 - head : FLIGHT.head;
        if (long > 0.1) platform(head, long, (level + 1) * RISE, !isShort);
        if (isShort) gap(level + 1, far, ...lane);
        gap(level + 1, stairs.lane, along(head), along(head + long));
      }
    }
    // A bridge from side to side, clear of the stairs.
    const BRIDGE = 3.6;
    const highest = galleries[galleries.length - 1];
    if (highest > floor + (stairs ? 1 : 0) && highest > room.base) {
      for (const isAlongX of b.chance(0.5) ? [true, false] : [false, true]) {
        const long = isAlongX ? area.z1 - area.z0 : area.x1 - area.x0;
        const least = stairs ? ends + 1 + BRIDGE / 2 : long / 2;
        // The upper stairs may run along the wall at its far side.
        const most = long - GALLERY - 1 - BRIDGE / 2 - (stairs?.lane === (isAlongX ? 'n' : 'e') ? FLIGHT.wide : 0);
        if (least > most || (hasPiers && !stairs)) continue;
        // In a room with piers, half way between two rows of them.
        const cell = isAlongX ? cellZ : cellX;
        const by = hasPiers ? (Math.floor(least / cell) + (least % cell > cell / 2 ? 1.5 : 0.5)) * cell : (least + most) / 2;
        if (by > most) continue;
        const at = isAlongX ? area.z1 - by : area.x0 + by;
        const [from, to2] = isAlongX ? [inner.x0, inner.x1] : [inner.z0, inner.z1];
        const y = highest * RISE;
        const [x, z] = isAlongX ? [mx, at] : [at, mz];
        const far = to2 - from;
        b.solid(x, z, isAlongX ? far : BRIDGE, isAlongX ? BRIDGE : far, y - 0.6, y);
        const under = [[-far / 2, y], [-far / 2, y - 3.6]];
        for (let k = 1; k < 12; k++) under.push([-far / 2 + (far * k) / 12, y - 3.6 + 2.9 * Math.sin((k / 12) * Math.PI) ** 0.6]);
        under.push([far / 2, y - 3.6], [far / 2, y]);
        const shape = slab(under.map(([p, q]) => new THREE.Vector2(p, q)), BRIDGE).translate(0, 0, -BRIDGE / 2);
        b.shape('Flagstone floor', (isAlongX ? shape : shape.rotateY(Math.PI / 2)).translate(x, 0, z), { tint, sky });
        for (const side of [-1, 1]) {
          const rail = at + side * (BRIDGE - PARAPET.thick) / 2;
          if (isAlongX) b.balustrade(from, rail, to2, rail, y, sky);
          else b.balustrade(rail, from, rail, to2, y, sky);
        }
        for (const side of isAlongX ? ['e', 'w'] as const : ['n', 's'] as const) gap(highest, side, at - BRIDGE / 2 + PARAPET.thick, at + BRIDGE / 2 - PARAPET.thick);
        break;
      }
    }
    galleries.forEach((level, k) => {
      const y = level * RISE;
      const below = (k ? galleries[k - 1] : floor) * RISE;
      const strip = (one: Area) => slabAt('Flagstone floor', one, y, 0.5, tint, sky, sky * 0.7);
      for (let i = room.i0; i < room.i1; i++) for (const [p, q] of [[area.z0, inner.z0], [inner.z1, area.z1]]) strip({ x0: xAt(i), x1: xAt(i + 1), z0: p, z1: q });
      for (let j = room.j0; j < room.j1; j++) for (const [p, q] of [[area.x0, inner.x0], [inner.x1, area.x1]]) strip({ x0: p, x1: q, z0: Math.max(inner.z0, zAt(j + 1)), z1: Math.min(inner.z1, zAt(j)) });
      for (const side of ['n', 's', 'e', 'w'] as const) {
        const isAlongX = side === 'n' || side === 's';
        const t = PARAPET.thick / 2;
        const line = { n: inner.z0 - t, s: inner.z1 + t, e: inner.x1 + t, w: inner.x0 - t }[side];
        const [from, to2] = isAlongX ? [inner.x0, inner.x1] : [inner.z0, inner.z1];
        let last = from;
        for (const [p, q] of [...(gaps.get(`${level} ${side}`) ?? []).sort((one, other) => one[0] - other[0]), [to2, to2]]) {
          if (p > last) { if (isAlongX) b.balustrade(last, line, p, line, y, sky); else b.balustrade(line, last, line, p, y, sky); }
          last = Math.max(last, q);
        }
        // Columns under it, with arches from each to the next.
        const stands = [from - t, ...(isAlongX ? Array.from({ length: room.i1 - room.i0 - 1 }, (_, n) => xAt(room.i0 + 1 + n)) : Array.from({ length: room.j1 - room.j0 - 1 }, (_, n) => zAt(room.j1 - 1 - n))), to2 + t];
        stands.forEach((at, n) => {
          if (n || isAlongX) if (n < stands.length - 1 || isAlongX) b.column(isAlongX ? at : line, isAlongX ? line : at, below, y - 0.5, 1.15, sky);
          if (!n) return;
          const long = at - stands[n - 1];
          const drop = Math.min(2.2, long * 0.35);
          const points = [new THREE.Vector2(-long / 2, 0), new THREE.Vector2(-long / 2, -drop)];
          for (let p = 0; p <= 8; p++) points.push(new THREE.Vector2((p / 4 - 1) * (long / 2 - 0.3), -drop + (drop - 0.15) * pointed(Math.abs(p / 4 - 1))));
          points.push(new THREE.Vector2(long / 2, -drop), new THREE.Vector2(long / 2, 0));
          const arch = slab(points, 0.4).translate(0, y - 0.5, -0.2);
          const middle = (at + stands[n - 1]) / 2;
          b.shape('Carved stone', isAlongX ? arch.translate(middle, 0, line) : arch.rotateY(Math.PI / 2).translate(line, 0, middle), { tint, sky, shadow: false });
        });
      }
    });
  }

  // ---------------------------------------------------------------- walls, doors and windows
  const broadIn = new Set(rooms.filter(() => b.chance(0.4)));
  const highestOf = new Map<string, { lo: number; hi: number }>();
  for (const { isAlongX, i, j, a, b: c, doors } of edges) {
    // What it stands on, along the sides of the bridge.
    if (!isAlongX && (!a || !c)) b.block('Rubble wall', xAt(i), zAt(j + 0.5), THICK, cellZ, CASTLE_DEEP, (a ?? c)!.floor * RISE, { shadow: false });
    const beyond = isAlongX ? outside[j ? 1 : 0] : (a ?? c)!.base;
    const isFront = isAlongX && (!a || !c);
    const thick = isFront ? FRONT : THICK;
    const long = isAlongX ? cellX : cellZ;
    const [x, z] = isAlongX ? [xAt(i + 0.5), zAt(j)] : [xAt(i), zAt(j + 0.5)];
    const both = [a, c];
    const lo = Math.min(...both.map((room) => room?.floor ?? beyond));
    const roofed = both.map((room) => (!room ? CURTAIN + beyond : Math.max(room.top, ...levelsOf(room).map((level) => (level < room.top || room.kind === 'court' ? (level > room.floor ? level + 1 : level) : level)))));
    const hi = Math.max(1 + Math.min(...both.map((room) => room?.base ?? beyond)), ...roofed);
    // On which side the first room is: towards the start, or towards -x.
    const skyOf = (level: number): Sky => {
      const [p, q] = both.map((room) => (isOpenAt(room, level) ? 1 : skyIn(room)));
      return (_y, nx, _ny, nz) => { const to2 = isAlongX ? nz : -nx; return to2 > 0.5 ? p : to2 < -0.5 ? q : (p + q) / 2; };
    };
    const spaceOver = (level: number) => both.every((room) => !walksAt(room, level) && (!room || room.kind === 'court' || level < room.top));
    const isWindowed = (level: number) => !doors.includes(level) && both.some((room) => isOpenAt(room, level)) && both.some((room) => room && level >= room.floor && !isOpenAt(room, level)) && level >= Math.min(...both.map((room) => room?.base ?? beyond));
    const torch = (n: number, aside: number, y: number) => {
      const off = (n ? -1 : 1) * (thick / 2 + 0.35);
      const [fx, fz] = isAlongX ? [x + aside, z + off] : [x - off, z + aside];
      b.shape('Wrought iron', new THREE.ConeGeometry(0.16, 0.5, 6).rotateX(Math.PI).translate(fx, y + 2.5, fz), { tint: [0.4, 0.4, 0.45], isFine: true, shadow: false });
      b.flames.push({ x: fx, y: y + 2.85, z: fz, size: 0.34 });
    };
    const windowed = both.find((room) => room && room.kind !== 'court');
    for (let level = lo; level < hi;) {
      const [y0, sky] = [level * RISE, skyOf(level)];
      const isSame = (other: number) => both.every((room) => isOpenAt(room, other) === isOpenAt(room, level));
      let many = 1;
      if (doors.includes(level)) {
        const isTall = level + 1 < hi && !doors.includes(level + 1) && isSame(level + 1) && spaceOver(level + 1) && (isFront || b.chance(0.75));
        if (isTall) many = 2;
        const door = { along: 0, width: Math.min(isFront && level === beyond ? 7 : isFront ? 3.4 : isTall ? 5.6 : 4.4, long - 3.4), height: isTall ? (isFront ? 11 : 9.6) : 5 };
        b.wall(x, z, isAlongX, long, y0, many * RISE, thick, [door], sky);
        b.surround(x, z, isAlongX, 0, y0, door.width, door.height, thick + 0.24, sky, 0.34);
        // A torch on one side of it or both.
        both.forEach((room, n) => { if ((walksAt(room, level) || (!room && level === beyond)) && b.chance(room && room.kind !== 'court' ? 0.8 : 0.4)) torch(n, (b.chance(0.5) ? 1 : -1) * (door.width / 2 + 0.9), y0); });
      } else if (isWindowed(level)) {
        // One tall window, up to where a floor or a roof comes.
        while (level + many < hi && many < 3 && isWindowed(level + many) && isSame(level + many) && !walksAt(windowed, level + many)) many++;
        // Two lancets, or one broad window with tracery.
        const isBroad = many > 1 && (windowed?.kind === 'great' || windowed?.kind === 'church' || broadIn.has(windowed!));
        const shape = isBroad ? (many > 2 ? 'great' : 'wide') : many > 2 ? 'tall' : many > 1 ? 'mid' : 'short';
        const high = many * RISE - 2.6;
        const at = isBroad ? [0] : isFront ? [-1.7, 1.7] : [-long / 4, long / 4];
        b.wall(x, z, isAlongX, long, y0, many * RISE, thick, [], sky, at.map((along) => ({ along, width: high / TALL[shape], height: high, sill: 1.5, picture: b.pick(WINDOWS[shape]) })));
      } else {
        while (level + many < hi && !doors.includes(level + many) && !isWindowed(level + many) && isSame(level + many)) many++;
        b.wall(x, z, isAlongX, long, y0, many * RISE, thick, [], sky);
        // Cellars have no windows, and few doors.
        both.forEach((room, n) => {
          if (!room || room.kind === 'court') return;
          if (walksAt(room, level)) { if (b.chance(level < room.base ? 0.6 : 0.3)) torch(n, 0, y0); }
          // Its holders' banners hang high in its halls.
          else if (many > 0 && level + many <= room.top && b.chance(0.5)) {
            const off = (n ? -1 : 1) * (thick / 2 + 0.05);
            b.banner(isAlongX ? x : x - off, y0 + 4.6, isAlongX ? z + off : z, isAlongX ? (n ? Math.PI : 0) : (n ? Math.PI / 2 : -Math.PI / 2), 2, 4.6, banners, Math.min(1, skyIn(room) * 1.5));
          }
        });
      }
      level += many;
    }
    for (const [p, q] of isAlongX ? [[i, j], [i + 1, j]] : [[i, j], [i, j + 1]]) {
      const old = highestOf.get(`${p} ${q}`);
      highestOf.set(`${p} ${q}`, { lo: Math.min(lo, old?.lo ?? lo), hi: Math.max(hi, old?.hi ?? hi) });
    }
    // Its top: a parapet, or teeth, with a string of stone below.
    const y = hi * RISE;
    const put = (shape: THREE.BufferGeometry) => (isAlongX ? shape : shape.rotateY(Math.PI / 2)).translate(x, 0, z);
    // From one terrace to the next there is a way through it.
    const isParted = doors.includes(hi);
    const side = (long - TERRACE_GATE) / 2;
    for (const [at, broad] of isParted ? [[-(long - side) / 2, side], [(long - side) / 2, side]] : [[0, long]]) {
      b.block('Ashlar wall', isAlongX ? x + at : x, isAlongX ? z : z + at, isAlongX ? broad : thick, isAlongX ? thick : broad, y, y + 1.1);
      b.shape('Carved stone', put(box(broad, 0.4, thick + 0.5, isAlongX ? at : -at, y - 0.1, 0)), { shadow: false });
    }
    for (const at of spread(-long / 2 + 1.2, long / 2 - 1.2, 2.6)) if (!isParted || Math.abs(at) > TERRACE_GATE / 2 + 0.65) b.shape('Ashlar wall', put(box(1.3, 0.9, thick, at, y + 1.55, 0)), { isFine: hi < 4 });
    if (isFront) for (const level of [2.2, 3.9]) b.shape('Carved stone', put(box(long, 0.5, thick + 0.7, 0, (level + beyond) * RISE, 0)), { shadow: false });
  }
  // A post wherever walls meet or go on.
  for (const [key, { lo, hi }] of highestOf) {
    const [i, j] = key.split(' ').map(Number);
    const isFront = j === 0 || j === rows;
    const thick = (isFront ? FRONT : THICK) + 0.5;
    const isSide = i === 0 || i === across;
    const isByCourt = rooms.some((room) => room.kind === 'court' && i >= room.i0 && i <= room.i1 && j >= room.j0 && j <= room.j1);
    b.block('Ashlar wall', xAt(i), zAt(j), thick, thick, lo * RISE, hi * RISE + 1.4, {
      shadow: false,
      sky: (y, nx, _ny, nz) => (y > hi * RISE || (isSide && nx * (i ? 1 : -1) > 0.5) || (isFront && nz * (j ? -1 : 1) > 0.5) ? 1 : isByCourt ? 0.6 : 0.2),
    });
    if (hi > 2) b.shape('Carved stone', new THREE.ConeGeometry(thick * 0.75, 3, 4).rotateY(Math.PI / 4).translate(xAt(i), hi * RISE + 2.9, zAt(j)));
  }

  // ---------------------------------------------------------------- what is seen from far off
  for (const j of Array.from({ length: parts + 1 }, (_, k) => k * ROWS_EACH)) for (const side of [-1, 1]) {
    const size = j % rows ? 3.6 : 5;
    const x = side * (half + size * 0.45);
    const by = j === rows ? step * RISE : 0;
    const foot = CASTLE_DEEP + 1;
    tower(b, x, zAt(j), size, foot, b.between(50, 60) + by - (j % rows ? 8 : 0), size * 4);
    b.shape('Ashlar wall', octagon(x, zAt(j), 0.2, size, foot - 15, foot), { shadow: false });
  }
  // Half a tower on the front between the gates, and banners.
  for (let i = 1; i < across; i++) for (const j of [0, rows]) {
    const at = zAt(j);
    const y = outside[j ? 1 : 0] * RISE;
    tower(b, xAt(i), at, 2.1, y, y + (i === Math.floor(across / 2) ? 46 : 36), 9);
    const side = j ? -1 : 1;
    b.banner(xAt(i), y + 21.5, at + side * 2.3, j ? Math.PI : 0, 2.6, 6.6, banners, 1);
    b.flames.push({ x: xAt(i), y: y + 4.6, z: at + side * 2.6, size: 0.42 });
  }
  for (const room of rooms) {
    const area = areaOf(room);
    const [w, d] = [area.x1 - area.x0, area.z1 - area.z0];
    const [x, z, y] = [(area.x0 + area.x1) / 2, (area.z0 + area.z1) / 2, room.top * RISE];
    if (room.kind === 'great') {
      furnish(b, chandelier(NAMES_ONLY, { height: metres(3), links: 3.5 }), x, y - 0.9, z, 0.4, 3, skyIn(room));
      tower(b, x, z, Math.min(w, d) * 0.36, y, y + 13, Math.min(w, d) * 0.9, true);
    } else if (room.kind !== 'court' && room.j0 > 0 && room.top - room.base > HIGHEST) {
      // A steep roof along its length.
      const isAlongX = w > d;
      const [span, long] = isAlongX ? [d, w] : [w, d];
      const high = span * 0.5;
      const gable = slab([[-span / 2 + 0.8, 0], [span / 2 - 0.8, 0], [0, high]].map(([p, q]) => new THREE.Vector2(p, q)), long - 1.6).translate(0, y, -long / 2 + 0.8);
      b.shape('Roof slates', (isAlongX ? gable.rotateY(Math.PI / 2) : gable).translate(x, 0, z));
    }
    if (room.kind !== 'church') {
      // A carpet down the middle of some halls.
      if (room.kind === 'hall' && !room.stairs && d > 12 && (room.i1 - room.i0) % 2) for (let j = room.j0; j < room.j1; j++) b.shape('Tapestry', box(3, 0.05, cellZ - 1.5, x, room.floor * RISE + 0.02, zAt(j + 0.5)), { tint: [1, 1, 1], sky: skyIn(room), shadow: false });
      continue;
    }
    // The church has its altar at the far end, pews before it, and a steeple.
    const altar = area.z0 + GALLERY + 4;
    const f = room.floor * RISE;
    const sky = skyIn(room);
    b.block('Carved stone', x, altar, 9, 5, f, f + 0.35, { sky });
    // Larger than in a chapel, for so large a church.
    const LARGE = 1.6;
    furnish(b, holyTable(NAMES_ONLY, { colour: b.pick(['Red', 'Green', 'Violet', 'White']), isPainted: false }), x, f + 0.35, altar - 1.6, 0, LARGE, sky);
    b.solid(x, altar - 0.9, 3.6, 1.5, f + 0.35, f + 1.95);
    for (const side of [-1, 1]) {
      furnish(b, floorCandelabrum(NAMES_ONLY), x + side * 3.4, f + 0.35, altar, 0, 1.3, sky);
      for (let at = altar + 7; at < area.z1 - GALLERY - 3; at += 2.6) {
        furnish(b, pew(NAMES_ONLY), x + side * 3.4, f, at + 0.4, Math.PI, 1.25, sky);
        b.solid(x + side * 3.4, at, 3, 0.9, f, f + 1.1);
      }
    }
    furnish(b, pulpit(NAMES_ONLY), x - 5.6, f, altar + 3.6, 0.5, 1.2, sky);
    b.solid(x - 5.6, altar + 4.4, 1.6, 1.6, f, f + 3);
    furnish(b, font(NAMES_ONLY), x + 5.6, f, altar + 4.4, 0, 1.3, sky);
    b.solid(x + 5.6, altar + 4.4, 1.2, 1.2, f, f + 1.5);
    furnish(b, chandelier(NAMES_ONLY, { height: metres(3), links: 3.5 }), x, y - (room.i1 - room.i0 === 2 ? 1 : 3), (area.z0 + area.z1) / 2, 0.4, 3, sky);
    b.shape('Tapestry', box(2, 0.05, area.z1 - altar - 6, x, f + 0.02, (area.z1 + altar) / 2), { tint: [1, 1, 1], sky, shadow: false });
    const [sx, sz, wide] = [x, area.z1 - 5.6, 9];
    b.block('Ashlar wall', sx, sz, wide, wide, y, y + 22);
    for (const at of [y + 9, y + 22]) b.shape('Carved stone', box(wide + 0.9, 0.8, wide + 0.9, sx, at, sz), { shadow: false });
    // Dark openings for its bells.
    for (const turn of [0, 1, 2, 3]) for (const aside of [-1.9, 1.9]) b.shape('Gilding', box(1.7, 7, 0.2, aside, y + 15, wide / 2).rotateY((turn * Math.PI) / 2).translate(sx, 0, sz), { tint: [0.03, 0.03, 0.04], shadow: false });
    spire(b, sx, sz, wide * 0.46, y + 22.4, 25);
  }

  // ---------------------------------------------------------------- the open ends
  const decks: Solid[] = [];
  for (const end of [0, 1] as const) {
    const [z, y] = [end ? -deepest + PATH / 2 : -PATH / 2, outside[end] * RISE];
    b.block('Rubble wall', 0, z, width, PATH, CASTLE_DEEP, y - 4, { shadow: false });
    // Under the gates.
    b.block('Flagstone floor', 0, z + Math.sign(z + deepest / 2) * -(PATH / 2 + FRONT / 4), width, FRONT / 2, CASTLE_DEEP, y, { shadow: false });
    for (const side of [-1, 1]) b.parapet(side * (half - PARAPET.thick / 2), z + PATH / 2, side * (half - PARAPET.thick / 2), z - PATH / 2, y);
    // Balconies over the gates, for the castle to be defended from: each on a great corbel, which hides whoever climbs up into it.
    const winged = plan.wings[end];
    for (let i = 0; i < across; i++) {
      if (winged.includes(i)) continue;
      const out1 = end ? -1 : 1;
      const [x, top, broad, out] = [xAt(i + 0.5), y + 12.4, Math.min(7.4, cellX - 5), 4.1];
      const at = (end ? -deepest + PATH + FRONT / 2 : -PATH - FRONT / 2) + out1 * (FRONT / 2 + out / 2 - 0.2);
      b.block('Flagstone floor', x, at, broad, out, top - 0.4, top);
      const corbel = slab([[-out / 2, 0], [out / 2 - 0.1, 0], [out / 2 - 0.1, -0.9], [-out / 2 + 0.6, -3.6], [-out / 2, -3.6]].map(([p, q]) => new THREE.Vector2(p, q)), broad - 0.5);
      b.shape('Carved stone', corbel.rotateY((-out1 * Math.PI) / 2).translate(x + (out1 * (broad - 0.5)) / 2, top - 0.4, at));
      const t = PARAPET.thick / 2;
      b.parapet(x - broad / 2, at + out1 * (out / 2 - t), x + broad / 2, at + out1 * (out / 2 - t), top, 0.95);
      for (const side of [-1, 1]) b.parapet(x + side * (broad / 2 - t), at + out / 2, x + side * (broad / 2 - t), at - out / 2, top, 0.95);
      b.lookouts.push({ x0: x - broad / 2, x1: x + broad / 2, z0: at - out / 2, z1: at + out / 2, y: top, isBalcony: true, isRear: end === 1 });
    }
    // The first of each wing, up to the door that it comes out of.
    for (const { x, isRoofed } of wingsOf(plan, width, end)) {
      const [z1, z0] = end ? [z + PATH / 2 + FRONT / 2 + 0.1, z - PATH / 2] : [z + PATH / 2, z - PATH / 2 - FRONT / 2 - 0.1];
      viaduct(b, x, WING, { z1, z0, y1: y + RISE, y0: y + RISE }, () => y, { isRailed: !isRoofed, isRoofed });
      const border = end ? -deepest : 0;
      decks.push({ x0: x - WING / 2, x1: x + WING / 2, y0: y + RISE - 0.9, y1: y + RISE, z0: border - 4 + part * LENGTH, z1: border + 4 + part * LENGTH });
    }
  }
  return { beside: [...b.finish(), ...decks.filter(({ z0, z1 }) => z1 > -LENGTH - 8 && z0 < 8)], deep: CASTLE_DEEP };
}
