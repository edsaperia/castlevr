// One section of the endless bridge, made from its seed: what is solid in it, and its shapes. In metres, in its own space: it
// starts at z = 0 and goes on to z = -`long`, which is forwards, with x = 0 along its middle.
//
// Its first and last few metres are open pavement from side to side, so that any section can follow any other.
import * as Exact from '../exact';
import * as THREE from 'three';
import type { MaterialName } from '../materials/library';
import { deriveSeed } from '../materials/noise';
import type { Solid } from '../maze/solid';
import type { Mason } from '../maze/stone';
import { slab } from '../props/arches';
import { box } from '../props/parts';
import { createRng } from '../rng';
import { Builder, deep, DOWN, middle, PARAPET, PATH, spread, THICK, wide, type Area, type Flame, type Lookout } from './builder';
import { stoneOf } from '../materials/houseStone';
import type { Rgb } from '../maze/plan';
import { landOf } from './lands';
import { basin, bed, isle, KINDS, LEAST, rotundaAt, statue, type Kind } from './places';
import { castleOf, raise, wingsOf } from './raise';
import { rotunda } from './rotunda';
import { dale, heightOn, runOf, sideParapet, spill, steps, viaduct, wing, WING, wingEnds, type Run, type Wing } from './ground';
import { FACTIONS, factionsOf } from './factions';
import { BANNERS, type Spot2 } from './pictures';
import { flight } from './pieces';
import { layoutOf, partOf, RISE, setWidth, type Side } from './layout';
import { wild } from './wild';
import type { Sights } from './sights';

export interface Order {
  seed: number;
  /** Which it is, from 0. */
  number: number;
  width: number;
  /** How wide the bridge is by and large. */
  bridge: number;
  /** The widths of the sections before and after it: 0 for none. */
  before: number;
  after: number;
}
export interface Section {
  solids: Solid[];
  flames: Flame[];
  mason: Mason;
  /** Flowers, by the same lots as the stone, and all of its water, in grid units. */
  flowers: THREE.BufferGeometry[];
  waters: THREE.BufferGeometry[];
  glass: THREE.BufferGeometry[];
  cloth: THREE.BufferGeometry[];
  /** What is solid just over its borders, where that is more than pavement. */
  beside: Solid[];
  /** How much higher it ends than it starts, and how low one can stand in it. */
  climb: number;
  low: number;
  lookouts: Lookout[];
  sights?: Sights;
  nooks: { x: number; y: number; z: number }[];
  groups: ReadonlyMap<string, number[]>;
}


// ---------------------------------------------------------------- the plan of a whole section

/** Cuts an area in two, and those again, with paths between them. */
function cut(b: Builder, area: Area, paths: Area[]): Area[] {
  const SMALLEST = 13;
  const [w, d] = [wide(area), deep(area)];
  const isAcross = w > d;
  const long = Math.max(w, d);
  if (long < SMALLEST * 2 + PATH || (long < 34 && b.chance(0.45))) return [area];
  const at = b.between(SMALLEST, long - SMALLEST - PATH);
  const [from, to] = isAcross ? [area.x0 + at, area.x0 + at + PATH] : [area.z0 + at, area.z0 + at + PATH];
  paths.push(isAcross ? { ...area, x0: from, x1: to } : { ...area, z0: from, z1: to });
  return [isAcross ? { ...area, x1: from } : { ...area, z1: from }, isAcross ? { ...area, x0: to } : { ...area, z0: to }].flatMap((part) => cut(b, part, paths));
}

/** The arches that carry it, down into the clouds, under a strip of it from `x0` to `x1`. */
function body(b: Builder, x0: number, x1: number, top: number, start = 0, long = b.long) {
  const many = Math.max(1, Math.round(long / 36));
  const [half, crown] = [long / many / 2, top - 2.5];
  const PIER = 3.2;
  const points = [[0, top], [0, DOWN], [-PIER, DOWN]];
  for (let n = 0; n < many; n++) {
    const middleAt = -half * (2 * n + 1);
    const reach = half - PIER;
    const high = Math.min(reach * 0.9, 14);
    for (let k = 0; k <= 12; k++) {
      const angle = (k / 12) * Math.PI;
      points.push([middleAt + reach * Exact.cos(angle), crown - high + high * Exact.sin(angle)]);
    }
    if (n < many - 1) points.push([middleAt - half + PIER, DOWN], [middleAt - half - PIER, DOWN]);
  }
  points.push([-long + PIER, DOWN], [-long, DOWN], [-long, top]);
  // Drawn as z against y, and then turned to go across.
  const shape = slab(points.map(([z, y]) => new THREE.Vector2(-z, y)).reverse(), x1 - x0).rotateY(Math.PI / 2).translate(x0, 0, start);
  b.shape('Rubble wall', shape, { shadow: false });
  for (const side of [x0 - 0.25, x1 + 0.25]) b.shape('Carved stone', box(0.7, 0.6, long, side, top + 0.2, start - long / 2), { shadow: false });
}

