// What everything on the endless bridge is put together from: stone that is there to be seen and to be run into. In metres.
import * as Exact from '../exact';
import { laid, thicknessOf } from './layers';
import * as THREE from 'three';
import type { GardenModel } from '../gardenFitting';
import type { MaterialName } from '../materials/library';
import { hash01 } from '../materials/noise';
import type { Rgb } from '../maze/plan';
import type { Solid } from '../maze/solid';
import { Mason, type Sky } from '../maze/stone';
import { pointedArch, slab } from '../props/arches';
import { gardenShapes } from '../props/garden';
import { box, turned } from '../props/parts';
import type { Rng } from '../rng';
import type { Season } from '../sky/settings';
import { seasonShift } from '../materials/flowers';
import { SHEET, type Spot2 } from './pictures';
import { STRIP } from './settings';
import { METRES_PER_UNIT, metres } from '../scale';
import type { Sights } from './sights';

/** Somewhere high up to look down from. */
export interface Lookout extends Area { y: number; isBalcony: boolean; /** Whether it looks on from the end of a castle, and not down before its gates. */ isRear: boolean }
export interface Flame { x: number; y: number; z: number; size: number }

/** An area of the plan: `z0` is the end that is further on. */
export interface Area { x0: number; x1: number; z0: number; z1: number }
export type Way = 'n' | 'e' | 's' | 'w';

export const PATH = 4;
/** The pavement goes down so far, and what is dug into it no deeper. */
/** What walls, floors and roofs are made of: it can be seen from afar, through gates and windows too. */
const SHELL = new Set<string>(['Ashlar wall', 'Rubble wall', 'Flagstone floor', 'Chequered tile floor', 'Roof slates', 'Meadow grass', 'Gravel']);
/** What is no larger than this from corner to corner, in metres, is left out from afar. */
const SMALL = 3.2;
export const THICK = 4;
export const PARAPET = { high: 1.15, thick: 0.45 };
/** How far down the piers go, into the clouds. */
export const DOWN = -78;
const WHITE: Rgb = [1, 1, 1];
/** Leaves are pale stone, dyed: near enough, from as near as one gets to them. */
/** The crowns of trees and the grass, by the season: in winter those trees that keep their needles, and the rest are bare. */
export const LEAVES: Readonly<Record<Season, readonly Rgb[]>> = {
  spring: [[0.32, 0.5, 0.1], [0.24, 0.42, 0.1], [0.42, 0.52, 0.12], [0.98, 0.6, 0.72], [0.98, 0.86, 0.9]],
  summer: [[0.2, 0.36, 0.07], [0.12, 0.28, 0.08], [0.16, 0.34, 0.12], [0.3, 0.4, 0.08]],
  autumn: [[0.36, 0.42, 0.08], [0.72, 0.4, 0.07], [0.7, 0.24, 0.05], [0.5, 0.09, 0.05], [0.8, 0.55, 0.1]],
  winter: [[0.1, 0.2, 0.12], [0.14, 0.22, 0.12]],
};
export const GRASS: Readonly<Record<Season, Rgb>> = { spring: [0.94, 1, 0.75], summer: [1, 1, 0.9], autumn: [1, 0.84, 0.58], winter: [0.82, 0.8, 0.68] };
/** How many trees are bare in winter. */
const BARE = 0.6;
export const IRON: Rgb = [0.4, 0.4, 0.45];
export const VERDIGRIS: Rgb = [0.3, 0.62, 0.5];

export const wide = ({ x0, x1 }: Area) => x1 - x0;
export const deep = ({ z0, z1 }: Area) => z1 - z0;
export const middle = ({ x0, x1, z0, z1 }: Area) => ({ x: (x0 + x1) / 2, z: (z0 + z1) / 2 });
export const inset = ({ x0, x1, z0, z1 }: Area, by: number): Area => ({ x0: x0 + by, x1: x1 - by, z0: z0 + by, z1: z1 - by });
/** So many places spread evenly from one end to the other. */
export const spread = (from: number, to: number, apart: number) => {
  const many = Math.max(1, Math.round((to - from) / apart));
  return Array.from({ length: many + 1 }, (_, k) => from + ((to - from) * k) / many);
};

