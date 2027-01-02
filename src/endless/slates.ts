// The slates of roofs as something to come down on. What is drawn of them is a sheet, and for the mechs there is only a slab under it, as
// nobody of theirs gets up there: this is for a player who flies.
import type * as THREE from 'three';
import type { Solid } from '../maze/solid';
import { METRES_PER_UNIT } from '../scale';

/** Their heights are taken on a net as fine as this, in metres. */
const NET = 0.5;
const NONE = -1e4;
/** What slopes more than this is a side, and not a top: how much its face looks up. */
const SIDE = 0.08;

/** Strips from side to side whose tops are as high as the faces over them. The shapes are in grid units. */
export function slatesOf(shapes: readonly THREE.BufferGeometry[]): Solid[] {
  const heights = new Map<number, number>();
  const keyOf = (i: number, j: number) => j * 4096 + i;
  for (const { attributes: { position }, index } of shapes) {
    const many = index?.count ?? position.count;
    const at = (k: number): [number, number, number] => { const n = index ? index.getX(k) : k; return [position.getX(n) * METRES_PER_UNIT, position.getY(n) * METRES_PER_UNIT, position.getZ(n) * METRES_PER_UNIT]; };
    for (let k = 0; k < many; k += 3) {
      const [[ax, ay, az], [bx, by, bz], [cx, cy, cz]] = [at(k), at(k + 1), at(k + 2)];
      const [nx, ny, nz] = [(by - ay) * (cz - az) - (bz - az) * (cy - ay), (bz - az) * (cx - ax) - (bx - ax) * (cz - az), (bx - ax) * (cy - ay) - (by - ay) * (cx - ax)];
      if (ny < SIDE * Math.hypot(nx, ny, nz) || ny < 1e-9) continue;
      for (let j = Math.ceil(Math.min(az, bz, cz) / NET - 1e-6); j * NET <= Math.max(az, bz, cz) + 1e-6; j++) for (let i = Math.ceil(Math.min(ax, bx, cx) / NET - 1e-6); i * NET <= Math.max(ax, bx, cx) + 1e-6; i++) {
        const [x, z] = [i * NET, j * NET];
        const isOut = ([[ax, az, bx, bz], [bx, bz, cx, cz], [cx, cz, ax, az]] as const).some(([px, pz, qx, qz]) => (qz - pz) * (x - px) - (qx - px) * (z - pz) < -1e-6);
        if (isOut) continue;
        const y = ay - (nx * (x - ax) + nz * (z - az)) / ny;
        // East of the middle and west of it, from 2048 on.
        const key = keyOf(i + 2048, j + 2048);
        heights.set(key, Math.max(heights.get(key) ?? NONE, y));
      }
    }
  }
  const has = (i: number, j: number) => heights.has(keyOf(i, j)) && heights.has(keyOf(i + 1, j)) && heights.has(keyOf(i, j + 1)) && heights.has(keyOf(i + 1, j + 1));
  const solids: Solid[] = [];
  const done = new Set<number>();
  for (const key of [...heights.keys()].sort((a, b) => a - b)) {
    const [i, j] = [key % 4096, Math.floor(key / 4096)];
    if (done.has(key) || !has(i, j)) continue;
    let last = i;
    // No longer than this, for each to be looked at only where it is.
    while (last - i < 15 && !done.has(keyOf(last + 1, j)) && has(last + 1, j)) last++;
    for (let n = i; n <= last; n++) done.add(keyOf(n, j));
    const own = [j, j + 1].flatMap((row) => Array.from({ length: last - i + 2 }, (_, n) => heights.get(keyOf(i + n, row))!));
    const [low, high] = [Math.min(...own), Math.max(...own)];
    const edge = (n: number) => (n - 2048) * NET;
    solids.push({
      x0: edge(i), x1: edge(last + 1), z0: edge(j), z1: edge(j + 1), y0: low - 0.05, y1: high,
      field: { across: last - i + 1, along: 1, heights: own.map((y) => y - low + 0.05) },
    });
  }
  return solids;
}
