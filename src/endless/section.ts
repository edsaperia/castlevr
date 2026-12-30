// One section of the endless bridge, made from its seed: what is solid in it, and its shapes. In metres, in its own space: it
// starts at z = 0 and goes on to z = -LENGTH, which is forwards, with x = 0 along its middle.
//
// Its first and last few metres are open pavement from side to side, so that any section can follow any other.
import * as THREE from 'three';
import { fitBench, type GardenModel } from '../gardenFitting';
import type { MaterialName } from '../materials/library';
import { deriveSeed, hash01 } from '../materials/noise';
import type { Rgb } from '../maze/plan';
import type { Solid } from '../maze/solid';
import { Mason } from '../maze/stone';
import { pointedArch, slab } from '../props/arches';
import { gardenShapes } from '../props/garden';
import { box, turned } from '../props/parts';
import { createRng, type Rng } from '../rng';
import { METRES_PER_UNIT, metres } from '../scale';
import { LENGTH, STRETCH } from './settings';

export interface Order {
  seed: number;
  /** Which it is, from 0. */
  number: number;
  width: number;
  /** The widths of the sections before and after it: 0 for none. */
  before: number;
  after: number;
}
export interface Flame { x: number; y: number; z: number; size: number }
export interface Section {
  solids: Solid[];
  flames: Flame[];
  mason: Mason;
  /** Flowers, by the same lots as the stone, and all of its water, in grid units. */
  flowers: THREE.BufferGeometry[];
  waters: THREE.BufferGeometry[];
}

/** An area of the plan: `z0` is the end that is further on. */
interface Area { x0: number; x1: number; z0: number; z1: number }
type Way = 'n' | 'e' | 's' | 'w';

export const PATH = 4;
/** The pavement goes down so far, and what is dug into it no deeper. */
const THICK = 4;
const PARAPET = { high: 1.15, thick: 0.45 };
/** How far down the piers go, into the clouds. */
const DOWN = -78;
const STONES: Rgb[] = [[1, 0.95, 0.86], [0.93, 0.9, 0.95], [1, 0.88, 0.76], [0.86, 0.92, 0.9], [0.98, 0.98, 0.98], [0.94, 0.84, 0.8]];
/** Leaves are pale stone, dyed: near enough, from as near as one gets to them. */
const LEAVES: Rgb[] = [[0.2, 0.36, 0.07], [0.12, 0.28, 0.08], [0.36, 0.42, 0.08], [0.72, 0.4, 0.07], [0.7, 0.24, 0.05], [0.5, 0.09, 0.05]];
const IRON: Rgb = [0.4, 0.4, 0.45];
const VERDIGRIS: Rgb = [0.3, 0.62, 0.5];

const wide = ({ x0, x1 }: Area) => x1 - x0;
const deep = ({ z0, z1 }: Area) => z1 - z0;
const middle = ({ x0, x1, z0, z1 }: Area) => ({ x: (x0 + x1) / 2, z: (z0 + z1) / 2 });
const inset = ({ x0, x1, z0, z1 }: Area, by: number): Area => ({ x0: x0 + by, x1: x1 - by, z0: z0 + by, z1: z1 - by });
/** So many places spread evenly from one end to the other. */
const spread = (from: number, to: number, apart: number) => {
  const many = Math.max(1, Math.round((to - from) / apart));
  return Array.from({ length: many + 1 }, (_, k) => from + ((to - from) * k) / many);
};

class Builder {
  readonly solids: Solid[] = [];
  readonly flames: Flame[] = [];
  readonly flowers: THREE.BufferGeometry[] = [];
  readonly waters: THREE.BufferGeometry[] = [];
  readonly mason: Mason;

  constructor(readonly rng: Rng, readonly tint: Rgb, spans: (name: MaterialName) => number) {
    this.mason = new Mason({ span: spans }, 36);
  }
  between(least: number, most: number) { return least + this.rng() * (most - least); }
  pick<T>(list: readonly T[]): T { return list[Math.floor(this.rng() * list.length)]; }
  chance(share: number) { return this.rng() < share; }