export class Builder {
  readonly solids: Solid[] = [];
  readonly lookouts: Lookout[] = [];
  /** Which rooms of a castle can be seen from where, and those that each block of its indoor carving is in. */
  sights?: Sights;
  readonly groups = new Map<string, number[]>();
  readonly flames: Flame[] = [];
  /** Dead ends, where there is to be something. */
  readonly nooks: { x: number; y: number; z: number }[] = [];
  readonly flowers: THREE.BufferGeometry[] = [];
  readonly waters: THREE.BufferGeometry[] = [];
  /** Panes and banners, in grid units, with their pictures. */
  readonly cloth: THREE.BufferGeometry[] = [];
  readonly glass: THREE.BufferGeometry[] = [];
  readonly mason: Mason;
  /** How far up everything goes that is built from now on: places are all laid out as if at 0. */
  lift = 0;
  /** How far to the right everything goes, for a strip of the bridge to be made as if it were in the middle. */
  shift = 0;

  /** `rubble` is the colour of the rough stone: the other kinds are painted in their castle's own. */
  constructor(readonly rng: Rng, readonly rubble: Rgb, spans: (name: MaterialName) => number, readonly season: Season = 'summer', /** How long the section is. */ readonly long = 72) {
    this.mason = new Mason({ span: spans }, 36);
  }
  get grass(): Rgb { return GRASS[this.season]; }
  between(least: number, most: number) { return least + this.rng() * (most - least); }
  pick<T>(list: readonly T[]): T { return list[Math.floor(this.rng() * list.length)]; }
  chance(share: number) { return this.rng() < share; }

