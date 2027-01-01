// The lie of the land in wild country. It has a grain, which goes one way or another, more or less drawn out, and breaks into tiers
// that are steep in some places and soft in others: so it comes out as hills, or valleys, or cliffs, or giants' steps, or ways that go
// side by side at heights of their own. A stream finds its way down over it to a side, and trails find theirs from end to end, and have
// slopes cut for them where it is too steep. Only numbers here: `wild.ts` draws it. In metres.
import * as Exact from '../exact';
import { hash01 } from '../materials/noise';

/** No steeper than this can be walked. */
const WALKED = 0.6;
/** What is steeper than that but no higher is worn down, and the rest is cliff. */
const LEAST_CLIFF = 2.1;
/** A cliff goes on for so many squares at least. */
const FEWEST = 5;
export interface Way { x: number; z: number }
export interface Bed extends Way { /** How high the water stands. */ y: number; /** From its middle to its bank. */ wide: number }
export interface Terrain {
  across: number;
  along: number;
  /** Heights at the corners of a net, row by row from the far end. */
  heights: number[];
  /** Those of the four corners of a square, as one stands on it: up to its brink, where a cliff goes through it. */
  topOf(i: number, j: number): readonly [number, number, number, number];
  isCliff(i: number, j: number): boolean;
  heightAt(x: number, z: number): number;
  stream: Bed[];
  trails: Way[][];
}
interface Order { rng: () => number; half: number; z0: number; z1: number; climb: number }

export const smooth = (from: number, to: number, x: number) => { const part = Math.min(1, Math.max(0, (x - from) / (to - from))); return part * part * (3 - 2 * part); };
/** The nearest that a line comes, and where on it. */
export function nearestOf(line: readonly Way[], x: number, z: number): { off: number; at: number } {
  let [off, at] = [Infinity, 0];
  for (let k = 0; k + 1 < line.length; k++) {
    const [p, q] = [line[k], line[k + 1]];
    const [a, c] = [q.x - p.x, q.z - p.z];
    const part = Math.min(1, Math.max(0, ((x - p.x) * a + (z - p.z) * c) / (a * a + c * c || 1)));
    const far = Math.hypot(x - p.x - a * part, z - p.z - c * part);
    if (far < off) [off, at] = [far, k + part];
  }
  return { off, at };
}

