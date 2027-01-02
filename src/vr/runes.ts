// The rules of the ring of runes, with nothing of how it looks. It is a tube that one looks through, which turns all in one, with
// `COLS` places round it and `ROWS` along it, the nearest being 0. Places go clockwise from the top.
//
// The bottom is what lies ahead of the player, the top is behind them, and left and right are themselves.
import type { Rng } from '../rng';

export const [COLS, ROWS, WIDE] = [18, 3, 3];
/** The place at the bottom, where scrolls dock. */
const FOOT = COLS / 2;

/** What a row of a system does, as it is told to the player, with one, two and three runes in it. `name` is only for us. */
export interface Ability { name: string; says: readonly [string, string, string] }
const ability = (name: string, ...says: [string, string, string]): Ability => ({ name, says });
/** Clockwise from the top. The top place of the ring is the middle one of the first. */
export const SYSTEMS: readonly { name: string; rows: readonly [Ability, Ability, Ability] }[] = [
  { name: 'STRIKE', rows: [
    ability('bounce', 'Your strikes now reflect', 'Your strikes now reflect twice', 'Your strikes now reflect thrice'),
    ability('chain', 'Your strikes now chain once', 'Your strikes now chain twice', 'Your strikes now chain thrice'),
    ability('scope', 'You now see further to strike', 'You now see much further to strike', 'You now see great distances to strike'),
  ] },
  { name: 'SHIELD', rows: [
    // Without a rune here there are no shields at all.
    ability('widen', 'You now have shields', 'You now have large shields', 'You now have great shields'),
    ability('harden', 'Your shields now hold twice', 'Your shields now hold thrice', 'Your shields now hold four times'),
    // By the angle of the shield; then each gives a bolt; then back to whoever shot.
    ability('reflect', 'Your shields now reflect strikes', 'Your shields now absorb strikes', 'Your shields now return strikes'),
  ] },
  { name: 'POWER', rows: [
    // Clouds within reach pour into the player by themselves, one after another.
    ability('yield', 'Nearby clouds now channel themselves', 'Nearby clouds now channel themselves at a distance', 'Nearby clouds now channel themselves at great distances'),
    ability('capacity', 'You now hold more power', 'You now hold much more power', 'You now hold power in great amounts'),
    ability('recharge', 'Power now returns slowly', 'Power now returns by itself', 'Power now returns quickly'),
  ] },
  { name: 'MOTION', rows: [
    ability('speed', 'You now move faster', 'You now move at speed', 'You now move at great speed'),
    ability('reflex', 'Your reflexes are now quick', 'Your reflexes are now very quick', 'You now have extreme reflexes'),
    ability('jump', 'Double downward strikes propel you', 'Double downward strikes propel you far', 'Double downward strikes propel you great distances'),
  ] },
  { name: 'SENTRY', rows: [
    ability('gatling', 'You can now summon a gatling sentry', 'You can now summon two gatling sentries', 'You can now summon three gatling sentries'),
    ability('sniper', 'You can now summon a sniper sentry', 'You can now summon two sniper sentries', 'You can now summon three sniper sentries'),
    ability('mortar', 'You can now summon a mortar sentry', 'You can now summon two mortar sentries', 'You can now summon three mortar sentries'),
  ] },
  { name: 'SENSES', rows: [
    ability('fabricators', 'You now sense nearby forges', 'You now sense enemy forges at a distance', 'You now sense enemy forges at great distances'),
    ability('enemies', 'You now sense nearby golems', 'You now sense golems at a distance', 'You now sense enemy golems at great distances'),
    ability('scrolls', 'You now sense nearby words of power', 'You now sense words of power at a distance', 'You now sense words of power at great distances'),
  ] },
];

