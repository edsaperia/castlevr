// A player in the air, thrown there by a thunder jump or fallen off an edge. In metres and seconds.
import type { Place, Walking } from '../maze/walking';

/** What pulls them down: less than in life, so that it is gentle; and the fastest that they fall. */
const [PULL, FALLS] = [7.5, 13];
/** How fast a full jump throws them: about 12 metres up. */
export const THROWS = Math.sqrt(2 * PULL * 12);
/** The fastest that one goes, however many jumps it took. */
const FASTEST = 19;
/** How much the stick bends the way, in metres a second each second, and the pace at which it does no more. */
const [BENDS, BENT] = [5, 4.5];
/** What is left each second of the pace from side to side: the air is thick. */
const DRAG = 0.8;
/** And of what goes into a wall. */
const WEARS = 0.3;
/** A jump with a key goes up and so much forwards. */
const FORWARDS = Math.sin(0.27);

export interface Flight { pace: Place; /** Where they last stood. */ from: Place; /** Whether they were thrown, and did not just step off something. */ isThrown: boolean }
export const fallFrom = (from: Place): Flight => ({ pace: { x: 0, y: 0, z: 0 }, from: { ...from }, isThrown: false });

/** The way that a jump goes, from where the hands point: the opposite of their average, and weaker the less they agree. */
export function recoilOf(...ways: readonly Place[]): Place {
  const sum = ways.reduce((a, b) => ({ x: a.x + b.x, y: a.y + b.y, z: a.z + b.z }), { x: 0, y: 0, z: 0 });
  return { x: -sum.x / ways.length, y: -sum.y / ways.length, z: -sum.z / ways.length };
}
/** And with a key, for somebody who looks along `ahead`. */
export function upAndAhead({ x, z }: { x: number; z: number }): Place {
  const flat = Math.hypot(x, z) || 1;
  return { x: (x / flat) * FORWARDS, y: Math.sqrt(1 - FORWARDS ** 2), z: (z / flat) * FORWARDS };
}

/** Throws them. What they had of a pace the other way is lost first, so that one jump saves whoever falls. Half the strength goes half as high. */
export function push(flight: Flight, way: Place, strength: number): void {
  const { pace } = flight;
  const long = Math.hypot(way.x, way.y, way.z) || 1;
  const [x, y, z] = [way.x / long, way.y / long, way.z / long];
  const against = Math.min(0, pace.x * x + pace.y * y + pace.z * z);
  const by = THROWS * Math.sqrt(strength) * Math.min(1, long) - against;
  Object.assign(pace, { x: pace.x + x * by, y: pace.y + y * by, z: pace.z + z * by });
  const fast = Math.hypot(pace.x, pace.y, pace.z);
  if (fast > FASTEST) for (const k of ['x', 'y', 'z'] as const) pace[k] *= FASTEST / fast;
  flight.isThrown = true;
}

/** Moves them on. `stick` is how far they push it, each way of the world, up to 1. Nobody gets further ahead than `edge`. */
export function glide(flight: Flight, place: Place, stick: { x: number; z: number }, seconds: number, { fly }: Pick<Walking, 'fly'>, edge = -Infinity): { place: Place; landed: boolean; struck: boolean; bumped: boolean } {
  const { pace } = flight;
  const before = Math.hypot(pace.x, pace.z);
  pace.x += stick.x * BENDS * seconds;
  pace.z += stick.z * BENDS * seconds;
  // It turns whoever is fast, and makes nobody faster who is so already.
  const [after, most] = [Math.hypot(pace.x, pace.z), Math.max(before, BENT)];
  const kept = (after > most ? most / after : 1) * DRAG ** seconds;
  pace.x *= kept;
  pace.z *= kept;
  const rise = pace.y;
  pace.y = Math.max(-FALLS, pace.y - PULL * seconds);
  const step = { x: pace.x * seconds, y: ((rise + pace.y) / 2) * seconds, z: Math.max(pace.z * seconds, Math.min(0, edge - place.z)) };
  const went = fly(place, step);
  if (went.struck) {
    // What goes into the wall wears off, but not at once: whoever gets over its top as they rise goes on over it.
    const left = WEARS ** seconds;
    const [x, z] = [(went.place.x - place.x) / Math.max(seconds, 1e-3), (went.place.z - place.z) / Math.max(seconds, 1e-3)];
    pace.x = x + (pace.x - x) * left;
    pace.z = z + (pace.z - z) * left;
  }
  if (went.bumped && pace.y > 0) pace.y = 0;
  return went;
}
