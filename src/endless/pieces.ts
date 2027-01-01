// Stairs with a rail up each side, and the towers of the castle generator: for the castles, and for what goes out from them. In metres.
import * as Exact from '../exact';
import * as THREE from 'three';
import { pointedArch, slab } from '../props/arches';
import { box } from '../props/parts';
import { spread, type Builder, type Way } from './builder';
import { TALL, WINDOWS } from './pictures';
import { RISE } from './layout';

/** How far out a spire goes at some heights, as shares of its foot and of its height, as in the castle generator. */
const SPIRE = [[1, 0], [0.78, 0.12], [0.4, 0.5], [0.03, 1]] as const;

/** Flat on each of its sides. */
export const faceted = (shape: THREE.BufferGeometry) => { const own = shape.index ? shape.toNonIndexed() : shape; own.computeVertexNormals(); return own; };
const EIGHTH = Math.PI / 8;
/** Eight sides, from one half breadth to another. */
export const octagon = (x: number, z: number, below: number, above: number, y0: number, y1: number) =>
  faceted(new THREE.CylinderGeometry(above / Exact.cos(EIGHTH), below / Exact.cos(EIGHTH), y1 - y0, 8).rotateY(EIGHTH).translate(x, (y0 + y1) / 2, z));
/** The generator's own spire, which flares at its foot, with a gilded point. */
export const spire = (b: Builder, x: number, z: number, half: number, y: number, high: number) => {
  const line = SPIRE.map(([share, up]) => new THREE.Vector2((share * half) / Exact.cos(EIGHTH), y + up * high));
  b.shape('Roof slates', faceted(new THREE.LatheGeometry(line, 8).rotateY(EIGHTH).translate(x, 0, z)));
  b.shape('Gilding', new THREE.OctahedronGeometry(0.4).scale(1, 2.6, 1).translate(x, y + high + 0.7, z));
};
/** A tower as the castle generator has them: an octagon of the castle's own stone, with a battlement, and its spire within that. */
export const tower = (b: Builder, x: number, z: number, half: number, foot: number, top: number, high: number, hasPinnacles = b.chance(0.5)) => {
  b.shape('Ashlar wall', octagon(x, z, half, half, foot, top));
  for (let y = Math.max(foot, 0) + RISE; y < top - 3; y += RISE) b.shape('Carved stone', octagon(x, z, half + 0.18, half + 0.18, y - 0.2, y + 0.2), { shadow: false });
  b.shape('Carved stone', octagon(x, z, half, half * 1.08 + 0.2, top - 1.2, top), { shadow: false });
  const edge = half * 1.08 + 0.2;
  const long = 2 * edge * Exact.tan(EIGHTH);
  for (let k = 0; k < 8; k++) {
    const put = (shape: THREE.BufferGeometry) => shape.rotateY(k * 2 * EIGHTH).translate(x, 0, z);
    b.shape('Ashlar wall', put(box(long, 0.8, 0.45, 0, top + 0.4, edge - 0.23)));
    // A merlon at each corner's either side.
    for (const side of [-1, 1]) b.shape('Ashlar wall', put(box(long * 0.3, 0.8, 0.45, side * long * 0.35, top + 1.2, edge - 0.23)));
    // Narrow windows, one side after the other.
    for (let y = Math.max(foot, 0) + 1.6 + (k % 2) * RISE; y < top - 5; y += 2 * RISE) {
      if (half < 3 && k % 2) continue;
      const w = Math.min(1.3, half * 0.34);
      const h = w * TALL.short;
      b.shape('Carved stone', put(slab(pointedArch(w + 0.5, h + 0.45, 3), 0.12).translate(0, y - 0.2, half - 0.02)), { isFine: true, shadow: false });
      b.pane(put(new THREE.ShapeGeometry(new THREE.Shape(pointedArch(w, h, 3))).translate(0, y, half + 0.13)), WINDOWS.short[k % 2]);
    }
    if (!hasPinnacles || half < 3) continue;
    const at = (edge - 0.3) / Exact.cos(EIGHTH);
    const [px, pz] = [x + at * Exact.sin((2 * k + 1) * EIGHTH), z + at * Exact.cos((2 * k + 1) * EIGHTH)];
    b.shape('Carved stone', box(0.7, 2.6, 0.7, px, top + 1.3, pz));
    b.shape('Roof slates', faceted(new THREE.ConeGeometry(0.62, 2.4, 4)).translate(px, top + 3.8, pz));
  }
  spire(b, x, z, half * 0.82, top + 0.1, high);
  b.solid(x, z, half * 1.8, half * 1.8, foot, top);
};

