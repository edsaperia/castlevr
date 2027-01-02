// Where it all starts: a rotunda as broad as the bridge, of great columns that carry the ribs of a dome with nothing between them. The
// bridge goes on before it, and behind it there is nothing at all.
import * as Exact from '../exact';
import * as THREE from 'three';
import { slab } from '../props/arches';
import { turned } from '../props/parts';
import { type Builder, DOWN, PARAPET, PATH, THICK } from './builder';

/** How many sides its floor has, and columns, and ribs over them. */
const [SIDES, COLUMNS, RIBS] = [32, 24, 12];
/** Its columns stand so far in from its edge, and are so high. */
const STANDS = { in: 3.4, high: 15, size: 3.4 };
/** How far over the columns its ribs go, and how broad the hole at the top is that they end at. */
const DOME = { high: 21, eye: 9 };
/** Behind there is no parapet for so many of its sides, to either side of the middle. */
const OPEN = 3;
/** Where the three scrolls lie: so far from the middle, as a share of the way to the edge, ahead and at a third of the way round to either side. */
export const SCROLLS_AT = 0.42;
export const scrollsOf = (width: number) => [0, 1, 2].map((k) => { const angle = (k * 2 * Math.PI) / 3; return { x: (width / 2) * SCROLLS_AT * Exact.sin(angle), y: 0, z: -width / 2 - (width / 2) * SCROLLS_AT * Exact.cos(angle) }; });

type Point = readonly [number, number];
/** A flat shape of so many corners, by x and z, from `low` up to `high`. */
const plate = (corners: readonly Point[], low: number, high: number) => slab(corners.map(([x, z]) => new THREE.Vector2(x, -z)), high - low).rotateX(-Math.PI / 2).translate(0, low, 0);

