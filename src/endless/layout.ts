// Where everything on the bridge lies: castles with gaps between them, from a small court to a long stretch of wild country, and how
// high each section is. Each castle's gate has a level of its own, some castles leave by a storey or two higher or lower than one came in, and
// the land between two of them climbs or falls from the one to the other, over a ridge or through a valley where it is long enough. In metres; the bridge goes on towards -z.
import { deriveSeed, hash01 } from '../materials/noise';
import { CASTLE, GAPS, LENGTH, WIDTH } from './settings';

/** Where it starts: far from the castle, and on the walkers' net. */
export const START = -900;
/** From one level of a castle to the next. */
export const RISE = 6;
/** The levels that a gate may be at. */
const GATES = [-6, 0, 6, 12] as const;

export type Theme = 'rotunda' | 'land' | 'lake' | 'spans' | 'wild' | 'castle';
/** Whether a castle comes right after a section, or came right before it, or both. */
export type Side = 'before' | 'after' | 'both';
export interface Part {
  number: number;
  /** Which castle and what is beyond it: 0 is the land before the first one. */
  stretch: number;
  /** Which part of a castle it is, if it is one. */
  castle?: number;
  /** How many parts the castle of its stretch has. */
  parts: number;
  side?: Side;
  theme: Theme;
  /** How far from the start of the bridge it begins, and how long it is: a multiple of the walkers' net, of 1.5. */
  far: number;
  long: number;
  /** How high it starts, and how much higher it ends. All of a castle goes by its gate. */
  base: number;
  climb: number;
}
/** How broad and long the cells of a castle are: four steps of the walkers' net. */
export const CELL = 6;
/** How many of them a castle has from side to side and along the bridge, and whether it has eight sides. */
export interface Shape { isRound: boolean; across: number; along: number }
/** The open ground before a castle's gates and behind it. */
export const FORE = 6;
interface Stretch { /** How many sections of it are its castle: one, but for the first land. */ parts: number; shape: Shape; first: number; past: number; /** How many storeys higher one leaves it. */ step: number; gap: number }

/** The most that a section climbs or falls. */
const STEEPEST = 12;
const inSixes = (value: number) => Math.round(value / 6) * 6;