/** Fills an area with places, and paths between them. */
function fill(b: Builder, area: Area, used: Map<Kind, number>) {
  const paths: Area[] = [];
  if (Math.min(wide(area), deep(area)) < 6) { b.floor('Meadow grass', area); return; }
  if (Math.min(wide(area), deep(area)) < 11) {
    b.floor('Meadow grass', area);
    const isAlongX = wide(area) > deep(area);
    const { x, z } = middle(area);
    for (const at of isAlongX ? spread(area.x0 + 3, area.x1 - 3, 7) : spread(area.z0 + 3, area.z1 - 3, 7)) {
      const [px, pz] = isAlongX ? [at, z] : [x, at];
      if (b.chance(0.4)) bed(b, px, pz); else if (b.chance(0.6)) b.tree(px, pz, 0, b.between(0.8, 1.2)); else statue(b, px, pz, 0, 3);
    }
    return;
  }
  for (const part of cut(b, area, paths)) {
    const fits = KINDS.filter(([kind]) => Math.min(wide(part), deep(part)) >= (LEAST.get(kind) ?? 0)).map(([kind, weight]) => [kind, weight / (1 + 5 * (used.get(kind) ?? 0))] as const);
    let left = b.rng() * fits.reduce((sum, [, weight]) => sum + weight, 0);
    const [kind] = fits.find(([, weight]) => (left -= weight) < 0) ?? fits[0];
    used.set(kind, (used.get(kind) ?? 0) + 1);
    kind(b, part);
  }
  for (const path of paths) {
    b.floor('Flagstone floor', path);
    const { x, z } = middle(path);
    b.lamp(x, z);
  }
}

/** A terrace from side to side: walks round it, others under the walkways that cross it, and places in between. */
function terraceOf(b: Builder, half: number, { z1, z0, y1 }: Run, lanes: readonly { x0: number; x1: number }[], used: Map<Kind, number>) {
  b.lift = y1;
  const WALK = 3;
  const ends = z1 - z0 > 16 ? WALK : 0;
  if (ends) for (const [p, q] of [[z1 - ends, z1], [z0, z0 + ends]]) b.floor('Flagstone floor', { x0: -half, x1: half, z0: p, z1: q });
  const inner = { z0: z0 + ends, z1: z1 - ends };
  let from = -half;
  const strips = [{ x0: -half, x1: -half + PATH }, { x0: half - PATH, x1: half }, ...lanes].sort((p, q) => p.x0 - q.x0);
  for (const { x0, x1 } of strips) {
    if (x0 > from + 0.01) fill(b, { x0: from, x1: x0, ...inner }, used);
    if (x1 > from) b.floor('Flagstone floor', { x0: Math.max(from, x0), x1, ...inner });
    from = Math.max(from, x1);
  }
  for (const side of [-1, 1]) for (const z of spread(z0 + 4, z1 - 4, 20)) if (!lanes.some(({ x0, x1 }) => side * (half - 1) > x0 && side * (half - 1) < x1)) b.lamp(side * (half - 1), z);
  b.lift = 0;
}

/** A piece of open ground: a terrace, stairs and banks between two of them, or a dale. */
interface Piece extends Run { kind: 'terrace' | 'steps' | 'dale'; isFore?: boolean }
/** So much shorter than this, two castles are near enough for their upper floors to be joined over the court between them. */
const JOINED = 60;
/**
 * How the ground goes from one end of a section to the other, and up or down on its way: by a castle, from there outwards. `wings` tells
 * whether any goes out at its start and at its end, and `isEven` whether some of them have to come down to a court without steps in it.
 */
