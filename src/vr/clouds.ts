// When the church's clouds come and go, which one a hand points at, and how one is drained, worked out without Three.js. In metres
// and seconds.
import type { Rng } from '../rng';

export interface Spot { x: number; y: number; z: number }
/** A place for a cloud, and how big one it is for: half as long as it is, in metres. */
export interface Gap extends Spot { size: number }
export interface Cloud {
  readonly at: Spot;
  /** Half of how long it is, in metres. */
  size: number;
  /** Which shape it has come in, as a number from 0 to 1. */
  shape: number;
  /** How much of it there is: 0 before it comes, 1 when it is whole. */
  there: number;
  /** How far its lightning has been drawn out of it, and then how far it has puffed away: from 0 to 1. */
  drained: number;
  puffed: number;
  state: 'here' | 'leaving' | 'draining' | 'puffing' | 'gone';
  left: number;
}

/** That gather by themselves, and how many more there is room for: those that come out of mechs. */
export const CLOUDS = 24;
export const SPARE = 8;
/** The higher over the floor, the larger they are: by so much for each metre, on top of the first, and never beyond these. */
const SIZES = { first: 0.3, each: 0.2, least: 0.6, most: 8 };
export const sizeAt = (high: number): number => Math.min(SIZES.most, Math.max(SIZES.least, SIZES.first + SIZES.each * high));
/** How much air there is at least between two of them as they come, in metres. */
const BETWEEN = 0.5;
export const isApart = (one: Gap, others: readonly Gap[]): boolean => others.every((other) => Math.hypot(other.x - one.x, other.y - one.y, other.z - one.z) > one.size + other.size + BETWEEN);
/** Seconds that it takes to draw the lightning out of a cloud. */
export const DRAINS = 0.6;
/** Seconds: from one cloud to the next, how long one stays, how long it takes to come or fade, and to puff away. */
const NEXT = [0.2, 0.6] as const;
const STAYS = [60, 120] as const;
const COMES = 2.5;
const PUFFS = 0.9;
/** How far round from a cloud a hand can point, and still mean it: this much, or some way past its edge if it is near. */
const POINTED_WITHIN = Math.PI / 15;
const PAST_EDGE = 2.2;

/** Seconds from one look at whether there has to be another to the next. */
const LOOKS = 0.5;

/** `placeOne` thinks of a place for one, given where the others are, or of none. `placeNeeded` does so only if there is none to be
 * seen that has to be: it is also given those that are there to stay. */
export function createClouds(rng: Rng, placeOne: (others: readonly Gap[]) => Gap | undefined, placeNeeded: (here: readonly Gap[], others: readonly Gap[]) => Gap | undefined = () => undefined) {
  const between = ([least, most]: readonly [number, number]) => least + rng() * (most - least);
  const clouds: Cloud[] = Array.from({ length: CLOUDS + SPARE }, () => ({ at: { x: 0, y: 0, z: 0 }, size: 1, shape: 0, there: 0, drained: 0, puffed: 0, state: 'gone', left: 0 }));
  let next = 1;
  let look = LOOKS;
  const gaps = (those = (cloud: Cloud) => cloud.state !== 'gone') => clouds.filter(those).map(({ at, size }) => ({ ...at, size }));
  const begin = (cloud: Cloud, { size, x, y, z }: Gap) => Object.assign(cloud, { at: { x, y, z }, size, shape: rng(), there: 0, drained: 0, puffed: 0, state: 'here', left: between(STAYS) });
  function come() {
    const absent = clouds.filter(({ state }) => state === 'gone');
    const free = absent.length > SPARE ? absent[0] : undefined;
    const at = free && placeOne(gaps());
    // Where there is none it looks again soon.
    if (!at) {
      next = NEXT[0];
      return;
    }
    begin(free, at);
    next = between(NEXT);
  }
  function passOn(cloud: Cloud, seconds: number) {
    if (cloud.state === 'here') {
      cloud.there = Math.min(1, cloud.there + seconds / COMES);
      cloud.left -= seconds;
      if (cloud.left <= 0) cloud.state = 'leaving';
    } else if (cloud.state === 'leaving') {
      cloud.there -= seconds / COMES;
      if (cloud.there <= 0) cloud.state = 'gone';
    } else if (cloud.state === 'draining') {
      cloud.drained = Math.min(1, cloud.drained + seconds / DRAINS);
      if (cloud.drained >= 1) cloud.state = 'puffing';
    } else if (cloud.state === 'puffing') {
      cloud.puffed += seconds / PUFFS;
      if (cloud.puffed >= 1) cloud.state = 'gone';
    }
  }
  return {
    clouds: clouds as readonly Cloud[],
    /** `isLost` says which are too far off to be of use, so that others can come. */
    pass(seconds: number, isLost: (cloud: Cloud) => boolean = () => false) {
      for (const cloud of clouds) if (cloud.state === 'here' && isLost(cloud)) cloud.state = 'leaving';
      next -= seconds;
      if (next <= 0) come();
      look -= seconds;
      if (look <= 0) {
        look = LOOKS;
        const free = clouds.find(({ state }) => state === 'gone');
        const at = free && placeNeeded(gaps(({ state }) => state === 'here'), gaps());
        if (at) begin(free, at);
      }
      for (const cloud of clouds) passOn(cloud, seconds);
    },
    /** The cloud nearest to where a hand points, if it points at one more or less, of those that `canSee` lets through. */
    pointedAt(from: Spot, way: Spot, canSee: (at: Spot) => boolean = () => true): Cloud | undefined {
      let [best, least] = [undefined as Cloud | undefined, Infinity];
      for (const cloud of clouds) {
        if (cloud.state !== 'here' && cloud.state !== 'leaving') continue;
        const [x, y, z] = [cloud.at.x - from.x, cloud.at.y - from.y, cloud.at.z - from.z];
        const far = Math.hypot(x, y, z);
        const beside = Math.acos(Math.min(1, (x * way.x + y * way.y + z * way.z) / far));
        if (beside < least && beside < Math.max(POINTED_WITHIN, Math.atan((cloud.size * PAST_EDGE) / far)) && canSee(cloud.at)) [best, least] = [cloud, beside];
      }
      return best;
    },
    /** Puts one right here, half there already, if there is any left: or beside here, where `isFree` says that there is room, if others are in its way. */
    put({ size, ...at }: Gap, isFree: (at: Gap) => boolean = () => true) {
      const free = clouds.find(({ state }) => state === 'gone');
      const others = gaps();
      const beside = Array.from({ length: 24 }, (_, k): Gap => { const out = (size + BETWEEN) * (0.8 + k / 6); return { x: at.x + out * Math.cos(k * 2.4), y: at.y + size * (k % 3) * 0.5, z: at.z + out * Math.sin(k * 2.4), size }; });
      const gap = [{ ...at, size }, ...beside].find((one) => isApart(one, others) && isFree(one));
      if (free && gap) Object.assign(free, { at: { x: gap.x, y: gap.y, z: gap.z }, size, shape: rng(), there: 0.5, drained: 0, puffed: 0, state: 'here', left: between(STAYS) });
    },
    /** Sends them all away. */
    clear() { for (const cloud of clouds) if (cloud.state !== 'draining' && cloud.state !== 'puffing') cloud.state = 'gone'; },
    drain(cloud: Cloud) { cloud.state = 'draining'; },
  };
}
