// One section of the endless bridge, made from its seed: what is solid in it, and its shapes. In metres, in its own space: it
// starts at z = 0 and goes on to z = -LENGTH, which is forwards, with x = 0 along its middle.
//
// Its first and last few metres are open pavement from side to side, so that any section can follow any other.
import * as THREE from 'three';
import { HOUSE_NAMES } from '../houses';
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
import { castle, planCastle, wingsOf } from './castle';
import { dale, heightOn, runOf, sideParapet, spill, steps, viaduct, wing, WING, wingEnds, type Run, type Wing } from './ground';
import { flight } from './pieces';
import { besideCastle, climbOf, RISE, stepOf, themeOf } from './rise';
import { CASTLE, castlePart, LENGTH, stretchOf } from './settings';

export interface Order {
  seed: number;
  /** Which it is, from 0. */
  number: number;
  width: number;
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
function body(b: Builder, x0: number, x1: number, top: number) {
  const [half, crown] = [LENGTH / 4, top - 2.5];
  const PIER = 3.2;
  const points = [[0, top], [0, DOWN], [-PIER, DOWN]];
  for (const middleAt of [-half, -3 * half]) {
    const reach = half - PIER;
    const spring = crown - reach * 0.9;
    for (let k = 0; k <= 12; k++) {
      const angle = (k / 12) * Math.PI;
      points.push([middleAt + reach * Math.cos(angle), spring + reach * 0.9 * Math.sin(angle)]);
    }
    if (middleAt === -half) points.push([-2 * half + PIER, DOWN], [-2 * half - PIER, DOWN]);
  }
  points.push([-LENGTH + PIER, DOWN], [-LENGTH, DOWN], [-LENGTH, top]);
  // Drawn as z against y, and then turned to go across.
  const shape = slab(points.map(([z, y]) => new THREE.Vector2(-z, y)).reverse(), x1 - x0).rotateY(Math.PI / 2).translate(x0, 0, 0);
  b.shape('Rubble wall', shape, { shadow: false });
  for (const side of [x0 - 0.25, x1 + 0.25]) b.shape('Carved stone', box(0.7, 0.6, LENGTH, side, top + 0.2, -LENGTH / 2), { shadow: false });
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
/** How the ground goes from one end of a section to the other, and up or down on its way: by a castle, from there outwards. */
function pieces(b: Builder, climb: number, side: 'before' | 'after' | undefined, hasWings: boolean): Piece[] {
  // From its near end on, or from the castle; as lengths first.
  const [start, end] = side === 'before' ? [climb, 0] : [0, climb];
  let left = LENGTH - 2 * PATH;
  const found: { kind: Piece['kind']; long: number; from: number; to: number; isFore?: boolean }[] = [];
  const add = (kind: Piece['kind'], long: number, from: number, to: number, isFore = false) => { if (long > 0.01) { found.push({ kind, long, from, to, isFore }); left -= long; } };
  let at = start;
  if (side) {
    // One comes up to a castle by its own stairs, more often than not.
    const fore = start - b.pick([0, 3, 3, 3]);
    const long = hasWings ? 31 : 22;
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
    const pairs = [-6, -3, 0, 3, 6].flatMap((p) => [-6, -3, 0, 3, 6].map((q) => [p, p + q] as const)).filter(([p, q]) => (p || q) && p !== q && runOf(0, p) + runOf(p, q) + runOf(q, climb) <= 28);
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

/** Open ground, from 0 at its start to `climb` at its end, with the wings of a castle beside it. It gives how low it goes. */
function land(b: Builder, width: number, climb: number, side: 'before' | 'after' | undefined, wings: readonly Wing[], beside: Solid[]): number {
  const half = width / 2;
  const all = pieces(b, climb, side, wings.length > 0);
  const low = Math.min(0, climb, ...all.flatMap(({ kind, y1, y0 }) => { const least = Math.min(y1, y0); return kind === 'dale' ? [least - 6] : [least]; }));
  const bottom = low - THICK;
  const groundAt = (z: number) => { const one = all.find((run) => z <= run.z1 && z >= run.z0); return one ? heightOn(one, z) : z > -LENGTH / 2 ? 0 : climb; };
  // The walkways: out of the castle, and over a hollow from one height to the same again.
  const lanes: { x0: number; x1: number; from: number; to: number; isHead: boolean }[] = [];
  const HALF = 3.5;
  if (side) {
    const way = side === 'before' ? 1 : -1;
    const [z, gate] = side === 'before' ? [-LENGTH, climb] : [0, 0];
    const y = gate + RISE;
    const outwards = side === 'before' ? [...all].reverse() : all;
    const fore = outwards.find(({ isFore }) => isFore)!;
    const next = outwards[outwards.indexOf(fore) + 1];
    // Right on to the next terrace, if that is as high.
    const isMet = next?.kind === 'steps' && Math.max(next.y0, next.y1) === y;
    const farOf = (at: number) => Math.abs(at - z);
    for (const one of wings) {
      const foot = fore.y1;
      const room = farOf(way > 0 ? fore.z1 : fore.z0) - 3;
      const long = isMet ? farOf(way > 0 ? next.z1 : next.z0) : Math.floor((room - wingEnds(0, y - foot)) / 4) * 4;
      wing(b, one, way, z, long, y, groundAt, isMet ? undefined : { foot });
      const far = isMet ? long : wingEnds(long, y - foot);
      const [p, q] = [z, z + way * far];
      lanes.push({ x0: one.x - HALF, x1: one.x + HALF, from: Math.max(p, q), to: Math.min(p, q), isHead: isMet });
      beside.push({ x0: one.x - WING / 2, x1: one.x + WING / 2, y0: y - 0.9, y1: y, z0: z - 4, z1: z + 4 });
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
  for (const [z1, z0, y] of [[0, -PATH, 0], [-LENGTH + PATH, -LENGTH, climb]]) {
    if (y - THICK > bottom + 0.05) b.shape('Rubble wall', box(width, y - THICK - bottom, PATH, 0, (y - THICK + bottom) / 2, (z0 + z1) / 2), { shadow: false });
    for (const edge of [-1, 1]) b.parapet(edge * (half - PARAPET.thick / 2), z1, edge * (half - PARAPET.thick / 2), z0, y);
  }
  return bottom;
}

/** A lake from side to side, that runs over at both, with bridges and islands. */
function lake(b: Builder, width: number, gaps: Record<-1 | 1, [number, number][]>) {
  const half = width / 2;
  const area = { x0: -half, x1: half, z0: -LENGTH + PATH, z1: -PATH };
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
    for (const z of [-20, -52]) {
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
  const across = b.between(5, 7);
  const ways = spread(-half + across / 2, half - across / 2, 18);
  const links = [b.between(-28, -18), b.between(-56, -44)];
  const court = b.chance(0.7) && ways.length > 2 ? { x: 0, z: -LENGTH / 2, r: Math.min(9, half * 0.4) } : undefined;
  ways.forEach((x, k) => {
    b.floor('Flagstone floor', { x0: x - across / 2, x1: x + across / 2, z0: -LENGTH + PATH, z1: -PATH });
    body(b, x - across / 2, x + across / 2, -THICK);
    for (const side of [-1, 1]) {
      const edgeAt = x + side * (across / 2 - PARAPET.thick / 2);
      const hasNext = side < 0 ? k > 0 : k < ways.length - 1;
      const holes = (hasNext ? links.map((z) => [z - 2.2, z + 2.2]) : []).concat(court && Math.abs(edgeAt) < court.r ? [[court.z - court.r - 0.5, court.z + court.r + 0.5]] : []);
      if (b.chance(0.5)) { const at = b.between(-66, -10); holes.push([at, at + b.between(2.5, 5)]); }
      let from = -PATH;
      for (const [z0, z1] of holes.sort((p, q) => q[1] - p[1])) {
        if (z1 < from) b.parapet(edgeAt, from, edgeAt, z1);
        from = Math.min(from, z0);
      }
      b.parapet(edgeAt, from, edgeAt, -LENGTH + PATH);
    }
    b.lamp(x + across / 2 - 0.9, -14);
    b.lamp(x - across / 2 + 0.9, -58);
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
    b.shape('Rubble wall', new THREE.ConeGeometry(3, 9, 9).rotateX(Math.PI).translate(x, y - 4.5, -LENGTH / 2));
    b.shape('Meadow grass', new THREE.CylinderGeometry(3, 3, 0.4, 9).translate(x, y, -LENGTH / 2), { tint: b.grass });
    b.solid(x, -LENGTH / 2, 4.4, 4.4, y - 0.4, y + 0.2);
    b.tree(x, -LENGTH / 2, y + 0.2, 1.5);
  }
  if (court) {
    b.disc(court.x, court.z, court.r, -0.7, 0.03);
    b.shape('Rubble wall', new THREE.CylinderGeometry(court.r * 0.96, 2, 16, 20).translate(court.x, -8.7, court.z));
    rotundaAt(b, court.x, court.z, court.r - 3.2, 0.03);
  }
}

export function buildSection({ seed, number, width, before, after }: Order, spanOf: (name: MaterialName) => number): Section {
  const rng = createRng(deriveSeed(seed, `section ${number}`));
  const stretch = stretchOf(number);
  const grounds = landOf(seed, stretch);
  const b = new Builder(rng, stoneOf(grounds.house).carved.light.map((v) => v / 255) as unknown as Rgb, spanOf, grounds.season);
  const half = width / 2;
  const theme = themeOf(seed, number);
  const climb = climbOf(seed, number);
  const gaps: Record<-1 | 1, [number, number][]> = { [-1]: [], 1: [] };
  const part = castlePart(number);
  // A castle goes on over the borders within it.
  if (!part) b.floor('Flagstone floor', { x0: -half, x1: half, z0: -PATH, z1: 0 });
  b.lift = climb;
  if (part === undefined || part === CASTLE.long - 1) b.floor('Flagstone floor', { x0: -half, x1: half, z0: -LENGTH, z1: -LENGTH + PATH });
  b.lift = 0;
  const planOf = (of: number) => planCastle(createRng(deriveSeed(seed, `castle ${of}`)), width, stepOf(seed, of));
  let beside: Solid[] = [];
  let low = 0;
  if (part !== undefined) {
    const made = castle(b, width, deriveSeed(seed, `castle ${stretch}`), part, HOUSE_NAMES.indexOf(grounds.house), stepOf(seed, stretch));
    beside = made.beside;
    low = made.deep + THICK;
    body(b, -half, half, made.deep);
  } else if (theme === 'spans') {
    spans(b, width);
    for (const side of [-1, 1]) for (const [from, to] of [[0, -PATH], [-LENGTH + PATH, -LENGTH]]) b.parapet(side * (half - PARAPET.thick / 2), from, side * (half - PARAPET.thick / 2), to);
    // Along the brinks, but where a bridge starts.
    const t = PARAPET.thick / 2;
    const starts = b.solids.filter(({ y0, y1, z0, z1 }) => y0 === -THICK && y1 === 0 && z1 - z0 > LENGTH / 2).map(({ x0, x1 }) => [x0, x1]).sort((p, q) => p[0] - q[0]);
    for (const z of [-PATH + t, -LENGTH + PATH - t]) for (let k = 0; k + 1 < starts.length; k++) if (starts[k + 1][0] > starts[k][1] + 0.3) b.parapet(starts[k][1], z, starts[k + 1][0], z);
  } else if (theme === 'lake') {
    lake(b, width, gaps);
    body(b, -half, half, -THICK);
    for (const side of [-1, 1] as const) sideParapet(b, side * (half - PARAPET.thick / 2), { z1: 0, z0: -LENGTH, y1: 0, y0: 0 }, () => 0, true, gaps[side]);
  } else {
    const side = besideCastle(number);
    const wings = side ? wingsOf(planOf(side === 'before' ? stretch + 1 : stretch), width, side === 'before' ? 0 : 1) : [];
    const bottom = land(b, width, climb, side, wings, beside);
    low = bottom + THICK;
    body(b, -half, half, bottom);
  }
  // Where the next one is narrower, there is a brink to stop at.
  for (const [other, z, y] of [[before, -PARAPET.thick / 2, 0], [after, -LENGTH + PARAPET.thick / 2, climb]] as const) {
    if (!other || other >= width) continue;
    for (const side of [-1, 1]) b.parapet(side * (other / 2), z, side * half, z, y);
  }
  if (number === 0) b.wall(0, -0.6, true, width, 0, 9, 1.2, []);
  return { solids: b.solids, flames: b.flames, mason: b.mason, flowers: b.flowers, waters: b.waters, glass: b.glass, cloth: b.cloth, beside, climb, low, lookouts: b.lookouts };
}
