// When the church's clouds come and go, which one a hand points at, and how one is drained, worked out without Three.js. In metres
// and seconds.
import type { Rng } from '../rng';

export interface Spot { x: number; y: number; z: number }
export interface Cloud {
  readonly at: Spot;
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
export const CLOUD_RADIUS = 1;
/** Seconds that it takes to draw the lightning out of a cloud. */
export const DRAINS = 0.6;
/** Seconds: from one cloud to the next, how long one stays, how long it takes to come or fade, and to puff away. */
const NEXT = [0.2, 0.6] as const;
const STAYS = [60, 120] as const;
const COMES = 2.5;
const PUFFS = 0.9;
/** How far round from a cloud a hand can point, and still mean it: this much, or some way past its edge if it is near. */
const POINTED_WITHIN = Math.PI / 26;
const PAST_EDGE = 1.35;

/** `placeOne` thinks of a place for one, given where the others are, or of none. */
export function createClouds(rng: Rng, placeOne: (others: readonly Spot[]) => Spot | undefined) {
  const between = ([least, most]: readonly [number, number]) => least + rng() * (most - least);
  const clouds: Cloud[] = Array.from({ length: CLOUDS + SPARE }, () => ({ at: { x: 0, y: 0, z: 0 }, there: 0, drained: 0, puffed: 0, state: 'gone', left: 0 }));
  let next = 1;
  function come() {
    const absent = clouds.filter(({ state }) => state === 'gone');
    const free = absent.length > SPARE ? absent[0] : undefined;
    const at = free && placeOne(clouds.filter(({ state }) => state !== 'gone').map((other) => other.at));
    // Where there is none it looks again soon.
    if (!at) {
      next = NEXT[0];
      return;
    }
    Object.assign(free, { at, there: 0, drained: 0, puffed: 0, state: 'here', left: between(STAYS) });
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
    pass(seconds: number, isLost: (at: Spot) => boolean = () => false) {
      for (const cloud of clouds) if (cloud.state === 'here' && isLost(cloud.at)) cloud.state = 'leaving';
      next -= seconds;
      if (next <= 0) come();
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
        if (beside < least && beside < Math.max(POINTED_WITHIN, Math.atan((CLOUD_RADIUS * PAST_EDGE) / far)) && canSee(cloud.at)) [best, least] = [cloud, beside];
      }
      return best;
    },
    /** Puts one right here, half there already, if there is any left. */
    put(at: Spot) {
      const free = clouds.find(({ state }) => state === 'gone');
      if (free) Object.assign(free, { at, there: 0.5, drained: 0, puffed: 0, state: 'here', left: between(STAYS) });
    },
    /** Sends them all away. */
    clear() { for (const cloud of clouds) if (cloud.state !== 'draining' && cloud.state !== 'puffing') cloud.state = 'gone'; },
    drain(cloud: Cloud) { cloud.state = 'draining'; },
  };
}
