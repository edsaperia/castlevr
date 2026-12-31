// The places that an area out of doors can be: gardens, copses, mazes, cloisters, ponds and the rest. In metres.
import * as THREE from 'three';
import { fitBench } from '../gardenFitting';
import type { Rgb } from '../maze/plan';
import { pointedArch, slab } from '../props/arches';
import { box, turned } from '../props/parts';
import { METRES_PER_UNIT } from '../scale';
import { deep, inset, LEAVES, middle, PARAPET, spread, VERDIGRIS, wide, type Area, type Builder, type Way } from './builder';

export const GRASS: Rgb = [1, 1, 1];
export type Kind = (b: Builder, area: Area) => void;

export const bed = (b: Builder, x: number, z: number, y = 0) => b.garden(x, z, y, { kind: 'Flower bed', width: 4, height: 2, design: 'Box', version: Math.floor(b.rng() * 6) }, b.chance(0.5) ? Math.PI / 2 : 0, 0);
export const statue = (b: Builder, x: number, z: number, y = 0, tall = 3.6) => b.garden(x, z, y, { kind: 'Statue', width: tall / 2.9, height: tall, design: b.pick(['Queen', 'Knight', 'Pilgrim', 'Angel']) }, b.rng() * 6);
export const bench = (b: Builder, x: number, z: number, turn: number, y = 0) => {
  const model = fitBench(1)!;
  b.garden(x, z, y, { ...model, width: model.width * METRES_PER_UNIT, height: model.height * METRES_PER_UNIT }, turn, 0.45, 0.9);
};
export const fountain = (b: Builder, x: number, z: number, y: number, width: number) => b.garden(x, z, y, width > 3.6 ? { kind: 'Tiered fountain', width, height: width * 0.6 } : { kind: 'Basin fountain', width, height: width * 0.45 }, 0, 1.3);
export const centrepiece = (b: Builder, x: number, z: number, y = 0) => {
  const what = b.rng();
  if (what < 0.4) fountain(b, x, z, y, b.between(4, 6));
  else if (what < 0.75) statue(b, x, z, y, b.between(3.4, 5));
  else b.garden(x, z, y, { kind: 'Well', width: 2, height: 2.7 });
};

/** Beds and knots of box round a centrepiece, in a low hedge with a gap in the middle of each side. */
export const garden: Kind = (b, area) => {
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
export const copse: Kind = (b, area) => {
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
export const maze: Kind = (b, area) => {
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
export const cloister: Kind = (b, area) => {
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
export function rotundaAt(b: Builder, x: number, z: number, radius: number, y = 0) {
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
export const rotunda: Kind = (b, area) => {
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
export const court: Kind = (b, area) => {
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
export const sidesOf = (area: Area, at: Area) => {
  const { x, z } = middle(area);
  return [
    { way: 's' as Way, x, z: (area.z0 + at.z0) / 2, run: at.z0 - area.z0, isAlongX: false },
    { way: 'n' as Way, x, z: (area.z1 + at.z1) / 2, run: area.z1 - at.z1, isAlongX: false },
    { way: 'e' as Way, x: (area.x0 + at.x0) / 2, z, run: at.x0 - area.x0, isAlongX: true },
    { way: 'w' as Way, x: (area.x1 + at.x1) / 2, z, run: area.x1 - at.x1, isAlongX: true },
  ];
};
export const BROAD = 6;
export const FACES: Readonly<Record<Way, Way>> = { n: 's', s: 'n', e: 'w', w: 'e' };
/** Railings round an area, with a gap for each stair. */
export function railed(b: Builder, at: Area, y: number, ways: ReadonlySet<Way>) {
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
export const terrace: Kind = (b, area) => {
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
export const sunken: Kind = (b, area) => {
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
export const ruin: Kind = (b, area) => {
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
export const pond: Kind = (b, area) => {
  basin(b, area, 1);
  const { x, z } = middle(area);
  for (const at of spread(area.z0 + 1.6, area.z1 - 1.6, 2.4)) b.block('Flagstone floor', x + b.between(-0.5, 0.5), at, 1.7, 1.5, -0.6, 0.02, { shadow: false });
  if (wide(area) > 16) for (const side of [-1, 1]) if (b.chance(0.7)) isle(b, x + side * wide(area) * 0.29, z + b.between(-3, 3), 2.8);
};
export function basin(b: Builder, area: Area, rim: number) {
  const inner = { x0: area.x0 + rim, x1: area.x1 - rim, z0: area.z0 + rim, z1: area.z1 - rim };
  b.floor('Flagstone floor', inner, -0.5, [0.5, 0.6, 0.6]);
  b.pool(inner, -0.14);
  if (!rim) return;
  for (const side of [-1, 1]) {
    b.floor('Carved stone', { x0: side < 0 ? area.x0 : inner.x1, x1: side < 0 ? inner.x0 : area.x1, z0: area.z0, z1: area.z1 });
    b.floor('Carved stone', { x0: inner.x0, x1: inner.x1, z0: side < 0 ? area.z0 : inner.z1, z1: side < 0 ? inner.z0 : area.z1 });
  }
}
export function isle(b: Builder, x: number, z: number, radius: number) {
  b.shape('Meadow grass', new THREE.CylinderGeometry(radius * 0.94, radius, 0.6, 14).translate(x, -0.25, z), { tint: GRASS });
  b.solid(x, z, radius * 1.5, radius * 1.5, -0.6, 0.05);
  b.tree(x, z, 0, b.between(0.9, 1.4), b.pick(LEAVES));
}

export const KINDS: readonly [Kind, number][] = [[garden, 4], [copse, 3], [maze, 1.2], [cloister, 2], [rotunda, 1.8], [court, 2.2], [terrace, 1.8], [sunken, 1.4], [ruin, 1.6], [pond, 2]];
/** What of it needs more space than the smallest areas have. */
export const LEAST = new Map<Kind, number>([[terrace, 19], [sunken, 20], [cloister, 17], [rotunda, 15], [court, 15], [pond, 12]]);