function pieces(b: Builder, climb: number, side: Side | undefined, hasWings: boolean, isEven: boolean): Piece[] {
  // From its near end on, or from the castle; as lengths first.
  const [start, end] = side === 'before' ? [climb, 0] : [0, climb];
  const inner = b.long - 2 * PATH;
  let left = inner;
  const found: { kind: Piece['kind']; long: number; from: number; to: number; isFore?: boolean }[] = [];
  const add = (kind: Piece['kind'], long: number, from: number, to: number, isFore = false) => { if (long > 0.01) { found.push({ kind, long, from, to, isFore }); left -= long; } };
  let at = start;
  if (side === 'both' && b.long < JOINED) {
    // A court between two castles, a little sunk now and then.
    const deep = !isEven && inner > 30 && b.chance(0.6) ? 3 : 0;
    add('steps', runOf(0, deep), 0, -deep);
    add('terrace', inner - 2 * runOf(0, deep), -deep, -deep, true);
    add('steps', left, -deep, 0);
  } else if (side === 'both') {
    // One comes down from the one castle, and goes up to the other.
    const ways = [[3, 3], [3, 0], [0, 3], [0, 0]].map(([p, q]) => {
      const [low, high] = [-p, climb - q];
      return { low, high, rest: inner - runOf(0, low) - runOf(high, climb), over: runOf(low, high) };
    }).filter(({ rest, over }, k) => k === 3 || (rest - over) / 2 >= 27);
    const { low, high, rest, over } = b.pick(ways);
    const isDale = rest - 2 * 27 >= 24 && Math.abs(high - low) <= 7.5;
    const fore = isDale ? Math.min(31, (rest - 24) / 2) : (rest - over) / 2;
    add('steps', runOf(0, low), 0, low);
    add('terrace', fore, low, low, true);
    if (isDale) add('dale', rest - 2 * fore, low, high); else add('steps', over, low, high);
    add('terrace', fore, high, high, true);
    add('steps', left, high, climb);
  } else if (side) {
    // One comes up to a castle by its own stairs, more often than not.
    const fore = start - b.pick([0, 3, 3, 3]);
    const long = hasWings ? Math.min(31, inner * 0.5) : 22;
    const rest = left - runOf(start, fore) - long;
    add('steps', runOf(start, fore), start, fore);
    // Its wings may lead straight on to higher ground.
    const seconds = [6, 6, 4.5, 3, -3, -4.5, -6].map((by) => start + by).filter((y) => runOf(fore, y) + runOf(y, end) <= rest - 12);
    if (Math.abs(end - fore) <= 7.5 && (b.chance(0.45) || !seconds.length)) {
      add('terrace', long, fore, fore, true);
      add('dale', left, fore, end);
    } else if (seconds.length) {
      const second = b.pick(seconds);
      add('terrace', long, fore, fore, true);
      add('steps', runOf(fore, second), fore, second);
      add('terrace', left - runOf(second, end), second, second);
      add('steps', left, second, end);
    } else {
      const down = runOf(fore, end);
      add('terrace', left - down, fore, fore, true);
      add('steps', left, fore, end);
    }
    if (side === 'before') found.reverse().forEach((one) => { [one.from, one.to] = [one.to, one.from]; });
  } else if (Math.abs(climb) <= 9 && b.chance(0.45)) add('dale', left, 0, climb);
  else {
    const most = Math.min(28, inner * 0.44);
    const pairs = [-6, -3, 0, 3, 6].flatMap((p) => [-6, -3, 0, 3, 6].map((q) => [p, p + q] as const)).filter(([p, q]) => (p || q) && p !== q && runOf(0, p) + runOf(p, q) + runOf(q, climb) <= most);
    const [p, q] = pairs.length ? b.pick(pairs) : [climb / 2, climb];
    const long = (left - runOf(0, p) - runOf(p, q) - runOf(q, climb)) / 2;
    add('steps', runOf(0, p), at, p);
    add('terrace', long, p, p);
    add('steps', runOf(p, q), p, q);
    add('terrace', long, q, q);
    at = q;
    add('steps', left, at, climb);
  }
  let z = -PATH;
  return found.map(({ kind, long, from, to, isFore }) => ({ kind, isFore, z1: z, z0: (z -= long), y1: from, y0: to }));
}