type Cell = readonly [number, number];
// r, a longer r, and z, every way round and mirrored, with now and then something to fill a gap. Each cell is how far round and how far along.
const FAMILIES: readonly { odds: number; cells: readonly Cell[] }[] = [
  { odds: 9, cells: [[0, 0], [0, 1], [1, 1]] }, { odds: 9, cells: [[0, 0], [0, 1], [0, 2], [1, 2]] }, { odds: 9, cells: [[0, 1], [1, 1], [1, 0], [2, 0]] },
  { odds: 2, cells: [[0, 0], [1, 0]] }, { odds: 1, cells: [[0, 0]] },
];
/** A piece of one way round: where its runes are, and which sign of the alphabet each of them is. */
export interface Shape { cells: readonly Cell[]; signs: readonly number[]; broad: number; deep: number; odds: number }
interface Way { mirror: number; cells: Cell[]; from: number[] }
function everyWay(cells: readonly Cell[]): Way[] {
  const ways = new Map<string, Way>();
  for (let k = 0; k < 8; k++) {
    let all = cells.map(([a, b], n) => [k & 4 ? -a : a, b, n]);
    for (let turns = 0; turns < (k & 3); turns++) all = all.map(([a, b, n]) => [-b, a, n]);
    const [x, y] = [Math.min(...all.map(([a]) => a)), Math.min(...all.map(([, b]) => b))];
    all = all.map(([a, b, n]) => [a - x, b - y, n]).sort((p, q) => p[1] - q[1] || p[0] - q[0]);
    const key = all.map(([a, b]) => `${a} ${b}`).join();
    if (!ways.has(key)) ways.set(key, { mirror: k >> 2, cells: all.map(([a, b]) => [a, b] as const), from: all.map(([, , n]) => n) });
  }
  return [...ways.values()];
}
/** A sign belongs to one shape only, whichever way that is turned; its mirror image has others, unless it is the same. */
export const SHAPES: readonly Shape[] = (() => {
  let used = 0;
  return FAMILIES.flatMap(({ odds, cells }) => {
    const all = everyWay(cells);
    const shapes = all.map((way) => ({
      cells: way.cells, signs: way.from.map((n) => used + way.mirror * cells.length + n), odds: odds / all.length,
      broad: 1 + Math.max(...way.cells.map(([a]) => a)), deep: 1 + Math.max(...way.cells.map(([, b]) => b)),
    }));
    used += cells.length * (1 + Math.max(...all.map(({ mirror }) => mirror)));
    return shapes;
  });
})();
/** Any shape, those of the large families mostly. */
export function anyShape(rng: Rng): number {
  let left = rng() * SHAPES.reduce((sum, { odds }) => sum + odds, 0);
  return Math.max(0, SHAPES.findIndex(({ odds }) => (left -= odds) < 0));
}

const mod = (a: number, n: number) => ((a % n) + n) % n;
export const systemOf = (col: number) => Math.floor(mod(col + (WIDE - 1) / 2, COLS) / WIDE);

/** A rune that is in the ring. Once it is there it belongs to nothing, and never moves. */
export interface Rune { id: number; col: number; row: number; sign: number }
export const inPlace = (runes: readonly Rune[], col: number, row: number) => runes.find((one) => one.col === mod(col, COLS) && one.row === row);

/** Where a piece would come to rest that comes from the far end: its nearest row, or nothing if it does not go in. */
export function landing(runes: readonly Rune[], shape: number, col: number): number | undefined {
  const { cells, deep } = SHAPES[shape];
  const isFree = (row: number) => cells.every(([a, b]) => row + b >= ROWS || !inPlace(runes, col + a, row + b));
  let row = ROWS;
  while (row > 0 && isFree(row - 1)) row--;
  return row + deep <= ROWS ? row : undefined;
}
/** The place at the bottom for a shape, for a wheel that has been turned so many places clockwise. */
export const footOf = (shape: number, turned: number) => mod(FOOT - Math.floor(SHAPES[shape].broad / 2) - turned, COLS);
/** Whether it would go in anywhere, however the wheel is turned. */
export const fitsAnywhere = (runes: readonly Rune[], shape: number) => Array.from({ length: COLS }, (_, col) => landing(runes, shape, col)).some((row) => row !== undefined);

/** The place that a hit comes through from a side: `angle` is 0 ahead and grows to the right. */
export const colFrom = (angle: number, turned: number) => mod(Math.floor((Math.PI - angle) / (2 * Math.PI / COLS) + 0.5 - turned), COLS);
/** The rune that a hit through a place destroys: the furthest one. Nothing is a gap. */
export const topOf = (runes: readonly Rune[], col: number): Rune | undefined => runes.filter((one) => one.col === col).sort((a, b) => b.row - a.row)[0];
/** How many runes each row of each system has. */
export function strengths(runes: readonly Rune[]): number[][] {
  const all = SYSTEMS.map(() => [0, 0, 0]);
  for (const { col, row } of runes) all[systemOf(col)][row]++;
  return all;
}
