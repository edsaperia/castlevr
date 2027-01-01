// Puts a castle of the generator's on the bridge: its stone room by room, the ground round it and in its courts, the river or the gorge
// that goes through it, and what the generator leaves to whoever draws it: glass, flames, banners, balusters and the mill.
import * as Exact from '../exact';
import * as THREE from 'three';
import type { MaterialName } from '../materials/library';
import { deriveSeed, hash01 } from '../materials/noise';
import type { Rgb } from '../maze/plan';
import type { Solid } from '../maze/solid';
import {
  dressCastle, millWallOf, withOpenWells,
  type DressedCastle, type Gate, type MeshData, type Point, type Room,
} from '../original/castle.js';
import { box } from '../props/parts';
import { metres } from '../scale';
import { IRON, PARAPET, type Builder } from './builder';
import { spill, viaduct, WING, type Wing } from './ground';
import { ACROSS, deadEndsOf, keepOf, lieOf, netOf, prism, solidsOf, stepsIn, UNDER, UNIT, type Keep, type Lie } from './keep';
import { FORE, layoutOf, RISE } from './layout';
import { TALL, WINDOWS, type Spot2 } from './pictures';
import { KINDS, LEAST } from './places';
import { fillAlcove, hangDoors, wallUp } from './falseWays';
import { sightsOf } from './sights';
import { frontSteps, stitch } from './stitch';

/** How far under the lowest floor the water is, and its bed. */
const WATER = 3;
const BED = 4.6;
/** How much of the light outdoors there is at a corner indoors: what comes in by the windows, and what the fires give. Far from both it is dark. */
const litBy = (light: Uint8Array, k: number) => Math.min(1, 1.9 * (light[k * 4 + 3] / 255) ** 1.15 + 1.6 * (light[k * 4 + 2] / 255));
/** A room is dark with less than this of it on its floor. */
const DARK = 0.12;
/** What is told of a stone's name over there: another name here, or nothing where we have our own. */
const OTHERS: Readonly<Record<string, MaterialName | undefined>> = {
  'Plank floor': 'Rough timber', 'Stained glass': undefined, 'Stained glass from outside': undefined, 'Ledge plants': undefined, Climbers: undefined, 'Rain streaks': undefined, Flowers: undefined, Water: undefined,
};
/** What throws shadows. */
const CASTS = new Set<string>(['Ashlar wall', 'Roof slates', 'Flagstone floor']);
/** Rooms are of slightly different stone. */
const DYES: readonly Rgb[] = [[1, 1, 1], [1, 0.88, 0.78], [0.84, 0.91, 1], [0.91, 0.97, 0.88], [1, 0.94, 0.82]];
/** Carving indoors is drawn room by room, but for rooms with fewer corners than this: those are drawn with others near them, in blocks so wide, in metres. */
const PLAIN = 6000;
const ROOM_BLOCK = 15;
/** The same for the walls and floors of rooms, of which there is much less. */
const WALL_BLOCK = 36;

/** The castle of a stretch: the same one for all of the sections that ask for it. */
export const castleOf = (seed: number, stretch: number, width: number): Keep => keepOf(seed, stretch, width, (k) => {
  const { step, shape } = layoutOf(seed).stretch(k);
  return { shape, step };
});
const middleOf = ([[px, py], [qx, qy]]: readonly [Point, Point]): Point => [(px + qx) / 2, (py + qy) / 2];
/** The bridges that go out of it at one end, from side to side. */
export function wingsOf(keep: Keep, long: number, end: 0 | 1): Wing[] {
  const lie = lieOf(keep, long);
  return keep.wings[end].map(({ edge }) => ({ x: Math.round(lie.to(middleOf(edge))[0] * 100) / 100, isRoofed: false }));
}

/** A castle without cracks between its stones. */
function stitched(dressed: DressedCastle): DressedCastle {
  const lists = [...dressed.rooms.values(), ...dressed.outside];
  const { plan, cells } = dressed.storeys;
  // The ground of the courts is made here, a little lower than the floors beside it.
  const courts = plan.rooms.filter(({ kind, floor }) => kind === 'courtyard' && floor === 1).flatMap((room) => room.cells.flatMap((id) => cells.get(id)!.sides.map(({ from, to }) => ({ from: [from[0], -from[1]] as const, to: [to[0], -to[1]] as const, y: -0.05 / UNIT }))));
  const whole = stitch(frontSteps(lists.flat(), courts));
  let from = 0;
  const own = lists.map((list) => whole.slice(from, from += list.length));
  return { ...dressed, rooms: new Map([...dressed.rooms.keys()].map((id, k) => [id, own[k]])), outside: own.slice(dressed.rooms.size) };
}