/** So broad are the strips that ground is parted in at least, each with heights and places of its own; and so long, for that to be worth it. */
const STRIPS = { broad: 24, long: 22 };
interface Strip { x0: number; x1: number; runs: Piece[] }
/** Parts the ground between two places, from one height to another, in strips side by side. They meet at both ends, and now and then on the way. */
function stripsOf(b: Builder, half: number, { z1, z0, y1, y0 }: Run): Strip[] {
  const many = Math.min(4, Math.floor((2 * half) / STRIPS.broad));
  if (many < 2 || z1 - z0 < STRIPS.long) return [];
  // Of different breadths.
  const shares = Array.from({ length: many }, () => b.between(0.6, 1.4));
  const all = shares.reduce((sum, one) => sum + one, 0);
  const spare = 2 * half - many * STRIPS.broad * 0.75;
  let x = -half;
  let last = NaN;
  return shares.map((share, k) => {
    const x0 = x;
    x = k === many - 1 ? half : Math.round(x + STRIPS.broad * 0.75 + (spare * share) / all);
    const long = z1 - z0;
    const could = [-6, -4.5, -3, 0, 3, 4.5, 6].flatMap((p) => [y1 + p, y0 + p]).filter((y, n, list) => list.indexOf(y) === n && runOf(y1, y) + runOf(y, y0) <= long - 9 && Math.abs(y - last) > 1.2);
    const y = could.length ? b.pick(could) : y1;
    last = y;
    // Its stairs are not in line with those beside it, where there is room for that.
    const [up, down] = [runOf(y1, y), runOf(y, y0)];
    const left = long - up - down;
    const lead = left > 24 ? b.pick([0, 0, left * 0.3]) : 0;
    const tail = left - lead > 24 ? b.pick([0, 0, (left - lead) * 0.35]) : 0;
    const runs: Piece[] = [];
    let z = z1;
    const add = (kind: Piece['kind'], by: number, from: number, to: number) => { if (by > 0.01) runs.push({ kind, z1: z, z0: (z -= by), y1: from, y0: to }); };
    // On the level there is only the one terrace.
    if (up < 0.01 && down < 0.01) add('terrace', long, y, y);
    else {
      add('terrace', up > 0.01 ? lead : 0, y1, y1);
      add('steps', up, y1, y);
      add('terrace', left - (up > 0.01 ? lead : 0) - (down > 0.01 ? tail : 0), y, y);
      add('steps', down, y, y0);
      add('terrace', down > 0.01 ? tail : 0, y0, y0);
    }
    return { x0, x1: x, runs };
  });
}

