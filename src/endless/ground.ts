// What makes the bridge's ground go up and down: banks and broad stairs between terraces, dales with a stream in them, and walkways high
// over it all on arches. In metres, and forwards is towards -z: of two ends, `z1` is always the nearer one.
import * as Exact from '../exact';
import * as THREE from 'three';
import { fieldAt, type Solid } from '../maze/solid';
import { slab } from '../props/arches';
import { box, turned } from '../props/parts';
import { PARAPET, spread, type Builder } from './builder';
import { TALL, WINDOWS } from './pictures';
import { smooth } from './terrain';
import { flight, tower } from './pieces';
import { bed, bench, rotundaAt, statue } from './places';

/** How long stairs and banks are for each metre that they rise. */
export const LEAN = 1.75;
export const runOf = (from: number, to: number) => Math.abs(to - from) * LEAN;
/** A run of ground with its heights at both ends. */
export interface Run { z1: number; z0: number; y1: number; y0: number }
export const heightOn = ({ z1, z0, y1, y0 }: Run, z: number) => y1 + (y0 - y1) * Math.min(1, Math.max(0, (z1 - z) / (z1 - z0)));

/** An outline of z against y, drawn out from one side to the other. */
export const drawnOut = (points: readonly (readonly [number, number])[], x0: number, x1: number) =>
  slab(points.map(([z, y]) => new THREE.Vector2(-z, y)), x1 - x0).rotateY(Math.PI / 2).translate(x0, 0, 0);

/** A parapet along z that goes up and down with the ground, in short level pieces. */
export function steppedParapet(b: Builder, x: number, z1: number, z0: number, heightAt: (z: number) => number) {
  const many = Math.max(1, Math.round((z1 - z0) / 2));
  for (let k = 0; k < many; k++) {
    const [from, to] = [z1 - ((z1 - z0) * k) / many, z1 - ((z1 - z0) * (k + 1)) / many];
    const [p, q] = [heightAt(from), heightAt(to)];
    const [low, high] = [Math.min(p, q) - 0.4, Math.max(p, q) + PARAPET.high - 0.3];
    b.block('Ashlar wall', x, (from + to) / 2, PARAPET.thick, from - to, low, high);
    b.shape('Carved stone', box(PARAPET.thick + 0.2, 0.15, from - to + 0.1, x, high + 0.075, (from + to) / 2), { shadow: false });
  }
}
/** The parapet of one side of the bridge along a run, but for its gaps. */
export function sideParapet(b: Builder, x: number, { z1, z0 }: Run, heightAt: (z: number) => number, isLevel: boolean, gaps: readonly (readonly [number, number])[] = []) {
  let from = z1;
  const put = (to: number) => { if (to < from - 0.3) { if (isLevel) b.parapet(x, from, x, to, heightAt(from)); else steppedParapet(b, x, from, to, heightAt); } };
  for (const [a, c] of [...gaps].sort((p, q) => q[1] - p[1])) { put(Math.max(z0, Math.min(z1, c))); from = Math.min(from, a); }
  put(z0);
}

/** A bank of grass that one can walk up. */
function bank(b: Builder, x0: number, x1: number, low: number, high: number, isForwards: boolean, tall: number) {
  b.shape('Meadow grass', drawnOut([[low, 0], [high, 0], [high, tall]], x0, x1), { tint: b.grass });
  b.solid((x0 + x1) / 2, (low + high) / 2, x1 - x0, Math.abs(high - low), 0, tall, { rises: isForwards ? 'n' : 's' });
}
/**
 * Where one terrace ends and the next begins, from side to side: broad stairs, and between them banks of grass, or a wall to look down from.
 * Under `kept`, by x, nothing is in the way of a walkway: there is a wall without a parapet, if the walkway comes to it at its top.
 */