  shape(name: MaterialName, geometry: THREE.BufferGeometry, { tint = this.tint, sky = 1, shadow = true, isFine = false }: { tint?: Rgb; sky?: number; shadow?: boolean; isFine?: boolean } = {}) {
    this.mason.add(isFine ? 'fine' : 'all', name, geometry, tint, sky, shadow);
  }
  solid(x: number, z: number, across: number, along: number, y0: number, y1: number, more: Partial<Solid> = {}) {
    this.solids.push({ x0: x - across / 2, x1: x + across / 2, y0, y1, z0: z - along / 2, z1: z + along / 2, ...more });
  }
  /** A block that is there to be seen and to be run into. */
  block(name: MaterialName, x: number, z: number, across: number, along: number, y0: number, y1: number, look: Parameters<Builder['shape']>[2] = {}) {
    this.shape(name, box(across, y1 - y0, along, x, (y0 + y1) / 2, z), look);
    this.solid(x, z, across, along, y0, y1);
  }
  /** A floor, as thick as the bridge. */
  floor(name: MaterialName, area: Area, y = 0, tint = this.tint, sky = 1) {
    if (wide(area) < 0.05 || deep(area) < 0.05) return;
    const { x, z } = middle(area);
    this.block(name, x, z, wide(area), deep(area), -THICK, y, { tint, sky, shadow: y > 0.5 });
  }
  /** Steps that rise towards `way`, from the middle of their run. */
  stairs(x: number, z: number, way: Way, broad: number, run: number, y0: number, y1: number) {
    const isAlongX = way === 'e' || way === 'w';
    const sign = way === 'e' || way === 's' ? 1 : -1;
    const steps = Math.max(1, Math.round((y1 - y0) / 0.2));
    for (let k = 0; k < steps; k++) {
      const [from, long] = [(k / steps) * run, run * (1 - k / steps)];
      const at = sign * (from + long / 2 - run / 2);
      const top = y0 + ((y1 - y0) * (k + 1)) / steps;
      const high = (y1 - y0) / steps;
      this.shape('Flagstone floor', box(isAlongX ? long : broad, high, isAlongX ? broad : long, x + (isAlongX ? at : 0), top - high / 2, z + (isAlongX ? 0 : at)), { shadow: false });
    }
    this.solid(x, z, isAlongX ? run : broad, isAlongX ? broad : run, y0, y1, { rises: way });
  }
  column(x: number, z: number, y0: number, y1: number, size = 1, sky = 1) {
    const high = y1 - y0;
    this.shape('Carved stone', turned([[0.42 * size, 0], [0.42 * size, 0.2], [0.28 * size, 0.42], [0.23 * size, high - 0.7 * size], [0.42 * size, high - 0.2 * size], [0.42 * size, high]], x, y0, z, 9), { sky });
    this.solid(x, z, 0.5 * size, 0.5 * size, y0, y1);
  }
  /** Something from the castle's gardens, at a size in metres. */
  garden(x: number, z: number, y: number, model: GardenModel, turn = 0, high = model.height, reach = model.width) {
    for (const [name, shape] of gardenShapes({ ...model, width: metres(model.width), height: metres(model.height) })) {
      shape.rotateY(turn).scale(METRES_PER_UNIT, METRES_PER_UNIT, METRES_PER_UNIT).translate(x, y, z);
      if (name === 'Water') this.water(shape);
      else if (name === 'Flowers') this.flowers.push(shape.scale(metres(1), metres(1), metres(1)));
      else this.shape(name, shape, { tint: name === 'Carved stone' ? this.tint : [1, 1, 1] });
    }
    if (high > 0.3) this.solid(x, z, reach, reach, y, y + high);
  }
  water(shape: THREE.BufferGeometry) {
    const own = shape.index ? shape.toNonIndexed() : shape;
    for (const name of Object.keys(own.attributes)) if (name !== 'position' && name !== 'normal') own.deleteAttribute(name);
    this.waters.push(own.scale(metres(1), metres(1), metres(1)));
  }
  pool({ x0, x1, z0, z1 }: Area, y: number) { this.water(new THREE.PlaneGeometry(x1 - x0, z1 - z0).rotateX(-Math.PI / 2).translate((x0 + x1) / 2, y, (z0 + z1) / 2)); }