/** Open ground, from 0 at its start to `climb` at its end, with the wings of the castles beside it, at its start and at its end. It gives how low it goes. */
function land(b: Builder, width: number, climb: number, side: Side | undefined, [near, far]: readonly [readonly Wing[], readonly Wing[]], beside: Solid[]): number {
  const half = width / 2;
  const { long: whole } = b;
  // Those of two castles near each other meet, and the others come down by stairs.
  const isJoined = side === 'both' && whole < JOINED;
  const meets = (one: Wing) => isJoined && [near, far].every((list) => list.some(({ x }) => Math.abs(x - one.x) < 0.1));
  const planned = pieces(b, climb, side, near.length + far.length > 0, [...near, ...far].some((one) => !meets(one)));
  // What lies beyond the terraces before castles is parted in strips, more often than not.
  const fores = planned.flatMap(({ isFore }, k) => (isFore ? [k] : []));
  const [first, past] = !side ? [0, planned.length] : side === 'after' ? [fores[0] + 1, planned.length] : side === 'before' ? [0, fores[0]] : fores.length > 1 ? [fores[0] + 1, fores[1]] : [0, 0];
  const parted = planned.slice(first, past);
  const strips = parted.length && b.chance(parted.some(({ kind }) => kind === 'dale') ? 0.6 : 0.9) ? stripsOf(b, half, { z1: parted[0].z1, z0: parted[parted.length - 1].z0, y1: parted[0].y1, y0: parted[parted.length - 1].y0 }) : [];
  const all = strips.length ? [...planned.slice(0, first), ...planned.slice(past)] : planned;
  const low = Math.min(0, climb, ...[...all, ...strips.flatMap(({ runs }) => runs)].flatMap(({ kind, y1, y0 }) => { const least = Math.min(y1, y0); return kind === 'dale' ? [least - 6] : [least]; }));
  const bottom = low - THICK;
  const groundAt = (z: number) => { const one = all.find((run) => z <= run.z1 && z >= run.z0); return one ? heightOn(one, z) : z > -whole / 2 ? 0 : climb; };
  // The walkways: out of the castle, and over a hollow from one height to the same again.
  const lanes: { x0: number; x1: number; from: number; to: number; isHead: boolean }[] = [];
  const HALF = 3.5;
  for (const [wings, way, z, gate, outwards] of [[near, -1, 0, 0, all], [far, 1, -whole, climb, [...all].reverse()]] as const) {
    if (!wings.length) continue;
    const y = gate + RISE;
    const fore = outwards.find(({ isFore }) => isFore)!;
    const next = outwards[outwards.indexOf(fore) + 1];
    // Right on to the next terrace, if that is as high.
    const isMet = side !== 'both' && next?.kind === 'steps' && Math.max(next.y0, next.y1) === y;
    const farOf = (at: number) => Math.abs(at - z);
    for (const one of wings) {
      beside.push({ x0: one.x - WING / 2, x1: one.x + WING / 2, y0: y - 0.9, y1: y, z0: z - 4, z1: z + 4 });
      if (meets(one)) {
        if (way > 0) continue;
        viaduct(b, one.x, WING, { z1: 0, z0: -whole, y1: y, y0: y }, groundAt, { isRailed: !one.isRoofed, isRoofed: one.isRoofed });
        b.lookouts.push({ x0: one.x - WING / 2, x1: one.x + WING / 2, z0: -whole, z1: -whole / 2, y, isBalcony: false, isRear: false });
        lanes.push({ x0: one.x - HALF, x1: one.x + HALF, from: 0, to: -whole, isHead: false });
        continue;
      }
      const foot = fore.y1;
      const room = farOf(way > 0 ? fore.z1 : fore.z0) - 3;
      const long = isMet ? farOf(way > 0 ? next.z1 : next.z0) : Math.max(0, Math.floor((room - wingEnds(0, y - foot)) / 4) * 4);
      wing(b, one, way, z, long, y, groundAt, isMet ? undefined : { foot });
      const reach = isMet ? long : wingEnds(long, y - foot);
      const [p, q] = [z, z + way * reach];
      lanes.push({ x0: one.x - HALF, x1: one.x + HALF, from: Math.max(p, q), to: Math.min(p, q), isHead: isMet });
    }
  }
  all.forEach((one, k) => {
    const [before, after] = [all[k - 1], all[k + 1]];
    if (one.kind !== 'terrace' || one.isFore || !before || !after || before.kind !== 'steps' || after.kind !== 'steps' || before.y1 !== after.y0 || before.y1 < one.y1 + 4.4) return;
    for (const x of half > 21 ? [-half * 0.42, half * 0.42] : [0]) {
      const run = { z1: before.z1, z0: after.z0, y1: before.y1, y0: after.y0 };
      viaduct(b, x, 5, run, groundAt);
      lanes.push({ x0: x - HALF, x1: x + HALF, from: run.z1, to: run.z0, isHead: true });
    }
  });
  const used = new Map<Kind, number>();
  const gaps: Record<-1 | 1, [number, number][]> = { [-1]: [], 1: [] };
  for (const one of all) {
    const crossed = lanes.filter(({ from, to }) => from > one.z0 + 0.1 && to < one.z1 - 0.1);
    const least = Math.min(one.y1, one.y0);
    if (one.kind === 'dale') { dale(b, half, one, bottom, gaps); continue; }
    // What it stands on, to be seen from the sides.
    if (least - THICK > bottom + 0.05) b.shape('Rubble wall', box(width, least - THICK - bottom, one.z1 - one.z0, 0, (least - THICK + bottom) / 2, (one.z0 + one.z1) / 2), { shadow: false });
    if (one.kind === 'steps') steps(b, half, one, crossed);
    else terraceOf(b, half, one, crossed, used);
    for (const edge of [-1, 1] as const) {
      const crumbled: [number, number][] = [];
      if (one.kind === 'terrace' && one.z1 - one.z0 > 14 && b.chance(0.35)) { const at = -b.between(-one.z1 + 6, -one.z0 - 4); crumbled.push([at - b.between(2, 4), at]); }
      const lane = crossed.find(({ x0, x1 }) => edge * half > x0 && edge * half < x1);
      sideParapet(b, edge * (half - PARAPET.thick / 2), one, groundAt, one.kind === 'terrace', lane ? [] : crumbled);
    }
  }
  const heightIn = ({ runs }: Strip, z: number) => heightOn(runs.find((run) => z <= run.z1 && z >= run.z0) ?? runs[z > runs[0].z1 ? 0 : runs.length - 1], z);
  strips.forEach((strip, k) => {
    const [broad, middleAt] = [strip.x1 - strip.x0, (strip.x0 + strip.x1) / 2];
    b.shift = middleAt;
    for (const run of strip.runs) {
      const least = Math.min(run.y1, run.y0);
      if (least - THICK > bottom + 0.05) b.shape('Rubble wall', box(broad, least - THICK - bottom, run.z1 - run.z0, 0, (least - THICK + bottom) / 2, (run.z0 + run.z1) / 2), { shadow: false });
      if (run.kind === 'steps') steps(b, broad / 2, run, []); else terraceOf(b, broad / 2, run, [], used);
      for (const edge of [-1, 1] as const) {
        const other = strips[k + edge];
        // Nothing is between it and the next where one can walk across, or where that goes up.
        const open: [number, number][] = [];
        if (other) for (let z = run.z1; z > run.z0; z -= 0.5) if (heightOn(run, z - 0.25) - heightIn(other, z - 0.25) < 0.4) { if (open.length && open[open.length - 1][0] === z) open[open.length - 1][0] = z - 0.5; else open.push([z - 0.5, z]); }
        sideParapet(b, edge * (broad / 2 - PARAPET.thick / 2), run, (z) => heightOn(run, z), run.kind === 'terrace', open);
      }
    }
    b.shift = 0;
  });
  for (const [z1, z0, y] of [[0, -PATH, 0], [-whole + PATH, -whole, climb]]) {
    if (y - THICK > bottom + 0.05) b.shape('Rubble wall', box(width, y - THICK - bottom, PATH, 0, (y - THICK + bottom) / 2, (z0 + z1) / 2), { shadow: false });
    for (const edge of [-1, 1]) b.parapet(edge * (half - PARAPET.thick / 2), z1, edge * (half - PARAPET.thick / 2), z0, y);
  }
  return bottom;
}

