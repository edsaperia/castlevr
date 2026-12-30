// Draws the labyrinth of `plan.ts`.
import * as THREE from 'three';
import { ribVault } from '../architecture/vaults';
import type { MaterialLibrary, MaterialName } from '../materials/library';
import { hash01 } from '../materials/noise';
import { pointedArch, slab } from '../props/arches';
import { gardenShapes } from '../props/garden';
import { box, post, turned } from '../props/parts';
import { metres } from '../scale';
import { CHANCEL, HALF, HEIGHT, NAVE, ARM } from '../vr/plan';
import {
  BORDERS, BUTTRESSES, CELL, CELLS, DIRS, goesOn, HALF_PLATFORM, HALF_WAY, isStair, LANDING, LEVEL, OPPOSITE, PIECES, ROOM, roomAt, STEP_OF, WALL, WAYS, wayAt,
  type Border, type Dir, type Rgb, type Room,
} from './plan';
import { columnsOf, forestColumns, navePiers } from './solids';
import { Mason, shaded } from './stone';

const A = CELL / 2;
export interface Flame { x: number; y: number; z: number; size: number }
export interface Maze {
  object: THREE.Group;
  /** Where fires burn, in metres. */
  flames: Flame[];
  glass: THREE.MeshBasicMaterial[];
  /** The shape that throws the shadows of all of it, and of `others`. */
  shadows(others: readonly THREE.BufferGeometry[]): THREE.BufferGeometry;
  draw(seconds: number, sky: { horizon: THREE.Color; light: number }): void;
}
/** A window of the church's glaziers, `width` by `height` metres, for more to be made like it. */
export type Glazier = (width: number, height: number) => THREE.Object3D;

const isOpen = (room: Room) => room.kind === 'court' || room.kind === 'ruin';
const turnOf: Readonly<Record<Dir, number>> = { s: 0, e: Math.PI / 2, n: Math.PI, w: -Math.PI / 2 };
const points = (outline: readonly (readonly [number, number])[]) => outline.map(([x, y]) => new THREE.Vector2(x, y));
const mixed = (a: Rgb, b: Rgb, t: number): Rgb => [0, 1, 2].map((k) => a[k] + (b[k] - a[k]) * t) as unknown as Rgb;
const [CREAM, TERRACOTTA, COBALT]: Rgb[] = [[1, 0.94, 0.82], [0.78, 0.3, 0.2], [0.24, 0.4, 0.72]];

const COLUMN = [[0.42, 0], [0.42, 0.18], [0.34, 0.24], [0.36, 0.34], [0.24, 0.44], [0.22, 0.6]] as const;
/** A round column from `y0` to `y1`, with its base and its leafy top. */
function column(x: number, z: number, y0: number, y1: number, size = 1, sides = 10): THREE.BufferGeometry {
  const high = y1 - y0;
  const capital = [[0.2, high - 0.75 * size], [0.26, high - 0.7 * size], [0.22, high - 0.62 * size], [0.42, high - 0.16 * size], [0.46, high - 0.14 * size], [0.46, high]] as const;
  return turned([[0, 0], ...COLUMN.map(([r, h]) => [r * size, h * size] as const), ...capital.map(([r, h]) => [r * size, h] as const)], x, y0, z, sides);
}
/** One of the many small ones that hold up the ways. */
const plainColumn = (x: number, z: number, y0: number, y1: number) => turned([[0.32, 0], [0.32, 0.2], [0.19, 0.34], [0.16, y1 - y0 - 0.55], [0.32, y1 - y0 - 0.1], [0.32, y1 - y0]], x, y0, z, 8);
/** A cluster of shafts, as a cathedral has them. */
function pier(x: number, z: number, y0: number, y1: number, size = 1): THREE.BufferGeometry[] {
  return [
    column(x, z, y0, y1, 1.35 * size, 12),
    ...Array.from({ length: 8 }, (_, k) => post(0.13 * size, y1 - y0, x + Math.cos((k * Math.PI) / 4) * 0.42 * size, y0, z + Math.sin((k * Math.PI) / 4) * 0.42 * size)),
    box(1.5 * size, 0.35, 1.5 * size, x, y0 + 0.175, z), box(1.35 * size, 0.3, 1.35 * size, x, y1 - 0.15, z),
  ];
}
const pinnacle = (x: number, z: number, y: number, wide: number, high: number) => [
  new THREE.CylinderGeometry(wide * 0.5, wide * 0.6, high * 0.3, 4).rotateY(Math.PI / 4).translate(x, y + high * 0.15, z),
  new THREE.ConeGeometry(wide * 0.62, high * 0.7, 4).rotateY(Math.PI / 4).translate(x, y + high * 0.65, z),
  new THREE.OctahedronGeometry(wide * 0.24).translate(x, y + high, z),
];