  tree(x: number, z: number, y: number, size: number, tint: Rgb) {
    const high = 2.6 * size;
    this.shape('Rough timber', new THREE.CylinderGeometry(0.14 * size, 0.26 * size, high + 0.8, 7).translate(x, y + (high + 0.8) / 2, z), { tint: [0.85, 0.75, 0.65] });
    const blobs = 4;
    for (let k = 0; k < blobs; k++) {
      const [angle, out] = [this.between(0, 1) + (k / (blobs - 1)) * 2 * Math.PI, k ? 0.85 * size : 0];
      const r = (k ? this.between(0.85, 1.2) : 1.45) * size;
      const crown = new THREE.IcosahedronGeometry(r, 1);
      const places = crown.attributes.position;
      const seed = Math.floor(this.rng() * 1e6);
      for (let n = 0; n < places.count; n++) {
        const [a, b, c] = [places.getX(n), places.getY(n), places.getZ(n)];
        // Its corners are listed once for each of their triangles, and all have to move alike.
        const swell = 0.86 + 0.28 * hash01(Math.round((a + 2 * b) * 97 / r) + seed, Math.round((c - b) * 89 / r));
        places.setXYZ(n, a * swell, b * swell * 0.85, c * swell);
      }
      crown.computeVertexNormals();
      this.shape('Carved stone', crown.translate(x + out * Math.cos(angle), y + high + (k ? this.between(0.2, 1) : 1.3) * size, z + out * Math.sin(angle)), { tint, sky: 0.9 });
    }
    this.solid(x, z, 0.5 * size, 0.5 * size, y, y + high);
  }
  lamp(x: number, z: number, y = 0) {
    this.shape('Wrought iron', turned([[0.24, 0], [0.2, 0.15], [0.07, 0.35], [0.05, 2.5], [0.2, 2.75], [0.26, 2.95], [0, 2.8]], x, y, z, 7), { tint: IRON });
    this.solid(x, z, 0.3, 0.3, y, y + 2.9);
    this.flames.push({ x, y: y + 3.08, z, size: 0.28 });
  }
  /** A low wall with a coping and posts, from one place to another along x or z. */
  parapet(x0: number, z0: number, x1: number, z1: number, y = 0, high = PARAPET.high) {
    const long = Math.hypot(x1 - x0, z1 - z0);
    if (long < 0.3) return;
    const isAlongX = Math.abs(x1 - x0) > Math.abs(z1 - z0);
    const [x, z, t] = [(x0 + x1) / 2, (z0 + z1) / 2, PARAPET.thick];
    this.block('Ashlar wall', x, z, isAlongX ? long : t, isAlongX ? t : long, y, y + high - 0.15);
    this.shape('Carved stone', box(isAlongX ? long : t + 0.2, 0.15, isAlongX ? t + 0.2 : long, x, y + high - 0.075, z));
    for (const at of spread(0, long, 6)) {
      const [px, pz] = [x0 + ((x1 - x0) * at) / long, z0 + ((z1 - z0) * at) / long];
      this.block('Carved stone', px, pz, t + 0.3, t + 0.3, y, y + high + 0.2);
      this.shape('Carved stone', new THREE.OctahedronGeometry(0.3).translate(px, y + high + 0.45, pz), { isFine: true });
    }
  }
  /** A wall along x or z with pointed openings to walk through, `along` from its middle. */
  wall(x: number, z: number, isAlongX: boolean, long: number, y0: number, high: number, thick: number, openings: readonly { along: number; width: number; height: number }[], sky = 1) {
    const outline = [[-long / 2, 0], [long / 2, 0], [long / 2, high], [-long / 2, high]].map(([a, b]) => new THREE.Vector2(a, b));
    // Its openings start from the ground, so they are part of its outline.
    const steps = [...openings].sort((a, b) => a.along - b.along).flatMap(({ along, width, height }) => {
      const arch = pointedArch(width, height, 5);
      return [arch[0], ...arch.slice(2).reverse(), arch[1]].map((p) => new THREE.Vector2(p.x + along, p.y));
    });
    const shape = slab([outline[0], ...steps, ...outline.slice(1)], thick).translate(0, y0, -thick / 2);
    this.shape('Ashlar wall', (isAlongX ? shape : shape.rotateY(Math.PI / 2)).translate(x, 0, z), { sky });
    const part = (a0: number, a1: number, b0: number) => { if (a1 - a0 > 0.01) this.solid(isAlongX ? x + (a0 + a1) / 2 : x, isAlongX ? z : z + (a0 + a1) / 2, isAlongX ? a1 - a0 : thick, isAlongX ? thick : a1 - a0, y0 + b0, y0 + high); };
    let from = -long / 2;
    // A shape that is turned to lie along z has its right towards -z.
    for (const { along, width, height } of openings.map((one) => ({ ...one, along: isAlongX ? one.along : -one.along })).sort((a, b) => a.along - b.along)) {
      part(from, along - width / 2, 0);
      part(along - width / 2, along + width / 2, height * 0.86);
      from = along + width / 2;
    }
    part(from, long / 2, 0);
  }
  /** A round floor or roof; it is solid as strips. */
  disc(x: number, z: number, radius: number, y0: number, y1: number) {
    this.shape('Flagstone floor', new THREE.CylinderGeometry(radius, radius, y1 - y0, 28).translate(x, (y0 + y1) / 2, z));
    const strips = 7;
    for (let k = 0; k < strips; k++) {
      const at = ((k + 0.5) / strips) * 2 - 1;
      this.solid(x + at * radius, z, (2 * radius) / strips, 2 * radius * Math.sqrt(1 - at * at), y0, y1);
    }
  }
}

// ---------------------------------------------------------------- what can stand in an area of the plan

const GRASS: Rgb = [1, 1, 1];
type Kind = (b: Builder, area: Area) => void;

const bed = (b: Builder, x: number, z: number, y = 0) => b.garden(x, z, y, { kind: 'Flower bed', width: 4, height: 2, design: 'Box', version: Math.floor(b.rng() * 6) }, b.chance(0.5) ? Math.PI / 2 : 0, 0);
const statue = (b: Builder, x: number, z: number, y = 0, tall = 3.6) => b.garden(x, z, y, { kind: 'Statue', width: tall / 2.9, height: tall, design: b.pick(['Queen', 'Knight', 'Pilgrim', 'Angel']) }, b.rng() * 6);
const bench = (b: Builder, x: number, z: number, turn: number, y = 0) => {
  const model = fitBench(1)!;
  b.garden(x, z, y, { ...model, width: model.width * METRES_PER_UNIT, height: model.height * METRES_PER_UNIT }, turn, 0.45, 0.9);
};
const fountain = (b: Builder, x: number, z: number, y: number, width: number) => b.garden(x, z, y, width > 3.6 ? { kind: 'Tiered fountain', width, height: width * 0.6 } : { kind: 'Basin fountain', width, height: width * 0.45 }, 0, 1.3);
const centrepiece = (b: Builder, x: number, z: number, y = 0) => {
  const what = b.rng();
  if (what < 0.4) fountain(b, x, z, y, b.between(4, 6));
  else if (what < 0.75) statue(b, x, z, y, b.between(3.4, 5));
  else b.garden(x, z, y, { kind: 'Well', width: 2, height: 2.7 });
};