export interface Raised { beside: Solid[]; /** How far down it stands on something. */ deep: number; /** What of it, from its start on, is over nothing at all. */ gap?: readonly [number, number] }
export function raise(b: Builder, seed: number, stretch: number, width: number, banners: readonly [Spot2, Spot2]): Raised {
  const { long } = b;
  const keep = castleOf(seed, stretch, width);
  const dressed = stitched(dressCastle(withOpenWells(keep.plan)));
  const lie = lieOf(keep, long);
  const { storeys } = dressed;
  const { plan } = storeys;
  const { to, level, lowest } = lie;
  const half = width / 2;
  const chance = (name: string, share: number) => hash01(deriveSeed(seed, `${stretch} ${name}`) % 100003, 7) < share;

  // ---------------------------------------------------------------- where the ground is
  const channel = plan.channel ? (() => {
    const zs = plan.channel.cells.flatMap((id) => storeys.cells.get(id)!.cell.outline.map((at) => to(at)[1]));
    // The banks run straight, whatever its cells' outlines do.
    const middle = (Math.min(...zs) + Math.max(...zs)) / 2;
    return { z0: Math.min(...zs), z1: Math.max(...zs), middle, isRiver: plan.channel.kind === 'river' };
  })() : undefined;
  const deep = Math.min(0, lowest) - (channel?.isRiver ? BED + 1 : UNDER);
  const { solids, lookouts, ledges } = solidsOf(dressed, lie, deep);
  for (const { x0, x1, y0, y1, z0, z1 } of ledges) b.shape('Ashlar wall', box(x1 - x0, y1 - y0, z1 - z0, (x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2), { shadow: false });
  b.solids.push(...solids);
  b.lookouts.push(...lookouts);

  const built = [...storeys.cells.values()].filter(({ id }) => storeys.at(1, id) || storeys.at(2, id)).map(({ cell: { outline } }) => outline.map(to));
  /** What of the bridge the castle leaves open, by strips from side to side: all that one gets to from outside of it on a net of half a metre. */
  const NET = 0.5;
  const [across, along] = [Math.round(width / NET), Math.round((long - 2 * FORE) / NET)];
  const taken = new Uint8Array(across * along);
  for (const outline of built) {
    const [zs, xs] = [outline.map(([, z]) => z), outline.map(([x]) => x)];
    for (let n = Math.max(0, Math.floor((-FORE - Math.max(...zs)) / NET)); n < along && -FORE - (n + 0.5) * NET > Math.min(...zs); n++) {
      // Not right along the borders of cells.
      const z = -FORE - (n + 0.51) * NET;
      let [x0, x1] = [Infinity, -Infinity];
      for (let k = 0; k < outline.length; k++) {
        const [[ax, az], [bx, bz]] = [outline[k], outline[(k + 1) % outline.length]];
        if ((az > z) === (bz > z)) continue;
        const x = ax + ((bx - ax) * (z - az)) / (bz - az);
        [x0, x1] = [Math.min(x0, x), Math.max(x1, x)];
      }
      for (let m = Math.max(0, Math.ceil((x0 + half) / NET - 0.5)); m < across && (m + 0.5) * NET - half < Math.min(x1, Math.max(...xs)); m++) taken[n * across + m] = 1;
    }
  }
  const queue: number[] = [];
  const open = (m: number, n: number) => { if (m >= 0 && n >= 0 && m < across && n < along && !taken[n * across + m]) { taken[n * across + m] = 2; queue.push(n * across + m); } };
  for (let m = 0; m < across; m++) { open(m, 0); open(m, along - 1); }
  for (let n = 0; n < along; n++) { open(0, n); open(across - 1, n); }
  for (let k = 0; k < queue.length; k++) { const [m, n] = [queue[k] % across, Math.floor(queue[k] / across)]; open(m + 1, n); open(m - 1, n); open(m, n + 1); open(m, n - 1); }
  interface Strip { z1: number; z0: number; x0: number; x1: number; isFront: boolean }
  const strips: Strip[] = [];
  let last: Strip[] = [];
  for (let n = 0; n < along; n++) {
    const [z1, z0] = [-FORE - n * NET, -FORE - (n + 1) * NET];
    const row: Strip[] = [];
    if (!channel || z1 <= channel.z0 + 0.01 || z0 >= channel.z1 - 0.01) for (let m = 0; m < across; m++) {
      if (taken[n * across + m] !== 2) continue;
      const from = m;
      while (m + 1 < across && taken[n * across + m + 1] === 2) m++;
      // Into its walls a little way.
      const one = { z1, z0, x0: from ? from * NET - half - 0.4 : -half, x1: m < across - 1 ? (m + 1) * NET - half + 0.4 : half, isFront: z1 > -long / 2 };
      const same = last.find((other) => other.x0 === one.x0 && other.x1 === one.x1 && other.isFront === one.isFront);
      if (same) { same.z0 = z0; row.push(same); } else { row.push(one); strips.push(one); }
    }
    last = row;
  }
  const climb = level(keep.leave);
  const ground = (x0: number, x1: number, z0: number, z1: number, y: number) => {
    if (x1 - x0 < 0.05 || z1 - z0 < 0.05) return;
    b.lift = y;
    const isGreen = x1 - x0 > 9;
    b.floor(isGreen ? 'Meadow grass' : 'Flagstone floor', { x0, x1, z0, z1 });
    if (y - 4 > deep) b.block('Rubble wall', (x0 + x1) / 2, (z0 + z1) / 2, x1 - x0, z1 - z0, deep - y, -4, { shadow: false });
    b.lift = 0;
  };
  // A little on into its walls to the front and to the back, too: it lies just under whatever is there already.
  for (const { z1, z0, x0, x1, isFront } of strips) ground(x0, x1, z0 - 0.1, z1 + 0.1, isFront ? 0 : climb);
  for (const [z1, z0, y] of [[0, -FORE, 0], [-long + FORE, -long, climb]]) {
    b.lift = y;
    b.floor('Flagstone floor', { x0: -half, x1: half, z0, z1 });
    b.lift = 0;
    if (y - 4 > deep) b.block('Rubble wall', 0, (z0 + z1) / 2, width, z1 - z0, deep, y - 4, { shadow: false });
  }
  // Nobody gets round it: piers go from its outermost towers to the bridge's edges, on both sides of its middle.
  for (const side of [-1, 1]) {
    const reach = Math.max(...built.flatMap((outline) => outline.map(([x]) => side * x)));
    const outmost = built.filter((outline) => outline.some(([x]) => side * x > reach - 0.05));
    for (const outline of outmost) {
      const z = outline.reduce((sum, [, at]) => sum + at / outline.length, 0);
      if (reach > half - 0.05) continue;
      const [x, broad] = [side * (reach + half) / 2 - side * 0.3, half - reach + 0.6];
      const foot = z > -long / 2 ? 0 : climb;
      b.block('Ashlar wall', x, z, broad, 2.6, Math.min(foot, lowest) - 1, foot + 2 * RISE);
      b.shape('Carved stone', box(broad, 0.5, 3, x, foot + 2 * RISE + 0.25, z), {});
    }
  }
  // A parapet along the edges, as far as the castle leaves them open, and trees in its corners.
  for (const side of [-1, 1]) {
    const x = side * (half - PARAPET.thick / 2);
    for (const isFront of [true, false]) {
      const own = strips.filter((one) => one.isFront === isFront && (side < 0 ? one.x0 === -half : one.x1 === half) && one.x1 - one.x0 > 1.6);
      const y = isFront ? 0 : climb;
      let z = isFront ? -FORE : -long + FORE;
      for (const one of isFront ? own : [...own].reverse()) { if (Math.abs((isFront ? one.z1 : one.z0) - z) > 0.1) break; z = isFront ? one.z0 : one.z1; }
      if (isFront) b.parapet(x, 0, x, z, y); else b.parapet(x, z, x, -long, y);
      for (const { z0, z1, x0, x1 } of own) {
        if (x0 === -half && x1 === half) continue;
        const [from, until] = side < 0 ? [-half + 2.5, x1 - 3.4] : [x0 + 3.4, half - 2.5];
        for (let k = 0; k < ((until - from) * (z1 - z0)) / 60; k++) if (until > from) b.tree(b.between(from, until), b.between(z0, z1), y, b.between(0.8, 1.5));
      }
    }
  }
  for (const end of [0, 1] as const) for (const x of [-half + 5, half - 5]) b.lamp(x, end ? -long + FORE - 1 : -FORE + 1, end ? climb : 0);
  if (channel?.isRiver) {
    const { z0, z1 } = channel;
    b.lift = lowest;
    const middle = (z0 + z1) / 2;
    b.shape('Rubble wall', box(width, -BED - (deep - lowest), z1 - z0, 0, (deep - lowest - BED) / 2, middle), { shadow: false });
    b.solid(0, middle, width, z1 - z0, deep - lowest, -BED, { isRoof: true });
    b.pool({ x0: -half, x1: half, z0, z1 }, -WATER);
    b.lift = lowest - WATER + 0.14;
    for (const side of [-1, 1]) spill(b, side, half, z0, z1);
    b.lift = 0;
  }

  // ---------------------------------------------------------------- its stone
  const [ax, ay] = lie.way;
  const put = ({ material, positions, normals, uvs, light, index }: MeshData, strip: string, tint: Rgb, block?: string) => {
    if (material in OTHERS && !OTHERS[material]) return;
    const name = (OTHERS[material] ?? material) as MaterialName;
    const many = positions.length / 3;
    const [place, normal, uv, shade] = [new Float32Array(many * 3), new Float32Array(many * 3), new Float32Array(many * 2), new Uint8Array(many * 4)];
    const span = b.mason.spanOf(name);
    for (let k = 0; k < many; k++) {
      const [x, z] = to([positions[k * 3], -positions[k * 3 + 2]]);
      place.set([metres(x), metres(lowest + positions[k * 3 + 1] * UNIT), metres(z)], k * 3);
      const [nx, ny] = [normals[k * 4] / 127, -normals[k * 4 + 2] / 127];
      normal.set([nx * ay - ny * ax, normals[k * 4 + 1] / 127, -(nx * ax + ny * ay)], k * 3);
      uv.set([(uvs[k * 2] * metres(UNIT)) / span, (uvs[k * 2 + 1] * metres(UNIT)) / span], k * 2);
      const share = strip === 'in' || strip === 'room' ? litBy(light, k) : light[k * 4 + 3] / 255;
      shade.set([tint[0] * 255, tint[1] * 255, tint[2] * 255, share * 255], k * 4);
    }
    const shape = new THREE.BufferGeometry();
    shape.setAttribute('position', new THREE.BufferAttribute(place, 3)).setAttribute('normal', new THREE.BufferAttribute(normal, 3)).setAttribute('uv', new THREE.BufferAttribute(uv, 2)).setAttribute('shade', new THREE.BufferAttribute(shade, 4, true));
    // The paths that lead up to it over there are no use here.
    const isOff = (k: number) => { const z = place[k * 3 + 2] / metres(1); return z > lie.start + 1 || z < lie.end - 1; };
    const kept = strip === '' && material === 'Flagstone floor' ? index.filter((_, k) => ![0, 1, 2].some((n) => isOff(index[k - (k % 3) + n]))) : index;
    if (!kept.length) return;
    shape.setIndex(new THREE.BufferAttribute(kept, 1));
    b.mason.put(strip, name, shape.toNonIndexed(), CASTS.has(name) && strip !== 'in', block);
  };
  // The sun goes through no roof: what is drawn of one is a mere sheet, so each throws the shadow of a slab.
  for (const { x0, x1, y0, y1, z0, z1, isRoof, sides } of solids) if (isRoof && y1 - y0 < 1.5 && !sides) b.mason.cast(box(x1 - x0 + 0.1, y1 - y0, z1 - z0 + 0.1, (x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2));
  const { sights, numberOf } = sightsOf(dressed, lie);
  b.sights = sights;
  sights.dark = { day: Array.from({ length: sights.many }, () => false), night: Array.from({ length: sights.many }, (_, k) => k === 0) };
  for (const room of plan.rooms) {
    if (room.openToSky) continue;
    let [day, night, many] = [0, 0, 0];
    for (const { material, normals, light } of dressed.rooms.get(room.id) ?? []) if (material.endsWith('floor')) for (let k = 0; k < light.length / 4; k++) {
      if (normals[k * 4 + 1] < 100) continue;
      day += litBy(light, k);
      night += 1.6 * (light[k * 4 + 2] / 255);
      many++;
    }
    [sights.dark.day[numberOf(room)], sights.dark.night[numberOf(room)]] = [day < DARK * many || !many, night < DARK * many || !many];
  }
  // Whoever goes into a dead end is to find something there.
  const net = netOf(plan);
  const ends = deadEndsOf(plan, net).last;
  for (const room of plan.rooms) {
    if (!ends.has(room.id) || ['stairTower', 'straightStair', 'stairwell', 'bridge'].includes(room.kind)) continue;
    // Furthest from the way in.
    const own = new Set(room.cells.map((id) => `${room.floor} ${id}`));
    const steps = stepsIn(net, [...own].filter((place) => net.get(place)?.some((other) => !own.has(other))));
    const far = room.cells.reduce((p, q) => ((steps.get(`${room.floor} ${q}`) ?? -1) > (steps.get(`${room.floor} ${p}`) ?? -1) ? q : p));
    const [x, z] = to(storeys.cells.get(far)!.centre);
    b.nooks.push({ x, y: level(room.floor), z });
  }
  const byId = new Map(plan.rooms.map((room) => [room.id, room]));
  for (const [id, own] of dressed.rooms) {
    const room = byId.get(id);
    const cells = room?.cells ?? [];
    const isCarving = ({ material }: MeshData) => material !== 'Ashlar wall' && !material.endsWith('floor');
    const [sx, sz] = cells.map((cell) => to(storeys.cells.get(cell)!.centre)).reduce(([p, q], [x, z]) => [p + x / cells.length, q + z / cells.length], [0, 0]);
    const block = own.reduce((sum, one) => sum + (isCarving(one) ? one.index.length : 0), 0) < PLAIN ? `${room?.floor} ${Math.floor(sx / ROOM_BLOCK)} ${Math.floor(sz / ROOM_BLOCK)}` : id;
    const walls = `walls ${Math.floor((room?.floor ?? 0) / 2)} ${Math.floor(sx / WALL_BLOCK + 0.5)} ${Math.floor(sz / WALL_BLOCK)}`;
    if (room) for (const name of [block, walls]) b.groups.set(name, [...(b.groups.get(name) ?? []), numberOf(room)]);
    const tint = DYES[Math.floor(hash01(deriveSeed(seed, id) % 100003, stretch) * DYES.length)];
    for (const one of own) put(one, isCarving(one) ? 'in' : 'room', tint, isCarving(one) ? block : walls);
  }
  for (const own of dressed.outside) for (const one of own) put(one, '', [1, 1, 1]);

  // ---------------------------------------------------------------- courts
  for (const room of plan.rooms) if (room.kind === 'courtyard' && room.floor === 1) court(b, room, dressed, lie, chance);

  // ---------------------------------------------------------------- glass, flames and cloth
  for (const { cell, side, foot, top, width: broad } of dressed.windows) {
    const own = storeys.cells.get(cell)!.sides[side];
    const [x, z] = to(middleOf([own.from, own.to]));
    const [[px, pz], [qx, qz]] = [to(own.from), to(own.to)];
    const [w, h] = [broad * (Math.hypot(qx - px, qz - pz) / own.length), (top - foot) * UNIT];
    const tall = h / w;
    const shape = (['short', 'wide', 'great', 'mid', 'tall'] as const).reduce((p, q) => (Math.abs(Exact.log(TALL[q] / tall)) < Math.abs(Exact.log(TALL[p] / tall)) ? q : p));
    const list = WINDOWS[shape];
    b.slantPane(x, lowest + foot * UNIT + h / 2, z, Exact.atan2(-(qz - pz), qx - px), w * 1.03, h * 1.02, list[Math.floor(hash01(Math.round(x * 7 + z * 13) + 5000, 3) * list.length)]);
  }
  let [torches, stands] = [0, 0];
  const iron = (shape: THREE.BufferGeometry) => b.shape('Wrought iron', shape, { tint: IRON, isFine: true, shadow: false });
  for (const { kind, at, facing, light, chain } of dressed.lamps) {
    const [x, z] = to([at[0], at[1]]);
    const [lx, lz] = to([light[0], light[1]]);
    const y = lowest + at[2] * UNIT;
    if (kind === 'Chandelier') {
      // Plainer than the generator's, for a castle has dozens of them.
      const [R, ring, hook] = [1.15, lowest + light[2] * UNIT, y + chain * UNIT];
      iron(new THREE.TorusGeometry(R, 0.06, 4, 14).rotateX(Math.PI / 2).translate(x, ring, z));
      iron(new THREE.CylinderGeometry(0.03, 0.03, hook - ring - 0.9, 4, 1, true).translate(x, (hook + ring + 0.9) / 2, z));
      for (let k = 0; k < 4; k++) {
        const [px, pz] = [Exact.cos(facing + (k * Math.PI) / 2) * R, Exact.sin(facing + (k * Math.PI) / 2) * R];
        const rod = new THREE.CylinderGeometry(0.02, 0.02, Math.hypot(R, 0.9), 3, 1, true).rotateZ(Exact.atan2(R, 0.9)).rotateY(-facing - (k * Math.PI) / 2);
        iron(rod.translate(x + px / 2, ring + 0.45, z + pz / 2));
        iron(new THREE.ConeGeometry(0.11, 0.2, 5).rotateX(Math.PI).translate(x + px, ring + 0.1, z + pz));
        b.flames.push({ x: x + px, y: ring + 0.3, z: z + pz, size: 0.22 });
      }
    } else if (kind === 'Floor candelabrum') {
      if (stands++ % 2) continue;
      iron(new THREE.CylinderGeometry(0.035, 0.035, 1.5, 5).translate(x, y + 0.85, z));
      iron(new THREE.ConeGeometry(0.3, 0.2, 6).translate(x, y + 0.1, z));
      iron(new THREE.ConeGeometry(0.17, 0.25, 6).rotateX(Math.PI).translate(x, y + 1.65, z));
      b.flames.push({ x, y: y + 1.9, z, size: 0.26 });
    }
    else if (kind === 'Wall torch' || kind === 'Lantern') {
      // Every other one is enough.
      if (torches++ % 2) continue;
      const by = lowest + light[2] * UNIT;
      const [fx, fz] = [x + (lx - x) * 0.7, z + (lz - z) * 0.7];
      b.shape('Wrought iron', new THREE.ConeGeometry(0.16, 0.5, 6).rotateX(Math.PI).translate(fx, by - 0.35, fz), { tint: IRON, isFine: true, shadow: false });
      b.shape('Wrought iron', box(0.09, 0.09, Math.hypot(fx - x, fz - z), 0, 0, 0).rotateY(Exact.atan2(fx - x, fz - z)).translate((x + fx) / 2, by - 0.4, (z + fz) / 2), { tint: IRON, isFine: true, shadow: false });
      b.flames.push({ x: fx, y: by, z: fz, size: 0.34 });
    }
  }
  /** Outwards from a wall as a turn from +z towards +x, for what is on the left of the way along its edge. */
  const facingOf = (edge: readonly [Point, Point]) => { const [[px, pz], [qx, qz]] = edge.map(to); return Exact.atan2(qz - pz, -(qx - px)); };
  const hang = (edge: readonly [Point, Point], along: number, y: number, turn: number, broad: number, high: number, sky: number) => {
    const [[px, pz], [qx, qz]] = edge.map(to);
    const off = 0.12 * ACROSS + 0.1;
    b.banner(px + (qx - px) * along + Exact.sin(turn) * off, y, pz + (qz - pz) * along + Exact.cos(turn) * off, turn, broad, high, banners, sky);
  };
  for (const { cell, floor, edge, inward } of plan.gates) {
    const isWing = keep.wings.some((list) => list.some((one) => one.cell === cell && one.floor === floor));
    if (isWing) continue;
    const [[px, pz], [qx, qz]] = edge.map(to);
    // Outwards: against the way in.
    const turn = Exact.atan2(-(inward[0] * ay - inward[1] * ax), inward[0] * ax + inward[1] * ay);
    const [mx, mz] = [(px + qx) / 2, (pz + qz) / 2];
    const [sx, sz] = [Exact.cos(turn), -Exact.sin(turn)];
    for (const side of [-1, 1]) {
      const [x, z] = [mx + side * sx * 4.3 + Exact.sin(turn) * 0.75, mz + side * sz * 4.3 + Exact.cos(turn) * 0.75];
      b.banner(x, level(floor) + 5.5, z, turn, 1.9, 4.3, banners, 1);
    }
  }
  // Ways that lead nowhere: closed doors, and alcoves with something in them to walk up to. Or they are walled up.
  for (const { floor, cell, side, hole, look } of dressed.blind.values()) {
    if (!look) continue;
    const { from, to: until } = storeys.cells.get(cell)!.sides[side];
    const [x, z] = to(middleOf([from, until]));
    const room = storeys.at(floor, cell);
    const sky = room && room !== 'solid' && sights.dark.day[numberOf(room)] ? 0.14 : 0.35;
    const at = { x, y: level(floor), z, turn: facingOf([from, until]), sky };
    const arch = { width: hole.width * ACROSS, springing: hole.springing * UNIT, top: hole.top * UNIT };
    const dice = hash01(deriveSeed(seed, `${stretch} alcove ${floor} ${cell}`) % 100003, 7);
    if (look === 'door') hangDoors(b, at, arch);
    else if (look === 'stones') wallUp(b, at, arch, dice);
    else fillAlcove(b, at, dice, banners);
  }
  const windowed = new Set(dressed.windows.map(({ cell, side }) => `${cell} ${side}`));
  for (const room of plan.rooms) {
    if (room.openToSky || room.floorsHigh < 2 || !['greatHall', 'gateHall', 'chamber', 'destinationRoom', 'topRoom'].includes(room.kind)) continue;
    let hung = 0;
    for (const id of room.cells) storeys.cells.get(id)!.sides.forEach((side, k) => {
      if (hung > 5 || side.length < 1.5 || windowed.has(`${id} ${k}`) || !chance(`banner ${id} ${k}`, 0.35)) return;
      const stand = storeys.standing(room.floor + 1, id, side);
      if (stand.kind !== 'wall' || stand.opening) return;
      hung++;
      hang([side.from, side.to], 0.5, level(room.floor) + RISE + 3.6, facingOf([side.from, side.to]), 2, 4.6, 0.35);
    });
  }
  for (const { at } of dressed.walkways.pieces) {
    const [x, z] = to([at[0], at[1]]);
    b.shape('Carved stone', new THREE.CylinderGeometry(0.09, 0.12, 0.8 * UNIT / 2 + 0.1, 5, 1, true).translate(x, lowest + at[2] * UNIT + 0.55, z), { isFine: true, shadow: false, sky: 0.4 });
  }
  if (channel?.isRiver) mill(b, dressed, lie);

  // ---------------------------------------------------------------- bridges to the land
  const beside: Solid[] = [];
  for (const end of [0, 1] as const) {
    const border = end ? -long : 0;
    const y = (end ? climb : 0) + RISE;
    for (const { edge } of keep.wings[end] as Gate[]) {
      const [x, z] = to(middleOf(edge));
      const own = Math.round(x * 100) / 100;
      const [z1, z0] = end ? [z + 0.3, border] : [border, z - 0.3];
      viaduct(b, own, WING, { z1, z0, y1: y, y0: y }, () => y - RISE);
      b.lookouts.push({ x0: own - WING / 2, x1: own + WING / 2, z0, z1, y, isBalcony: false, isRear: end === 1 });
      beside.push({ x0: own - WING / 2, x1: own + WING / 2, y0: y - 0.9, y1: y, z0: border - 4, z1: border + 4 });
    }
  }
  return { beside, deep, gap: channel && !channel.isRiver ? [channel.z1, channel.z0] : undefined };
}

/** The ground of a court: paved along its walls, and with one of the gardens where there is room for one. */
const UNDERLAP = 0.35;
function court(b: Builder, room: Room, { storeys }: DressedCastle, { to, level }: Lie, chance: (name: string, share: number) => boolean) {
  const own = new Set(room.cells);
  const y = level(room.floor);
  const outlines = room.cells.map((id) => {
    const cell = storeys.cells.get(id)!;
    return { outline: cell.cell.outline.map(to), isRim: cell.sides.some(({ beyond, length }) => length > 0.9 && (!beyond || !own.has(beyond))) };
  });
  const isGreen = room.cells.length > 8;
  for (const { outline, isRim } of outlines) {
    const isGrass = isGreen && !isRim;
    // Grass lies a hair lower than the paving, so it goes on a little way under it: or one would see between the two.
    const [cx, cz] = [0, 1].map((n) => outline.reduce((sum, point) => sum + point[n], 0) / outline.length);
    const grown = outline.map(([x, z]) => { const far = Math.hypot(x - cx, z - cz); const by = isGrass ? 1 + UNDERLAP / far : 1; return new THREE.Vector2(cx + (x - cx) * by, -(cz + (z - cz) * by)); });
    const shape = new THREE.ShapeGeometry(new THREE.Shape(grown), 1).rotateX(-Math.PI / 2).translate(0, y - 0.05, 0);
    // Whichever way round its outline goes, it is seen from above.
    b.shape(isGrass ? 'Meadow grass' : 'Flagstone floor', shape, { tint: isGrass ? b.grass : [1, 1, 1], shadow: false, isFlat: true, sky: 0.85 });
  }
  // The largest free place in it, on a net of 1.5 metres.
  const NET = 1.5;
  const points = outlines.flatMap(({ outline }) => outline);
  const [x0, z0] = [Math.min(...points.map(([x]) => x)), Math.min(...points.map(([, z]) => z))];
  const [across, along] = [Math.ceil((Math.max(...points.map(([x]) => x)) - x0) / NET), Math.ceil((Math.max(...points.map(([, z]) => z)) - z0) / NET)];
  const isIn = (x: number, z: number) => outlines.some(({ outline }) => {
    let is = false;
    outline.forEach(([ax, az], k) => { const [bx, bz] = outline[(k + 1) % outline.length]; if ((az > z) !== (bz > z) && x < ax + ((bx - ax) * (z - az)) / (bz - az)) is = !is; });
    return is;
  });
  const near = b.solids.filter((one) => one.y1 > y + 0.3 && one.y0 < y + 4.5);
  const isFree = (x: number, z: number) => isIn(x, z) && !near.some((one) => x > one.x0 - 0.2 && x < one.x1 + 0.2 && z > one.z0 - 0.2 && z < one.z1 + 0.2);
  const heights = new Array<number>(across + 1).fill(0);
  let best = { size: 0, a0: 0, a1: 0, b0: 0, b1: 0 };
  for (let n = 0; n <= along; n++) {
    for (let m = 0; m <= across; m++) heights[m] = isFree(x0 + m * NET, z0 + n * NET) ? heights[m] + 1 : 0;
    for (let m = 0; m <= across; m++) {
      let least = Infinity;
      for (let k = m; k <= across && heights[k]; k++) {
        least = Math.min(least, heights[k]);
        const [w, d] = [k - m, least - 1];
        const size = Math.min(w, d) * Math.sqrt(Math.max(w, d));
        if (size > best.size) best = { size, a0: m, a1: k, b0: n - least + 1, b1: n };
      }
    }
  }
  const PATH = 3;
  const area = { x0: x0 + best.a0 * NET + PATH, x1: x0 + best.a1 * NET - PATH, z0: z0 + best.b0 * NET + PATH, z1: z0 + best.b1 * NET - PATH };
  const least = Math.min(area.x1 - area.x0, area.z1 - area.z0);
  if (least < 6 || !chance(`court ${room.id}`, 0.85)) return;
  const fits = KINDS.filter(([kind]) => least >= Math.max(kind.name === 'garden' || kind.name === 'copse' ? 6 : 13, LEAST.get(kind) ?? 0));
  if (!fits.length) return;
  b.lift = y;
  let left = b.rng() * fits.reduce((sum, [, weight]) => sum + weight, 0);
  (fits.find(([, weight]) => (left -= weight) < 0) ?? fits[0])[0](b, area);
  b.lift = 0;
}

/** A wheel in the river, and the stones that it turns behind the wall. */
function mill(b: Builder, { storeys }: DressedCastle, { to, lowest }: Lie) {
  const wall = millWallOf(storeys);
  if (!wall) return;
  const { middle: [x, y], inwards: [ix, iy] } = wall;
  const at = (out: number): [number, number] => to([x - ix * out, y - iy * out]);
  const [wx, wz] = at(1.44);
  const [nx, nz] = at(0);
  const turn = Exact.atan2(wx - nx, wz - nz);
  const [R, broad, up] = [3.2, 1.5, lowest + 0.1];
  const place = (shape: THREE.BufferGeometry) => shape.rotateY(turn).translate(wx, up, wz);
  const WOOD: Rgb = [0.8, 0.7, 0.6];
  for (const side of [-1, 1]) {
    b.shape('Rough timber', place(new THREE.TorusGeometry(R - 0.25, 0.16, 5, 24).translate(0, 0, (side * broad) / 2)), { tint: WOOD });
    for (let k = 0; k < 4; k++) b.shape('Rough timber', place(box(2 * R - 0.4, 0.2, 0.14, 0, 0, (side * broad) / 2).rotateZ((k * Math.PI) / 4)), { tint: WOOD, shadow: false });
  }
  for (let k = 0; k < 16; k++) b.shape('Rough timber', place(box(0.75, 0.09, broad, R - 0.3, 0, 0).rotateZ((k * Math.PI) / 8)), { tint: WOOD, shadow: false });
  const [sx, sz] = at(-0.95);
  const long = Math.hypot(sx - wx, sz - wz);
  b.shape('Rough timber', new THREE.CylinderGeometry(0.2, 0.2, long + 1.2, 8).rotateX(Math.PI / 2).rotateY(turn).translate((sx + wx) / 2, up, (sz + wz) / 2), { tint: WOOD, shadow: false });
  b.solids.push(prism([[-R, -broad / 2], [R, -broad / 2], [R, broad / 2], [-R, broad / 2]].map(([p, q]) => [wx + p * Exact.cos(turn) + q * Exact.sin(turn), wz - p * Exact.sin(turn) + q * Exact.cos(turn)]), up - R, up + R));
  // Two stones on a stout frame, and the shaft that turns the upper one.
  const r = Math.min(1.5, 0.5 * ACROSS);
  for (const [y0, high] of [[0.7, 0.45], [1.18, 0.4]]) b.shape('Carved stone', new THREE.CylinderGeometry(r, r, high, 18).translate(sx, lowest + y0 + high / 2, sz), { sky: 0.25 });
  b.shape('Rough timber', box(2 * r + 0.4, 0.7, 2 * r + 0.4, sx, lowest + 0.35, sz), { tint: WOOD, sky: 0.25 });
  b.shape('Rough timber', new THREE.CylinderGeometry(0.16, 0.16, 3.4, 8).translate(sx, lowest + 3.2, sz), { tint: WOOD, sky: 0.25 });
  b.solid(sx, sz, 2 * r, 2 * r, lowest, lowest + 1.6);
}
