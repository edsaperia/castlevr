// One section of the endless bridge, made from its seed: what is solid in it, and its shapes. In metres, in its own space: it
// starts at z = 0 and goes on to z = -LENGTH, which is forwards, with x = 0 along its middle.
//
// Its first and last few metres are open pavement from side to side, so that any section can follow any other.
import * as THREE from 'three';
import { HOUSE_NAMES } from '../houses';
import type { MaterialName } from '../materials/library';
import { deriveSeed, hash01 } from '../materials/noise';
import type { Solid } from '../maze/solid';
import type { Mason } from '../maze/stone';
import { slab } from '../props/arches';
import { box } from '../props/parts';
import { createRng } from '../rng';
import { Builder, deep, DOWN, middle, PARAPET, PATH, spread, THICK, wide, type Area, type Flame } from './builder';
import { stoneOf } from '../materials/houseStone';
import type { Rgb } from '../maze/plan';
import { landOf } from './lands';
import { basin, isle, KINDS, LEAST, rotundaAt, type Kind } from './places';
import { CASTLE_DEEP, castle } from './castle';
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
  beside?: Solid[];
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

/** The parapets of a side, but for its gaps: some of them where it has crumbled, for whoever is careless. */
function edge(b: Builder, side: number, half: number, gaps: [number, number][]) {
  if (b.chance(0.45)) { const at = -b.between(PATH + 2, LENGTH - PATH - 6); gaps.push([at - b.between(2, 4.5), at]); }
  const x = side * (half - PARAPET.thick / 2);
  let from = 0;
  for (const [z0, z1] of [...gaps].sort((p, q) => q[1] - p[1])) {
    if (z1 < from) b.parapet(x, from, x, z1);
    from = Math.min(from, z0);
  }
  b.parapet(x, from, x, -LENGTH);
}
/** A sheet of water that goes over the side. */
function spill(b: Builder, side: number, half: number, z0: number, z1: number) {
  const down = [[-0.6, -0.12], [0.12, -0.16], [0.5, -0.8], [0.95, -3], [1.6, -9], [2.4, -24], [3.4, -76]];
  const shape = new THREE.PlaneGeometry(1, 1, 8, down.length - 1);
  const places = shape.attributes.position;
  for (let n = 0; n < places.count; n++) {
    const [k, part] = [Math.floor(n / 9), (n % 9) / 8];
    const [out, y] = down[k];
    places.setXYZ(n, side * (half + out), y, z0 + (z1 - z0) * (0.5 + (part - 0.5) * (1 - 0.05 * k)));
  }
  shape.computeVertexNormals();
  b.water(shape);
}