/** Beds and knots of box round a centrepiece, in a low hedge with a gap in the middle of each side. */
const garden: Kind = (b, area) => {
  b.floor('Meadow grass', area, 0, GRASS);
  const { x, z } = middle(area);
  const [w, d] = [wide(area) / 2, deep(area) / 2];
  for (const [across, along] of [[w * 2, 2], [2, d * 2]]) b.shape('Gravel', box(across, 0.05, along, x, across === 2 ? 0.005 : 0, z), { tint: [1, 0.95, 0.85], shadow: false });
  centrepiece(b, x, z);
  for (const side of [-1, 1]) {
    for (const end of [-1, 1]) {
      const [across, along] = [w - 2.6, d - 2.6];
      const [hx, hz] = [x + side * (1.9 + across / 2), z + end * (1.9 + along / 2)];
      b.block('Box hedge', hx, z + end * (d - 0.5), across, 0.6, 0, 0.9, { tint: [1, 1, 1] });
      b.block('Box hedge', x + side * (w - 0.5), hz, 0.6, along, 0, 0.9, { tint: [1, 1, 1] });
      if (b.chance(0.35) && Math.min(across, along) > 6) b.garden(hx, hz, 0, { kind: 'Knot garden', width: 5, height: 5, design: b.pick(['Diamond', 'Rings', 'Squares']) }, 0, 0);
      else for (const px of spread(hx - across / 2 + 2.4, hx + across / 2 - 2.4, 6)) for (const pz of spread(hz - along / 2 + 2.4, hz + along / 2 - 2.4, 5)) if (b.chance(0.7)) bed(b, px, pz);
      if (b.chance(0.6)) b.garden(x + side * 2.4, z + end * 2.4, 0, { kind: 'Topiary', width: 1.1, height: 2.4, design: b.pick(['Cone', 'Ball', 'Spiral', 'Tiers']) });
    }
  }
  bench(b, x + w - 1.7, z + 2.2, -Math.PI / 2);
  bench(b, x - w + 1.7, z - 2.2, Math.PI / 2);
};

/** Trees on grass, near each other but never so near that one cannot pass. */
const copse: Kind = (b, area) => {
  b.floor('Meadow grass', area, 0, GRASS);
  const own = b.pick(LEAVES);
  const stood: { x: number; z: number }[] = [];
  const many = (wide(area) * deep(area)) / 34;
  for (let tries = 0; tries < many * 4 && stood.length < Math.min(many, 26); tries++) {
    const at = { x: b.between(area.x0 + 1.5, area.x1 - 1.5), z: b.between(area.z0 + 1.5, area.z1 - 1.5) };
    if (stood.some((other) => Math.hypot(other.x - at.x, other.z - at.z) < 4.2)) continue;
    stood.push(at);
    b.tree(at.x, at.z, 0, b.between(0.9, 1.9), own.map((v) => v * b.between(0.8, 1.15)) as unknown as Rgb);
  }
  const free = { x: b.between(area.x0 + 3, area.x1 - 3), z: b.between(area.z0 + 3, area.z1 - 3) };
  if (stood.every((other) => Math.hypot(other.x - free.x, other.z - free.z) > 2.4)) statue(b, free.x, free.z, 0, 2.6);
};

/** Hedges over head height, with gaps on every side and hardly a dead end. */
const maze: Kind = (b, area) => {
  b.floor('Meadow grass', area, 0, GRASS);
  const [across, along] = [Math.max(3, Math.floor(wide(area) / 3.8)), Math.max(3, Math.floor(deep(area) / 3.8))];
  const [dx, dz] = [wide(area) / across, deep(area) / along];
  const open = new Set<string>();
  const seen = new Set(['0 0']);
  const trail = [[0, 0]];
  while (trail.length) {
    const [i, j] = trail[trail.length - 1];
    const next = [[1, 0], [-1, 0], [0, 1], [0, -1]].map(([p, q]) => [i + p, j + q]).filter(([p, q]) => p >= 0 && q >= 0 && p < across && q < along && !seen.has(`${p} ${q}`));
    if (!next.length) { trail.pop(); continue; }
    const [p, q] = b.pick(next);
    seen.add(`${p} ${q}`);
    open.add(p === i ? `z ${i} ${Math.max(j, q)}` : `x ${Math.max(i, p)} ${j}`);
    trail.push([p, q]);
  }
  const tall = b.between(1.9, 2.5);
  const isGap = (key: string, isEdge: boolean, nth: number) => (isEdge ? nth % 3 === 1 : open.has(key) || b.chance(0.4));
  for (let i = 0; i <= across; i++) for (let j = 0; j < along; j++) if (!isGap(`x ${i} ${j}`, i === 0 || i === across, j)) b.block('Box hedge', Math.min(area.x1 - 0.4, Math.max(area.x0 + 0.4, area.x0 + i * dx)), area.z0 + (j + 0.5) * dz, 0.8, dz + 0.75, 0, tall, { tint: GRASS });
  for (let j = 0; j <= along; j++) for (let i = 0; i < across; i++) if (!isGap(`z ${i} ${j}`, j === 0 || j === along, i)) b.block('Box hedge', area.x0 + (i + 0.5) * dx, Math.min(area.z1 - 0.4, Math.max(area.z0 + 0.4, area.z0 + j * dz)), dx + 0.75, 0.8, 0, tall - 0.02, { tint: GRASS });
  b.garden(area.x0 + (Math.floor(across / 2) + 0.5) * dx, area.z0 + (Math.floor(along / 2) + 0.5) * dz, 0, { kind: 'Sundial', width: 0.9, height: 1.05 });
};