/** Steps that hang in the air, or that stand on the ground, with a rail up each side. */
export function flight(b: Builder, x: number, z: number, way: Way, broad: number, run: number, y0: number, sky: number, isHung: boolean, rise = RISE) {
  const isAlongX = way === 'e' || way === 'w';
  const sign = way === 'e' || way === 's' ? 1 : -1;
  const put = (shape: THREE.BufferGeometry) => (isAlongX ? shape : shape.rotateY(-Math.PI / 2)).translate(x, 0, z);
  const many = Math.round(rise * 5);
  for (let k = 0; k < many; k++) {
    const [long, high] = [run / many, rise / many];
    b.shape('Flagstone floor', put(box(long + 0.05, high + 0.1, broad - 0.4, sign * ((k + 0.5) * long - run / 2), y0 + (k + 0.5) * high - 0.05, 0)), { sky, shadow: false });
  }
  // From the side, with z against y: below its steps, and its rails.
  const side = (low: number, high: number, from: number, thick: number) => {
    const line = [[-run / 2, y0 + low], [run / 2, y0 + rise + low], [run / 2, y0 + rise + high], [-run / 2, y0 + high]].map(([a, y]) => new THREE.Vector2(sign * a, y));
    b.shape('Carved stone', put(slab(line, thick).translate(0, 0, from)), { sky, shadow: low < -0.2 });
  };
  if (isHung) side(-0.75, -0.12, -broad / 2, broad);
  else b.shape('Ashlar wall', put(slab([[-run / 2, y0], [run / 2, y0], [run / 2, y0 + rise - 0.12]].map(([a, y]) => new THREE.Vector2(sign * a, y)), broad).translate(0, 0, -broad / 2)), { sky });
  const RAIL = 0.24;
  for (const end of [-1, 1]) {
    side(-0.2, 0.2, end * (broad / 2 - RAIL / 2) - RAIL / 2, RAIL);
    side(0.95, 1.12, end * (broad / 2 - RAIL / 2) - RAIL / 2 - 0.04, RAIL + 0.08);
    for (const far of spread(0.35, run - 0.35, 0.75)) {
      const [across, up] = [end * (broad / 2 - RAIL / 2), y0 + (far / run) * rise];
      const at = sign * (far - run / 2);
      if (isAlongX) b.baluster(x + at, z + across, up + 0.16, 0.82, sky);
      else b.baluster(x + across, z + at, up + 0.16, 0.82, sky);
    }
    const parts = 7;
    for (let k = 0; k < parts; k++) {
      const at = sign * (((k + 0.5) / parts) * run - run / 2);
      const [px, pz] = isAlongX ? [x + at, z + end * (broad / 2 - RAIL / 2)] : [x + end * (broad / 2 - RAIL / 2), z + at];
      b.solid(px, pz, isAlongX ? run / parts : RAIL, isAlongX ? RAIL : run / parts, y0 + (k / parts) * rise, y0 + ((k + 1) / parts) * rise + 0.75);
    }
  }
  b.solid(x, z, isAlongX ? run : broad, isAlongX ? broad : run, y0, y0 + rise, isHung ? { rises: way, thick: 0.7 } : { rises: way });
}
