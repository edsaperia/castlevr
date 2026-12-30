// Where clouds gather: low, over places that can be walked to, and most of all where the player has not taken any yet. In metres.
import type { Place } from '../maze/walking';
import type { Rng } from '../rng';

/** An area is as wide as a cell of the labyrinth, and as high as two storeys. */
const AREA = 12;
/** The clouds that an area has to give before anybody has been there. */
export const FRESH = 3;
/** Where some were taken they come back slowly, in seconds for each, and not as many. */
export const COMES_BACK = 90;
const SPENT = 1;
/** How far from the player they gather, and are kept. */
const NEAREST = 3;
const FARTHEST = 28;
const LOST = 36;
const STOREYS = 9;
/** The middle of one is this high over the floor below it: from just over the player's head. */
const HEIGHTS = [2.7, 4.3] as const;
/** How much clear air one needs round it, and how far apart they keep. */
const ROOM = 0.8;
const APART = 3;
const TRIES = 40;

const flat = (a: Place, b: Place) => Math.hypot(a.x - b.x, a.z - b.z);

/** `floors` may change from one time to the next. `ahead` is for where they only gather before the player, who goes towards -z, and
 * where none ever come back. */
export function createHaunts(rng: Rng, floors: readonly Place[] | (() => readonly Place[]), isBlocked: (x: number, y: number, z: number, room: number) => boolean, ahead = -Infinity) {
  const floorsNow = typeof floors === 'function' ? floors : () => floors;
  const isOneWay = ahead > -Infinity;
  /** What is left in those areas where any was taken, and the seconds until the next comes back. */
  const spent = new Map<string, { left: number; wait: number }>();
  const areaOf = ({ x, y, z }: Place) => `${Math.round(x / AREA)} ${Math.floor((y + 0.5) / AREA)} ${Math.round(z / AREA)}`;
  const leftIn = (at: Place) => spent.get(areaOf(at))?.left ?? FRESH;
  return {
    leftIn,
    /** A place for another, `clouds` being where the others are, or none. */
    placeOne(player: Place, clouds: readonly Place[]): Place | undefined {
      const all = floorsNow();
      if (!all.length) return undefined;
      for (let tries = 0; tries < TRIES; tries++) {
        const floor = all[Math.floor(rng() * all.length)];
        const far = flat(floor, player);
        if (isOneWay && floor.z > player.z - ahead) continue;
        if (far < NEAREST || far > FARTHEST || Math.abs(floor.y + 1.6 - player.y) > STOREYS) continue;
        // More of them near by than far off, though there is more floor far off.
        if (rng() > NEAREST * 2.5 / far) continue;
        const at = { x: floor.x, y: floor.y + HEIGHTS[0] + rng() * (HEIGHTS[1] - HEIGHTS[0]), z: floor.z };
        const area = areaOf(at);
        if (clouds.filter((other) => areaOf(other) === area).length >= leftIn(at)) continue;
        if (clouds.some((other) => Math.hypot(flat(other, at), other.y - at.y) < APART) || isBlocked(at.x, at.y, at.z, ROOM)) continue;
        return at;
      }
      return undefined;
    },
    isLost: (at: Place, player: Place) => flat(at, player) > LOST || Math.abs(at.y - player.y) > STOREYS + 6,
    /** One is taken from here. */
    take(at: Place) {
      spent.set(areaOf(at), { left: Math.max(0, leftIn(at) - 1), wait: COMES_BACK });
    },
    pass(seconds: number) {
      if (isOneWay) return;
      for (const area of spent.values()) {
        if (area.left >= SPENT) continue;
        area.wait -= seconds;
        if (area.wait <= 0) Object.assign(area, { left: area.left + 1, wait: COMES_BACK });
      }
    },
  };
}
export type Haunts = ReturnType<typeof createHaunts>;