function plain(b: Builder, width: number, gaps: Record<-1 | 1, [number, number][]>) {
  const half = width / 2;
  const paths: Area[] = [];
  // A walk along each side.
  const all = { x0: -half + PATH, x1: half - PATH, z0: -LENGTH + PATH, z1: -PATH };
  paths.push({ ...all, x0: -half, x1: -half + PATH }, { ...all, x0: half - PATH, x1: half });
  const parts = cut(b, all, paths);
  const used = new Map<Kind, number>();
  for (const area of parts) {
    const fits = KINDS.filter(([kind]) => Math.min(wide(area), deep(area)) >= (LEAST.get(kind) ?? 0)).map(([kind, weight]) => [kind, weight / (1 + 5 * (used.get(kind) ?? 0))] as const);
    let left = b.rng() * fits.reduce((sum, [, weight]) => sum + weight, 0);
    const [kind] = fits.find(([, weight]) => (left -= weight) < 0) ?? fits[0];
    used.set(kind, (used.get(kind) ?? 0) + 1);
    kind(b, area);
  }
  for (const path of paths) {
    b.floor('Flagstone floor', path);
    const { x, z } = middle(path);
    if (Math.abs(x) < half - PATH) b.lamp(x, z);
  }
  for (const side of [-1, 1] as const) for (const z of spread(-PATH - 8, -LENGTH + PATH + 8, 22)) b.lamp(side * (half - 1), z);
  void gaps;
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
  const cross = b.between(area.z0 + 14, area.z1 - 14);
  b.block('Flagstone floor', 0, cross, width - 6, 3, -0.6, 0.11, { shadow: false });
  if (ways.length > 1) for (let k = 0; k + 1 < ways.length; k++) {
    const x = (ways[k] + ways[k + 1]) / 2;
    for (const z of [b.between(area.z0 + 5, area.z0 + 20), b.between(area.z1 - 20, area.z1 - 5)]) {
      if (Math.abs(z - cross) < 6.5) continue;
      if (b.chance(0.3)) rotundaAt(b, x, z, 3, 0.05);
      else isle(b, x, z, b.between(2.4, 4));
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

export type Theme = 'plain' | 'lake' | 'spans' | 'castle';
/** What a section is like as a whole. No two of the rarer kinds follow each other. */
export function themeOf(seed: number, number: number): Theme {
  if (castlePart(number) !== undefined) return 'castle';
  const draw = hash01(deriveSeed(seed, 'theme') % 100003, number);
  if (number < 1 || (number > 1 && hash01(deriveSeed(seed, 'theme') % 100003, number - 1) > 0.62)) return 'plain';
  return draw > 0.82 ? 'spans' : draw > 0.62 ? 'lake' : 'plain';
}

export function buildSection({ seed, number, width, before, after }: Order, spanOf: (name: MaterialName) => number): Section {
  const rng = createRng(deriveSeed(seed, `section ${number}`));
  const stretch = stretchOf(number);
  const land = landOf(seed, stretch);
  const b = new Builder(rng, stoneOf(land.house).carved.light.map((v) => v / 255) as unknown as Rgb, spanOf, land.season);
  const half = width / 2;
  const theme = themeOf(seed, number);
  const gaps: Record<-1 | 1, [number, number][]> = { [-1]: [], 1: [] };
  const part = castlePart(number);
  // A castle goes on over the borders within it.
  if (!part) b.floor('Flagstone floor', { x0: -half, x1: half, z0: -PATH, z1: 0 });
  if (part === undefined || part === CASTLE.long - 1) b.floor('Flagstone floor', { x0: -half, x1: half, z0: -LENGTH, z1: -LENGTH + PATH });
  let beside: Solid[] | undefined;
  if (part !== undefined) {
    beside = castle(b, width, deriveSeed(seed, `castle ${stretch}`), part, HOUSE_NAMES.indexOf(land.house));
    body(b, -half, half, CASTLE_DEEP);
  } else if (theme === 'spans') {
    spans(b, width);
    for (const side of [-1, 1]) for (const [from, to] of [[0, -PATH], [-LENGTH + PATH, -LENGTH]]) b.parapet(side * (half - PARAPET.thick / 2), from, side * (half - PARAPET.thick / 2), to);
    // Along the brinks, but where a bridge starts.
    const t = PARAPET.thick / 2;
    const starts = b.solids.filter(({ y0, y1, z0, z1 }) => y0 === -THICK && y1 === 0 && z1 - z0 > LENGTH / 2).map(({ x0, x1 }) => [x0, x1]).sort((p, q) => p[0] - q[0]);
    for (const z of [-PATH + t, -LENGTH + PATH - t]) for (let k = 0; k + 1 < starts.length; k++) if (starts[k + 1][0] > starts[k][1] + 0.3) b.parapet(starts[k][1], z, starts[k + 1][0], z);
  } else {
    (theme === 'lake' ? lake : plain)(b, width, gaps);
    body(b, -half, half, -THICK);
    for (const side of [-1, 1] as const) edge(b, side, half, gaps[side]);
  }
  // Where the next one is narrower, there is a brink to stop at.
  for (const [other, z] of [[before, -PARAPET.thick / 2], [after, -LENGTH + PARAPET.thick / 2]] as const) {
    if (!other || other >= width) continue;
    for (const side of [-1, 1]) b.parapet(side * (other / 2), z, side * half, z);
  }
  if (number === 0) b.wall(0, -0.6, true, width, 0, 9, 1.2, []);
  return { solids: b.solids, flames: b.flames, mason: b.mason, flowers: b.flowers, waters: b.waters, glass: b.glass, cloth: b.cloth, beside };
}
