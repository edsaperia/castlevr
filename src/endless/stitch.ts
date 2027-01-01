// Closes hairline cracks. Where a corner of one surface lies partway along the edge of another, rounding leaves pixels between the
// two that neither covers, and what is behind shows there as a thin broken line. So each such edge gets that corner too. Only walls and
// floors are done: carving stands before one or the other.
import type { MeshData } from '../original/castle';

/** So near an edge, in the generator's own lengths, a corner is on it. */
const NEAR = 0.0015;
const CELL = 0.5;
const key = (x: number, y: number, z: number) => (x + 2048) * 4096 * 4096 + (y + 2048) * 4096 + z + 2048;

/** Floors that meet with a step no higher than this have nothing before it over there. */
const SLIGHT = 0.05;
/** The edge of a floor that is made elsewhere, from one end to the other, at a height. */
export interface Rim { from: readonly [number, number]; to: readonly [number, number]; y: number }

/** Puts a front on each slight step between two floors, for one would see in under the higher one. `others` are lower floors that are not among the meshes. */
export function frontSteps(meshes: readonly MeshData[], others: readonly Rim[] = []): MeshData[] {
  const round = (value: number) => Math.round(value * 200);
  const nameOf = (ax: number, az: number, bx: number, bz: number) => { const [a, b] = [`${round(ax)},${round(az)}`, `${round(bx)},${round(bz)}`]; return a < b ? `${a} ${b}` : `${b} ${a}`; };
  const heights = new Map<string, number[]>();
  const add = (name: string, y: number) => { const own = heights.get(name); if (own) own.push(y); else heights.set(name, [y]); };
  for (const { from, to, y } of others) add(nameOf(from[0], from[1], to[0], to[1]), y);
  const floors = meshes.map((mesh) => {
    const { material, positions: p, normals, index } = mesh;
    const edges: { a: number; b: number; name: string }[] = [];
    if (material.endsWith('floor')) for (let k = 0; k < index.length; k += 3) {
      const own = [index[k], index[k + 1], index[k + 2]];
      if (own.some((n) => normals[n * 4 + 1] < 120)) continue;
      own.forEach((a, n) => {
        const b = own[(n + 1) % 3];
        const name = nameOf(p[a * 3], p[a * 3 + 2], p[b * 3], p[b * 3 + 2]);
        add(name, p[a * 3 + 1]);
        edges.push({ a, b, name });
      });
    }
    return edges;
  });
  return meshes.map((mesh, which) => {
    const { positions: p, normals, uvs, light, index } = mesh;
    const steps = floors[which].flatMap(({ a, b, name }) => {
      const y = p[a * 3 + 1];
      const lower = heights.get(name)!.filter((other) => other < y - 1e-3 && other > y - SLIGHT);
      return lower.length ? [{ a, b, down: y - Math.max(...lower) + 0.002 }] : [];
    });
    if (!steps.length) return mesh;
    const many = p.length / 3;
    const more = { positions: [...p], normals: [...normals], uvs: [...uvs], light: [...light], index: [...index] };
    steps.forEach(({ a, b, down }, k) => {
      const [dx, dz] = [p[b * 3] - p[a * 3], p[b * 3 + 2] - p[a * 3 + 2]];
      const long = Math.hypot(dx, dz);
      // The way round is against the clock as seen from above, so outwards is on the right of it.
      const out = [Math.round((-dz / long) * 127), 0, Math.round((dx / long) * 127), 0];
      for (const [n, low] of [[a, 0], [b, 0], [a, down], [b, down]]) {
        more.positions.push(p[n * 3], p[n * 3 + 1] - low, p[n * 3 + 2]);
        more.normals.push(...out);
        more.uvs.push(uvs[n * 2] + low, uvs[n * 2 + 1] + low);
        more.light.push(...light.subarray(n * 4, n * 4 + 4));
      }
      const from = many + k * 4;
      more.index.push(from, from + 2, from + 3, from, from + 3, from + 1);
    });
    return { ...mesh, positions: Float32Array.from(more.positions), normals: Int8Array.from(more.normals), uvs: Float32Array.from(more.uvs), light: Uint8Array.from(more.light), index: Uint32Array.from(more.index) };
  });
}

const isBroad = ({ material }: MeshData) => material === 'Ashlar wall' || material.endsWith('floor');