  /** `Dyed` is pale and even, in no house's own stone: for leaves, wax and cloth. */
  shape(name: MaterialName | 'Dyed', geometry: THREE.BufferGeometry, { tint = name === 'Rubble wall' ? this.rubble : WHITE, sky = 1, shadow = true, isFine = false, isFlat = false, isShell = false }: { tint?: Rgb; sky?: Sky; shadow?: boolean; isShell?: boolean; isFine?: boolean; /** It goes up by its layer and no further to its sides, for whatever goes on beside it: floors and land. */ isFlat?: boolean } = {}) {
    if (this.lift || this.shift) geometry.translate(this.shift, this.lift, 0);
    // Pillars, stairs and the like in rooms with a roof are left out from afar, and throw no shadow.
    const isIndoors = !isFine && !isShell && !SHELL.has(name) && typeof sky === 'number' && sky < 0.5;
    if (isIndoors) shadow = false;
    // What is fine goes in strips from side to side, for only the near ones to be drawn.
    let strip = isIndoors ? 'in' : '';
    geometry.computeBoundingBox();
    const { min, max } = geometry.boundingBox!;
    if (!strip && !SHELL.has(name) && min.distanceTo(max) < SMALL) strip = 'small';
    if (isFine) {
      strip = String(Math.min(Math.ceil(this.long / STRIP) - 1, Math.max(0, Math.floor(-(min.z + max.z) / 2 / STRIP))));
    }
    this.mason.add(strip, name as MaterialName, isFlat ? geometry.translate(0, thicknessOf(name), 0) : laid(name, geometry), tint, sky, shadow);
  }
  solid(x: number, z: number, across: number, along: number, y0: number, y1: number, more: Partial<Solid> = {}) {
    this.solids.push({ x0: x + this.shift - across / 2, x1: x + this.shift + across / 2, y0: y0 + this.lift, y1: y1 + this.lift, z0: z - along / 2, z1: z + along / 2, ...more });
  }
  /** A block that is there to be seen and to be run into. */
  block(name: MaterialName, x: number, z: number, across: number, along: number, y0: number, y1: number, look: Parameters<Builder['shape']>[2] = {}) {
    this.shape(name, box(across, y1 - y0, along, x, (y0 + y1) / 2, z), look);
    this.solid(x, z, across, along, y0, y1);
  }
  /** A floor, as thick as the bridge. */
  floor(name: MaterialName, area: Area, y = 0, tint = name === 'Meadow grass' ? this.grass : WHITE, sky = 1) {
    if (wide(area) < 0.05 || deep(area) < 0.05) return;
    const { x, z } = middle(area);
    // Its sides end just under its top, or they would show as dark lines wherever one floor meets the next. A lip shows there in their place.
    const shape = box(wide(area), y + THICK, deep(area), x, (y - THICK) / 2, z);
    const { position, normal } = shape.attributes;
    for (let k = 0; k < position.count; k++) if (Math.abs(normal.getY(k)) < 0.5 && position.getY(k) > y - 0.01) position.setY(k, y - 0.02);
    this.shape(name, shape, { tint, sky, shadow: y > 0.5, isFlat: true });
    this.solid(x, z, wide(area), deep(area), -THICK, y);
    // It goes further on into the next section, whose floor is as high.
    const [near, far] = [area.z1 > -0.01 ? 0.3 : 0.05, area.z0 < 0.01 - this.long ? 0.3 : 0.05];
    this.shape(name, new THREE.PlaneGeometry(wide(area) + 0.1, deep(area) + near + far).rotateX(-Math.PI / 2).translate(x, y - 0.012, z + (near - far) / 2), { tint, sky, shadow: false, isFlat: true });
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
      else if (name === 'Flowers') {
        // The material shows summer's row of the picture.
        const uv = shape.attributes.uv;
        for (let k = 0; k < uv.count; k++) uv.setY(k, uv.getY(k) + seasonShift(this.season) - seasonShift('summer'));
        this.flowers.push(shape.translate(this.shift, this.lift, 0).scale(metres(1), metres(1), metres(1)));
      }
      else this.shape(name, shape, { tint: name === 'Box hedge' ? this.grass : WHITE });
    }
    if (high > 0.3) this.solid(x, z, reach, reach, y, y + high);
  }
  water(shape: THREE.BufferGeometry) {
    const own = shape.index ? shape.toNonIndexed() : shape;
    for (const name of Object.keys(own.attributes)) if (name !== 'position' && name !== 'normal') own.deleteAttribute(name);
    this.waters.push(own.translate(this.shift, this.lift, 0).scale(metres(1), metres(1), metres(1)));
  }
  /** Lays one picture of the sheet over the whole of a flat shape, by the breadth and height that it has now. */
  private picture(shape: THREE.BufferGeometry, { x, y, wide, high }: Spot2) {
    shape.computeBoundingBox();
    const { min, max } = shape.boundingBox!;
    const isAlongX = max.x - min.x > max.z - min.z;
    const places = shape.attributes.position;
    const uv = new Float32Array(places.count * 2);
    for (let k = 0; k < places.count; k++) {
      const across = isAlongX ? (places.getX(k) - min.x) / (max.x - min.x) : (places.getZ(k) - min.z) / (max.z - min.z);
      uv.set([(x + 1 + across * (wide - 2)) / SHEET, (y + 1 + ((places.getY(k) - min.y) / (max.y - min.y)) * (high - 2)) / SHEET], k * 2);
    }
    return shape.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  }
  /** Stained glass. */
  pane(shape: THREE.BufferGeometry, picture: Spot2) { this.glass.push(this.picture(shape, picture).scale(metres(1), metres(1), metres(1))); }
  /** The same on a wall that slants, about its middle: `turn` is from +x towards -z. */
  slantPane(x: number, y: number, z: number, turn: number, wide: number, high: number, picture: Spot2) {
    this.glass.push(this.picture(new THREE.PlaneGeometry(wide, high), picture).rotateY(turn).translate(x, y, z).scale(metres(1), metres(1), metres(1)));
  }
  /** A banner of two halves, each with a picture of its own, which hangs from `y` down on a wall that faces `turn`, from +z towards +x. */
  banner(x: number, y: number, z: number, turn: number, width: number, height: number, pictures: readonly [Spot2, Spot2], sky: number) {
    const whole = new THREE.PlaneGeometry(1, 1, 8, 8);
    const corners = whole.attributes.position;
    for (let k = 0; k < corners.count; k++) {
      const [u, v] = [corners.getX(k) * 2, corners.getY(k) + 0.5];
      const point = height * 0.13 * (1 - Math.abs(Math.abs(u) - 0.5) * 2);
      const fold = Exact.sin(u * 7 + 0.6 + v) * 0.6 + Exact.sin(u * 3.1 - v * 4) * 0.4;
      corners.setXYZ(k, (u * width) / 2, -height + height * 0.13 - point + v * (height * 0.87 + point), 0.2 + fold * 0.12 * (1 - v));
    }
    whole.computeVertexNormals();
    // Its corners are listed for each triangle, for the two halves to be apart where they meet.
    const cloth = whole.toNonIndexed();
    const places = cloth.attributes.position;
    const uv = new Float32Array(places.count * 2);
    for (let k = 0; k < places.count; k++) {
      const first = k - (k % 3);
      const isLeft = places.getX(first) + places.getX(first + 1) + places.getX(first + 2) < 0;
      const { x: px, y: py, wide, high } = pictures[isLeft ? 0 : 1];
      uv.set([(px + 1 + (places.getX(k) / width + 0.5) * (wide - 2)) / SHEET, (py + 1 + (1 + places.getY(k) / height) * (high - 2)) / SHEET], k * 2);
    }
    cloth.setAttribute('uv', new THREE.BufferAttribute(uv, 2)).rotateY(turn).translate(x, y, z);
    const shade = new Uint8Array(places.count * 4).fill(255);
    for (let k = 0; k < places.count; k++) shade[k * 4 + 3] = Math.round(sky * 255);
    this.cloth.push(cloth.setAttribute('shade', new THREE.BufferAttribute(shade, 4, true)).scale(metres(1), metres(1), metres(1)));
    const put = (shape: THREE.BufferGeometry) => shape.rotateY(turn).translate(x, y, z);
    this.shape('Rough timber', put(new THREE.CylinderGeometry(0.06, 0.06, width * 1.12, 6).rotateZ(Math.PI / 2).translate(0, 0, 0.2)), { tint: [1, 1, 1], sky, shadow: false });
    for (const side of [-1, 1]) this.shape('Gilding', put(new THREE.OctahedronGeometry(0.14).translate(side * width * 0.58, 0, 0.2)), { tint: [1, 1, 1], sky, shadow: false, isFine: true });
  }
  pool({ x0, x1, z0, z1 }: Area, y: number) { this.water(new THREE.PlaneGeometry(x1 - x0, z1 - z0).rotateX(-Math.PI / 2).translate((x0 + x1) / 2, y, (z0 + z1) / 2)); }

  tree(x: number, z: number, y: number, size: number, tint: Rgb = this.pick(LEAVES[this.season])) {
    const high = 2.6 * size;
    const isBare = this.season === 'winter' && this.chance(BARE);
    this.shape('Rough timber', new THREE.CylinderGeometry(0.14 * size, 0.26 * size, high + 0.8, 7).translate(x, y + (high + 0.8) / 2, z), { tint: [0.85, 0.75, 0.65] });
    if (isBare) {
      for (let k = 0; k < 9; k++) {
        const [angle, lean, long] = [k * 2.4 + this.between(0, 0.8), this.between(0.35, 1), this.between(1.5, 2.4) * size];
        const branch = new THREE.CylinderGeometry(0.02 * size, 0.09 * size, long, 4).translate(0, long / 2, 0).rotateZ(-lean).rotateY(angle);
        this.shape('Rough timber', branch.translate(x, y + high * (0.72 + 0.045 * k), z), { tint: [0.85, 0.75, 0.65], isFine: k % 3 > 0 });
      }
    }
    const blobs = isBare ? 0 : 4;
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
      this.shape('Dyed', crown.translate(x + out * Exact.cos(angle), y + high + (k ? this.between(0.2, 1) : 1.3) * size, z + out * Exact.sin(angle)), { tint, sky: 0.9 });
    }
    this.solid(x, z, 0.5 * size, 0.5 * size, y, y + high);
  }
  lamp(x: number, z: number, y = 0) {
    this.shape('Wrought iron', turned([[0.24, 0], [0.2, 0.15], [0.07, 0.35], [0.05, 2.5], [0.2, 2.75], [0.26, 2.95], [0, 2.8]], x, y, z, 7), { tint: IRON });
    this.solid(x, z, 0.3, 0.3, y, y + 2.9);
    this.flames.push({ x: x + this.shift, y: y + this.lift + 3.08, z, size: 0.28 });
  }
  /** A low wall with a coping and posts, from one place to another along x or z. */
  parapet(x0: number, z0: number, x1: number, z1: number, y = 0, high = PARAPET.high, sky: Sky = 1) {
    const long = Math.hypot(x1 - x0, z1 - z0);
    if (long < 0.3) return;
    const isAlongX = Math.abs(x1 - x0) > Math.abs(z1 - z0);
    const [x, z, t] = [(x0 + x1) / 2, (z0 + z1) / 2, PARAPET.thick];
    this.block('Ashlar wall', x, z, isAlongX ? long : t, isAlongX ? t : long, y, y + high - 0.15, { sky });
    this.shape('Carved stone', box(isAlongX ? long : t + 0.2, 0.15, isAlongX ? t + 0.2 : long, x, y + high - 0.075, z), { sky, shadow: false });
    for (const at of spread(0, long, 6)) {
      const [px, pz] = [x0 + ((x1 - x0) * at) / long, z0 + ((z1 - z0) * at) / long];
      this.block('Carved stone', px, pz, t + 0.3, t + 0.3, y, y + high + 0.2, { sky });
      this.shape('Carved stone', new THREE.OctahedronGeometry(0.3).translate(px, y + high + 0.45, pz), { isFine: true, sky });
    }
  }
  /** A moulding round a pointed opening, all through the wall and a little proud of it; round a window it has a sill. */
  surround(x: number, z: number, isAlongX: boolean, along: number, y: number, width: number, height: number, thick: number, sky: Sky, broad: number, hasSill = false) {
    const [outer, inner] = [pointedArch(width + 2 * broad, height + broad * 1.3, 5), pointedArch(width - 0.03, height - 0.03, 5)];
    // Both go from the right foot over the point to the left one.
    const line = [...outer.slice(1), outer[0], inner[0], ...inner.slice(1).reverse()];
    const shape = slab(line, thick).translate(along, y, -thick / 2);
    this.shape('Carved stone', (isAlongX ? shape : shape.rotateY(Math.PI / 2)).translate(x, 0, z), { sky, shadow: false, isFine: true });
    if (!hasSill) return;
    const sill = box(width + 2 * broad, 0.2, thick, along, y - 0.09, 0);
    this.shape('Carved stone', (isAlongX ? sill : sill.rotateY(Math.PI / 2)).translate(x, 0, z), { sky, shadow: false, isFine: true });
  }
  /** Turned balusters under a rail, the castle generator's own, from one place to another along x or z. */
  balustrade(x0: number, z0: number, x1: number, z1: number, y: number, sky: Sky) {
    const long = Math.hypot(x1 - x0, z1 - z0);
    if (long < 0.3) return;
    const isAlongX = Math.abs(x1 - x0) > Math.abs(z1 - z0);
    const [x, z] = [(x0 + x1) / 2, (z0 + z1) / 2];
    const lay = (high: number, broad: number, from: number) => this.shape('Carved stone', box(isAlongX ? long : broad, high, isAlongX ? broad : long, x, y + from + high / 2, z), { sky, shadow: false });
    lay(0.16, 0.34, 0);
    lay(0.17, 0.4, 0.95);
    const posts = spread(0, long, 5.6);
    const at = (far: number) => [x0 + ((x1 - x0) * far) / long, z0 + ((z1 - z0) * far) / long] as const;
    posts.forEach((far, k) => {
      const [px, pz] = at(far);
      this.block('Carved stone', px, pz, 0.46, 0.46, y, y + 1.2, { sky, shadow: false });
      if (k) for (const one of spread(posts[k - 1] + 0.55, far - 0.55, 0.7)) if (far - posts[k - 1] > 1.2) this.baluster(...at(one), y + 0.15, 0.82, sky);
    });
    this.solid(x, z, isAlongX ? long : PARAPET.thick, isAlongX ? PARAPET.thick : long, y, y + 1.1);
  }
  baluster(x: number, z: number, y: number, tall: number, sky: Sky) {
    this.shape('Carved stone', turned([[0.09, 0], [0.05, 0.12], [0.112, 0.36], [0.044, 0.78], [0.09, 1]].map(([r, share]) => [r, share * tall]), x, y, z, 4), { sky, shadow: false, isFine: true });
  }
  /** A wall along x or z with pointed openings to walk through, `along` from its middle. */
  wall(x: number, z: number, isAlongX: boolean, long: number, y0: number, high: number, thick: number, openings: readonly { along: number; width: number; height: number }[], sky: Sky = 1, windows: readonly { along: number; width: number; height: number; sill: number; picture: Spot2 }[] = []) {
    const outline = [[-long / 2, 0], [long / 2, 0], [long / 2, high], [-long / 2, high]].map(([a, b]) => new THREE.Vector2(a, b));
    // Its openings start from the ground, so they are part of its outline.
    const steps = [...openings].sort((a, b) => a.along - b.along).flatMap(({ along, width, height }) => {
      const arch = pointedArch(width, height, 5);
      return [arch[0], ...arch.slice(2).reverse(), arch[1]].map((p) => new THREE.Vector2(p.x + along, p.y));
    });
    const shape = slab([outline[0], ...steps, ...outline.slice(1)], thick, windows.map(({ along, width, height, sill }) => pointedArch(width, height, 4).map((p) => new THREE.Vector2(p.x + along, p.y + sill)))).translate(0, y0, -thick / 2);
    this.shape('Ashlar wall', (isAlongX ? shape : shape.rotateY(Math.PI / 2)).translate(x, 0, z), { sky });
    for (const { along, width, height, sill, picture } of windows) {
      const put = (shape: THREE.BufferGeometry) => (isAlongX ? shape : shape.rotateY(Math.PI / 2)).translate(x, 0, z);
      this.pane(put(new THREE.ShapeGeometry(new THREE.Shape(pointedArch(width, height, 4))).translate(along, y0 + sill, 0)), picture);
      this.surround(x, z, isAlongX, along, y0 + sill, width, height, thick + 0.2, sky, 0.24, true);
      if (width > 1.6) this.surround(x, z, isAlongX, along, y0 + sill + 0.05, width - 0.1, height - 0.1, thick * 0.4, sky, 0.2, true);
    }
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