/** A covered walk round a garth, open on both sides. */
const cloister: Kind = (b, area) => {
  const WALK = 3.8;
  const inner = inset(area, WALK);
  b.floor('Meadow grass', inner, 0, GRASS);
  const { x, z } = middle(area);
  const HIGH = 4.4;
  for (const side of [-1, 1]) {
    const [px, pz] = [side < 0 ? area.x0 : inner.x1, side < 0 ? area.z0 : inner.z1];
    for (const strip of [{ x0: px, x1: px + WALK, z0: area.z0, z1: area.z1 }, { x0: inner.x0, x1: inner.x1, z0: pz, z1: pz + WALK }]) {
      b.floor('Chequered tile floor', strip, 0, b.tint, 0.4);
      const at = middle(strip);
      b.block('Flagstone floor', at.x, at.z, wide(strip), deep(strip), HIGH, HIGH + 0.45, { sky: 0.6 });
      b.shape('Roof slates', box(wide(strip) - 0.6, 0.35, deep(strip) - 0.6, at.x, HIGH + 0.6, at.z), { tint: [1, 1, 1], shadow: false });
    }
  }
  for (const [frame, apart] of [[inset(inner, -0.35), 3.4], [inset(area, 0.35), 5]] as const) {
    const [xs, zs] = [spread(frame.x0, frame.x1, apart), spread(frame.z0, frame.z1, apart)];
    for (const px of xs) for (const pz of [frame.z0, frame.z1]) b.column(px, pz, 0, HIGH, 0.9, 0.8);
    for (const pz of zs.slice(1, -1)) for (const px of [frame.x0, frame.x1]) b.column(px, pz, 0, HIGH, 0.9, 0.8);
    // Thin arches from column to column, for the look of it.
    const arch = (px: number, pz: number, isAlongX: boolean, span: number) => {
      const hole = pointedArch(span - 0.5, 1.5, 4);
      const shape = slab([new THREE.Vector2(-span / 2, 0), hole[0], ...hole.slice(2).reverse(), hole[1], new THREE.Vector2(span / 2, 0), new THREE.Vector2(span / 2, 1.7), new THREE.Vector2(-span / 2, 1.7)], 0.35).translate(0, HIGH - 1.7, -0.175);
      b.shape('Carved stone', (isAlongX ? shape : shape.rotateY(Math.PI / 2)).translate(px, 0, pz), { sky: 0.8 });
    };
    for (let k = 1; k < xs.length; k++) for (const pz of [frame.z0, frame.z1]) arch((xs[k] + xs[k - 1]) / 2, pz, true, xs[k] - xs[k - 1]);
    for (let k = 1; k < zs.length; k++) for (const px of [frame.x0, frame.x1]) arch(px, (zs[k] + zs[k - 1]) / 2, false, zs[k] - zs[k - 1]);
  }
  centrepiece(b, x, z);
  for (const [p, q] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) if (Math.min(wide(inner), deep(inner)) > 8) bed(b, x + p * (wide(inner) / 2 - 3), z + q * (deep(inner) / 2 - 2.5));
  for (const side of [-1, 1]) b.lamp(x + side * (wide(inner) / 2 - 0.9), z + side * (deep(inner) / 2 - 0.9));
};

/** A ring of columns under a dome. */
function rotundaAt(b: Builder, x: number, z: number, radius: number, y = 0) {
  b.disc(x, z, radius + 1.1, y, y + 0.22);
  b.disc(x, z, radius + 0.5, y, y + 0.44);
  const [foot, high, many] = [y + 0.44, 4.8 + radius * 0.25, Math.max(6, Math.round(radius * 1.7))];
  for (let k = 0; k < many; k++) {
    const angle = ((k + 0.5) / many) * 2 * Math.PI;
    b.column(x + radius * Math.cos(angle), z + radius * Math.sin(angle), foot, foot + high, 1.15);
  }
  const top = foot + high;
  b.shape('Carved stone', turned([[radius - 0.5, 0], [radius + 0.6, 0], [radius + 0.8, 0.5], [radius + 0.5, 0.9], [radius - 0.5, 0.9], [radius - 0.5, 0]], x, top, z, 28));
  const dome = Array.from({ length: 8 }, (_, k) => { const angle = (k / 7) * (Math.PI / 2); return [radius * 1.02 * Math.cos(angle) + 0.01, 0.9 + radius * 0.85 * Math.sin(angle)] as const; });
  const isGreen = b.chance(0.6);
  b.shape(isGreen ? 'Carved stone' : 'Roof slates', turned(dome, x, top, z, 24), { tint: isGreen ? VERDIGRIS : [1, 1, 1] });
  b.shape('Carved stone', turned([...dome].reverse().map(([r, h]) => [Math.max(0.01, r - 0.25), h - 0.1] as const), x, top, z, 24), { sky: 0.35, shadow: false });
  b.shape('Gilding', new THREE.OctahedronGeometry(0.45).scale(1, 2.2, 1).translate(x, top + 1.4 + radius * 0.85, z), { tint: [1, 1, 1] });
  b.solid(x, z, radius * 1.6, radius * 1.6, top, top + 0.9);
  if (b.chance(0.5)) statue(b, x, z, foot, 3.4);
  else b.garden(x, z, foot, { kind: 'Basin fountain', width: 2.6, height: 1.2 }, 0, 1.2);
}
const rotunda: Kind = (b, area) => {
  b.floor(b.chance(0.5) ? 'Meadow grass' : 'Flagstone floor', area, 0, GRASS);
  const { x, z } = middle(area);
  const radius = Math.min(7, Math.min(wide(area), deep(area)) / 2 - 4);
  rotundaAt(b, x, z, radius);
  for (const [p, q] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) {
    const [cx, cz] = [x + p * (wide(area) / 2 - 2.2), z + q * (deep(area) / 2 - 2.2)];
    if (b.chance(0.5)) b.tree(cx, cz, 0, b.between(0.8, 1.2), b.pick(LEAVES));
    else b.garden(cx, cz, 0, { kind: 'Planter', width: 1.1, height: 1.9, version: Math.floor(b.rng() * 3) });
  }
};