export function steps(b: Builder, half: number, run: Run, kept: readonly { x0: number; x1: number; isHead: boolean }[]) {
  const { z1, z0, y1, y0 } = run;
  const isForwards = y0 > y1;
  const [lift, tall, long] = [Math.min(y1, y0), Math.abs(y0 - y1), z1 - z0];
  // Where it is low, and where it is high.
  const [low, high] = isForwards ? [z1, z0] : [z0, z1];
  b.lift = lift;
  b.floor('Flagstone floor', { x0: -half, x1: half, z0, z1 });
  const free: [number, number][] = [];
  let from = -half;
  for (const { x0, x1, isHead } of [...kept].sort((p, q) => p.x0 - q.x0)) {
    if (x0 > from) free.push([from, x0]);
    from = x1;
    if (isHead) wall(x0, x1, false);
    else bank(b, x0, x1, low, high, isForwards, tall);
  }
  if (from < half) free.push([from, half]);
  function wall(x0: number, x1: number, isRailed: boolean) {
    const at = high + (isForwards ? 0.5 : -0.5);
    b.block('Ashlar wall', (x0 + x1) / 2, at, x1 - x0, 1, 0, tall - 0.15);
    b.block('Flagstone floor', (x0 + x1) / 2, at, x1 - x0, 1.1, tall - 0.15, tall);
    if (isRailed) b.parapet(x0, at + (isForwards ? 1 : -1) * (0.5 - PARAPET.thick / 2), x1, at + (isForwards ? 1 : -1) * (0.5 - PARAPET.thick / 2), tall);
  }
  for (const [x0, x1] of free) {
    const w = x1 - x0;
    if (w < 7) { bank(b, x0, x1, low, high, isForwards, tall); continue; }
    const many = Math.max(1, Math.round(w / 17));
    const broad = Math.min(b.pick([6, 7.5, 9]), w / many - 3);
    let last = x0;
    for (let k = 0; k <= many; k++) {
      const at = x0 + ((k + 0.5) / many) * w;
      const end = k < many ? at - broad / 2 : x1;
      const isWall = last > x0 && end < x1 && end - last > 4.5 && b.chance(0.6);
      if (isWall) {
        wall(last, end, true);
        const [mx, foot] = [(last + end) / 2, high + (isForwards ? 1 : -1) * 2];
        if (b.chance(0.5)) statue(b, mx, foot, 0, 3); else bed(b, mx, foot + (isForwards ? 1 : -1) * 0.8);
      } else if (end - last > 0.05) bank(b, last, end, low, high, isForwards, tall);
      if (k === many) break;
      b.stairs(at, (z0 + z1) / 2, isForwards ? 'n' : 's', broad, long, 0, tall);
      for (const side of [-1, 1]) {
        const cx = at + side * (broad / 2 + 0.05);
        b.shape('Carved stone', drawnOut([[low, 0], [low, 0.45], [high, tall + 0.45], [high, 0]], cx - 0.25, cx + 0.25), { shadow: false });
      }
      last = at + broad / 2;
    }
  }
  b.lift = 0;
}