function createLayout(seed: number, width: number) {
  const draw = (name: string, k: number) => hash01(deriveSeed(seed, name) % 100003, k);
  const pick = <T>(list: readonly T[], one: number) => list[Math.min(list.length - 1, Math.floor(one * list.length))];
  const parts: Part[] = [];
  const stretches: Stretch[] = [];
  let far = 0;
  let gate = 0;

  /** How long the way to the next castle is. After a short one comes a long one: no more than two lands are ever in sight. */
  function gapAfter(stretch: number): number {
    if (!stretch) return GAPS.first;
    const [kind, one] = [draw('gap', stretch), draw('gap long', stretch)];
    const isShort = kind < GAPS.short && stretches[stretch - 1].gap >= GAPS.apart;
    const [least, most] = isShort ? [GAPS.least, 66] : kind < 0.55 ? [GAPS.apart, 186] : [192, GAPS.most];
    return inSixes(least + (most - least) * one);
  }
  function lengthsOf(gap: number): number[] {
    if (gap <= 126) return [gap];
    if (gap < 192) return [inSixes(gap / 2), gap - inSixes(gap / 2)];
    const middle = gap - 2 * LENGTH;
    return [LENGTH, ...(middle <= 96 ? [middle] : [inSixes(middle / 2), middle - inSixes(middle / 2)]), LENGTH];
  }
  function more() {
    const stretch = stretches.length;
    const first = parts.length;
    const one = draw('step', stretch);
    const gap = gapAfter(stretch);
    // Two castles near each other are on a level, for their upper floors to be joined; and nowhere is it steeper than there is room for.
    const steepest = gap < 60 ? 0 : gap < 96 ? 6 : gap < 192 ? 12 : 24;
    const levelsFrom = (step: number) => GATES.filter((level) => Math.abs(level - gate - step * RISE) <= steepest);
    let step = !stretch ? 0 : one < 0.27 ? 1 : one < 0.54 ? -1 : one < 0.68 ? 2 : one < 0.82 ? -2 : 0;
    // Those that climb far take long to plan, and the first is waited for. A narrow one has no room for that many stairs.
    if (stretch === 1 || width < 96) step = Math.sign(step);
    // The next gate has to be on a level that a gate may be at.
    while (step && !levelsFrom(step).length) step -= Math.sign(step);
    const many = stretch ? 1 : 0;
    // It all starts on a rotunda as broad as the bridge.
    if (!stretch) {
      parts.push({ number: 0, stretch, parts: 0, theme: 'rotunda', far, long: width, base: 0, climb: 0 });
      far += width;
    }
    // Its towers reach a little further than its cells.
    const across = 2 * Math.round((width - 11) / CELL / 2);
    const isRound = across >= 14 && draw('outline', stretch) < CASTLE.round;
    const along = isRound ? across : Math.max(12, across + pick(CASTLE.lengths, draw('castle', stretch)));
    const long = along * CELL + 9 + 2 * FORE;
    for (let k = 0; k < many; k++) {
      parts.push({ number: parts.length, stretch, castle: k, parts: many, theme: 'castle', far, long, base: gate, climb: k === many - 1 ? step * RISE : 0 });
      far += long;
    }
    const left = gate + step * RISE;
    const levels = levelsFrom(step);
    const next = levels.length ? pick(levels, draw('gate', stretch + 1)) : left;
    const lengths = lengthsOf(gap);
    const isSteep = Math.abs(next - left) > 12;
    const themes = lengths.map((long, k): Theme => {
      const isBeside = k === lengths.length - 1 || (stretch > 0 && k === 0);
      if (isBeside || !stretch) return 'land';
      const what = draw('theme', first + k);
      if (what < 0.7) return 'wild';
      if (!isSteep && what < 0.82 && long >= 66) return 'lake';
      return !isSteep && what < 0.92 && long >= 60 ? 'spans' : 'land';
    });
    const climbing = lengths.reduce((sum, long, k) => sum + (themes[k] === 'lake' || themes[k] === 'spans' ? 0 : long), 0);
    const ends = lengths.reduce<number[]>((all, long, k) => [...all, all[k] + (themes[k] === 'lake' || themes[k] === 'spans' ? 0 : long)], [0]);
    // Most of the longer ones go up over a ridge on the way, or down through a valley: as high or deep as there is room for.
    const swell = draw('swell', stretch);
    let most = !stretch || lengths.length < 2 || swell < 0.25 ? 0 : (swell < 0.63 ? 1 : -1) * pick([9, 12, 15, 18], draw('swell high', stretch));
    const levelAt = (up: number) => (up === climbing ? next : left + Math.round(((next - left) * up / climbing + most * Math.min(1, Math.min(up, climbing - up) / climbing / 0.42)) / 3) * 3);
    while (most && ends.some((up, k) => k > 0 && Math.abs(levelAt(up) - levelAt(ends[k - 1])) > STEEPEST)) most -= Math.sign(most) * 3;
    let up = 0;
    lengths.forEach((long, k) => {
      const [isFirst, isLast] = [stretch > 0 && k === 0, k === lengths.length - 1];
      const base = levelAt(up);
      if (themes[k] !== 'lake' && themes[k] !== 'spans') up += long;
      parts.push({ number: parts.length, stretch, parts: many, side: isFirst && isLast ? 'both' : isFirst ? 'after' : isLast ? 'before' : undefined, theme: themes[k], far, long, base, climb: levelAt(up) - base });
      far += long;
    });
    stretches.push({ parts: many, shape: { isRound, across, along }, first, past: parts.length, step, gap });
    gate = next;
  }
  return {
    part(number: number): Part { while (parts.length <= number) more(); return parts[number]; },
    stretch(k: number): Stretch { while (stretches.length <= k) more(); return stretches[k]; },
    /** The section so far from the start: -1 is before it. */
    at(metres: number): number {
      if (metres < 0) return -1;
      while (far <= metres) more();
      let [low, high] = [0, parts.length - 1];
      while (low < high) { const middle = (low + high + 1) >> 1; if (parts[middle].far <= metres) low = middle; else high = middle - 1; }
      return low;
    },
  };
}
let known: { seed: number; width: number; layout: ReturnType<typeof createLayout> } | undefined;
/** How wide the bridge is: its castles are as long as that has them be. */
let wide: number = WIDTH.usual;
export const setWidth = (width: number) => { wide = width; };
export function layoutOf(seed: number) {
  if (known?.seed !== seed || known.width !== wide) known = { seed, width: wide, layout: createLayout(seed, wide) };
  return known.layout;
}

export const partOf = (seed: number, number: number): Part => layoutOf(seed).part(Math.max(0, number));
export const startOf = (seed: number, number: number): number => START - partOf(seed, number).far;
export const numberAt = (seed: number, z: number): number => layoutOf(seed).at(START - z);
export const stretchOf = (seed: number, number: number): number => partOf(seed, number).stretch;
export const castlePart = (seed: number, number: number): number | undefined => partOf(seed, number).castle;
/** The first section of a land, and the first that is no more of it. */
export const boundsOf = (seed: number, stretch: number): readonly [number, number] => { const { first, past } = layoutOf(seed).stretch(stretch); return [first, past]; };