/** A lake from side to side, that runs over at both, with bridges and islands. */
function lake(b: Builder, width: number, gaps: Record<-1 | 1, [number, number][]>) {
  const half = width / 2;
  const { long: whole } = b;
  const area = { x0: -half, x1: half, z0: -whole + PATH, z1: -PATH };
  basin(b, area, 0);
  const ways = spread(-half + 5, half - 5, 22).filter((_, k, all) => all.length < 3 || k !== all.length || b.chance(0.8));
  for (const at of ways) {
    // Each goes a little to one side half way.
    const aside = Math.max(-half + 2.5, Math.min(half - 2.5, at + b.between(-6, 6)));
    const turn = b.between(area.z0 + 18, area.z1 - 18);
    b.block('Flagstone floor', at, (area.z1 + turn) / 2, 4, area.z1 - turn, -0.6, 0.12, { shadow: false });
    b.block('Flagstone floor', aside, (area.z0 + turn) / 2, 4, turn - area.z0, -0.6, 0.12, { shadow: false });
    b.block('Flagstone floor', (at + aside) / 2, turn, Math.abs(at - aside) + 4, 4, -0.6, 0.121, { shadow: false });
    b.lamp(at + 1.7, (area.z1 + turn) / 2, 0.12);
    b.lamp(aside - 1.7, (area.z0 + turn) / 2, 0.12);
  }
  const cross = b.between(area.z0 + 26, area.z1 - 26);
  // A high walk over it all, with stairs at both ends, and the way across goes under one of its arches.
  const HIGH = 4.2;
  const down = runOf(0, HIGH);
  const x = ways.length > 1 ? (ways[0] + ways[1]) / 2 + (b.chance(0.5) ? 0 : ways[ways.length - 1] - ways[1]) : 0;
  if (ways.length > 1) {
    const long = (Math.min(cross - area.z0, area.z1 - cross) - down - 1) * 2;
    const run = { z1: cross + long / 2, z0: cross - long / 2, y1: HIGH, y0: HIGH };
    // An odd number of arches has one in the middle.
    const bays = Math.floor(long / 6.5 / 2) * 2 + 1;
    run.z1 = cross + bays * 3.25;
    run.z0 = cross - bays * 3.25;
    viaduct(b, x, 4.6, run, () => -0.5);
    for (const side of [1, -1] as const) {
      const [near, end] = side > 0 ? [run.z1, area.z1] : [run.z0, area.z0];
      flight(b, x, near + (side * down) / 2, side > 0 ? 'n' : 's', 4.6, down, 0, 1, false, HIGH);
      const [p, q] = [near + side * down, end];
      if (Math.abs(q - p) > 0.05) b.block('Flagstone floor', x, (p + q) / 2, 4.6, Math.abs(q - p), -0.6, 0.12, { shadow: false });
      b.shape('Ashlar wall', box(4.6, 0.8, down, x, -0.35, near + (side * down) / 2), { shadow: false });
    }
  }
  b.block('Flagstone floor', 0, cross, width - 6, 3, -0.6, 0.11, { shadow: false });
  if (ways.length > 1) for (let k = 0; k + 1 < ways.length; k++) {
    const at = (ways[k] + ways[k + 1]) / 2;
    if (Math.abs(at - x) < 1) continue;
    for (const z of [b.between(area.z0 + 5, area.z0 + 20), b.between(area.z1 - 20, area.z1 - 5)]) {
      if (Math.abs(z - cross) < 6.5) continue;
      if (b.chance(0.3)) rotundaAt(b, at, z, 3, 0.05);
      else isle(b, at, z, b.between(2.4, 4));
    }
  }
  for (const side of [-1, 1] as const) {
    for (const z of [-whole * 0.28, -whole * 0.72]) {
      const [z0, z1] = [z + b.between(-7, -4), z + b.between(4, 7)];
      gaps[side].push([z0, z1]);
      spill(b, side, half, z0, z1);
      b.shape('Carved stone', box(0.45, 0.32, z1 - z0, side * (half - 0.22), -0.33, (z0 + z1) / 2), { shadow: false });
    }
  }
}