/** A walkway on arches from one height to another, over whatever ground there is, and with a parapet on each side. */
export function viaduct(b: Builder, x: number, broad: number, run: Run, groundAt: (z: number) => number, { isRailed = true, isRoofed = false } = {}) {
  const { z1, z0, y1, y0 } = run;
  const long = z1 - z0;
  const THICK = 0.9;
  const PIER = 1.2;
  // An arcade under each side, for one to walk along beneath it too.
  const LEG = 0.9;
  const legs = [-1, 1].map((side) => x + side * (broad - LEG) / 2);
  const topAt = (z: number) => heightOn(run, z);
  const many = Math.max(1, Math.round(long / 6.5));
  const outline: [number, number][] = [[z1, y1 - 0.12]];
  const solid = (from: number, to: number, isFull: boolean) => {
    const [foot, top] = [Math.min(groundAt(from), groundAt(to)) - 0.8, Math.min(topAt(from), topAt(to)) - THICK + 0.05];
    if (top <= foot + 0.2) return;
    if (isFull) b.block('Ashlar wall', x, (from + to) / 2, broad - 0.1, from - to, foot, top);
    else for (const leg of legs) b.solid(leg, (from + to) / 2, LEG, from - to, foot, top);
  };
  for (let k = 0; k < many; k++) {
    const [from, to] = [z1 - (k / many) * long, z1 - ((k + 1) / many) * long];
    const [a, c] = [k ? from - PIER / 2 : from - 0.4, k < many - 1 ? to + PIER / 2 : to + 0.4];
    const clear = Math.min(topAt(a) - groundAt(a), topAt(c) - groundAt(c), topAt((a + c) / 2) - groundAt((a + c) / 2)) - THICK;
    if (!k) outline.push([z1, groundAt(z1) - 0.8]);
    if (clear < 2.2) { solid(from, to, true); continue; }
    outline.push([a, groundAt(a) - 0.8]);
    const rise = Math.min((a - c) / 2, clear * 0.55);
    for (let n = 0; n <= 8; n++) {
      const angle = Math.PI * (1 - n / 8);
      const z = (a + c) / 2 - ((a - c) / 2) * Exact.cos(angle);
      outline.push([z, topAt(z) - THICK - rise + rise * Exact.sin(angle)]);
    }
    outline.push([c, groundAt(c) - 0.8]);
    solid(from, a, false);
    solid(c, to, false);
  }
  outline.push([z0, groundAt(z0) - 0.8], [z0, y0 - 0.12]);
  for (const leg of legs) b.shape('Ashlar wall', drawnOut(outline, leg - LEG / 2, leg + LEG / 2));
  b.shape('Ashlar wall', drawnOut([[z1, y1 - THICK], [z0, y0 - THICK], [z0, y0 - 0.12], [z1, y1 - 0.12]], x - broad / 2 + 0.05, x + broad / 2 - 0.05), { sky: (_y, _nx, ny) => (ny < -0.5 ? 0.45 : 1), shadow: true });
  b.shape('Flagstone floor', drawnOut([[z1, y1 - 0.12], [z0, y0 - 0.12], [z0, y0], [z1, y1]], x - broad / 2 - 0.15, x + broad / 2 + 0.15), { shadow: false });
  if (Math.abs(y1 - y0) < 0.01) b.solid(x, (z0 + z1) / 2, broad, long, y1 - THICK, y1);
  else b.solid(x, (z0 + z1) / 2, broad, long, Math.min(y0, y1), Math.max(y0, y1), { rises: y0 > y1 ? 'n' : 's', thick: THICK });
  if (isRailed) for (const side of [-1, 1]) sideParapet(b, x + side * (broad / 2 - PARAPET.thick / 2), run, topAt, Math.abs(y1 - y0) < 0.01);
  if (!isRoofed) return;
  // A gallery of glass along it, under a steep roof.
  const [HIGH, WALL] = [4.6, 0.5];
  const bays = Math.max(1, Math.round(long / 4));
  const panes = Array.from({ length: bays }, (_, k) => ({ along: ((k + 0.5) / bays - 0.5) * long, width: 1.5, height: 1.5 * TALL.short, sill: 0.9, picture: WINDOWS.short[k % 2] }));
  for (const side of [-1, 1]) {
    b.wall(x + side * (broad / 2 - WALL / 2), (z0 + z1) / 2, false, long, y1, HIGH, WALL, [], (_y, nx) => (nx * side > 0.5 ? 1 : 0.35), panes);
    for (let k = 0; k <= bays; k++) b.shape('Carved stone', box(0.7, HIGH + 1.6, 0.6, x + side * (broad / 2 + 0.05), y1 + (HIGH - 1.6) / 2, z1 - (k / bays) * long), { shadow: false });
  }
  b.block('Carved stone', x, (z0 + z1) / 2, broad + 0.6, long, y1 + HIGH, y1 + HIGH + 0.4, { sky: (_y, _nx, ny) => (ny < -0.5 ? 0.3 : 1) });
  const gable = slab([[-broad / 2 - 0.5, 0], [broad / 2 + 0.5, 0], [0, broad * 0.75]].map(([p, q]) => new THREE.Vector2(p, q)), long).translate(x, y1 + HIGH + 0.4, z0);
  b.shape('Roof slates', gable);
}

