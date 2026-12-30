// The labyrinth as plain numbers. It is drawn here as a chequer of cells, 12 metres square: one plan of its rooms, and one for each
// level of the bridges, stairs and platforms that run through them. In metres: x is east, z is south and y is up. The church of
// `src/vr/plan.ts` stands in the middle of it.
import { hash01 } from '../materials/noise';

export const CELL = 12;
/** From one level to the next. */
export const LEVEL = 6;
export const WEST = -5;
export const NORTH = -6;

/** A row for each step south. */
export const ROOMS = [
  'AAABBBBBDDD',
  'AAABBBBBDDD',
  'EEFFFFFFFGG',
  'EEHaaCbbIGG',
  'JJHaaCbbIKK',
  'JJHaaCbbIKK',
  'LLLLCCCMMMM',
  'NNOOcCdPPQQ',
  'NNOORRRPPQQ',
  'SSSTTTTTUUU',
  'SSSTTTTTUUU',
];
/**
 * What runs through the rooms at each level, from the ground up. A platform is `+`, and joins whatever is beside it; `-` and `|` are
 * bridges; and a letter is a stair up to this level from the one below, with its top to the north, south, east or west.
 */
export const WAYS = [
  [
    '........-+w',
    '.........+w',
    '...........',
    '...........',
    '...........',
    '...........',
    '...........',
    'e+.........',
    'e+.........',
    '...........',
    '...........',
  ],
  [
    '...........',
    '..e--+--w..',
    '+++--+--+++',
    'n.........n',
    '...w...e...',
    '...........',
    '..e+...+w..',
    '...|...|...',
    '...+...+...',
    '..e+-+-+w..',
    '...+...+...',
  ],
  [
    '...........',
    '...+---+...',
    '...|...|...',
    '.s.|...|.s.',
    '.+-+...+-+.',
    '++.......++',
    '.+-+...+-+.',
    '...|...|...',
    '...+...+...',
    '...+.|.+...',
    '....e+w....',
  ],
  [
    '...........',
    '...........',
    '++.......++',
    '+.........+',
    'n.........n',
    '...........',
    '...........',
    '...........',
    '...........',
    '...........',
    '...........',
  ],
];

export type Rgb = readonly [number, number, number];
export interface Room {
  name: string;
  /**
   * A court is open to the sky, and a ruin has only the ribs of its vaults left. A nave has a vault over each cell, a great hall one
   * over all of it, and a forest is full of columns.
   */
  kind: 'court' | 'ruin' | 'nave' | 'great' | 'forest' | 'church';
  floor: number;
  /** The height of its roof, on which one can walk; of a court, its floor. */
  top: number;
  tint: Rgb;
  ground?: 'grass' | 'tiles';
}
const court = (name: string, tint: Rgb, ground?: Room['ground'], floor = 0): Room => ({ name, kind: 'court', floor, top: floor, tint, ground });
const [SAND, ROSE, BLUE, PALE, GREEN, GOLD]: Rgb[] = [[1, 0.93, 0.8], [1, 0.82, 0.76], [0.78, 0.88, 1], [1, 1, 1], [0.84, 0.97, 0.86], [1, 0.88, 0.66]];
export const ROOM: Readonly<Record<string, Room>> = {
  A: { name: 'the red forest', kind: 'forest', floor: 0, top: 12, tint: SAND, ground: 'tiles' },
  B: court('the fountain court', PALE),
  C: { name: 'the church', kind: 'church', floor: 0, top: 20, tint: PALE },
  D: { name: 'the cistern', kind: 'nave', floor: -6, top: 12, tint: BLUE },
  E: { name: 'the west tower', kind: 'great', floor: 0, top: 30, tint: ROSE },
  F: { name: 'the long hall', kind: 'nave', floor: 0, top: 18, tint: PALE, ground: 'tiles' },
  G: { name: 'the east tower', kind: 'great', floor: 0, top: 30, tint: GREEN },
  H: { name: 'the west cloister', kind: 'forest', floor: 0, top: 6, tint: SAND },
  I: { name: 'the east cloister', kind: 'forest', floor: 0, top: 6, tint: SAND },
  J: { name: 'the sun tower', kind: 'great', floor: 0, top: 30, tint: GOLD, ground: 'tiles' },
  K: { name: 'the moon tower', kind: 'great', floor: 0, top: 30, tint: BLUE, ground: 'tiles' },
  L: { name: 'the west hall', kind: 'nave', floor: 0, top: 18, tint: ROSE },
  M: { name: 'the east hall', kind: 'nave', floor: 0, top: 18, tint: BLUE },
  N: court('the sunken garden', SAND, 'grass', -6),
  O: { name: 'the green hall', kind: 'great', floor: 0, top: 24, tint: GREEN },
  P: { name: 'the rose hall', kind: 'great', floor: 0, top: 24, tint: ROSE, ground: 'tiles' },
  Q: court('the queen’s garden', PALE, 'grass'),
  R: { name: 'the walk behind the altar', kind: 'nave', floor: 0, top: 12, tint: GOLD },
  S: { name: 'the blue forest', kind: 'forest', floor: 0, top: 12, tint: PALE, ground: 'tiles' },
  T: { name: 'the great hall', kind: 'nave', floor: 0, top: 24, tint: SAND, ground: 'tiles' },
  U: { name: 'the ruin', kind: 'ruin', floor: 0, top: 0, tint: SAND, ground: 'grass' },
  a: court('the west close', PALE, 'grass'),
  b: court('the east close', PALE, 'grass'),
  c: court('the little west court', SAND),
  d: court('the little east court', SAND),
};