export function terrainOf({ rng, half, z0, z1, climb }: Order): Terrain {
  const long = z1 - z0;
  const [across, along] = [Math.round(half), Math.round(long / 2)];
  const [dx, dz] = [(2 * half) / across, long / along];
  const row = across + 1;
  const [xOf, zOf] = [(i: number) => -half + i * dx, (j: number) => z0 + j * dz];
  const between = (least: number, most: number) => least + rng() * (most - least);
  const seed = Math.floor(rng() * 1e6);
  const waves = (u: number, v: number, which: number) => {
    const [a, c] = [Math.floor(u), Math.floor(v)];
    const at = (p: number, q: number) => hash01(seed + which * 977 + p * 131 + 50000, q + 5000);
    const [p, q] = [smooth(0, 1, u - a), smooth(0, 1, v - c)];
    return (at(a, c) * (1 - p) + at(a + 1, c) * p) * (1 - q) + (at(a, c + 1) * (1 - p) + at(a + 1, c + 1) * p) * q;
  };

  // Which way its grain goes, how broad and how drawn out its hills are, how high its tiers, and how sharp.
  const grain = rng() < 0.4 ? between(-0.35, 0.35) : between(0, Math.PI);
  const [cos, sin] = [Exact.cos(grain), Exact.sin(grain)];
  const [broad, drawn] = [between(13, 26), between(1, 4)];
  const swing = between(6, 15) * Math.min(1, half / 24);
  const tier = between(3, 6.5);
  const sharp = between(0.25, 0.95);
  const shift = rng() * tier;
  const [least, most] = [Math.min(0, climb) - 7, Math.max(0, climb) + 9];
  const heights: number[] = [];
  for (let j = 0; j <= along; j++) for (let i = 0; i <= across; i++) {
    const [x, z] = [xOf(i), zOf(j)];
    const [u, v] = [(x * cos + z * sin) / broad, (z * cos - x * sin) / (broad * drawn)];
    const even = climb * smooth(0, 1, (z1 - z) / long);
    const raw = even + swing * (0.75 * waves(u, v, 1) + 0.25 * waves(u * 2.3, v * 2.3, 2) - 0.5) * 1.5;
    // Up a tier at once where it is sharp, and as a slope where it is not.
    const [n, part] = [Math.floor((raw + shift) / tier), (((raw + shift) / tier) % 1 + 1) % 1];
    const edge = 0.5 - 0.46 * Math.min(1, Math.max(0, (waves(x / 17, z / 17, 3) - (1 - sharp)) * 4 + 0.5));
    const tiered = tier * (n + smooth(0.5 - edge, 0.5 + edge, part)) - shift;
    const own = tiered + 1.6 * (waves(x / 7, z / 7, 4) - 0.5);
    const far = Math.min(z1 - z, z - z0);
    const near = z1 - z < z - z0 ? 0 : climb;
    heights.push(Math.min(most, Math.max(least, near + (own - near) * smooth(0, Math.min(17, long * 0.3), far))));
  }
  const isEnd = (k: number) => k < row || k >= row * along;

  /** The cheapest way over the net from some corners to others, as one that walks to `next` corners pays for it. */
  function wayTo(from: number, isThere: (k: number) => boolean, costs: (a: number, b: number, far: number) => number): number[] {
    const [cost, before] = [new Float64Array(heights.length).fill(Infinity), new Int32Array(heights.length).fill(-1)];
    const done = new Uint8Array(heights.length);
    const open = [from];
    cost[from] = 0;
    while (open.length) {
      let best = 0;
      for (let n = 1; n < open.length; n++) if (cost[open[n]] < cost[open[best]]) best = n;
      const at = open[best];
      open[best] = open[open.length - 1];
      open.pop();
      if (done[at]) continue;
      done[at] = 1;
      if (isThere(at)) {
        const way = [at];
        while (before[way[0]] >= 0) way.unshift(before[way[0]]);
        return way;
      }
      const [i, j] = [at % row, Math.floor(at / row)];
      for (let q = -1; q <= 1; q++) for (let p = -1; p <= 1; p++) {
        if ((!p && !q) || i + p < 0 || i + p > across || j + q < 0 || j + q > along) continue;
        const to = at + p + q * row;
        const paid = cost[at] + costs(at, to, Math.hypot(p * dx, q * dz));
        if (paid < cost[to]) { cost[to] = paid; before[to] = at; open.push(to); }
      }
    }
    return [from];
  }
  /** As a line, without the corners that come of the net, and with a point each half metre. */
  function eased(way: readonly number[]): Way[] {
    let line = way.map((k) => ({ x: xOf(k % row), z: zOf(Math.floor(k / row)) }));
    for (let round = 0; round < 3; round++) line = line.map((one, k) => (k && k < line.length - 1 ? { x: (line[k - 1].x + 2 * one.x + line[k + 1].x) / 4, z: (line[k - 1].z + 2 * one.z + line[k + 1].z) / 4 } : one));
    const fine: Way[] = [line[0]];
    for (let k = 0; k + 1 < line.length; k++) {
      const parts = Math.max(1, Math.round(Math.hypot(line[k + 1].x - line[k].x, line[k + 1].z - line[k].z) / 0.5));
      for (let n = 1; n <= parts; n++) fine.push({ x: line[k].x + ((line[k + 1].x - line[k].x) * n) / parts, z: line[k].z + ((line[k + 1].z - line[k].z) * n) / parts });
    }
    return fine;
  }
  const evenAt = (x: number, z: number) => {
    const [u, v] = [Math.min(across - 1e-6, Math.max(0, (x + half) / dx)), Math.min(along - 1e-6, Math.max(0, (z - z0) / dz))];
    const [i, j] = [Math.floor(u), Math.floor(v)];
    const k = j * row + i;
    const [p, q] = [u - i, v - j];
    return (heights[k] * (1 - p) + heights[k + 1] * p) * (1 - q) + (heights[k + row] * (1 - p) + heights[k + row + 1] * p) * q;
  };

  // The stream: from the highest of a few places down to one side.
  const stream: Bed[] = [];
  if (rng() < 0.85) {
    const side = rng() < 0.5 ? -1 : 1;
    let source = -1;
    for (let n = 0; n < 14; n++) {
      const one = Math.round(across * between(0.12, 0.88)) + row * Math.round(along * between(0.25, 0.75));
      const reach = (k: number) => heights[k] + 0.05 * Math.abs(side * half - xOf(k % row));
      if (source < 0 || reach(one) > reach(source)) source = one;
    }
    const line = eased(wayTo(source, (k) => k % row === (side < 0 ? 0 : across), (a, b, far) => {
      const j = Math.floor(b / row);
      // It likes a brink.
      const drop = heights[a] - heights[b];
      return far * (drop > 1.4 ? 0.1 : 1.3 + 0.8 * hash01(seed + 9, b)) + 5 * Math.max(0, heights[b] - heights[a]) + (j < 5 || j > along - 5 ? 60 : 0);
    }));
    let y = Infinity;
    line.forEach((at, k) => stream.push({ ...at, y: (y = Math.min(y - 0.012, evenAt(at.x, at.z) - 0.35)), wide: 1.5 + 0.9 * smooth(0, 60, k) }));
    // Where it goes down steeply it falls, all at once, and has dug itself a pool.
    for (let k = 0; k + 1 < stream.length; k++) {
      let end = k;
      while (end + 1 < stream.length && end - k < 9 && stream[end].y - stream[end + 1].y > 0.24) end++;
      if (stream[k].y - stream[end].y < 1.6) continue;
      for (let n = k + 1; n < end; n++) stream[n].y = stream[end].y;
      for (let n = k + 1; n < Math.min(stream.length, k + 14); n++) stream[n].wide += 1.5 * smooth(13, 5, n - k) * smooth(0, 3, n - k);
      k = end;
    }
    for (let k = 0; k < heights.length; k++) {
      if (isEnd(k)) continue;
      const { off, at } = nearestOf(stream, xOf(k % row), zOf(Math.floor(k / row)));
      const { y: level, wide } = stream[Math.round(at)];
      const over = Math.max(0, off - wide - 0.9);
      if (over > 7) continue;
      heights[k] = over ? Math.min(level + 0.15 + 0.5 * over + (over > 2.5 ? (over - 2.5) * 1.5 : 0), Math.max(level + 0.15 - 0.25 * over, heights[k])) : off < wide * 0.75 ? level - 0.65 : level - 0.35;
    }
  }
  const isWet = (k: number) => stream.length > 0 && (() => { const { off, at } = nearestOf(stream, xOf(k % row), zOf(Math.floor(k / row))); return off < stream[Math.round(at)].wide + 0.9; })();
  const wet = Uint8Array.from(heights, (_, k) => (isWet(k) ? 1 : 0));

  // The trails: each looks for easy ground, and keeps away from the others.
  const trails: Way[][] = [];
  const worn = new Uint8Array(heights.length);
  const many = Math.max(2, Math.round(half / 9));
  for (let n = 0; n < many; n++) {
    const column = (part: number) => Math.min(across - 1, Math.max(1, Math.round(part * across)));
    const [start, end] = [column((n + between(0.25, 0.75)) / many), column((n + between(0.25, 0.75)) / many)];
    const near = heights.map((_, k) => trails.reduce((sum, line) => sum + 14 * smooth(9, 2, nearestOf(line, xOf(k % row), zOf(Math.floor(k / row))).off), 0));
    const line = eased(wayTo(along * row + start, (k) => k === end, (a, b, far) => {
      const i = b % row;
      const steep = Math.abs(heights[b] - heights[a]) / far;
      return far * (1 + 0.5 * hash01(seed + 21, b) + 1.5 * steep + (i < 2 || i > across - 2 ? 2 : 0)) + near[b] + 5 * wet[b] + (steep > WALKED ? 9 + 5 * (steep * far - 1) : 0);
    }));
    trails.push(line);
    // How high it goes: as the ground does, but never too steep.
    const own = line.map(({ x, z }) => evenAt(x, z));
    for (let round = 0; round < 400; round++) {
      let isSteep = false;
      for (let k = 0; k + 1 < own.length; k++) {
        const over = Math.abs(own[k + 1] - own[k]) - 0.42 * Math.hypot(line[k + 1].x - line[k].x, line[k + 1].z - line[k].z);
        if (over < 0.002) continue;
        isSteep = true;
        const up = own[k + 1] > own[k] ? 1 : -1;
        const [isFirst, isLast] = [k === 0, k + 1 === own.length - 1];
        own[k] += up * over * (isFirst ? 0 : isLast ? 1 : 0.5);
        own[k + 1] -= up * over * (isLast ? 0 : isFirst ? 1 : 0.5);
      }
      if (!isSteep) break;
    }
    for (let k = 0; k < heights.length; k++) {
      if (isEnd(k)) continue;
      const { off, at } = nearestOf(line, xOf(k % row), zOf(Math.floor(k / row)));
      const over = off - 2.9;
      if (over > 3) continue;
      if (over <= 0) worn[k] = 1;
      if (wet[k]) continue;
      const level = own[Math.round(at)];
      heights[k] = over <= 0 ? level : Math.min(level + over * 2.6, Math.max(level - over * 2.6, heights[k]));
    }
  }

  const four = (i: number, j: number) => { const k = j * row + i; return [heights[k], heights[k + 1], heights[k + row], heights[k + row + 1]] as const; };
  const isCliff = (i: number, j: number) => { const [a, b, c, d] = four(i, j); return Math.max(Math.abs(a - b), Math.abs(c - d)) > WALKED * dx + 0.12 || Math.max(Math.abs(a - c), Math.abs(b - d)) > WALKED * dz + 0.12; };
  // What is neither easy nor a cliff is worn down; and the trails are easy in any case.
  function wearDown() {
    for (let round = 0; round < 160; round++) {
      let isSteep = false;
      const keep = (a: number, b: number, far: number) => {
        const steep = Math.abs(heights[a] - heights[b]);
        const over = steep - WALKED * far;
        if (over < 0.01 || (steep > LEAST_CLIFF && !(worn[a] && worn[b]))) return;
        isSteep = true;
        const up = heights[a] > heights[b] ? 1 : -1;
        heights[a] -= isEnd(a) ? 0 : up * over * (isEnd(b) ? 1 : 0.5);
        heights[b] += isEnd(b) ? 0 : up * over * (isEnd(a) ? 1 : 0.5);
      };
      for (let j = 0; j <= along; j++) for (let i = 0; i <= across; i++) {
        const k = j * row + i;
        if (i < across) keep(k, k + 1, dx);
        if (j < along) keep(k, k + row, dz);
      }
      if (!isSteep) break;
    }
  }
  wearDown();
  // Nor are there cliffs of a step or two.
  for (let round = 0; round < 3; round++) {
    const known = new Uint8Array(across * along);
    let isAny = false;
    for (let first = 0; first < known.length; first++) {
      if (known[first] || !isCliff(first % across, Math.floor(first / across))) continue;
      const all = [first];
      known[first] = 1;
      for (let n = 0; n < all.length; n++) for (let q = -1; q <= 1; q++) for (let p = -1; p <= 1; p++) {
        const [i, j] = [all[n] % across + p, Math.floor(all[n] / across) + q];
        if (i < 0 || j < 0 || i >= across || j >= along || known[j * across + i] || !isCliff(i, j)) continue;
        known[j * across + i] = 1;
        all.push(j * across + i);
      }
      if (all.length >= FEWEST) continue;
      isAny = true;
      for (const one of all) { const k = Math.floor(one / across) * row + (one % across); worn[k] = worn[k + 1] = worn[k + row] = worn[k + row + 1] = 1; }
    }
    if (!isAny) break;
    wearDown();
  }
  for (let k = 0; k < heights.length; k++) heights[k] = Math.round(heights[k] * 1000) / 1000;

  const topOf = (i: number, j: number) => {
    const own = four(i, j);
    if (!isCliff(i, j)) return own;
    const middle = (Math.min(...own) + Math.max(...own)) / 2;
    const high = own.filter((one) => one >= middle);
    const mean = high.reduce((sum, one) => sum + one, 0) / high.length;
    return own.map((one) => (one >= middle ? one : mean)) as unknown as readonly [number, number, number, number];
  };
  const heightAt = (x: number, z: number) => {
    const [u, v] = [Math.min(across - 1e-6, Math.max(0, (x + half) / dx)), Math.min(along - 1e-6, Math.max(0, (z - z0) / dz))];
    const [i, j] = [Math.floor(u), Math.floor(v)];
    const [a, b, c, d] = topOf(i, j);
    const [p, q] = [u - i, v - j];
    return (a * (1 - p) + b * p) * (1 - q) + (c * (1 - p) + d * p) * q;
  };
  // The water goes by its bed again, for that may have moved, and right up to the brinks.
  let y = Infinity;
  for (const one of stream) one.y = y = Math.min(y, heightAt(one.x, one.z) + 0.5);
  return { across, along, heights, topOf, isCliff, heightAt, stream, trails };
}