/** Its floor is solid as one thing, round behind and square before. */
export function rotunda(b: Builder, width: number) {
  const [half, long] = [width / 2, b.long];
  const end = -long + PATH;
  /** A place on a circle round its middle: the angle is 0 ahead, and grows to the right. */
  const on = (angle: number, radius: number): Point => [radius * Exact.sin(angle), -half - radius * Exact.cos(angle)];
  const rim = Array.from({ length: SIDES }, (_, k) => on((k / SIDES) * 2 * Math.PI, half));
  b.floor('Flagstone floor', { x0: -half, x1: half, z0: -long, z1: end });
  // The circle goes on to where the square front begins.
  const cut = Math.sqrt(half ** 2 - (half - PATH) ** 2);
  const arcOf = (side: number): Point[] => [[side * cut, end], ...rim.slice(0, SIDES / 4 + 1).map(([x, z]): Point => [side * x, z]).filter(([, z]) => z > end)];
  const behind = rim.slice(SIDES / 4 + 1, (3 * SIDES) / 4);
  b.shape('Flagstone floor', plate([...arcOf(1), ...behind, ...arcOf(-1).reverse()], -THICK, 0), { shadow: false, isFlat: true });
  for (const side of [-1, 1]) {
    // What the circle leaves of the front is grass, with trees on it.
    b.shape('Meadow grass', plate([[side * half, end], ...arcOf(side)], -THICK, 0), { tint: b.grass, shadow: false, isFlat: true });
    for (const [out, more] of [[0.62, 9], [0.78, 5], [0.95, 5], [0.72, 12], [1.14, 5]] as const) {
      const [x, z] = on(out, half + more);
      if (Math.abs(x) < half - 2 && z > end + 2) b.tree(side * x, z, 0, b.between(0.9, 1.5));
    }
  }
  // It stands on one great drum, down in the clouds.
  b.shape('Rubble wall', new THREE.CylinderGeometry(half - 0.6, half * 0.84, -THICK - DOWN, SIDES * 2, 1, true).translate(0, (DOWN - THICK) / 2, -half), { shadow: false });
  // Behind the middle it is cut by its sides, and before it, it is square.
  const back = Array.from({ length: SIDES / 2 }, (_, k) => {
    const angle = Math.PI / 2 + ((k + 0.5) / SIDES) * 2 * Math.PI;
    const [nx, nz] = [Exact.sin(angle), -Exact.cos(angle)];
    // From its corner, which is at the left and ahead.
    return { nx, nz, most: half * Exact.cos(Math.PI / SIDES) + nx * half + nz * (-half - end) };
  });
  b.solid(0, end / 2, width, -end, -THICK, 0, { sides: back });

  /** A low wall along one side of the rim. */
  const wall = (k: number) => {
    const [[ax, az], [cx, cz]] = [rim[k % SIDES], rim[(k + 1) % SIDES]];
    const [lx, lz] = [cx - ax, cz - az];
    const side = Math.hypot(lx, lz);
    const [ux, uz] = [lx / side, lz / side];
    const [nx, nz] = [uz, -ux];
    // Its outer face is the edge of the floor.
    const isOut = (ax + cx) / 2 * nx + ((az + cz) / 2 + half) * nz > 0 ? 1 : -1;
    const inwards = (x: number, z: number, by: number): Point => [x - isOut * nx * by, z - isOut * nz * by];
    const lay = (out: number, thick: number, low: number, high: number, name: 'Ashlar wall' | 'Carved stone') => {
      const corners = [inwards(ax, az, out), inwards(cx, cz, out), inwards(cx, cz, out + thick), inwards(ax, az, out + thick)];
      b.shape(name, plate(isOut > 0 ? [...corners].reverse() : corners, low, high), { shadow: name === 'Ashlar wall' });
      return corners;
    };
    const t = PARAPET.thick;
    const corners = lay(0, t, 0, PARAPET.high - 0.15, 'Ashlar wall');
    lay(-0.1, t + 0.2, PARAPET.high - 0.15, PARAPET.high, 'Carved stone');
    const [x0, x1, z0, z1] = [Math.min(...corners.map(([x]) => x)), Math.max(...corners.map(([x]) => x)), Math.min(...corners.map(([, z]) => z)), Math.max(...corners.map(([, z]) => z))];
    const edge = (px: number, pz: number, x: number, z: number) => ({ nx: px, nz: pz, most: px * (x - x0) + pz * (z - z0) });
    b.solids.push({ x0, x1, z0, z1, y0: 0, y1: PARAPET.high, sides: [edge(isOut * nx, isOut * nz, ax, az), edge(-isOut * nx, -isOut * nz, ...inwards(ax, az, t)), edge(ux, uz, cx, cz), edge(-ux, -uz, ax, az)] });
  };
  for (let k = SIDES / 4; k < (3 * SIDES) / 4; k++) if (Math.abs(k + 0.5 - SIDES / 2) > OPEN) wall(k);
  for (const side of [-1, 1]) b.parapet(side * (half - PARAPET.thick / 2), -half, side * (half - PARAPET.thick / 2), -long);

  const [round, foot, { high, size }] = [half - STANDS.in, 0.5, STANDS];
  for (let k = 0; k < COLUMNS; k++) {
    const angle = ((k + 0.5) / COLUMNS) * 2 * Math.PI;
    const [x, z] = on(angle, round);
    b.block('Carved stone', x, z, 3.1, 3.1, 0, foot);
    b.column(x, z, foot, high, size);
  }
  // What they carry goes all the way round.
  const ring = (profile: readonly (readonly [number, number])[], y: number, name: 'Carved stone' | 'Gilding' = 'Carved stone') => b.shape(name, turned(profile, 0, y, -half, 64), name === 'Gilding' ? { tint: [1, 1, 1] } : {});
  ring([[round - 1.3, 0], [round + 1.3, 0], [round + 1.3, 0.9], [round + 1.9, 1.3], [round + 1.9, 1.9], [round - 1.9, 1.9], [round - 1.9, 1.3], [round - 1.3, 0.9], [round - 1.3, 0]], high);
  ring([[round - 1.36, 0], [round - 1.36, 0.26], [round - 1.28, 0.26]], high + 0.32, 'Gilding');
  const base = high + 1.9;
  /** Where the middle of a rib is, from 0 at the columns to 1 at the hole. */
  const along = (part: number): Point => { const angle = part * Math.PI / 2; return [DOME.eye + (round - DOME.eye) * Exact.cos(angle), base + DOME.high * Exact.sin(angle)]; };
  for (let k = 0; k < RIBS; k++) {
    const angle = ((k + 0.5) / RIBS) * 2 * Math.PI;
    const steps = 14;
    const [outer, inner]: [Point[], Point[]] = [[], []];
    for (let n = 0; n <= steps; n++) {
      const [r, y] = along(n / steps);
      const lean = (n / steps) * Math.PI / 2;
      const thick = 0.95 - 0.35 * (n / steps);
      outer.push([r + thick * Exact.cos(lean), y + thick * Exact.sin(lean)]);
      inner.push([r - thick * Exact.cos(lean), y - thick * Exact.sin(lean)]);
    }
    const shape = slab([...outer, ...inner.reverse()].map(([r, y]) => new THREE.Vector2(r, y)), 1.5).translate(0, 0, -0.75);
    // Its shape lies along +x: it is turned to where its columns are.
    b.shape('Carved stone', shape.rotateY(Math.PI / 2 - angle).translate(0, 0, -half));
  }
  for (const part of [0.36, 0.68]) { const [r, y] = along(part); ring([[r - 0.45, 0], [r + 0.45, 0], [r + 0.45, 0.8], [r - 0.45, 0.8], [r - 0.45, 0]], y - 0.4); }
  const top = base + DOME.high;
  ring([[DOME.eye - 1, 0], [DOME.eye + 1, 0], [DOME.eye + 1.4, 0.6], [DOME.eye + 1, 1.3], [DOME.eye - 1, 1.3], [DOME.eye - 1, 0]], top - 0.7);
  ring([[DOME.eye - 1.06, 0], [DOME.eye - 1.06, 0.3], [DOME.eye - 0.98, 0.3]], top - 0.2, 'Gilding');
  for (const angle of [0.34, 1.18, 1.96]) for (const side of [-1, 1]) { const [x, z] = on(side * angle, round - 4.5); b.lamp(x, z); }
}