export type Dir = 'n' | 'e' | 's' | 'w';
export const DIRS: readonly Dir[] = ['n', 'e', 's', 'w'];
export const STEP_OF: Readonly<Record<Dir, readonly [number, number]>> = { n: [0, -1], e: [1, 0], s: [0, 1], w: [-1, 0] };
export const OPPOSITE: Readonly<Record<Dir, Dir>> = { n: 's', s: 'n', e: 'w', w: 'e' };
export const isStair = (way: string): way is Dir => way in STEP_OF;

export const roomAt = (i: number, j: number): string => ROOMS[j - NORTH]?.[i - WEST] ?? '';
export const wayAt = (level: number, i: number, j: number): string => WAYS[level]?.[j - NORTH]?.[i - WEST] ?? '.';
export const CELLS: readonly (readonly [i: number, j: number])[] = ROOMS.flatMap((row, j) => [...row].map((_, i) => [i + WEST, j + NORTH] as const));
/** Whether somebody can walk on the floor or the roof of this cell at this height. */
const isDeckAt = (i: number, j: number, y: number): boolean => {
  const room = ROOM[roomAt(i, j)];
  return !!room && room.kind !== 'church' && (room.floor === y || room.top === y);
};
/** The church's gallery has a door to the bridge north of it. */
const isGallery = (level: number, i: number, j: number) => level === 1 && i === 0 && j === -3;

/** Whether something at this level goes on into the next cell. */
export function goesOn(level: number, i: number, j: number, dir: Dir): boolean {
  const way = wayAt(level, i, j);
  if (way === '.' || (way === '-' && (dir === 'n' || dir === 's')) || (way === '|' && (dir === 'e' || dir === 'w')) || (isStair(way) && way !== dir)) return false;
  const [a, b] = [i + STEP_OF[dir][0], j + STEP_OF[dir][1]];
  if (!roomAt(a, b)) return false;
  const next = wayAt(level, a, b);
  const isAcross = dir === 'e' || dir === 'w';
  return next === '+' || next === (isAcross ? '-' : '|') || next === OPPOSITE[dir] || wayAt(level + 1, a, b) === dir
    // At the ground a way only runs through a sunken room, and the floor beside it is the next one.
    || (isDeckAt(a, b, level * LEVEL) && roomAt(a, b) !== roomAt(i, j)) || isGallery(level, a, b);
}
/** The same, or the foot of a stair, or something that comes the other way. */
const isLinked = (level: number, i: number, j: number, dir: Dir): boolean => {
  const [a, b] = [i + STEP_OF[dir][0], j + STEP_OF[dir][1]];
  return goesOn(level, i, j, dir) || goesOn(level, a, b, OPPOSITE[dir]);
};

export interface Opening { /** From the middle of the cell's side, to the east or the south. */ along: number; y: number; width: number; height: number; kind: 'gate' | 'door' | 'window' | 'open' }
/** Where two rooms meet, or a room and the world outside: the wall on the `dir` side of a cell. */
export interface Border { i: number; j: number; dir: 'e' | 's' | 'n' | 'w'; /** Empty where there is no more. */ next: string; from: number; to: number; openings: Opening[] }

const isOpenTop = ({ kind }: Room) => kind === 'court' || kind === 'ruin';
/** The most that a window's top can reach under a room's roof, where its vault leaves room for it. */
const headroom = ({ kind, top }: Room) => top - (kind === 'great' ? 8 : kind === 'nave' ? 2.6 : 1);
const WINDOWS = [[4.5, 10], [3, 8], [2.6, 9], [1.3, 2.9]] as const;

