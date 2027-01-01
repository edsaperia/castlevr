// Where clouds gather: under the ceilings of rooms and high up in the open sky, over places that can be walked to, and most of all where the player has not taken any yet. In metres.
import type { Place } from '../maze/walking';
import type { Rng } from '../rng';
import { isApart, sizeAt, type Gap } from './clouds';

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
/** The same for those up in the sky, which are seen from further off: how high they are over the floor, how far from the player they gather and are kept, and how far behind whoever only goes ahead. */
const SKY = { from: 14, to: 34, nearest: 8, farthest: 75, lost: 95, behind: 30 };
/** Under a ceiling one is as near to it as this leaves room for: so much of its own size, and some metres. No lower than the last over the floor. */
const CEILING = { share: 0.62, more: 0.25, least: 2.3 };
/** Where there is little room it may be as much smaller as this. */
const SMALLER = [1, 0.8, 0.62] as const;
const TRIES = 40;
/** Under the open sky there is always one to be seen: no further to either side of straight ahead than this, and between so high and so high, as angles, and so far off. */
const SURE = { aside: 1, low: 0.25, high: 1, near: 25, far: 60, tries: 30, /** As high as it may be where walls are ahead. */ over: 1.45 };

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
  /** How high the ceiling is over a floor, or `Infinity` under the open sky. */
  function ceilingOver({ x, y, z }: Place): number {
    for (let high = 2.1; high < SKY.to + 8; high += 0.3) if (isBlocked(x, y + high, z, 0.01)) return high;
    return Infinity;
  }
  const isClear = ({ x, y, z, size }: Gap) => !isBlocked(x, y, z, 0.3) && [0, 1, 2, 3, 4, 5, 6, 7].every((k) => [0.45, 0.85].every((out) => !isBlocked(x + Math.cos((k * Math.PI) / 4) * size * out, y, z + Math.sin((k * Math.PI) / 4) * size * out, 0.05)));
  return {
    leftIn,
    isClear,
    /** A place for another, `clouds` being where the others are, or none. */
    placeOne(player: Place, clouds: readonly Gap[]): Gap | undefined {
      const all = floorsNow();
      if (!all.length) return undefined;
      for (let tries = 0; tries < TRIES; tries++) {
        const floor = all[Math.floor(rng() * all.length)];
        const far = flat(floor, player);
        if (isOneWay && floor.z > player.z - ahead) continue;
        if (far < NEAREST || far > SKY.farthest || Math.abs(floor.y + 1.6 - player.y) > (far > FARTHEST ? 2 : 1) * STOREYS) continue;
        // More of them near by than far off, though there is more floor far off.
        if (rng() > (far > FARTHEST ? SKY.nearest : NEAREST) * 2.5 / far) continue;
        const ceiling = ceilingOver(floor);
        const isOpen = ceiling === Infinity;
        if (isOpen ? far < SKY.nearest : far > FARTHEST) continue;
        const sky = SKY.from + rng() * (SKY.to - SKY.from);
        for (const smaller of SMALLER) {
          let high = sky;
          // It is as large as it is high up, and as high as its size lets it: a few rounds settle that.
          if (!isOpen) for (let k = 0; k < 4; k++) high = ceiling - CEILING.more - CEILING.share * smaller * sizeAt(high);
          const at = { x: floor.x, y: floor.y + high, z: floor.z, size: smaller * sizeAt(high) };
          if (high < CEILING.least) continue;
          const area = areaOf(at);
          if (clouds.filter((other) => areaOf(other) === area).length >= leftIn(at)) break;
          if (isApart(at, clouds) && isClear(at)) return at;
        }
      }
      return undefined;
    },
    /** A place for one that is needed, as there is none in the sky before the player to be seen from where they are. Where nothing but
     * walls are ahead, any way will do. */
    placeNeeded(player: Place, here: readonly Gap[], clouds: readonly Gap[], canSee: (from: Place, to: Place) => boolean): Gap | undefined {
      const all = floorsNow();
      if (!all.length) return undefined;
      const seen = here.filter((cloud) => cloud.size >= sizeAt(SKY.from) * SMALLER[2] && cloud.y > player.y && canSee(player, cloud));
      for (const [aside, top] of [[SURE.aside, SURE.high], [Math.PI, SURE.over]]) {
        if (seen.some((cloud) => Math.abs(Math.atan2(cloud.x - player.x, player.z - cloud.z)) <= aside + 0.01 && Math.atan2(cloud.y - player.y, flat(cloud, player)) < top + 0.1)) return undefined;
        for (let tries = 0; tries < SURE.tries; tries++) {
          // Nearly straight ahead and low first, where it is seen at once.
          const wide = (tries + 1) / SURE.tries;
          const turn = (rng() * 2 - 1) * aside * wide;
          const up = SURE.low + rng() * (top - SURE.low) * wide;
          const far = (SURE.near + rng() * (SURE.far - SURE.near)) * Math.cos(up);
          const high = far * Math.tan(up);
          const at = { x: player.x + Math.sin(turn) * far, y: player.y + high, z: player.z - Math.cos(turn) * far, size: sizeAt(Math.max(SKY.from, high)) };
          // Not so far behind them that it would leave again.
          if (isOneWay && at.z > player.z + SKY.behind * 0.8) continue;
          if (isApart(at, clouds) && isClear(at) && canSee(player, at)) return at;
        }
      }
      return undefined;
    },
    isLost({ at, size }: { at: Place; size: number }, player: Place) {
      if (size < sizeAt(SKY.from)) return flat(at, player) > LOST || Math.abs(at.y - player.y) > STOREYS + 6;
      return flat(at, player) > SKY.lost || at.y < player.y - STOREYS || (isOneWay && at.z > player.z + SKY.behind);
    },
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