/** A paved court with a fountain, statues, and a row of columns down two of its sides. */
const court: Kind = (b, area) => {
  b.floor(b.chance(0.6) ? 'Chequered tile floor' : 'Flagstone floor', area);
  const { x, z } = middle(area);
  fountain(b, x, z, 0, 6.5);
  const [w, d] = [wide(area) / 2 - 1, deep(area) / 2 - 1];
  const isAlongX = b.chance(0.5);
  for (const side of [-1, 1]) {
    const places = isAlongX ? spread(-w, w, 4).map((at) => [x + at, z + side * d]) : spread(-d, d, 4).map((at) => [x + side * w, z + at]);
    for (const [px, pz] of places) b.column(px, pz, 0, 5.2, 1.2);
    const [[ax, az], [bx, bz]] = [places[0], places[places.length - 1]];
    b.block('Carved stone', (ax + bx) / 2, (az + bz) / 2, bx - ax + 1.1, bz - az + 1.1, 5.2, 6);
    for (const end of [-1, 1]) {
      const [px, pz] = [x + side * w * 0.5, z + end * d * 0.5];
      if (b.chance(0.6)) statue(b, px, pz);
      else b.garden(px, pz, 0, { kind: 'Urn', width: 1, height: 1.7, version: Math.floor(b.rng() * 3) });
    }
    b.lamp(x + side * w * 0.5, z);
  }
};