/** What goes out from a castle at the height of its first floor: `way` is where it goes, 1 for back towards the start and -1 for onwards. */
export interface Wing { x: number; isRoofed: boolean }
export const WING = 6;
/** One wing from the castle's border at `z` as far as `long`, over ground that `groundAt` tells, with a tower and stairs at its end or none if it comes to higher ground. */
export function wing(b: Builder, { x, isRoofed }: Wing, way: 1 | -1, z: number, long: number, y: number, groundAt: (z: number) => number, end: { foot: number } | undefined) {
  const run = (from: number, to: number): Run => { const [p, q] = [z + way * from, z + way * to]; return { z1: Math.max(p, q), z0: Math.min(p, q), y1: y, y0: y }; };
  const LANDING = 4.5;
  const covered = isRoofed ? long - (end ? 0 : 3) : 0;
  if (covered) {
    viaduct(b, x, WING, run(0, covered), groundAt, { isRailed: false, isRoofed: true });
    b.wall(x, z + way * (covered - 0.25), true, WING, y, 4.6, 0.5, [{ along: 0, width: 2.8, height: 3.9 }], 0.8);
  }
  const last = end ? long + LANDING : long;
  if (last > covered) {
    viaduct(b, x, WING, run(covered, last), groundAt);
    const { z1, z0 } = run(covered, last);
    b.lookouts.push({ x0: x - WING / 2, x1: x + WING / 2, z0, z1, y, isBalcony: false, isRear: way < 0 });
  }
  if (!end) return;
  const side = Math.sign(x) || 1;
  tower(b, x + side * (WING / 2 + 1.6), z + way * (long + LANDING / 2), 2.7, end.foot - 1, y + 9, 9);
  const down = (y - end.foot) * LEAN;
  flight(b, x, z + way * (last + down / 2), way > 0 ? 'n' : 's', WING - 1, down, end.foot, 1, false, y - end.foot);
}
export const wingEnds = (long: number, tall: number) => long + 4.5 + tall * LEAN;

/** How far land goes on under the pavement at its ends, or a line would show between the two. */
const TUCK = 0.15;
/** Lays rolling ground from side to side, by its heights over `foot` at the corners of a net, row by row from the far end. It tells how high it is. */
export function layField(b: Builder, half: number, { z1, z0 }: Pick<Run, 'z1' | 'z0'>, foot: number, across: number, along: number, heights: number[], isLeftOut?: (i: number, j: number) => boolean) {
  const long = z1 - z0;
  const solid: Solid = { x0: -half, x1: half, z0, z1, y0: foot, y1: foot + Math.max(...heights), field: { across, along, heights } };
  b.solids.push(solid);
  const net = new THREE.BufferGeometry();
  const places: number[] = [];
  for (let j = 0; j <= along; j++) for (let i = 0; i <= across; i++) places.push(-half + (i / across) * 2 * half, foot + heights[j * (across + 1) + i], z0 + (j / along) * long + (j ? (j === along ? TUCK : 0) : -TUCK));
  const index: number[] = [];
  for (let j = 0; j < along; j++) for (let i = 0; i < across; i++) {
    if (isLeftOut?.(i, j)) continue;
    const [p, q, r, s] = [j * (across + 1) + i, j * (across + 1) + i + 1, (j + 1) * (across + 1) + i, (j + 1) * (across + 1) + i + 1];
    index.push(p, r, s, p, s, q);
  }
  net.setAttribute('position', new THREE.Float32BufferAttribute(places, 3)).setIndex(index);
  net.computeVertexNormals();
  net.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array((places.length / 3) * 2), 2));
  b.shape('Meadow grass', net, { tint: b.grass, isFlat: true });
  return (x: number, z: number) => foot + fieldAt(solid, x, z);
}
/** Triangles from their corners, one after another. */
export function sheet(places: readonly number[]) {
  const shape = new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(places, 3));
  shape.computeVertexNormals();
  return shape.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array((places.length / 3) * 2), 2));
}