/** Which cells' borders have a gate at the ground: about half, and one at least between any two rooms. */
const gates = (() => {
  const all = new Map<string, { key: string; draw: number }[]>();
  for (const [i, j] of CELLS) {
    for (const dir of ['e', 's'] as const) {
      const [a, b] = [i + STEP_OF[dir][0], j + STEP_OF[dir][1]];
      const pair = [roomAt(i, j), roomAt(a, b)];
      if (!pair[1] || pair[0] === pair[1] || pair.includes('C') || ROOM[pair[0]].floor !== ROOM[pair[1]].floor) continue;
      const name = pair.sort().join('');
      all.set(name, [...(all.get(name) ?? []), { key: `${i} ${j} ${dir}`, draw: hash01(i * 31 + j * 7, dir === 'e' ? 3 : 4) }]);
    }
  }
  return new Set([...all.values()].flatMap((sides) => sides.sort((p, q) => p.draw - q.draw).filter(({ draw }, k) => k === 0 || draw < 0.45).map(({ key }) => key)));
})();

function borderAt(i: number, j: number, dir: Border['dir']): Border | undefined {
  const [a, b] = [i + STEP_OF[dir][0], j + STEP_OF[dir][1]];
  const [mine, next] = [roomAt(i, j), roomAt(a, b)];
  // The church has walls of its own.
  if (mine === next || mine === 'C' || next === 'C') return undefined;
  const [room, other] = [ROOM[mine], ROOM[next] as Room | undefined];
  const from = Math.min(room.floor, other?.floor ?? -10);
  const [low, high] = [Math.max(room.floor, other?.floor ?? -Infinity), Math.max(room.top, other?.top ?? -Infinity)];
  const to = isOpenTop(room) && (!other || isOpenTop(other)) ? Math.max(high, 0) + 9 : high;
  const openings: Opening[] = [];
  const busy: [number, number][] = [];
  const add = (opening: Opening) => {
    openings.push(opening);
    busy.push([opening.y - 0.8, opening.y + opening.height + 0.7]);
  };
  const doorAt = WAYS.map((_, level) => !!other && isLinked(level, i, j, dir) && level * LEVEL < to);
  if (other && gates.has(`${i} ${j} ${dir}`)) {
    const isCloister = [room, other].some(({ kind, top }) => kind === 'forest' && top === 6);
    if (isCloister && [room, other].some(isOpenTop)) for (const along of [-4, 0, 4]) add({ along, y: 0, width: 3, height: 4.7, kind: 'gate' });
    else if (isCloister || doorAt[1]) add({ along: 0, y: 0, width: 4.6, height: 4.9, kind: 'gate' });
    else add({ along: 0, y: 0, width: 6, height: 8, kind: 'gate' });
  }
  doorAt.forEach((isDoor, level) => { if (isDoor && !(level === 0 && openings.length)) add({ along: 0, y: level * LEVEL, width: 3.6, height: 4.2, kind: 'door' }); });

  // Windows go where the wall is free, as great as there is room for, wherever there is sky on one side of it.
  const isInside = (side: Room | undefined, y: number) => !!side && !isOpenTop(side) && y < side.top;
  const stops = [low + 1.2, ...[room, other].flatMap((side) => (side && !isOpenTop(side) && side.top < to ? [side.top - 0.5, side.top + 0.9] : [])), to - 0.8].sort((p, q) => p - q);
  for (let k = 0; k + 1 < stops.length; k++) {
    const parts = busy.reduce<[number, number][]>((free, [least, most]) => free.flatMap(([p, q]) => (least >= q || most <= p ? [[p, q]] : [[p, least], [most, q]].filter(([x, y]) => y > x) as [number, number][])), [[stops[k], stops[k + 1]]]);
    for (const [p, q] of parts) {
      const middle = (p + q) / 2;
      const within = [room, other].filter((side) => isInside(side, middle)) as Room[];
      const top = Math.min(q, ...within.map(headroom));
      if (within.length === 1) {
        const fit = WINDOWS.find(([, height]) => height <= top - p);
        if (!fit) continue;
        const [width, height] = fit;
        const y = Math.min(top - height, p + (top - p - height) * 0.5 + 0.3);
        // The small ones go in threes.
        for (const along of width < 2 ? [-3.6, 0, 3.6] : [0]) openings.push({ along, y: Math.min(y, top - height), width, height, kind: 'window' });
      } else if (within.length === 2 ? p > 9 && top - p > 3.5 : top - p > 3.5) {
        const height = Math.min(top - p, 7);
        for (const along of [-3.4, 0, 3.4]) openings.push({ along, y: p, width: 2.4, height, kind: 'open' });
      }
    }
  }
  return { i, j, dir, next, from, to, openings };
}