export function stitch(meshes: readonly MeshData[]): MeshData[] {
  // All corners that there are, each once, by the cell that it is in.
  const cells = new Map<number, number[]>();
  const corners: number[] = [];
  const cellOf = (value: number) => Math.floor(value / CELL);
  for (const { positions, index } of meshes.filter(isBroad)) for (const k of new Set(index)) {
    const [x, y, z] = [positions[k * 3], positions[k * 3 + 1], positions[k * 3 + 2]];
    const at = key(cellOf(x), cellOf(y), cellOf(z));
    const own = cells.get(at);
    if (own?.some((other) => Math.abs(corners[other] - x) + Math.abs(corners[other + 1] - y) + Math.abs(corners[other + 2] - z) < 2e-4)) continue;
    if (own) own.push(corners.length); else cells.set(at, [corners.length]);
    corners.push(x, y, z);
  }
  /** The corners that lie within an edge, with how far along, by both of its ends. */
  const edges = new Map<string, { share: number; corner: number }[]>();
  function within(a: readonly number[], b: readonly number[]) {
    const name = `${a.join()} ${b.join()}`;
    const old = edges.get(name);
    if (old) return old;
    const way = [b[0] - a[0], b[1] - a[1], b[2] - a[2]];
    const long = Math.hypot(...way);
    const found = new Map<number, number>();
    if (long > 4 * NEAR) {
      const seen = new Set<number>();
      const steps = Math.ceil(long / (CELL * 0.5));
      for (let n = 0; n <= steps; n++) {
        const at = [0, 1, 2].map((m) => a[m] + (way[m] * n) / steps);
        // The next cell counts too where the edge runs close to it.
        const spans = at.map((value) => [...new Set([cellOf(value - CELL * 0.26), cellOf(value + CELL * 0.26)])]);
        for (const x of spans[0]) for (const y of spans[1]) for (const z of spans[2]) {
          const cell = key(x, y, z);
          if (seen.has(cell)) continue;
          seen.add(cell);
          for (const corner of cells.get(cell) ?? []) {
            const to = [corners[corner] - a[0], corners[corner + 1] - a[1], corners[corner + 2] - a[2]];
            const share = (to[0] * way[0] + to[1] * way[1] + to[2] * way[2]) / (long * long);
            if (share * long < 2 * NEAR || (1 - share) * long < 2 * NEAR) continue;
            if (Math.hypot(to[0] - share * way[0], to[1] - share * way[1], to[2] - share * way[2]) < NEAR) found.set(corner, share);
          }
        }
      }
    }
    const list = [...found].map(([corner, share]) => ({ share, corner })).sort((p, q) => p.share - q.share);
    edges.set(name, list);
    return list;
  }

  return meshes.map((mesh) => {
    if (!isBroad(mesh)) return mesh;
    const { positions, normals, uvs, light, index } = mesh;
    const more = { positions: [] as number[], normals: [] as number[], uvs: [] as number[], light: [] as number[], index: [] as number[] };
    const many = positions.length / 3;
    const at = (k: number) => [positions[k * 3], positions[k * 3 + 1], positions[k * 3 + 2]];
    let isSame = true;
    /** Cuts a triangle in two at a corner on one of its edges, and those again, until none has any: `ab` are those from a to b, and so on. */
    const cut = (a: number, b: number, c: number, ab: number[], bc: number[], ca: number[]): void => {
      if (!ab.length && !bc.length && !ca.length) { more.index.push(a, b, c); return; }
      if (ab.length < bc.length || ab.length < ca.length) { cut(b, c, a, bc, ca, ab); return; }
      const half = ab.length >> 1;
      cut(a, ab[half], c, ab.slice(0, half), [], ca);
      cut(ab[half], b, c, ab.slice(half + 1), bc, []);
    };
    for (let k = 0; k < index.length; k += 3) {
      const own = [index[k], index[k + 1], index[k + 2]];
      // Its outline, from each of its corners by those on the edge after it to the next one.
      const sides = own.map((p, n) => within(at(p), at(own[(n + 1) % 3])));
      if (!sides.some((side) => side.length)) { more.index.push(...own); continue; }
      isSame = false;
      const lines = sides.map((side, n) => {
        const [p, q] = [own[n], own[(n + 1) % 3]];
        return [p, ...side.map(({ share, corner }) => {
          const mixed = (from: ArrayLike<number>, size: number) => Array.from({ length: size }, (_, m) => from[p * size + m] * (1 - share) + from[q * size + m] * share);
          more.positions.push(corners[corner], corners[corner + 1], corners[corner + 2]);
          more.normals.push(...mixed(normals, 4).map(Math.round));
          more.uvs.push(...mixed(uvs, 2));
          more.light.push(...mixed(light, 4).map(Math.round));
          return many + more.positions.length / 3 - 1;
        })];
      });
      cut(lines[0][0], lines[1][0], lines[2][0], lines[0].slice(1), lines[1].slice(1), lines[2].slice(1));
    }
    if (isSame) return mesh;
    const joined = <T extends Float32Array | Int8Array | Uint8Array>(own: T, added: number[]): T => { const all = new (own.constructor as new (size: number) => T)(own.length + added.length); all.set(own); all.set(added, own.length); return all; };
    return { ...mesh, positions: joined(positions, more.positions), normals: joined(normals, more.normals), uvs: joined(uvs, more.uvs), light: joined(light, more.light), index: Uint32Array.from(more.index) };
  });
}
