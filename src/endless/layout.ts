// Where everything on the bridge lies: castles with gaps between them, from a small court to a long stretch of wild country, and how
// high each section is. Each castle's gate has a level of its own, some castles leave by a storey higher or lower than one came in, and
// the land between two of them climbs or falls from the one to the other. In metres; the bridge goes on towards -z.
import { deriveSeed, hash01 } from '../materials/noise';
import { CASTLE, GAPS, LENGTH } from './settings';

/** Where it starts: far from the castle, and on the walkers' net. */
export const START = -900;
/** From one level of a castle to the next. */
export const RISE = 6;
/** The levels that a gate may be at. */
const GATES = [-6, 0, 6, 12] as const;

export type Theme = 'land' | 'lake' | 'spans' | 'wild' | 'castle';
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
interface Stretch { /** How many sections of it are its castle. */ parts: number; first: number; past: number; step: -1 | 0 | 1; gap: number }

const inSixes = (value: number) => Math.round(value / 6) * 6;

function createLayout(seed: number) {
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
    const wanted = !stretch ? 0 : one < 0.36 ? 1 : one < 0.72 ? -1 : 0;
    // The next gate is on the same level across a court, and so has to be on one that a gate may be at.
    const step = gap < 60 && !GATES.some((level) => level === gate + wanted * RISE) ? 0 : wanted;
    const long = draw('castle', stretch);
    const many = !stretch ? 0 : stretch === 1 ? 2 : 1 + CASTLE.lengths.findIndex((share) => long < share);
    for (let k = 0; k < many; k++) {
      parts.push({ number: parts.length, stretch, castle: k, parts: many, theme: 'castle', far, long: LENGTH, base: gate, climb: k === many - 1 ? step * RISE : 0 });
      far += LENGTH;
    }
    const left = gate + step * RISE;
    // Two castles near each other are on a level, for their upper floors to be joined; and nowhere is it steeper than there is room for.
    const steepest = gap < 60 ? 0 : gap < 96 ? 6 : gap < 192 ? 12 : 24;
    const levels = GATES.filter((level) => Math.abs(level - left) <= steepest);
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
    const levelAt = (up: number) => left + (up === climbing ? next - left : Math.round(((next - left) * up) / climbing / 3) * 3);
    let up = 0;
    lengths.forEach((long, k) => {
      const [isFirst, isLast] = [stretch > 0 && k === 0, k === lengths.length - 1];
      const base = levelAt(up);
      if (themes[k] !== 'lake' && themes[k] !== 'spans') up += long;
      parts.push({ number: parts.length, stretch, parts: many, side: isFirst && isLast ? 'both' : isFirst ? 'after' : isLast ? 'before' : undefined, theme: themes[k], far, long, base, climb: levelAt(up) - base });
      far += long;
    });
    stretches.push({ parts: many, first, past: parts.length, step, gap });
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
let known: { seed: number; layout: ReturnType<typeof createLayout> } | undefined;
export function layoutOf(seed: number) {
  if (known?.seed !== seed) known = { seed, layout: createLayout(seed) };
  return known.layout;
}

export const partOf = (seed: number, number: number): Part => layoutOf(seed).part(Math.max(0, number));
export const startOf = (seed: number, number: number): number => START - partOf(seed, number).far;
export const numberAt = (seed: number, z: number): number => layoutOf(seed).at(START - z);
export const stretchOf = (seed: number, number: number): number => partOf(seed, number).stretch;
export const castlePart = (seed: number, number: number): number | undefined => partOf(seed, number).castle;
/** The storeys from a castle's gate up to where one leaves it. */
export const stepOf = (seed: number, stretch: number) => layoutOf(seed).stretch(stretch).step;
/** The first section of a land, and the first that is no more of it. */
export const boundsOf = (seed: number, stretch: number): readonly [number, number] => { const { first, past } = layoutOf(seed).stretch(stretch); return [first, past]; };
