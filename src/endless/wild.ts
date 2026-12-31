// Wild country on the bridge, on the ground that `terrain.ts` makes up: its cliffs, its stream with a fall over every brink, its trails,
// and the woods, rocks, brushwood and tall grass that are on it. In metres, and forwards is towards -z.
import * as THREE from 'three';
import { hash01 } from '../materials/noise';
import type { Rgb } from '../maze/plan';
import { box, turned } from '../props/parts';
import { LEAVES, PATH, PARAPET, THICK, type Builder } from './builder';
import { drawnOut, layField, sheet, sideParapet, spill } from './ground';
import { nearestOf, terrainOf } from './terrain';

const mixed = (a: Rgb, share: number): Rgb => [Math.min(1, a[0] * share), Math.min(1, a[1] * share), Math.min(1, a[2] * share)];
const GREY: Rgb = [0.44, 0.42, 0.38];
const BARK: Rgb = [0.6, 0.52, 0.44];

/** A stone with flat faces, unlike any other. */
export function rock(b: Builder, x: number, z: number, y: number, size: number, tint: Rgb = mixed(GREY, b.between(0.75, 1.2))) {
  const isBig = size > 0.9;
  const shape = new THREE.IcosahedronGeometry(size, isBig ? 1 : 0);
  const places = shape.attributes.position;
  const [seed, wide, tall] = [Math.floor(b.rng() * 1e6), b.between(0.85, 1.3), b.between(0.6, 1)];
  for (let n = 0; n < places.count; n++) {
    const [p, q, r] = [places.getX(n), places.getY(n), places.getZ(n)];
    const swell = 0.72 + 0.5 * hash01(Math.round((p + 2 * q) * 97 / size) + seed, Math.round((r - q) * 89 / size));
    places.setXYZ(n, p * swell * wide, q * swell * tall, r * swell);
  }
  shape.rotateY(b.between(0, 6)).computeVertexNormals();
  b.shape('Dyed', shape.translate(x, y + size * 0.25, z), { tint, isFine: !isBig, shadow: isBig });
  if (isBig) b.solid(x, z, size * 1.5, size * 1.5, y - 0.5, y + size * 0.85);
}