/** Stairs up the middle of some of its sides, two of them at least, in the order of `sides`. */
const sidesOf = (area: Area, at: Area) => {
  const { x, z } = middle(area);
  return [
    { way: 's' as Way, x, z: (area.z0 + at.z0) / 2, run: at.z0 - area.z0, isAlongX: false },
    { way: 'n' as Way, x, z: (area.z1 + at.z1) / 2, run: area.z1 - at.z1, isAlongX: false },
    { way: 'e' as Way, x: (area.x0 + at.x0) / 2, z, run: at.x0 - area.x0, isAlongX: true },
    { way: 'w' as Way, x: (area.x1 + at.x1) / 2, z, run: area.x1 - at.x1, isAlongX: true },
  ];
};
const BROAD = 6;
const FACES: Readonly<Record<Way, Way>> = { n: 's', s: 'n', e: 'w', w: 'e' };
/** Railings round an area, with a gap for each stair. */
function railed(b: Builder, at: Area, y: number, ways: ReadonlySet<Way>) {
  const { x, z } = middle(at);
  const t = PARAPET.thick / 2;
  for (const [way, edge] of [['s', at.z0 + t], ['n', at.z1 - t]] as const) {
    if (!ways.has(way)) b.parapet(at.x0, edge, at.x1, edge, y);
    else { b.parapet(at.x0, edge, x - BROAD / 2 - 0.3, edge, y); b.parapet(x + BROAD / 2 + 0.3, edge, at.x1, edge, y); }
  }
  for (const [way, edge] of [['e', at.x0 + t], ['w', at.x1 - t]] as const) {
    if (!ways.has(way)) b.parapet(edge, at.z0, edge, at.z1, y);
    else { b.parapet(edge, at.z0, edge, z - BROAD / 2 - 0.3, y); b.parapet(edge, z + BROAD / 2 + 0.3, edge, at.z1, y); }
  }
}
/** A platform to look out from, with broad stairs. */
const terrace: Kind = (b, area) => {
  b.floor('Flagstone floor', area);
  const high = b.pick([2.4, 3.2]);
  const at = inset(area, 5);
  const { x, z } = middle(at);
  b.block('Ashlar wall', x, z, wide(at), deep(at), 0, high - 0.3);
  b.block('Flagstone floor', x, z, wide(at) + 0.3, deep(at) + 0.3, high - 0.3, high);
  const ways = new Set<Way>(['n', 's']);
  for (const way of ['e', 'w'] as const) if (b.chance(0.5)) ways.add(way);
  for (const side of sidesOf(area, at)) if (ways.has(side.way)) b.stairs(side.x, side.z, side.way, BROAD, side.run, 0, high);
  railed(b, at, high, ways);
  if (Math.min(wide(at), deep(at)) > 13) rotundaAt(b, x, z, 3.2, high);
  else statue(b, x, z, high, 4);
  for (const [p, q] of [[-1, -1], [1, 1]]) b.lamp(x + p * (wide(at) / 2 - 1.2), z + q * (deep(at) / 2 - 1.2), high);
};
/** A garden below the pavement, with water in it. */
const sunken: Kind = (b, area) => {
  const low = -2.4;
  const RING = 2.2;
  const pit = inset(area, RING);
  const at = inset(pit, 4);
  for (const side of [-1, 1]) {
    b.floor('Flagstone floor', { x0: side < 0 ? area.x0 : pit.x1, x1: side < 0 ? pit.x0 : area.x1, z0: area.z0, z1: area.z1 });
    b.floor('Flagstone floor', { x0: pit.x0, x1: pit.x1, z0: side < 0 ? area.z0 : pit.z1, z1: side < 0 ? pit.z0 : area.z1 });
  }
  b.floor('Meadow grass', pit, low, GRASS);
  const ways = new Set<Way>(['n', 's', ...(b.chance(0.5) ? ['e' as Way, 'w' as Way] : [])]);
  // Down to the middle is up to the edge.
  for (const side of sidesOf(pit, at)) if (ways.has(side.way)) b.stairs(side.x, side.z, FACES[side.way], BROAD, side.run, low, 0);
  const rim = inset(pit, -PARAPET.thick);
  railed(b, rim, 0, ways);
  const { x, z } = middle(at);
  fountain(b, x, z, low, 6);
  for (const [p, q] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) {
    bed(b, x + p * (wide(at) / 2 - 0.5), z + q * (deep(at) / 2 + 1), low);
    if (b.chance(0.5)) b.tree(x + p * (wide(at) / 2 + 1.5), z + q * (deep(at) / 2 - 1.5), low, 0.9, b.pick(LEAVES));
  }
  b.lamp(x + 4.2, z, low);
};
/** What is left of a hall. */
const ruin: Kind = (b, area) => {
  b.floor(b.chance(0.5) ? 'Meadow grass' : 'Flagstone floor', area, 0, GRASS);
  const { x, z } = middle(area);
  const at = inset(area, 1.5);
  for (const side of [-1, 1]) {
    for (const pz of spread(at.z0 + 1, at.z1 - 1, 4.5)) {
      const state = b.rng();
      if (state < 0.45) b.column(x + side * wide(at) * 0.25, pz, 0, b.between(5, 6.5), 1.5);
      else if (state < 0.85) b.garden(x + side * wide(at) * 0.25, pz, 0, { kind: 'Pillar', width: 1.1, height: 4.6, design: b.pick(['Broken', 'Stump']), version: Math.floor(b.rng() * 3) }, b.rng() * 6, 1.5);
    }
    const long = deep(at) * b.between(0.45, 0.8);
    const count = Math.max(1, Math.floor(long / 5));
    b.wall(x + (side * wide(at)) / 2, z + b.between(-1, 1) * (deep(at) - long) * 0.5, false, long, 0, b.between(5, 8), 0.9, Array.from({ length: count }, (_, k) => ({ along: ((k + 0.5) / count - 0.5) * long, width: 2.8, height: 3.9 })));
  }
  if (b.chance(0.6)) b.tree(x, z + b.between(-3, 3), 0, 1.5, b.pick(LEAVES));
};
/** Shallow water to wade through, with stepping stones. */
const pond: Kind = (b, area) => {
  basin(b, area, 1);
  const { x, z } = middle(area);
  for (const at of spread(area.z0 + 1.6, area.z1 - 1.6, 2.4)) b.block('Flagstone floor', x + b.between(-0.5, 0.5), at, 1.7, 1.5, -0.6, 0.02, { shadow: false });
  if (wide(area) > 16) for (const side of [-1, 1]) if (b.chance(0.7)) isle(b, x + side * wide(area) * 0.29, z + b.between(-3, 3), 2.8);
};
function basin(b: Builder, area: Area, rim: number) {
  const inner = { x0: area.x0 + rim, x1: area.x1 - rim, z0: area.z0 + rim, z1: area.z1 - rim };
  b.floor('Flagstone floor', inner, -0.5, [0.5, 0.6, 0.6]);
  b.pool(inner, -0.14);
  if (!rim) return;
  for (const side of [-1, 1]) {
    b.floor('Carved stone', { x0: side < 0 ? area.x0 : inner.x1, x1: side < 0 ? inner.x0 : area.x1, z0: area.z0, z1: area.z1 });
    b.floor('Carved stone', { x0: inner.x0, x1: inner.x1, z0: side < 0 ? area.z0 : inner.z1, z1: side < 0 ? inner.z0 : area.z1 });
  }
}
function isle(b: Builder, x: number, z: number, radius: number) {
  b.shape('Meadow grass', new THREE.CylinderGeometry(radius * 0.94, radius, 0.6, 14).translate(x, -0.25, z), { tint: GRASS });
  b.solid(x, z, radius * 1.5, radius * 1.5, -0.6, 0.05);
  b.tree(x, z, 0, b.between(0.9, 1.4), b.pick(LEAVES));
}

