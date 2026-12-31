// A name for a spot on the bridge that one can keep in mind in a headset, and say to somebody else: three words, or four far along,
// and one more for how smoothly it went there.
// They hold all that it takes to stand there again, as the bridge is made anew from its seed.
import { GENERATION, WIDTHS } from '../endless/settings';
import { WORDS } from './words';

/** New bridges have a seed under this, for it to fit. */
export const SEEDS = 1024;
/** Which generation of bridges a name is from is told among this many: those before that are long gone. */
const GENERATIONS = 8;
/** Steps in metres, along the bridge and from side to side, and how many there are from side to side, up and down, and round. */
const [ALONG, ASIDE, UP] = [4, 7.5, 6];
const [ACROSS, LEVELS, TURNS] = [16, 8, 8];
/** So many levels are under the ground that a section starts with. */
const UNDER = 2;

/** `far` is from the start and `up` from where the section starts, in metres; `turn` is as a camera's. */
export interface NamedSpot { seed: number; width: number; far: number; x: number; up: number; turn: number }
/** How smoothly it went: pictures a second, how sharp they were, from 0 to 1, and whether one of them took much longer than the others. */
export interface Going { rate: number; sharpness: number; isJerky: boolean }
/** Rates that are told apart, and steps of sharpness, each a twentieth: with the jerks they are one word. */
const [RATES, SHARPS] = [128, 8];
/** `generation` is the one that it was seen in, no later than this one. */
export interface FoundSpot extends NamedSpot { generation: number; going?: Going }

const near = (value: number, many: number) => Math.min(many - 1, Math.max(0, Math.round(value)));

/** Nothing, for a bridge that somebody asked for with a width or a seed that has no name. */
export function nameOf({ seed, width, far, x, up, turn }: NamedSpot, going?: Going, generation: number = GENERATION): string | undefined {
  const wide = (WIDTHS as readonly number[]).indexOf(width);
  if (wide < 0 || !Number.isInteger(seed) || seed < 0 || seed >= SEEDS) return undefined;
  const parts: [number, number][] = [
    [seed, SEEDS], [near(x / ASIDE + ACROSS / 2, ACROSS), ACROSS], [near(up / UP + UNDER, LEVELS), LEVELS],
    [((Math.round((turn / (2 * Math.PI)) * TURNS) % TURNS) + TURNS) % TURNS, TURNS], [wide, WIDTHS.length], [generation % GENERATIONS, GENERATIONS],
  ];
  let all = Math.max(0, Math.round(far / ALONG));
  for (const [value, many] of parts) all = all * many + value;
  const words: string[] = [];
  while (words.length < 3 || all > 0) {
    words.unshift(WORDS[all % WORDS.length]);
    all = Math.floor(all / WORDS.length);
  }
  if (going) words.push(WORDS[(near(going.rate, RATES) * SHARPS + near((1 - going.sharpness) * 20, SHARPS)) * 2 + (going.isJerky ? 1 : 0)]);
  return words.join(' ');
}

/** The first letters of each word will do. Nothing, if it is no name. */
export function spotOf(name: string): FoundSpot | undefined {
  const words = name.toLowerCase().split(/[^a-z]+/).filter(Boolean);
  if (words.length < 3 || words.length > 5) return undefined;
  const found: number[] = [];
  for (const word of words) {
    const k = WORDS.findIndex((one) => one === word || (word.length >= 4 && one.slice(0, 4) === word.slice(0, 4)));
    if (k < 0) return undefined;
    found.push(k);
  }
  // Three are the place alone, and of more than that the last is how it went.
  const last = found.length > 3 ? found.pop()! : undefined;
  const going = last === undefined ? undefined : { rate: Math.floor(last / 2 / SHARPS), sharpness: 1 - (Math.floor(last / 2) % SHARPS) / 20, isJerky: last % 2 === 1 };
  let all = found.reduce((sum, k) => sum * WORDS.length + k, 0);
  const take = (many: number) => { const value = all % many; all = Math.floor(all / many); return value; };
  const older = (((GENERATION - take(GENERATIONS)) % GENERATIONS) + GENERATIONS) % GENERATIONS;
  const width = WIDTHS[take(WIDTHS.length)];
  const turn = (take(TURNS) / TURNS) * 2 * Math.PI;
  const up = (take(LEVELS) - UNDER) * UP;
  const x = (take(ACROSS) - ACROSS / 2) * ASIDE;
  const seed = take(SEEDS);
  return { seed, width, far: all * ALONG, x, up, turn, generation: GENERATION - older, going };
}