/** A crown or a bush: a rough ball with flat faces. */
function leaves(b: Builder, x: number, y: number, z: number, r: number, tint: Rgb, flat = 0.8, isFine = false) {
  const shape = new THREE.IcosahedronGeometry(r, r > 0.9 ? 1 : 0);
  const places = shape.attributes.position;
  const seed = Math.floor(b.rng() * 1e6);
  for (let n = 0; n < places.count; n++) {
    const [p, q, s] = [places.getX(n), places.getY(n), places.getZ(n)];
    const swell = 0.75 + 0.5 * hash01(Math.round((p + 2 * q) * 97 / r) + seed, Math.round((s - q) * 89 / r));
    places.setXYZ(n, p * swell, q * swell * flat, s * swell);
  }
  shape.computeVertexNormals();
  b.shape('Dyed', shape.translate(x, y, z), { tint, sky: 0.85, isFine, shadow: !isFine });
}
/** A stick from one place to another, thinner at its end. */
function limb(b: Builder, from: readonly [number, number, number], to: readonly [number, number, number], r0: number, r1: number, isFine = false) {
  const [p, q] = [new THREE.Vector3(...from), new THREE.Vector3(...to)];
  const way = q.clone().sub(p);
  const long = way.length();
  const shape = new THREE.CylinderGeometry(r1, r0, long, 6).translate(0, long / 2, 0).applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), way.normalize()));
  b.shape('Rough timber', shape.translate(...from), { tint: BARK, isFine });
}
/** A pine or fir that has stood in the wind. */
function pine(b: Builder, x: number, z: number, y: number, size: number) {
  const high = 7.5 * size;
  const [dx, dz] = [b.between(-0.5, 0.5) * size, b.between(-0.5, 0.5) * size];
  limb(b, [x, y - 0.3, z], [x + dx, y + high * 0.9, z + dz], 0.24 * size, 0.05);
  const green: Rgb = b.season === 'autumn' && b.chance(0.2) ? [0.5, 0.4, 0.1] : mixed([0.12, 0.25, 0.12], b.between(0.75, 1.25));
  const tiers = 5;
  for (let k = 0; k < tiers; k++) {
    const part = k / (tiers - 1);
    const r = (1.9 - 1.4 * part) * size * b.between(0.8, 1.15);
    const at = 0.24 + 0.62 * part;
    const cone = new THREE.ConeGeometry(r, high * 0.27, 7, 1, true).toNonIndexed();
    const places = cone.attributes.position;
    // Its boughs hang down unevenly.
    for (let n = 0; n < places.count; n++) if (places.getY(n) < 0) { const h = hash01(Math.round(places.getX(n) * 31) + k * 77, Math.round(places.getZ(n) * 37)); places.setXYZ(n, places.getX(n) * (0.72 + 0.5 * h), places.getY(n) - 0.5 * h * size, places.getZ(n) * (0.72 + 0.5 * h)); }
    cone.computeVertexNormals();
    b.shape('Dyed', cone.rotateY(k * 1.3).translate(x + dx * at, y + high * at + high * 0.1, z + dz * at), { tint: mixed(green, 0.8 + 0.4 * part), sky: 0.6 + 0.35 * part });
  }
  b.solid(x, z, 0.5 * size, 0.5 * size, y - 0.5, y + high * 0.8);
}
/** An old tree, crooked, with boughs that go their own way. */
function oldTree(b: Builder, x: number, z: number, y: number, size: number) {
  const high = b.between(2.4, 3.4) * size;
  const lean = b.between(0, 6.3);
  const bend: [number, number, number] = [x + Math.cos(lean) * 0.45 * size, y + high * 0.55, z + Math.sin(lean) * 0.45 * size];
  const crown: [number, number, number] = [x + Math.cos(lean + 1.6) * 0.4 * size, y + high, z + Math.sin(lean + 1.6) * 0.4 * size];
  limb(b, [x, y - 0.4, z], bend, 0.42 * size, 0.28 * size);
  limb(b, bend, crown, 0.29 * size, 0.18 * size);
  for (let k = 0; k < 3; k++) { const at = lean + k * 2.1; limb(b, [x + Math.cos(at) * 0.75 * size, y - 0.15, z + Math.sin(at) * 0.75 * size], [x, y + 0.55 * size, z], 0.06, 0.2 * size, true); }
  const isBare = b.season === 'winter' || b.chance(0.08);
  const tint = b.pick(LEAVES[b.season === 'spring' ? 'summer' : b.season]);
  const boughs = isBare ? 7 : 5;
  for (let k = 0; k < boughs; k++) {
    const [angle, long] = [k * ((2 * Math.PI) / boughs) + b.between(-0.4, 0.4), b.between(1.4, 2.4) * size];
    const from = k % 2 ? bend : crown;
    const to: [number, number, number] = [from[0] + Math.cos(angle) * long, from[1] + b.between(0.3, 1.2) * size, from[2] + Math.sin(angle) * long];
    limb(b, from, to, 0.13 * size, 0.05 * size);
    if (isBare) for (const aside of [-0.5, 0.5]) limb(b, to, [to[0] + Math.cos(angle + aside) * 0.9 * size, to[1] + 0.6 * size, to[2] + Math.sin(angle + aside) * 0.9 * size], 0.05 * size, 0.01, true);
    else leaves(b, to[0], to[1] + 0.3 * size, to[2], b.between(0.95, 1.4) * size, mixed(tint, b.between(0.75, 1.15)), 0.7);
  }
  if (!isBare) leaves(b, crown[0], crown[1] + 0.9 * size, crown[2], 1.4 * size, tint, 0.75);
  b.solid(x, z, 0.8 * size, 0.8 * size, y - 0.5, y + high);
}
/** Blades from one root, seen from both sides: tall grass, or a fern if they are broad and hang. */
function tuft(b: Builder, x: number, z: number, y: number, tall: number, isFern: boolean, tint: Rgb) {
  const many = isFern ? 7 : 6;
  const places: number[] = [];
  const turn = b.between(0, 6);
  for (let k = 0; k < many; k++) {
    const angle = turn + (k / many) * 2 * Math.PI;
    const [cos, sin] = [Math.cos(angle), Math.sin(angle)];
    const [out, wide, high] = isFern ? [0.75, 0.13, tall * b.between(0.5, 0.8)] : [b.between(0.12, 0.4), 0.05, tall * b.between(0.65, 1.1)];
    const root = isFern ? 0.05 : 0.14 * b.rng();
    const [p, q] = [[x + cos * root - sin * wide, y - 0.05, z + sin * root + cos * wide], [x + cos * root + sin * wide, y - 0.05, z + sin * root - cos * wide]];
    const tip = [x + cos * (root + out), y + high, z + sin * (root + out)];
    places.push(...p, ...q, ...tip, ...q, ...p, ...tip);
  }
  const shape = sheet(places);
  // Lit as the ground is, for a meadow of it to be of one piece.
  const normal = shape.attributes.normal;
  for (let k = 0; k < normal.count; k++) normal.setXYZ(k, 0, 1, 0);
  b.shape('Dyed', shape, { tint, isFine: true, shadow: false, sky: 0.9 });
}