/** Narrow bridges side by side over nothing, joined here and there, with islands that hang between them. */
function spans(b: Builder, width: number) {
  const half = width / 2;
  const { long: whole } = b;
  const across = b.between(5, 7);
  const ways = spread(-half + across / 2, half - across / 2, 18);
  const links = [b.between(-0.39, -0.25) * whole, b.between(-0.78, -0.61) * whole];
  const court = b.chance(0.7) && ways.length > 2 ? { x: 0, z: -whole / 2, r: Math.min(9, half * 0.4) } : undefined;
  ways.forEach((x, k) => {
    b.floor('Flagstone floor', { x0: x - across / 2, x1: x + across / 2, z0: -whole + PATH, z1: -PATH });
    body(b, x - across / 2, x + across / 2, -THICK);
    for (const side of [-1, 1]) {
      const edgeAt = x + side * (across / 2 - PARAPET.thick / 2);
      const hasNext = side < 0 ? k > 0 : k < ways.length - 1;
      const holes = (hasNext ? links.map((z) => [z - 2.2, z + 2.2]) : []).concat(court && Math.abs(edgeAt) < court.r ? [[court.z - court.r - 0.5, court.z + court.r + 0.5]] : []);
      if (b.chance(0.5)) { const at = b.between(-whole + 6, -10); holes.push([at, at + b.between(2.5, 5)]); }
      let from = -PATH;
      for (const [z0, z1] of holes.sort((p, q) => q[1] - p[1])) {
        if (z1 < from) b.parapet(edgeAt, from, edgeAt, z1);
        from = Math.min(from, z0);
      }
      b.parapet(edgeAt, from, edgeAt, -whole + PATH);
    }
    b.lamp(x + across / 2 - 0.9, -14);
    b.lamp(x - across / 2 + 0.9, -whole * 0.8);
  });
  for (let k = 0; k + 1 < ways.length; k++) {
    for (const z of links) {
      const [x0, x1] = [ways[k] + across / 2, ways[k + 1] - across / 2];
      if (x1 - x0 < 0.2) continue;
      b.block('Flagstone floor', (x0 + x1) / 2, z, x1 - x0, 4.4, -0.7, 0);
      b.parapet(x0, z - 2, x1, z - 2);
      b.parapet(x0, z + 2, x1, z + 2);
    }
    // Something to look at in between, out of reach.
    if (court && Math.abs((ways[k] + ways[k + 1]) / 2) < court.r) continue;
    const x = (ways[k] + ways[k + 1]) / 2;
    const y = b.between(-7, 1);
    b.shape('Rubble wall', new THREE.ConeGeometry(3, 9, 9).rotateX(Math.PI).translate(x, y - 4.5, -whole / 2));
    b.shape('Meadow grass', new THREE.CylinderGeometry(3, 3, 0.4, 9).translate(x, y, -whole / 2), { tint: b.grass });
    b.solid(x, -whole / 2, 4.4, 4.4, y - 0.4, y + 0.2);
    b.tree(x, -whole / 2, y + 0.2, 1.5);
  }
  if (court) {
    b.disc(court.x, court.z, court.r, -0.7, 0.03);
    b.shape('Rubble wall', new THREE.CylinderGeometry(court.r * 0.96, 2, 16, 20).translate(court.x, -8.7, court.z));
    rotundaAt(b, court.x, court.z, court.r - 3.2, 0.03);
  }
}

/** The ground at an end of a section: paved from side to side by a castle, and elsewhere in some places, with grass and trees between them. */
function pavement(b: Builder, half: number, { z0, z1 }: Pick<Area, 'z0' | 'z1'>, isWhole: boolean) {
  if (isWhole) { b.floor('Flagstone floor', { x0: -half, x1: half, z0, z1 }); return; }
  let isPaved = b.chance(0.5);
  for (let x0 = -half; x0 < half;) {
    let x1 = Math.round(x0 + (isPaved ? b.between(5, 10) : b.between(9, 22)));
    if (x1 > half - 5) x1 = half;
    b.floor(isPaved ? 'Flagstone floor' : 'Meadow grass', { x0, x1, z0, z1 });
    if (!isPaved && half > 20) for (const x of spread(x0 + 2, x1 - 2, 6)) if (b.chance(0.35)) b.tree(x, (z0 + z1) / 2, 0, b.between(0.7, 1.1));
    isPaved = !isPaved;
    x0 = x1;
  }
}

