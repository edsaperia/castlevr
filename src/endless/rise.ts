// How high everything on the bridge lies: each castle's gate has a level of its own, some castles leave by a storey higher or lower than one
// came in, and the land between two of them climbs or falls from the one to the other. In metres.
import { deriveSeed, hash01 } from '../materials/noise';
import { CASTLE, castlePart, STRETCH, stretchOf } from './settings';

/** From one level of a castle to the next. */
export const RISE = 6;
/** The levels that a gate may be at. */
const GATES = [-6, 0, 6, 12] as const;
const draw = (seed: number, name: string, k: number) => hash01(deriveSeed(seed, name) % 100003, k);

/** The storeys from a castle's gate up to where one leaves it. */
export const stepOf = (seed: number, stretch: number): -1 | 0 | 1 => { const one = draw(seed, 'step', stretch); return one < 0.36 ? 1 : one < 0.72 ? -1 : 0; };
const gateOf = (seed: number, stretch: number): number => (stretch < 1 ? 0 : GATES[Math.floor(draw(seed, 'gate', stretch) * GATES.length)]);
const leftAt = (seed: number, stretch: number) => (stretch < 1 ? 0 : gateOf(seed, stretch) + stepOf(seed, stretch) * RISE);

export type Theme = 'land' | 'lake' | 'spans' | 'castle';
/** Whether a castle comes right after a section, or came right before it. */
export const besideCastle = (number: number): 'before' | 'after' | undefined => (castlePart(number) !== undefined ? undefined : castlePart(number + 1) === 0 ? 'before' : castlePart(number - 1) !== undefined ? 'after' : undefined);
/** What a section is like as a whole. Lakes and bridges over nothing are level, so they are not where there is far to climb. */
export function themeOf(seed: number, number: number): Theme {
  if (castlePart(number) !== undefined) return 'castle';
  if (number < 1 || besideCastle(number)) return 'land';
  const stretch = stretchOf(number);
  if (Math.abs(gateOf(seed, stretch + 1) - leftAt(seed, stretch)) > 12) return 'land';
  const one = draw(seed, 'theme', number);
  return one > 0.76 ? 'spans' : one > 0.52 ? 'lake' : 'land';
}

/** How high a section starts. All of a castle goes by its gate. */
export function baseOf(seed: number, number: number): number {
  const stretch = stretchOf(number);
  const part = castlePart(number);
  if (part !== undefined) return gateOf(seed, stretch);
  const first = stretch ? CASTLE.first + (stretch - 1) * STRETCH + CASTLE.long : 0;
  const last = CASTLE.first + stretch * STRETCH;
  const from = leftAt(seed, stretch);
  const whole = gateOf(seed, stretch + 1) - from;
  // In steps of 3, and none where it has to be level.
  const climbing = Array.from({ length: last - first }, (_, k) => first + k).filter((one) => { const theme = themeOf(seed, one); return theme === 'land'; });
  const before = climbing.filter((one) => one < number).length;
  return from + Math.round((whole * before) / climbing.length / 3) * 3;
}
/** How much higher a section ends than it starts. */
export const climbOf = (seed: number, number: number) => (castlePart(number) === CASTLE.long - 1 ? stepOf(seed, stretchOf(number)) * RISE : baseOf(seed, number + 1) - baseOf(seed, number));