/** Only the corners of a shape, put in its place. */
export function cornersOf(shape: THREE.BufferGeometry, at: THREE.Matrix4): THREE.BufferGeometry {
  const own = new THREE.BufferGeometry().setAttribute('position', shape.getAttribute('position').clone());
  if (shape.index) own.setIndex(shape.index);
  return (shape.index ? own.toNonIndexed() : own).applyMatrix4(at);
}

export function buildMaze(library: MaterialLibrary, glazier: Glazier): Maze {
  const object = new THREE.Group();
  object.name = 'Maze';
  const mason = new Mason(library);
  const flames: Flame[] = [];
  const all = (room: string, name: MaterialName, shapes: readonly THREE.BufferGeometry[], tint?: Rgb, sky?: number | ((y: number) => number)) => { for (const shape of shapes) mason.add(room, name, shape, tint, sky); };
  const arched = (width: number, height: number) => pointedArch(width, height, 6);
  /** Turns a shape made in the wall's own space (x along it, z out of it) and puts it by the wall. */
  const placed = (shape: THREE.BufferGeometry, dir: Dir, x: number, z: number) => shape.rotateY(turnOf[dir]).translate(x, 0, z);

  // ---------------------------------------------------------------- floors, roofs and vaults
  const isMine = (i: number, j: number, a: number, b: number) => roomAt(i + a, j + b) === roomAt(i, j);
  function vault(name: string, x: number, z: number, half: number, floor: number, top: number, tint: Rgb, ribsOnly = false) {
    // Its ribs are made for a room of a house, and grow with the vault.
    const size = half / 3;
    const corners = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([a, b]): [number, number] => [(x + a * half) / size, (-z + b * half) / size]);
    for (const { tone, geometry } of ribVault(corners, [x / size, -z / size], { base: floor / size, top: top / size })) {
      if (tone === 'web') {
        if (ribsOnly) continue;
        geometry.index!.array.reverse();
        geometry.computeVertexNormals();
      }
      mason.add(name, 'Carved stone', geometry.rotateX(-Math.PI / 2).scale(size, size, size), tone === 'web' ? mixed(tint, [1, 1, 1], 0.4) : tint, ribsOnly ? 1 : 0, ribsOnly);
    }
  }
  const GREAT = new Set<string>();
  for (const [i, j] of CELLS) {
    const name = roomAt(i, j);
    const room = ROOM[name];
    if (room.kind === 'church') continue;
    const [x, z] = [i * CELL, j * CELL];
    const isOut = isOpen(room);
    const ground: MaterialName = room.ground === 'grass' ? 'Meadow grass' : room.ground === 'tiles' ? 'Chequered tile floor' : 'Flagstone floor';
    mason.add(name, ground, box(CELL, 0.4, CELL, x, room.floor - 0.2, z), room.ground === 'grass' ? [1, 1, 1] : room.tint, isOut ? 1 : 0);
    if (room.ground === 'grass') {
      // A path the way of the gates.
      mason.add(name, 'Flagstone floor', box(CELL, 0.06, 2.6, x, room.floor, z), room.tint, 1);
      mason.add(name, 'Flagstone floor', box(2.6, 0.06, CELL, x, room.floor, z), room.tint, 1);
    }
    if (!isOut) mason.add(name, 'Flagstone floor', box(CELL, 0.5, CELL, x, room.top - 0.25, z), room.tint, (y) => (y > room.top - 0.2 ? 1 : 0));
    if (room.kind === 'nave') vault(name, x, z, A, room.floor, room.top - 0.3, room.tint);
    if (room.kind === 'ruin' && hash01(i * 5 + j, 12) < 0.7) vault(name, x, z, A, 0, 14 + 3 * hash01(i, j + 50), room.tint, true);
    if (room.kind === 'great' && !GREAT.has(name)) {
      GREAT.add(name);
      vault(name, x + A, z + A, CELL, room.floor, room.top - 0.3, room.tint);
    }
    if (room.kind === 'forest') forest(name, i, j, room);
  }
  function forest(name: string, i: number, j: number, room: Room) {
    const isLow = room.top === 6;
    const stripe = name === 'S' ? COBALT : isLow ? room.tint : TERRACOTTA;
    const hasWay = WAYS.some((_, level) => level && wayAt(level, i, j) !== '.');
    const springs = isLow ? [3.4] : [3.6, 8.6];
    for (const { x, z } of forestColumns(i, j)) mason.add(name, 'Carved stone', column(x, z, room.floor, room.floor + springs[springs.length - 1], 0.78), CREAM);
    // Arches from column to column, of stones in two colours, along both ways.
    const arch = (x: number, z: number, isAlongX: boolean, y: number) => {
      const STONES = 9;
      for (let k = 0; k < STONES; k++) {
        const angle = ((k + 0.5) / STONES) * Math.PI;
        const stone = box(0.5, 0.63, 0.36, 1.78, 0, 0).rotateZ(angle).translate(0, y, 0);
        mason.add(name, 'Carved stone', (isAlongX ? stone : stone.rotateY(Math.PI / 2)).translate(x, 0, z), k % 2 ? CREAM : stripe);
      }
    };
    for (const line of [-2, 2, 6]) {
      for (const middle of [-4, 0, 4]) {
        for (const isAlongX of [true, false]) {
          if (line === 6 && !isMine(i, j, isAlongX ? 0 : 1, isAlongX ? 1 : 0)) continue;
          // The other way only at the top, so that the rows are long.
          springs.forEach((y, tier) => {
            if (tier === 0 && !isLow && (isAlongX || (hasWay && middle === 0))) return;
            arch(i * CELL + (isAlongX ? middle : line), j * CELL + (isAlongX ? line : middle), isAlongX, room.floor + y);
          });
        }
      }
      const beam = (isAlongX: boolean) => box(isAlongX ? CELL : 0.4, 0.5, isAlongX ? 0.4 : CELL, i * CELL + (isAlongX ? 0 : line), room.top - 0.65, j * CELL + (isAlongX ? line : 0));
      if (line < 6 || isMine(i, j, 0, 1)) mason.add(name, 'Carved stone', beam(true), CREAM);
      if (line < 6 || isMine(i, j, 1, 0)) mason.add(name, 'Carved stone', beam(false), CREAM);
    }
  }
  for (const { x, z, room } of navePiers) all(room, 'Carved stone', pier(x, z, ROOM[room].floor, ROOM[room].top - 8.8), ROOM[room].tint);

  // ---------------------------------------------------------------- walls
  /** By size, and then by room. */
  const windows = new Map<string, Map<string, THREE.Matrix4[]>>();
  function side(border: Border, of: Room | undefined, name: string, facing: Dir) {
    const { i, j, dir, from, to, openings } = border;
    const [a, b] = STEP_OF[dir];
    const [x, z] = [i * CELL + a * A, j * CELL + b * A];
    const base = of ? Math.max(from, of.floor) : from;
    const tint = of?.tint ?? [1, 1, 1];
    const roof = of && !isOpen(of) ? Math.min(of.top, to) : base;
    // Along the wall as it faces, which for two of the four ways is the other way about.
    const along = (v: number) => (facing === 's' || facing === 'w' ? v : -v);
    const material: MaterialName = of?.kind === 'ruin' || !of ? 'Rubble wall' : 'Ashlar wall';
    for (const [y0, y1, sky] of [[base, roof, 0], [roof, to, 1]] as const) {
      if (y1 - y0 < 0.02) continue;
      const holes = openings.filter(({ y, height }) => y > y0 - 0.01 && y + height < y1 + 0.01);
      const shape = slab(points([[-A, y0], [A, y0], [A, y1], [-A, y1]]), WALL, holes.map((hole) => arched(hole.width, hole.height).map((p) => new THREE.Vector2(p.x + along(hole.along), p.y + hole.y + 0.004))));
      mason.add(name, material, placed(shape, facing, x, z), tint, sky);
      // A moulding round each gate and door.
      for (const hole of holes) {
        if (hole.kind === 'window') continue;
        const [outer, inner] = [arched(hole.width + 0.7, hole.height + 0.4), arched(hole.width, hole.height)].map((outline) => outline.map((p) => new THREE.Vector2(p.x + along(hole.along), p.y + hole.y)));
        inner[0].y = inner[1].y += 0.004;
        mason.add(name, 'Carved stone', placed(slab(outer, 0.14, [inner]).translate(0, 0, WALL), facing, x, z), tint, sky, false);
      }
      // A course of carved stone at each level, broken where something opens.
      for (let y = Math.ceil((y0 + 0.5) / LEVEL) * LEVEL; y < y1 - 1; y += LEVEL) {
        const gaps = openings.filter((hole) => hole.y < y + 0.2 && hole.y + hole.height + 0.4 > y - 0.6).map((hole) => [along(hole.along) - hole.width / 2 - 0.35, along(hole.along) + hole.width / 2 + 0.35]).sort((p, q) => p[0] - q[0]);
        let left = -A;
        for (const [p, q] of [...gaps, [A, A]]) {
          if (p - left > 0.3) mason.add(name, 'Carved stone', placed(box(p - left, 0.3, 0.2, (left + p) / 2, y - 0.4, WALL + 0.1), facing, x, z), tint, sky, false);
          left = q;
        }
      }
    }
    if (!of) {
      // Outside the world: buttresses that hold it up, down into the clouds.
      mason.add(name, 'Rubble wall', placed(box(1.4, to - from - 3, 1.5, -A, (to + from - 3) / 2, 0.9), facing, x, z), tint, 1);
    }
    // Along the edge of a roof, a parapet with pinnacles, and a gap where a way comes in.
    const isEdge = of && !isOpen(of) && to === of.top;
    if (isEdge) {
      const gapAt = openings.some(({ y }) => Math.abs(y - to) < 0.1) || WAYS.some((_, level) => level * LEVEL === to && (goesOn(level, i, j, dir) || goesOn(level, i + a, j + b, OPPOSITE[dir])));
      for (const [p, q] of gapAt ? [[-A, -HALF_WAY - 0.1], [HALF_WAY + 0.1, A]] : [[-A, A]]) {
        mason.add(name, 'Carved stone', placed(box(q - p, 0.8, 0.35, (p + q) / 2, to + 0.4, 0), facing, x, z), tint, 1);
        for (let v = p + 0.6; v < q - 0.3; v += 1.2) mason.add(name, 'Carved stone', placed(box(0.6, 0.45, 0.35, v, to + 1.02, 0), facing, x, z), tint, 1);
      }
      all(name, 'Carved stone', pinnacle(0, 0, to, 0.9, 3.4).map((shape) => placed(shape.translate(-A, 0, 0), facing, x, z)), tint, 1);
    }
  }
  for (const border of BORDERS) {
    const { i, j, dir, next, openings } = border;
    const mine = roomAt(i, j);
    // What is seen from inside a room faces into it.
    side(border, ROOM[mine], mine, OPPOSITE[dir]);
    side(border, ROOM[next], next || mine, dir);
    const [a, b] = STEP_OF[dir];
    for (const { kind, along, y, width, height } of openings) {
      if (kind !== 'window') continue;
      const key = `${width} ${height}`;
      const at = new THREE.Matrix4().makeRotationY(a ? Math.PI / 2 : 0).setPosition(metres(i * CELL + a * A + (b ? along : 0)), metres(y), metres(j * CELL + b * A + (a ? along : 0)));
      const rooms = windows.get(key) ?? new Map<string, THREE.Matrix4[]>();
      windows.set(key, rooms.set(mine, [...(rooms.get(mine) ?? []), at]));
    }
  }

  // ---------------------------------------------------------------- bridges, platforms and stairs
  function railing(name: string, from: THREE.Vector3, to: THREE.Vector3, sky: number, tint: Rgb) {
    const way = to.clone().sub(from);
    const long = way.length();
    if (long < 0.3) return;
    const count = Math.max(1, Math.round(long / 0.72));
    for (let k = 0; k <= count; k++) {
      const at = from.clone().lerp(to, k / count);
      const isEnd = k === 0 || k === count;
      mason.add(name, 'Carved stone', box(isEnd ? 0.26 : 0.13, isEnd ? 1.15 : 0.9, isEnd ? 0.26 : 0.13, at.x, at.y + (isEnd ? 0.57 : 0.45), at.z), tint, sky, false);
    }
    const lay = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(1, 0, 0), way.normalize());
    mason.add(name, 'Carved stone', box(long, 0.14, 0.24).applyQuaternion(lay).translate((from.x + to.x) / 2, (from.y + to.y) / 2 + 0.95, (from.z + to.z) / 2), tint, sky);
  }
  for (const [i, j] of CELLS) {
    const name = roomAt(i, j);
    const room = ROOM[name];
    const [x, z] = [i * CELL, j * CELL];
    WAYS.forEach((_, level) => {
      const way = wayAt(level, i, j);
      if (way === '.') return;
      const y = level * LEVEL;
      const sky = isOpen(room) || y > room.top - 1 ? 1 : 0;
      const at = (along: number, up: number, aside: number, dir: Dir) => {
        const [a, b] = STEP_OF[dir];
        return new THREE.Vector3(x + a * along - b * aside, up, z + b * along + a * aside);
      };
      /** A shape drawn from the side, along x and up, as broad as a way, laid the way of `dir`. */
      const laid = (shape: THREE.BufferGeometry, dir: Dir) => shape.rotateY(turnOf[dir] - Math.PI / 2).translate(x, 0, z);
      for (const foot of columnsOf(level, i, j)) mason.add(name, 'Carved stone', plainColumn(foot.x, foot.z, foot.y, y - 0.45), room.tint, sky);
      if (isStair(way)) {
        const [from, to] = [-(A - LANDING), A - LANDING];
        const STEPS = 24;
        const outline: [number, number][] = [];
        for (let k = 0; k < STEPS; k++) {
          const [p, q] = [from + ((to - from) * k) / STEPS, from + ((to - from) * (k + 1)) / STEPS];
          outline.push([p, y - LEVEL + ((k + 0.5) * LEVEL) / STEPS], [q, y - LEVEL + ((k + 0.5) * LEVEL) / STEPS]);
        }
        const foot = room.floor === y - LEVEL ? y - LEVEL : y - LEVEL - 0.5;
        // Under it, half an arch leans on the wall.
        const under = Array.from({ length: 13 }, (_, k): [number, number] => {
          const part = 1 - k / 12;
          return [from + 1.6 + (A - from - 1.6) * part, foot + (y - 0.75 - foot) * Math.sin((part * Math.PI) / 2) ** 0.9];
        });
        const shape = slab(points([[-A, foot], [-A, Math.max(y - LEVEL, foot + 0.01)], [from, y - LEVEL], ...outline, [to, y], [A, y], ...under]), HALF_WAY * 2).translate(0, 0, -HALF_WAY);
        mason.add(name, 'Carved stone', laid(shape, way), room.tint, sky);
        for (const aside of [-1, 1]) railing(name, at(from, y - LEVEL, aside * (HALF_WAY - 0.12), way), at(to, y, aside * (HALF_WAY - 0.12), way), sky, room.tint);
        return;
      }
      const arms = DIRS.filter((dir) => goesOn(level, i, j, dir));
      if (way === '+') {
        const half = HALF_PLATFORM;
        mason.add(name, 'Flagstone floor', box(half * 2, 0.5, half * 2, x, y - 0.25, z), room.tint, sky);
        mason.add(name, 'Carved stone', box(half * 2 + 0.3, 0.25, half * 2 + 0.3, x, y - 0.45, z), room.tint, sky);
        for (const dir of DIRS) {
          const edge = half - 0.12;
          for (const [p, q] of arms.includes(dir) ? [[-edge, -HALF_WAY], [HALF_WAY, edge]] : [[-edge, edge]]) railing(name, at(edge, y, p, dir), at(edge, y, q, dir), sky, room.tint);
        }
        // Four little arches between its columns.
        for (const dir of DIRS) {
          // Open below, so its outline goes up one side of the arch and down the other.
          const [first, ...others] = arched(3.9, 2.4).map((p): [number, number] => [p.x, p.y + y - 3.3]);
          const frame = slab(points([[-2.2, y - 3.3], first, ...others.slice(1).reverse(), [2.2, y - 3.3], [2.2, y - 0.5], [-2.2, y - 0.5]]), 0.3);
          mason.add(name, 'Carved stone', placed(frame.translate(0, 0, half - 0.45), dir, x, z), room.tint, sky);
        }
        flames.push({ x: x + half - 0.35, y: y + 1.55, z: z + half - 0.35, size: 0.3 }, { x: x - half + 0.35, y: y + 1.55, z: z - half + 0.35, size: 0.3 });
        for (const [p, q] of [[1, 1], [-1, -1]]) mason.add(name, 'Wrought iron', turned([[0.05, 0], [0.05, 1.1], [0.24, 1.35], [0.27, 1.5], [0, 1.42]], x + p * (half - 0.35), y, z + q * (half - 0.35), 8), [1, 1, 1], sky);
      }
      for (const dir of arms) {
        const near = way === '+' ? HALF_PLATFORM : 0;
        // Half of an arch, whose foot is where the bridge meets the wall or the next one.
        const under = Array.from({ length: 11 }, (_, k): [number, number] => {
          const part = k / 10;
          return [near + (A - near) * part, y - 0.7 - 2.6 * (1 - Math.sqrt(1 - part ** 2.4))];
        });
        const shape = slab(points([[near, y], ...under, [A, y]].reverse() as [number, number][]), HALF_WAY * 2).translate(0, 0, -HALF_WAY);
        mason.add(name, 'Carved stone', laid(shape, dir), room.tint, sky);
        for (const aside of [-1, 1]) railing(name, at(near, y, aside * (HALF_WAY - 0.12), dir), at(A - 0.1, y, aside * (HALF_WAY - 0.12), dir), sky, room.tint);
      }
    });
  }

  // ---------------------------------------------------------------- flying buttresses, spires and the church's roof
  function flyer(room: string, x: number, z: number, dir: Dir, reach: number, high: number, tint: Rgb, wallAt = WALL) {
    // Drawn from the side: x is out from the wall. Its under side is a quarter of a circle, and its top a straight slope.
    const [near, far] = [wallAt, reach - 0.7];
    const drop = far - near + 1.2;
    const under = Array.from({ length: 11 }, (_, k): [number, number] => {
      const part = k / 10;
      return [near + (far - near) * part, high - 1.1 - drop * (1 - Math.sqrt(Math.max(0, 1 - part * part)))];
    });
    const shape = slab(points([...under, [far, high - drop * 0.75], [near, high]]), 0.7).translate(0, 0, -0.35);
    mason.add(room, 'Carved stone', shape.rotateY(turnOf[dir] - Math.PI / 2).translate(x, 0, z), tint, 1);
  }
  function buttress(room: string, x: number, z: number, dir: Dir, reach: number, foot: number, top: number, tint: Rgb, wallAt = WALL) {
    const [a, b] = STEP_OF[dir];
    const [px, pz] = [x + a * reach, z + b * reach];
    const head = top - 6;
    const body = (wide: number, deep: number, y0: number, y1: number) => box(a ? deep : wide, y1 - y0, b ? deep : wide, px, (y0 + y1) / 2, pz);
    mason.add(room, 'Ashlar wall', body(1.1, 1.8, foot, foot + (head - foot) * 0.55), tint, 1);
    mason.add(room, 'Ashlar wall', body(0.95, 1.5, foot + (head - foot) * 0.55, head), tint, 1);
    mason.add(room, 'Carved stone', body(1.3, 2, foot + (head - foot) * 0.55 - 0.15, foot + (head - foot) * 0.55 + 0.1), tint, 1);
    all(room, 'Carved stone', pinnacle(px, pz, head, 1.4, 5), tint, 1);
    flyer(room, x, z, dir, reach, top - 2.4, tint, wallAt);
    if (top - foot > 16) flyer(room, x, z, dir, reach, top - 9, tint, wallAt);
    // What it leans on.
    mason.add(room, 'Ashlar wall', box(a ? 0.4 : 1, top - foot - 1.4, b ? 0.4 : 1, x + a * (wallAt + 0.2), (top + foot - 1.4) / 2, z + b * (wallAt + 0.2)), tint, 1);
  }
  for (const { x, z, dir, foot, top, room, reach } of BUTTRESSES) buttress(room, x, z, dir, reach, foot, top, ROOM[room].tint);
  // The church's own nave leans on both closes.
  for (const [room, sign, dir] of [['a', -1, 'w'], ['b', 1, 'e']] as const) for (const z of [-31.7, -28.3, -19.9, -16.1]) buttress(room, sign * HALF, z, dir, 5.6, 0, HEIGHT, ROOM[room].tint, 0.8);

  const spire = (room: string, x: number, z: number, y: number, wide: number, high: number, tint: Rgb) => {
    mason.add(room, 'Rubble wall', new THREE.CylinderGeometry(wide, wide, high * 0.35, 8).rotateY(Math.PI / 8).translate(x, y + high * 0.175, z), tint, 1);
    mason.add(room, 'Carved stone', new THREE.CylinderGeometry(wide * 1.18, wide, 0.7, 8).rotateY(Math.PI / 8).translate(x, y + high * 0.35, z), tint, 1);
    mason.add(room, 'Roof slates', new THREE.ConeGeometry(wide * 1.12, high * 0.65, 8).rotateY(Math.PI / 8).translate(x, y + high * 0.675, z), [1, 1, 1], 1);
    mason.add(room, 'Gilding', new THREE.OctahedronGeometry(wide * 0.16).scale(1, 2.2, 1).translate(x, y + high, z), [1, 1, 1], 1);
  };
  const spired = new Set<string>();
  for (const name of ['E', 'G', 'J', 'K']) {
    const cells = CELLS.filter(([i, j]) => roomAt(i, j) === name);
    const [x, z] = [0, 1].map((k) => (cells.reduce((sum, cell) => sum + cell[k], 0) / cells.length) * CELL);
    spire(name, x, z, ROOM[name].top, 5.5, 24, ROOM[name].tint);
    for (const [a, b] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) {
      const key = `${x + a * CELL} ${z + b * CELL}`;
      if (!spired.has(key)) spire(name, x + a * CELL, z + b * CELL, ROOM[name].top - 3, 1.7, 16, ROOM[name].tint);
      spired.add(key);
    }
  }
  {
    const ridge = 7;
    const gable = (wide: number) => points([[-wide, 0], [wide, 0], [0, ridge]]);
    const roofed = (long: number) => slab(gable(HALF + 1.3), long);
    mason.add('C', 'Roof slates', roofed(CHANCEL - NAVE + 1.6).translate(0, HEIGHT + 0.8, NAVE - 0.8), [1, 1, 1], 1);
    mason.add('C', 'Roof slates', roofed(ARM * 2 + 1.6).rotateY(Math.PI / 2).translate(-ARM - 0.8, HEIGHT + 0.8, 0), [1, 1, 1], 1);
    // It covers the vaults, which are seen through from over them.
    mason.add('C', 'Flagstone floor', box(HALF * 2 + 1.6, 0.8, CHANCEL - NAVE + 1.6, 0, HEIGHT + 0.4, (CHANCEL + NAVE) / 2), [1, 1, 1], 1);
    mason.add('C', 'Flagstone floor', box(ARM * 2 + 1.6, 0.8, HALF * 2 + 1.6, 0, HEIGHT + 0.41, 0), [1, 1, 1], 1);
    spire('C', 0, 0, HEIGHT + 4, 2.6, 34, [1, 1, 1]);
    for (const [x, z] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) all('C', 'Carved stone', pinnacle(x * (HALF + 0.8), z * (HALF + 0.8), HEIGHT + 0.8, 1.5, 6), [1, 1, 1], 1);
  }

  // ---------------------------------------------------------------- what stands and hangs about
  const waters: THREE.BufferGeometry[] = [];
  for (const { what, x, z, y, wide, high, turn, design } of PIECES) {
    const kind = { fountain: 'Tiered fountain', basin: 'Basin fountain', statue: 'Statue', hedge: 'Hedge', tree: 'Topiary' }[what] as Parameters<typeof gardenShapes>[0]['kind'];
    for (const [material, shape] of gardenShapes({ kind, width: wide, height: high, design })) {
      shape.rotateY(turn).translate(x, y, z);
      if (material === 'Water') waters.push(shape.index ? shape.toNonIndexed() : shape);
      else if (material !== 'Flowers') mason.add(roomAt(Math.round(x / CELL), Math.round(z / CELL)), material, shape, [1, 1, 1], 1);
    }
  }
  // The floor of the cistern is under shallow water.
  waters.push(new THREE.PlaneGeometry(CELL * 3, CELL * 2).rotateX(-Math.PI / 2).translate(48, -5.93, -66).toNonIndexed());

  // Torches on the walls indoors, either side of the gates, and long banners in the great halls.
  const torch = (room: string, x: number, y: number, z: number, dir: Dir) => {
    const [a, b] = STEP_OF[dir];
    mason.add(room, 'Wrought iron', turned([[0.02, -0.5], [0.05, -0.1], [0.16, 0.1], [0.18, 0.2], [0, 0.12]], x + a * 0.3, y, z + b * 0.3, 7));
    mason.add(room, 'Wrought iron', box(a ? 0.35 : 0.05, 0.06, b ? 0.35 : 0.05, x + a * 0.15, y - 0.2, z + b * 0.15));
    flames.push({ x: x + a * 0.3, y: y + 0.32, z: z + b * 0.3, size: 0.26 });
  };
  for (const { i, j, dir, next, openings } of BORDERS) {
    const [a, b] = STEP_OF[dir];
    const [x, z] = [i * CELL + a * A, j * CELL + b * A];
    for (const [name, facing] of [[roomAt(i, j), OPPOSITE[dir]], [next, dir]] as const) {
      const room = ROOM[name];
      if (!room || isOpen(room)) continue;
      const [p, q] = STEP_OF[facing];
      const put = (along: number, y: number) => torch(name, x + p * WALL + (b ? along : 0), y, z + q * WALL + (a ? along : 0), facing);
      if (openings.some(({ kind, y, width }) => kind === 'gate' && y === 0 && width > 4)) for (const along of [-4.1, 4.1]) put(along, room.floor + 2.9);
      else if (hash01(i * 3 + j, 40) < 0.5) put(hash01(i, j) < 0.5 ? 4.6 : -4.6, room.floor + 2.9);
      const isFree = (y0: number, y1: number) => !openings.some((hole) => Math.abs(hole.along) > 2 && hole.y < y1 && hole.y + hole.height > y0);
      if ((name === 'T' || name === 'F' || name === 'L' || name === 'M') && isFree(6.5, 13)) {
        for (const along of [-4.3, 4.3]) {
          const cloth = box(1.7, 6, 0.05).translate(0, 9.6, 0);
          mason.add(name, 'Tapestry', placed(cloth, facing, x + p * (WALL + 0.12) + (b ? along : 0), z + q * (WALL + 0.12) + (a ? along : 0)), mixed(room.tint, [1, 1, 1], 0.5));
        }
      }
    }
  }
  // Iron crowns of candles, hung from the vaults.
  for (const [i, j] of CELLS) {
    const name = roomAt(i, j);
    const room = ROOM[name];
    if (room.kind !== 'nave' || (i + j) % 2 || WAYS.some((_, level) => level > 1 && wayAt(level, i, j) !== '.')) continue;
    const [x, z] = [i * CELL, j * CELL];
    const y = room.floor + (room.top - room.floor) * 0.58;
    all(name, 'Wrought iron', [new THREE.TorusGeometry(1.7, 0.07, 5, 24).rotateX(Math.PI / 2).translate(x, y, z), box(3.4, 0.07, 0.07, x, y, z), box(0.07, 0.07, 3.4, x, y, z), box(0.05, room.top - 0.8 - y, 0.05, x, (room.top - 0.8 + y) / 2, z)]);
    for (let k = 0; k < 8; k++) {
      const [p, q] = [x + 1.7 * Math.cos((k * Math.PI) / 4), z + 1.7 * Math.sin((k * Math.PI) / 4)];
      mason.add(name, 'Carved stone', post(0.05, 0.3, p, y, q), CREAM);
      flames.push({ x: p, y: y + 0.4, z: q, size: 0.12 });
    }
  }

  for (const mesh of mason.build()) object.add(mesh);

  // ---------------------------------------------------------------- glass, water and the clouds below
  const glass: THREE.MeshBasicMaterial[] = [];
  const frames: THREE.BufferGeometry[] = [];
  for (const [key, rooms] of windows) {
    const [width, height] = key.split(' ').map(Number);
    let piece = 0;
    glazier(width, height).traverse((part) => {
      if (!(part instanceof THREE.Mesh)) return;
      const made = part.material as THREE.MeshStandardMaterial;
      let material: THREE.Material;
      if (made.emissiveMap) {
        glass.push(material = new THREE.MeshBasicMaterial({ map: made.emissiveMap, side: THREE.DoubleSide }));
      } else material = shaded(new THREE.MeshLambertMaterial({ map: made.map, normalMap: made.normalMap, side: THREE.DoubleSide }), { value: 0.35 });
      const shape = part.geometry.clone().translate(0, 0, -metres(0.175));
      piece++;
      for (const [room, places] of rooms) {
        const many = new THREE.InstancedMesh(shape, material, places.length);
        places.forEach((at, k) => many.setMatrixAt(k, at));
        many.name = `${room}|window ${key} ${piece}`;
        many.receiveShadow = !made.emissiveMap;
        many.computeBoundingSphere();
        object.add(many);
        if (!made.emissiveMap) for (const at of places) frames.push(cornersOf(shape, at));
      }
    });
  }

  const time = { value: 0 };
  const horizon = { value: new THREE.Color() };
  const light = { value: 1 };
  const still = new THREE.ShaderMaterial({
    uniforms: { time, horizon, light },
    vertexShader: 'varying vec3 at; varying vec3 n; void main() { at = position; n = normal; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: `
      uniform float time, light; uniform vec3 horizon; varying vec3 at, n;
      void main() {
        vec3 way = normalize(at - cameraPosition);
        vec2 p = at.xz * 3.0 + at.y * 2.0;
        vec2 wave = vec2(sin(p.x * 1.7 + time * 1.3) + sin(p.y * 2.3 - time) * 0.7, cos(p.y * 1.9 + time * 1.1) + sin(p.x * 2.9 + time * 0.8) * 0.6) * 0.045;
        vec3 up = normalize(normalize(n) + vec3(wave.x, 0.0, wave.y));
        float sheen = pow(1.0 - max(abs(dot(way, up)), 0.0), 3.0);
        float glint = pow(max(0.0, sin(p.x * 3.1 + wave.y * 40.0) * sin(p.y * 2.7 + wave.x * 40.0 + time)), 14.0);
        vec3 colour = vec3(0.01, 0.05, 0.06) + (horizon * light * 0.6 + vec3(0.05, 0.08, 0.09)) * (0.1 + sheen) + glint * 0.12 * (0.3 + light);
        gl_FragColor = vec4(colour, 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
  for (const shape of waters) {
    for (const attribute of Object.keys(shape.attributes)) if (attribute !== 'position' && attribute !== 'normal') shape.deleteAttribute(attribute);
    const water = new THREE.Mesh(shape.scale(metres(1), metres(1), metres(1)), still);
    water.name = `water ${waters.indexOf(shape)}`;
    object.add(water);
  }
  // Clouds, for the world to stand on.
  const sea = new THREE.Mesh(new THREE.CircleGeometry(400, 48).rotateX(-Math.PI / 2).translate(0, metres(-15), 0), new THREE.ShaderMaterial({
    uniforms: { time, horizon, light },
    vertexShader: 'varying vec3 at; void main() { at = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: `
      uniform float time, light; uniform vec3 horizon; varying vec3 at;
      float puff(vec2 p) { return sin(p.x) * sin(p.y); }
      void main() {
        vec2 p = at.xz * 0.05 + time * 0.01;
        float c = puff(p) * 0.5 + puff(p.yx * 2.3 + 1.7 + puff(p * 0.7)) * 0.3 + puff(p * 5.1 + 0.9 + puff(p * 1.9)) * 0.2;
        float far = smoothstep(60.0, 380.0, length(at.xz));
        vec3 colour = mix(horizon * (0.72 + 0.4 * c), horizon, far) + (1.0 - far) * light * 0.1;
        gl_FragColor = vec4(colour, 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  }));
  sea.name = 'clouds below';
  // After all that stands before it.
  sea.renderOrder = 0.5;
  object.add(sea);

  return {
    object, flames, glass,
    shadows: (others) => mason.shadows([...frames, ...others]),
    draw(seconds, sky) {
      time.value = seconds;
      horizon.value.copy(sky.horizon);
      light.value = sky.light;
    },
  };
}