const KINDS: readonly [Kind, number][] = [[garden, 4], [copse, 3], [maze, 1.2], [cloister, 2], [rotunda, 1.8], [court, 2.2], [terrace, 1.8], [sunken, 1.4], [ruin, 1.6], [pond, 2]];
/** What of it needs more space than the smallest areas have. */
const LEAST = new Map<Kind, number>([[terrace, 19], [sunken, 20], [cloister, 17], [rotunda, 15], [court, 15], [pond, 12]]);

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
    b.shape('Meadow grass', new THREE.CylinderGeometry(3, 3, 0.4, 9).translate(x, y, -LENGTH / 2), { tint: GRASS });
    b.solid(x, -LENGTH / 2, 4.4, 4.4, y - 0.4, y + 0.2);
    b.tree(x, -LENGTH / 2, y + 0.2, 1.5, b.pick(LEAVES));
  }
  if (court) {
    b.disc(court.x, court.z, court.r, -0.7, 0.03);
    b.shape('Rubble wall', new THREE.CylinderGeometry(court.r * 0.96, 2, 16, 20).translate(court.x, -8.7, court.z));
    rotundaAt(b, court.x, court.z, court.r - 3.2, 0.03);
  }
}

/** A gatehouse from side to side, to be seen from far off, with as many arches as there is room for: the border of a faction's land. */
function gate(b: Builder, width: number) {
  const [z, high, thick] = [-2, 24, 3];
  const many = Math.max(2, Math.round(width / 12));
  const each = width / many;
  b.wall(0, z, true, width, 0, high, thick, Array.from({ length: many }, (_, k) => ({ along: (k + 0.5) * each - width / 2, width: Math.min(7.5, each - 4), height: 11.5 })));
  const teeth = (x0: number, x1: number, y: number) => { for (const x of spread(x0, x1, 2.6)) for (const side of [-1, 1]) b.shape('Ashlar wall', box(1.4, 1.5, 0.6, x, y + 0.75, z + side * (thick / 2 + 0.1))); };
  for (const y of [13.2, high - 0.4]) b.shape('Carved stone', box(width, 0.7, thick + 0.8, 0, y, z), { shadow: false });
  teeth(-width / 2 + 1, width / 2 - 1, high);
  const tower = (x: number, at: number, size: number, foot: number, top: number, roof: number) => {
    b.shape('Rubble wall', new THREE.CylinderGeometry(size, size * 1.06, top - foot, 14).translate(x, (foot + top) / 2, at));
    b.shape('Carved stone', new THREE.CylinderGeometry(size * 1.18, size, 1.6, 14).translate(x, top - 0.8, at), { shadow: false });
    b.shape('Roof slates', new THREE.ConeGeometry(size * 1.32, roof, 14).translate(x, top + roof / 2, at), { tint: [1, 1, 1] });
    b.shape('Gilding', new THREE.OctahedronGeometry(0.4).scale(1, 2.6, 1).translate(x, top + roof + 0.8, at), { tint: [1, 1, 1] });
    // Slits, dark as the inside.
    for (let y = Math.max(foot, 0) + 6; y < top - 4; y += 6) for (const side of [-1, 1]) b.shape('Ashlar wall', box(0.4, 1.9, 0.3, x, y, at + side * size), { tint: [0.03, 0.03, 0.04], isFine: true, shadow: false });
    b.solid(x, at, size * 1.8, size * 1.8, foot, top);
  };
  for (let k = 0; k <= many; k++) {
    const x = k * each - width / 2;
    if (k === 0 || k === many) {
      // The great ones stand out over the side, on a foot that runs down to the piers.
      const out = x + Math.sign(x) * 1.6;
      tower(out, z, 4.6, -6, high + 16, 13);
      b.shape('Rubble wall', new THREE.ConeGeometry(4.6 * 1.06, 14, 14).rotateX(Math.PI).translate(out, -13, z), { shadow: false });
      continue;
    }
    // Half a tower on each face, between the arches.
    tower(x, z, 1.9, 0, high + (many % 2 === 0 && k === many / 2 ? 12 : 6), 7);
    for (const side of [-1, 1]) {
      b.shape('Tapestry', box(2, 7.5, 0.08, x, 16, z + side * 2.05), { tint: [1, 1, 1], shadow: false });
      b.flames.push({ x, y: 4.4, z: z + side * 2.3, size: 0.42 });
    }
  }
}

export type Theme = 'plain' | 'lake' | 'spans';
/** What a section is like as a whole. No two of the rarer kinds follow each other. */
export function themeOf(seed: number, number: number): Theme {
  const draw = hash01(deriveSeed(seed, 'theme') % 100003, number);
  if (number < 1 || (number > 1 && hash01(deriveSeed(seed, 'theme') % 100003, number - 1) > 0.62)) return 'plain';
  return draw > 0.82 ? 'spans' : draw > 0.62 ? 'lake' : 'plain';
}

export function buildSection({ seed, number, width, before, after }: Order, spanOf: (name: MaterialName) => number): Section {
  const rng = createRng(deriveSeed(seed, `section ${number}`));
  const stretch = Math.floor(number / STRETCH);
  const b = new Builder(rng, STONES[Math.floor(hash01(stretch, seed % 1000) * STONES.length)], spanOf);
  const half = width / 2;
  const theme = themeOf(seed, number);
  const gaps: Record<-1 | 1, [number, number][]> = { [-1]: [], 1: [] };
  b.floor('Flagstone floor', { x0: -half, x1: half, z0: -PATH, z1: 0 });
  b.floor('Flagstone floor', { x0: -half, x1: half, z0: -LENGTH, z1: -LENGTH + PATH });
  if (theme === 'spans') {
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
  else if (number % STRETCH === 0) gate(b, width);
  return { solids: b.solids, flames: b.flames, mason: b.mason, flowers: b.flowers, waters: b.waters };
}