export function buildSection({ seed, number, width, bridge, before, after }: Order, spanOf: (name: MaterialName) => number): Section {
  setWidth(bridge);
  const rng = createRng(deriveSeed(seed, `section ${number}`));
  const { stretch, castle: part, side, theme, long: whole, climb } = partOf(seed, number);
  const grounds = landOf(seed, stretch);
  const b = new Builder(rng, stoneOf(grounds.house).carved.light.map((v) => v / 255) as unknown as Rgb, spanOf, grounds.season, whole);
  const half = width / 2;
  const gaps: Record<-1 | 1, [number, number][]> = { [-1]: [], 1: [] };
  // A castle goes on over the borders within it.
  const isByCastle = (other: number) => other < 0 || partOf(seed, other).castle !== undefined || partOf(seed, other).theme === 'rotunda';
  const isPlain = theme !== 'wild' && theme !== 'castle' && theme !== 'rotunda';
  if (isPlain) pavement(b, half, { z0: -PATH, z1: 0 }, theme !== 'land' || isByCastle(number - 1));
  b.lift = climb;
  if (isPlain) pavement(b, half, { z0: -whole, z1: -whole + PATH }, theme !== 'land' || isByCastle(number + 1));
  b.lift = 0;
  const wings = (of: number, end: 0 | 1) => { const { first } = layoutOf(seed).stretch(of); return of ? wingsOf(castleOf(seed, of, width), partOf(seed, first).long, end) : []; };
  let beside: Solid[] = [];
  let low = 0;
  if (part !== undefined) {
    const made = raise(b, seed, stretch, width, factionsOf(seed, number).map((one) => BANNERS[FACTIONS.indexOf(one)]) as unknown as readonly [Spot2, Spot2]);
    beside = made.beside;
    low = made.deep + THICK;
    if (!made.gap) body(b, -half, half, made.deep);
    else {
      const [z1, z0] = made.gap;
      body(b, -half, half, made.deep, 0, -z1);
      body(b, -half, half, made.deep, z0, whole + z0);
    }
  } else if (theme === 'rotunda') {
    rotunda(b, width);
    body(b, -half, half, -THICK, -half, whole - half);
  } else if (theme === 'spans') {
    spans(b, width);
    for (const side of [-1, 1]) for (const [from, to] of [[0, -PATH], [-whole + PATH, -whole]]) b.parapet(side * (half - PARAPET.thick / 2), from, side * (half - PARAPET.thick / 2), to);
    // Along the brinks, but where a bridge starts.
    const t = PARAPET.thick / 2;
    const starts = b.solids.filter(({ y0, y1, z0, z1 }) => y0 === -THICK && y1 === 0 && z1 - z0 > whole / 2).map(({ x0, x1 }) => [x0, x1]).sort((p, q) => p[0] - q[0]);
    for (const z of [-PATH + t, -whole + PATH - t]) for (let k = 0; k + 1 < starts.length; k++) if (starts[k + 1][0] > starts[k][1] + 0.3) b.parapet(starts[k][1], z, starts[k + 1][0], z);
  } else if (theme === 'lake') {
    lake(b, width, gaps);
    body(b, -half, half, -THICK);
    for (const side of [-1, 1] as const) sideParapet(b, side * (half - PARAPET.thick / 2), { z1: 0, z0: -whole, y1: 0, y0: 0 }, () => 0, true, gaps[side]);
  } else if (theme === 'wild') {
    const bottom = wild(b, width, climb);
    low = bottom + THICK;
    body(b, -half, half, bottom);
  } else {
    const near = side === 'after' || side === 'both' ? wings(stretch, 1) : [];
    const far = side === 'before' || side === 'both' ? wings(stretch + 1, 0) : [];
    const bottom = land(b, width, climb, side, [near, far], beside);
    low = bottom + THICK;
    body(b, -half, half, bottom);
  }
  // Where the next one is narrower, there is a brink to stop at.
  for (const [other, z, y] of [[before, -PARAPET.thick / 2, 0], [after, -whole + PARAPET.thick / 2, climb]] as const) {
    if (!other || other >= width) continue;
    for (const side of [-1, 1]) b.parapet(side * (other / 2), z, side * half, z, y);
  }
  return { solids: b.solids, flames: b.flames, mason: b.mason, flowers: b.flowers, waters: b.waters, glass: b.glass, cloth: b.cloth, beside, climb, low, lookouts: b.lookouts, sights: b.sights, nooks: b.nooks, groups: b.groups };
}