export const BORDERS: readonly Border[] = CELLS.flatMap(([i, j]) => DIRS.flatMap((dir) => {
  const [a, b] = [i + STEP_OF[dir][0], j + STEP_OF[dir][1]];
  // Each is one cell's, and the world's edge is that of the cell inside it.
  if ((dir === 'n' || dir === 'w') && roomAt(a, b)) return [];
  return borderAt(i, j, dir) ?? [];
}));

/** Half the breadth of a bridge or a stair, and of a platform. */
export const HALF_WAY = 1.6;
export const HALF_PLATFORM = 2.6;
/** A stair begins and ends this far inside its cell. */
export const LANDING = 1;
export const WALL = 0.4;

/** A flying buttress: its pier stands on `foot`, and its arches fly to the wall at `x`, `z`, which it holds up to `top`. `dir` is the way out from the wall, and `reach` how far out. */
export interface Buttress { reach: number; x: number; z: number; dir: Dir; foot: number; top: number; room: string }
const surfaceOf = (room: Room) => (isOpenTop(room) ? room.floor : room.top);
export const BUTTRESSES: readonly Buttress[] = CELLS.flatMap(([i, j]) => DIRS.flatMap((dir) => {
  const [a, b] = [i + STEP_OF[dir][0], j + STEP_OF[dir][1]];
  const [mine, next] = [roomAt(i, j), roomAt(a, b)];
  // The two little courts have no room for them.
  if (!next || mine === next || 'Ccd'.includes(next)) return [];
  const [room, foot] = [ROOM[mine], surfaceOf(ROOM[next])];
  if (isOpenTop(room) || room.top - foot < 10) return [];
  // They stand to both sides of the middle, where the windows and the ways are, and nearer in where a way runs along the wall.
  const along = STEP_OF[dir][0] ? ['n', 's'] as const : ['e', 'w'] as const;
  const isBusy = WAYS.some((_, level) => along.some((side) => isLinked(level, a, b, side)) || along.some((side) => wayAt(level, a, b) === side));
  const reach = isBusy ? 3.1 : 4.8;
  return [-4, 4].map((along) => ({
    reach, x: i * CELL + (STEP_OF[dir][0] * CELL) / 2 + (STEP_OF[dir][0] ? 0 : along), z: j * CELL + (STEP_OF[dir][1] * CELL) / 2 + (STEP_OF[dir][1] ? 0 : along), dir, foot, top: room.top, room: next,
  }));
}));

/** Things that stand in the courts. */
export interface Piece { what: 'fountain' | 'basin' | 'statue' | 'hedge' | 'tree'; x: number; z: number; y: number; wide: number; high: number; turn: number; design?: string }
const piece = (what: Piece['what'], x: number, z: number, wide: number, high: number, design?: string, y = 0, turn = 0): Piece => ({ what, x, z, y, wide, high, turn, design });
export const PIECES: readonly Piece[] = [
  piece('fountain', 0, -70.5, 6, 4.5),
  ...[-1, 1].flatMap((side) => [
    piece('statue', side * 18, -72, 1.6, 5, side < 0 ? 'Queen' : 'Knight'), piece('statue', side * 8.5, -53.5, 1.4, 4, 'Angel'),
    piece('basin', side * 18, -17, 4, 1.4), ...[-37, -30.5, -8.5].map((z) => piece('tree', side * 24.5, z, 2.4, 4.5, z === -30.5 ? 'Spiral' : 'Cone')),
    piece('statue', side * 7.8, 8.5, 1.3, 3.6, side < 0 ? 'Pilgrim' : 'Angel'),
  ]),
  piece('basin', -54, 18, 4.5, 1.4, undefined, -6), ...[-61, -47].flatMap((x) => [8.5, 27.5].map((z) => piece('tree', x, z, 2, 3.6, 'Tiers', -6))),
  piece('statue', 54, 18, 2.4, 7, 'Queen'), ...[45, 63].flatMap((x) => [9, 27].map((z) => piece('tree', x, z, 2.6, 5, 'Ball'))),
  ...[48, 60].flatMap((x) => [14, 22].map((z) => piece('hedge', x, z, 5, 1.3))),
  piece('statue', 60, 42, 1.8, 5, 'Pilgrim'), piece('tree', 47, 52, 2.4, 4, 'Bear'),
];