/** Rolling ground from side to side with a stream in its lowest part, bridges from brink to brink, and paths down through it. */
export function dale(b: Builder, half: number, run: Run, bottom: number, gaps: Record<-1 | 1, [number, number][]>) {
  const { z1, z0, y1, y0 } = run;
  const long = z1 - z0;
  const [across, along] = [Math.round(half), Math.round(long / 2)];
  const line = (z: number) => y1 + (y0 - y1) * smooth(z1, z0, z);
  // How far the ground is from the stream before it has risen to the brinks.
  const reach = Math.min(17, long * 0.36);
  const deep = Math.max(1.8, Math.min(5, (reach - 2.5) * 0.36 - Math.abs(y1 - y0) * 0.45));
  const bed0 = Math.min(y1, y0) - deep;
  const [turn, bend] = [b.between(0, 6), b.between(1.5, long * 0.07)];
  const streamAt = (x: number) => (z1 + z0) / 2 + bend * Exact.sin((x / half) * 2.6 + turn);
  const ways = (half > 21 ? spread(-half * 0.52, half * 0.52, half * 1.04) : [0]).map((x) => x + b.between(-2, 2));
  const BROAD = 4.5;
  const mounds = Array.from({ length: Math.round((half * long) / 190) }, () => ({ x: b.between(-half, half), z: b.between(z0, z1), tall: b.between(1, 2.6), wide: b.between(6, 9) }));
  // A knoll with something on top, if there is a place for it.
  const knoll = Array.from({ length: 14 }, () => ({ x: b.between(-half + 9, half - 9), z: b.between(z0 + 10, z1 - 10) })).find((at) => Math.abs(at.z - streamAt(at.x)) > 9 && ways.every((x) => Math.abs(x - at.x) > 9));
  const straight = (z: number) => heightOn(run, z);
  const rough = (x: number, z: number) => {
    const ends = smooth(0, 9, Math.min(z1 - z, z - z0));
    const beside = Math.min(...ways.map((at) => Math.abs(at - x)));
    let y = line(z) + ends * smooth(3, 9, beside) * mounds.reduce((sum, one) => sum + one.tall * Exact.exp(-((x - one.x) ** 2 + (z - one.z) ** 2) / (one.wide * one.wide * 0.6)), 0);
    y = bed0 + (y - bed0) * smooth(2.2, reach, Math.abs(z - streamAt(x)));
    // Under a bridge it keeps below it.
    if (beside < 4) y = Math.min(y, straight(z) - 0.3 * ends);
    return y;
  };
  const top = knoll && rough(knoll.x, knoll.z) + 1.4;
  const heights: number[] = [];
  const foot = bottom;
  for (let j = 0; j <= along; j++) for (let i = 0; i <= across; i++) {
    const [x, z] = [-half + (i / across) * 2 * half, z0 + (j / along) * long];
    let y = rough(x, z);
    if (knoll) y += (top! - y) * (1 - smooth(5, 10, Math.hypot(x - knoll.x, z - knoll.z)));
    if (!j || j === along) y = j ? y1 : y0;
    heights.push(Math.round((y - foot) * 1000) / 1000);
  }
  // No steeper than one can walk: what is too steep gives way from the top.
  const steepest = 0.62;
  for (let round = 0; round < 60; round++) {
    let isSteep = false;
    const keep = (a: number, c: number, far: number) => {
      const over = Math.abs(heights[a] - heights[c]) - steepest * far;
      if (over < 0.01) return;
      isSteep = true;
      heights[heights[a] > heights[c] ? a : c] -= over;
    };
    for (let j = 1; j < along; j++) for (let i = 0; i <= across; i++) {
      const k = j * (across + 1) + i;
      if (i < across) keep(k, k + 1, (2 * half) / across);
      if (j < along - 1) keep(k, k + across + 1, long / along);
    }
    if (!isSteep) break;
  }
  const groundAt = layField(b, half, run, foot, across, along, heights);
  for (const side of [-1, 1] as const) {
    const x = side * half;
    const edge = Array.from({ length: along + 1 }, (_, j) => { const z = z0 + (j / along) * long; return [z, groundAt(x, z) - 0.02] as const; });
    b.shape('Rubble wall', drawnOut([[z0, foot], ...edge, [z1, foot]], Math.min(x, x - side * 0.4), Math.max(x, x - side * 0.4)), { shadow: false });
    const at = streamAt(x);
    gaps[side].push([at - 2.2, at + 2.2]);
    sideParapet(b, side * (half - PARAPET.thick / 2), run, (z) => groundAt(x, z), false, gaps[side]);
    b.lift = bed0 + 0.5;
    spill(b, side, half, at - 1.8, at + 1.8);
    b.lift = 0;
  }
  // The stream, a little deeper than an ankle.
  const water: number[] = [];
  const many = Math.round(half / 1.5);
  for (let k = 0; k < many; k++) {
    const [p, q] = [-half + (k / many) * 2 * half, -half + ((k + 1) / many) * 2 * half];
    const y = bed0 + 0.34;
    const four = [[p, y, streamAt(p) + 3], [q, y, streamAt(q) + 3], [q, y, streamAt(q) - 3], [p, y, streamAt(p) - 3]];
    for (const n of [0, 1, 2, 0, 2, 3]) water.push(...four[n]);
  }
  const stream = new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(water, 3));
  stream.computeVertexNormals();
  b.water(stream);

  for (const x of ways) {
    viaduct(b, x, BROAD, run, (z) => groundAt(x, z));
    for (const z of [z1 - 5, z0 + 5]) b.lamp(x + BROAD / 2 - 0.8, z, straight(z));
  }
  // Paths go down to the water and up again, over the grass.
  for (const from of spread(-half + 5, half - 5, Math.max(14, half * 0.8))) {
    if (ways.some((x) => Math.abs(x - from) < 5.5)) continue;
    const pathAt = (z: number) => from + 1.6 * Exact.sin(z * 0.16 + from);
    const strip: number[] = [];
    const pieces = Math.round(long / 1);
    const at = (z: number, part: number) => { const x = pathAt(z) + (part - 0.5) * 2.4; return [x, groundAt(x, z) + 0.07, z]; };
    for (let k = 0; k < pieces; k++) for (const part of [0, 0.5]) {
      const [p, q] = [z1 - (k / pieces) * long, z1 - ((k + 1) / pieces) * long];
      if (Math.abs((p + q) / 2 - streamAt(from)) < 2.4) continue;
      const four = [at(p, part), at(p, part + 0.5), at(q, part + 0.5), at(q, part)];
      for (const n of [0, 1, 2, 0, 2, 3]) strip.push(...four[n]);
    }
    const path = new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(strip, 3));
    path.computeVertexNormals();
    path.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array((strip.length / 3) * 2), 2));
    b.shape('Gravel', path, { tint: [1, 0.95, 0.85], shadow: false });
    // Stones to step on through the water.
    for (const aside of [-1.7, 0, 1.7]) b.shape('Carved stone', turned([[0.6, 0], [0.7, 0.3], [0.5, 0.42], [0, 0.44]], pathAt(streamAt(from) + aside), bed0, streamAt(from) + aside, 7), { shadow: false });
  }
  if (knoll) {
    if (b.chance(0.5)) rotundaAt(b, knoll.x, knoll.z, 3, top! - 0.05);
    else { statue(b, knoll.x, knoll.z, top! - 0.05, 4.5); bench(b, knoll.x + 2.6, knoll.z, -Math.PI / 2, top! - 0.02); }
  }
  const stood: { x: number; z: number }[] = [];
  const wanted = Math.round((half * long) / 75);
  for (let tries = 0; tries < wanted * 4 && stood.length < Math.min(wanted, 24); tries++) {
    const [x, z] = [b.between(-half + 1.8, half - 1.8), b.between(z0 + 3, z1 - 3)];
    if (ways.some((at) => Math.abs(at - x) < 5) || Math.abs(z - streamAt(x)) < 3.6 || (knoll && Math.hypot(knoll.x - x, knoll.z - z) < 7) || stood.some((one) => Math.hypot(one.x - x, one.z - z) < 4.5)) continue;
    stood.push({ x, z });
    b.tree(x, z, groundAt(x, z) - 0.2, b.between(0.8, 1.7));
  }
}

/** A sheet of water that goes over the side. */
export function spill(b: Builder, side: number, half: number, z0: number, z1: number) {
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