/** The whole of a section but for the pavement at its ends, from 0 to `climb`. It gives how far down it goes. */
export function wild(b: Builder, width: number, climb: number): number {
  const half = width / 2;
  const [z1, z0] = [-PATH, -b.long + PATH];
  const long = z1 - z0;
  const land = terrainOf({ rng: b.rng, half, z0, z1, climb });
  const { across, along, heights, topOf, isCliff, heightAt: groundAt, stream, trails } = land;
  const [dx, dz] = [width / across, long / along];
  const [xOf, zOf] = [(i: number) => -half + i * dx, (j: number) => z0 + j * dz];
  const bottom = Math.min(0, climb, ...heights) - 1.2 - THICK;
  layField(b, half, { z1, z0 }, bottom, across, along, heights.map((y) => y - bottom), isCliff);

  // The cliffs: a square with one through it is rock up to its brink, with walls towards all that is lower.
  const isIn = (i: number, j: number) => i >= 0 && j >= 0 && i < across && j < along;
  interface Wall { ends: readonly [number, number][]; out: readonly [number, number]; tops: readonly [number, number]; feet: readonly [number, number] }
  const walls: Wall[] = [];
  const leans = new Map<string, [number, number]>();
  /** The lowest brink at each corner, for all the walls that meet there to jut out alike. */
  const brinks = new Map<string, number>();
  const caps: number[] = [];
  for (let j = 0; j < along; j++) for (let i = 0; i < across; i++) {
    const own = topOf(i, j);
    if (isCliff(i, j)) {
      const [p, q, r, s] = [[xOf(i), own[0], zOf(j)], [xOf(i + 1), own[1], zOf(j)], [xOf(i), own[2], zOf(j + 1)], [xOf(i + 1), own[3], zOf(j + 1)]];
      for (const one of [p, r, s, p, s, q]) caps.push(...one);
      b.solid(xOf(i) + dx / 2, zOf(j) + dz / 2, dx, dz, bottom, Math.min(...own) + 0.02);
    }
    for (const [p, q, n, m, beyond] of [[0, 1, 0, -1, [2, 3]], [2, 3, 0, 1, [0, 1]], [0, 2, -1, 0, [1, 3]], [1, 3, 1, 0, [0, 2]]] as const) {
      // At its ends it comes down to the pavement, and the sides of the bridge have walls of their own.
      if (!m && !isIn(i + n, j)) continue;
      const next = isIn(i + n, j + m) ? topOf(i + n, j + m) : undefined;
      const cornerOf = (k: number) => heights[(j + (k >> 1)) * (across + 1) + i + (k & 1)];
      const feet = [next?.[beyond[0]] ?? cornerOf(p), next?.[beyond[1]] ?? cornerOf(q)] as const;
      const tops = [own[p], own[q]] as const;
      if (Math.max(tops[0] - feet[0], tops[1] - feet[1]) < 0.06) continue;
      const ends = [p, q].map((k) => [i + (k & 1), j + (k >> 1)] as [number, number]);
      walls.push({ ends, out: [n, m], tops, feet });
      ends.forEach((end, k) => brinks.set(end.join(), Math.min(tops[k], brinks.get(end.join()) ?? Infinity)));
      for (const end of ends) { const lean = leans.get(end.join()) ?? [0, 0]; leans.set(end.join(), [lean[0] + n, lean[1] + m]); }
    }
  }
  const faces: number[] = [];
  /** The ledges are as high all over, but for a little, for one wall to meet the next without a slit. */
  const LEDGE = 1.15;
  for (const { ends, out, tops, feet } of walls) {
    const [low, high] = [Math.floor((Math.min(...feet) - 0.5) / LEDGE) - 1, Math.ceil(Math.max(...tops) / LEDGE) + 1];
    const at = (part: number, k: number) => {
      const [x, z] = [xOf(ends[0][0] + (ends[1][0] - ends[0][0]) * part), zOf(ends[0][1] + (ends[1][1] - ends[0][1]) * part)];
      const top = tops[0] + (tops[1] - tops[0]) * part;
      const foot = Math.min(top, feet[0] + (feet[1] - feet[0]) * part - 0.5);
      const lean = part === 0.5 ? out : leans.get(ends[part].join())!;
      const n = Math.round(x * 10) * 7 + Math.round(z * 10) * 13 + 90000;
      const y = (k + 0.5 * (hash01(n, k + 509) - 0.5)) * LEDGE;
      // It juts out here and there, but not at its brink.
      const brink = part === 0.5 ? top : Math.min(top, brinks.get(ends[part].join())!);
      const bulge = y >= brink ? 0 : 0.95 * hash01(n, k + 500) * Math.min(1, (brink - y) / 0.7);
      const far = Math.hypot(...lean) || 1;
      return [x + (lean[0] / far) * bulge, Math.max(foot, Math.min(top, y)), z + (lean[1] / far) * bulge];
    };
    // As it is seen from the outside.
    const isTurned = out[1] ? out[1] < 0 : out[0] > 0;
    for (const [from, to] of isTurned ? [[0.5, 0], [1, 0.5]] : [[0, 0.5], [0.5, 1]]) for (let k = low; k < high; k++) {
      const [p, q, r, s] = [at(from, k), at(to, k), at(to, k + 1), at(from, k + 1)];
      if (s[1] - p[1] < 0.01 && r[1] - q[1] < 0.01) continue;
      for (const one of [p, q, r, p, r, s]) faces.push(...one);
    }
  }
  const tone = mixed(GREY, 0.95);
  if (faces.length) b.shape('Dyed', sheet(faces), { tint: tone, isFlat: true });
  if (caps.length) b.shape('Meadow grass', sheet(caps), { tint: b.grass, isFlat: true });

  // The water: level by level, and over the brinks in one leap.
  const places: number[] = [];
  const over = (list: readonly number[][]) => { for (const one of list) places.push(...one); };
  const sideOf = (k: number, out: number, y: number, ahead = 0): number[] => {
    const [p, q] = [stream[Math.max(0, k - 2)], stream[Math.min(stream.length - 1, k + 2)]];
    const far = Math.hypot(q.x - p.x, q.z - p.z) || 1;
    const [ux, uz] = [(q.x - p.x) / far, (q.z - p.z) / far];
    const { x, z } = stream[k];
    return [Math.max(-half, Math.min(half, x - uz * out + ux * ahead)), y, z + ux * out + uz * ahead];
  };
  const falls: { x: number; z: number; y: number }[] = [];
  for (let k = 0; k + 1 < stream.length; k++) {
    const [one, next] = [stream[k], stream[k + 1]];
    if (one.y - next.y < 0.7) {
      // From left to right as it flows, seen from above.
      const [p, q, r, s] = [sideOf(k, -one.wide, one.y), sideOf(k, one.wide, one.y), sideOf(k + 1, next.wide, next.y), sideOf(k + 1, -next.wide, next.y)];
      over([p, q, r, p, r, s]);
      continue;
    }
    falls.push(next);
    const drop = one.y - next.y;
    const course = [[0, 0], [0.7, 0.03], [1.3, 0.25], [1.8, 1], [2.1, Math.max(1.3, drop * 0.7)], [2.3, drop + 0.3]];
    for (let m = 0; m + 1 < course.length; m++) for (let n = 0; n < 4; n++) {
      const at = (c: number, part: number) => sideOf(k, (part / 4 - 0.5) * 2 * one.wide * (0.92 + 0.05 * c), one.y - course[c][1], course[c][0] + 0.12 * Math.sin(part * 2.4 + c));
      const [p, q, r, s] = [at(m, n), at(m, n + 1), at(m + 1, n + 1), at(m + 1, n)];
      over([p, q, r, p, r, s]);
    }
  }
  if (places.length) {
    b.water(sheet(places));
    b.water(new THREE.CircleGeometry(stream[0].wide + 0.9, 12).rotateX(-Math.PI / 2).translate(stream[0].x, stream[0].y + 0.01, stream[0].z));
  }
  const wetAt = (x: number, z: number) => { if (!stream.length) return Infinity; const { off, at } = nearestOf(stream, x, z); return off - stream[Math.round(at)].wide; };

  // The sides, down to the arches, with a parapet that has long been crumbling.
  const mouth = stream[stream.length - 1];
  for (const side of [-1, 1] as const) {
    const x = side * half;
    // It has a corner on both sides of a brink.
    const edge = Array.from({ length: along * 2 }, (_, k) => { const z = zOf((k + 1) >> 1) + (k % 2 ? -0.02 : 0.02); return [z, groundAt(x, z) - 0.02] as const; });
    b.shape('Rubble wall', drawnOut([[z0, bottom], ...edge, [z1, bottom]], Math.min(x, x - side * 0.4), Math.max(x, x - side * 0.4)), { shadow: false });
    const gaps: [number, number][] = [];
    if (mouth && Math.sign(mouth.x) === side) {
      gaps.push([mouth.z - mouth.wide - 0.4, mouth.z + mouth.wide + 0.4]);
      b.lift = mouth.y + 0.14;
      spill(b, side, half, mouth.z - mouth.wide + 0.1, mouth.z + mouth.wide - 0.1);
      b.lift = 0;
    }
    for (const [from, to] of [[z1 - 4, z1 - long * 0.4], [z1 - long * 0.6, z0 + 4]]) if (b.chance(0.5)) { const at = b.between(to + 4, from); if (gaps.every(([p, q]) => at < p - 1 || at - 4 > q + 1)) gaps.push([at - b.between(2, 4), at]); }
    sideParapet(b, side * (half - PARAPET.thick / 2), { z1, z0, y1: 0, y0: climb }, (z) => groundAt(x - side * 0.2, z), false, gaps);
  }

  // Not all of the trails are still to be seen.
  const seen = trails.filter((_, k) => !k || b.chance(0.6));
  for (const line of seen) {
    const strip: number[] = [];
    const at = (k: number, part: number) => {
      const [p, q] = [line[Math.max(0, k - 2)], line[Math.min(line.length - 1, k + 2)]];
      const far = Math.hypot(q.x - p.x, q.z - p.z) || 1;
      const out = part * (0.85 + 0.25 * hash01(k >> 1, part > 0 ? 3 : 4));
      const [x, z] = [Math.max(-half + 0.8, Math.min(half - 0.8, line[k].x + ((q.z - p.z) / far) * out)), Math.max(z0, Math.min(z1, line[k].z - ((q.x - p.x) / far) * out))];
      return [x, groundAt(x, z) + 0.07, z];
    };
    for (let k = 0; k + 2 < line.length; k += 2) {
      const { x, z } = line[k];
      if (wetAt(x, z) < 0.7) {
        // Stones to step on through the water.
        if (k % 4 === 0) b.shape('Carved stone', turned([[0.5, 0], [0.62, 0.35], [0.48, 0.5], [0, 0.52]], x, groundAt(x, z) + 0.12, z, 7), { shadow: false });
        continue;
      }
      for (const [m, n] of [[-1, 0], [0, 1]]) for (const one of [at(k, m), at(k, n), at(k + 2, n), at(k, m), at(k + 2, n), at(k + 2, m)]) strip.push(...one);
    }
    if (strip.length) b.shape('Gravel', sheet(strip), { tint: [0.8, 0.72, 0.6], shadow: false });
  }

  // What grows and lies about: woods in some places, clearings in others.
  const isByCliff = (x: number, z: number, far: number) => { for (let p = -1; p <= 1; p++) for (let q = -1; q <= 1; q++) { const [i, j] = [Math.floor((x + p * far + half) / dx), Math.floor((z + q * far - z0) / dz)]; if (isIn(i, j) && isCliff(i, j)) return true; } return false; };
  const trailOff = (x: number, z: number) => Math.min(...trails.map((line) => nearestOf(line, x, z).off));
  const [p1, p2] = [b.between(0, 6), b.between(0, 6)];
  const woods = (x: number, z: number) => 0.5 + 0.28 * Math.sin(x * 0.17 + p1) + 0.28 * Math.sin(z * 0.19 + p2 + x * 0.05);
  const area = width * long;
  const stood: { x: number; z: number; r: number }[] = [];
  const place = (r: number) => {
    const [x, z] = [b.between(-half + 1.6, half - 1.6), b.between(z0 + 1.8, z1 - 1.8)];
    return { x, z, y: groundAt(x, z), isFree: stood.every((one) => Math.hypot(one.x - x, one.z - z) > one.r + r) && !isByCliff(x, z, 0.4 + r * 0.6) && wetAt(x, z) > 0.6 + r && trailOff(x, z) > 1.7 + r };
  };
  const evergreen = b.between(0.15, 0.75);
  const mostTrees = Math.min(70, area / 62);
  let trees = 0;
  for (let tries = 0; tries < mostTrees * 5 && trees < mostTrees; tries++) {
    const at = place(1.9);
    if (!at.isFree || woods(at.x, at.z) < b.rng()) continue;
    trees++;
    stood.push({ ...at, r: 1.9 });
    if (b.chance(evergreen)) pine(b, at.x, at.z, at.y, b.between(0.7, 1.45)); else oldTree(b, at.x, at.z, at.y, b.between(0.85, 1.5));
  }
  for (let k = 0; k < area / 130; k++) {
    const size = b.chance(0.35) ? b.between(1, 1.9) : b.between(0.3, 0.9);
    const at = place(size);
    if (!at.isFree) continue;
    if (size > 0.9) stood.push({ ...at, r: size });
    rock(b, at.x, at.z, at.y, size);
  }
  // Along the foot of the cliffs, and where the water comes down.
  for (const { ends, out, tops, feet } of walls) {
    if (tops[0] - feet[0] < 2 || !b.chance(0.3)) continue;
    const off = b.between(1, 2);
    const [x, z] = [xOf(ends[0][0]) + out[0] * off, zOf(ends[0][1]) + out[1] * off];
    if (Math.abs(x) < half - 1 && wetAt(x, z) > 0.3 && trailOff(x, z) > 2.6) rock(b, x, z, groundAt(x, z), b.between(0.35, 1.2), tone);
  }
  for (const { x, z } of falls) for (let k = 0; k < 9; k++) {
    const angle = (k / 9) * 2 * Math.PI;
    const [p, q] = [x + 3.6 * Math.cos(angle), z + 3.6 * Math.sin(angle)];
    if (Math.abs(p) < half - 1 && wetAt(p, q) > -0.3 && wetAt(p, q) < 1.5 && !isByCliff(p, q, 0.3)) rock(b, p, q, groundAt(p, q), b.between(0.3, 0.75), tone);
  }
  for (let k = 0; k < 3; k++) {
    const at = place(2.2);
    if (!at.isFree) continue;
    const [angle, far] = [b.between(0, 6), b.between(1.6, 2.6)];
    const end = (part: number): [number, number, number] => { const [x, z] = [at.x + Math.cos(angle) * far * part, at.z + Math.sin(angle) * far * part]; return [x, groundAt(Math.max(-half, Math.min(half, x)), Math.max(z0, Math.min(z1, z))) + 0.3, z]; };
    limb(b, end(-1), end(1), 0.36, 0.26);
    b.solid(at.x, at.z, 1, 1, at.y - 0.3, at.y + 0.55);
    stood.push({ ...at, r: 1.4 });
  }
  const leaf = b.season === 'winter' ? ([0.3, 0.24, 0.16] as Rgb) : b.pick(LEAVES[b.season === 'spring' ? 'summer' : b.season]);
  for (let k = 0; k < area / 60; k++) {
    const at = place(0.5);
    if (!at.isFree || b.rng() > woods(at.x, at.z) + 0.25) continue;
    const size = b.between(0.45, 0.95);
    for (let n = 0; n < 2; n++) leaves(b, at.x + b.between(-0.5, 0.5) * size * 1.6, at.y + size * 0.4, at.z + b.between(-0.5, 0.5) * size * 1.6, size * b.between(0.7, 1), mixed(leaf, b.between(0.6, 1.1)), 0.85, true);
  }
  // Tall grass in the clearings, and ferns under the trees.
  const straw: Rgb = b.season === 'autumn' ? [0.72, 0.55, 0.24] : b.season === 'winter' ? [0.62, 0.55, 0.4] : b.season === 'summer' ? [0.5, 0.56, 0.2] : [0.36, 0.55, 0.16];
  for (let k = 0; k < Math.min(900, area / 5); k++) {
    const at = place(0);
    if (wetAt(at.x, at.z) < 0.4 || isByCliff(at.x, at.z, 0.2) || trailOff(at.x, at.z) < 1.2) continue;
    const isFern = woods(at.x, at.z) > 0.62;
    if (!isFern && b.rng() < 0.75 * woods(at.x, at.z)) continue;
    tuft(b, at.x, at.z, at.y, isFern ? b.between(0.6, 1) : b.between(0.6, 1.35), isFern, mixed(isFern ? mixed(leaf, 0.9) : straw, b.between(0.75, 1.1)));
  }
  // The pavement goes down to the arches at both ends.
  for (const [from, to, y] of [[0, -PATH, 0], [z0, z0 - PATH, climb]]) {
    if (y - THICK > bottom + 0.05) b.shape('Rubble wall', box(width, y - THICK - bottom, PATH, 0, (y - THICK + bottom) / 2, (from + to) / 2), { shadow: false });
    for (const side of [-1, 1]) b.parapet(side * (half - PARAPET.thick / 2), from, side * (half - PARAPET.thick / 2), to, y);
  }
  return bottom;
}
