// What each land of the bridge is like: a land is a castle and what lies beyond it, up to the next one.
import type { HouseName } from '../houses';
import { hash01 } from '../materials/noise';
import { SEASONS, type Season, type Weather } from '../sky/settings';
import { CASTLE, STRETCH, stretchOf } from './settings';

/** Those houses that have a stone of their own (`houseStone.ts`). */
export const BUILDERS: readonly HouseName[] = ['crumb', 'dangle', 'drool', 'honk', 'scratch', 'hoot', 'swank'];
/** How often each weather comes. In winter it never rains, for the snow to lie. */
const WEATHERS: Readonly<Record<Season, readonly (readonly [Weather, number])[]>> = {
  spring: [['clear', 4], ['hazy', 1], ['overcast', 1], ['mist', 2], ['rain', 3], ['storm', 1]],
  summer: [['clear', 5], ['hazy', 3], ['overcast', 1], ['rain', 1], ['storm', 2]],
  autumn: [['clear', 3], ['hazy', 1], ['overcast', 2], ['mist', 3], ['rain', 2], ['storm', 1]],
  winter: [['clear', 3], ['overcast', 1], ['mist', 1], ['snow', 5]],
};

/** One of a list for each land, all of them before any comes again. `kind` keeps one list's order from another's. */
export function inTurn<T>(list: readonly T[], seed: number, stretch: number, kind: number): T {
  const orderOf = (round: number) => list.map((one, k) => ({ one, at: hash01(seed % 65521, kind * 7001 + round * 100 + k) })).sort((a, b) => a.at - b.at).map(({ one }) => one);
  const round = Math.floor(stretch / list.length);
  const order = orderOf(round);
  // Nor does the last of one round come again as the first of the next.
  if (round > 0 && order[0] === orderOf(round - 1)[list.length - 1]) order.push(order.shift()!);
  return order[stretch % list.length];
}

export interface Land { season: Season; house: HouseName; /** As one comes to its castle, and as one gets further on. */ weathers: readonly [Weather, Weather] }
export function landOf(seed: number, stretch: number): Land {
  const season = SEASONS[(stretch + Math.floor(hash01(seed % 65521, 71) * SEASONS.length)) % SEASONS.length];
  const drawn = (k: number): Weather => {
    const list = WEATHERS[season];
    let left = hash01(seed % 65521, 9001 + stretch * 3 + k) * list.reduce((sum, [, weight]) => sum + weight, 0);
    return (list.find(([, weight]) => (left -= weight) < 0) ?? list[0])[0];
  };
  // It starts on a fine day.
  const first = stretch ? drawn(0) : 'clear';
  return { season, house: inTurn(BUILDERS, seed, stretch, 1), weathers: [first, stretch && hash01(seed % 65521, 5003 + stretch) < 0.6 ? drawn(1) : first] };
}

/** The season and the weather on a section: it may turn half way through a land. */
export function skyOn(seed: number, number: number): { season: Season; weather: Weather } {
  const stretch = stretchOf(number);
  const { season, weathers } = landOf(seed, stretch);
  return { season, weather: weathers[stretchOf(number + 2) > stretch ? 1 : 0] };
}
/** The first section of a land, and the first that is no more of it. */
export const boundsOf = (stretch: number): readonly [number, number] => [stretch ? CASTLE.first + (stretch - 1) * STRETCH : 0, CASTLE.first + stretch * STRETCH];
