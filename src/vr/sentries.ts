// What sentries do, as plain numbers in metres: they are thrown, hover where they land, and shoot at the mechs in reach. `sentriesShown.ts` draws them.
import type { Place, World } from '../maze/walking';
import type { Rng } from '../rng';
import type { SentryKind } from './chamber';
import type { Foe } from './foes';

/** How high its middle floats over the ground: as high as a head. */
const HOVERS = 1.7;
/** `long` are its wands, `turns` in radians a second, `strays` how far its shots may go aside, in radians, and `sure` how closely it aims before it shoots. */
interface Ways { long: number; near: number; range: number; every: number; turns: number; strays: number; sure: number }
export const SENTRY_WAYS: Readonly<Record<SentryKind, Ways>> = {
  gatling: { long: 1.15, near: 0, range: 40, every: 0.2, turns: 5, strays: 0.13, sure: 0.12 },
  sniper: { long: 3.4, near: 0, range: 200, every: 4, turns: 0.7, strays: 0.0015, sure: 0.006 },
  mortar: { long: 1.8, near: 15, range: 120, every: 2, turns: 1.6, strays: 0.02, sure: 0.05 },
};
/** The most that stand at once: then the oldest makes room. */
export const MOST_SENTRIES = 24;
/** What pulls down a thrown one, and an orb; and after how many seconds in the air it is lost. */
const FALLS = 9.8;
const ORB_FALLS = 14;
const LOST_AFTER = 5;
const ORB_LASTS = 14;
/** How much room a thrown one needs round it. */
const ROUND = 0.35;
/** The ring of a burst: how far it goes, in how many seconds, and how high and low it reaches. */
export const RING = { wide: 5, lasts: 0.55, high: 3 };
/** Seconds between two looks round, and how many metres it counts for that another sentry has a mech already. */
const LOOKS = 0.3;
const SHARED = 30;
/** Those nearer to each other than this move apart, at so many metres a second. */
const ROOM = { wide: 2, pace: 0.8 };
/** Seconds to grow to its full size. */
const GROWS = 0.5;

export interface Sentry {
  kind: SentryKind;
  at: Place;
  way: Place;
  isSet: boolean;
  age: number;
  /** Its size against the whole one, as it was held. */
  held: number;
  aim: Place;
  reload: number;
  target?: Foe;
  /** What part of the target it aims at, from its feet up. */
  up: number;
  looksIn: number;
  /** Where the target was, and how fast it goes. */
  was?: Place;
  pace: Place;
}
export interface Orb { at: Place; way: Place; age: number }
export interface Ring { at: Place; age: number; struck: Set<unknown> }

const length = ({ x, y, z }: Place) => Math.hypot(x, y, z);
const less = (a: Place, b: Place): Place => ({ x: a.x - b.x, y: a.y - b.y, z: a.z - b.z });
const unit = (a: Place): Place => { const long = length(a) || 1; return { x: a.x / long, y: a.y / long, z: a.z / long }; };
/** Turns one way towards another by so much at the most. */
export function turnTo(from: Place, to: Place, most: number): Place {
  const dot = Math.max(-1, Math.min(1, from.x * to.x + from.y * to.y + from.z * to.z));
  const angle = Math.acos(dot);
  if (angle <= most) return to;
  // Square to where it points, towards where it is to: any way round will do if that is right behind it.
  let side = less(to, { x: from.x * dot, y: from.y * dot, z: from.z * dot });
  if (length(side) < 1e-3) side = Math.abs(from.y) > 0.9 ? { x: 1, y: 0, z: 0 } : { x: -from.z, y: 0, z: from.x };
  const { x, y, z } = unit(side);
  const [c, s] = [Math.cos(most), Math.sin(most)];
  return unit({ x: from.x * c + x * s, y: from.y * c + y * s, z: from.z * c + z * s });
}
/** How an orb has to go to come down there, sent up at 45 degrees; nothing if it is too steep for that. */
export function lobTo(from: Place, to: Place): Place | undefined {
  const [x, y, z] = [to.x - from.x, to.y - from.y, to.z - from.z];
  const flat = Math.hypot(x, z);
  if (flat < 1 || flat - y < 0.3 * flat) return undefined;
  const pace = flat * Math.sqrt(ORB_FALLS / 2 / (flat - y));
  return { x: (x / flat) * pace, y: pace, z: (z / flat) * pace };
}

export interface SentryActs {
  /** A bolt goes from here this way, no further than this. */
  shoots(sentry: Sentry, way: Place, farthest: number): void;
  lobs(sentry: Sentry): void;
  bursts(at: Place): void;
  /** A ring has come this far: whom it has struck already is in `struck`. */
  rings(ring: Ring, wide: number): void;
  lands(sentry: Sentry): void;
  /** One has fallen off the world. */
  lost(): void;
}

export function createSentries(rng: Rng, acts: SentryActs) {
  const sentries: Sentry[] = [];
  const orbs: Orb[] = [];
  const rings: Ring[] = [];

  function fly(one: Sentry, world: World, seconds: number) {
    const steps = Math.max(1, Math.ceil((length(one.way) + FALLS * seconds) * seconds / 0.2));
    for (let k = 0; k < steps; k++) {
      const time = seconds / steps;
      one.way.y -= FALLS * time;
      const { x, y, z } = one.at;
      const next = { x: x + one.way.x * time, y: y + one.way.y * time, z: z + one.way.z * time };
      if (!world.isSolid(next.x, y, next.z, ROUND)) Object.assign(one.at, { x: next.x, z: next.z });
      else {
        // Off a wall it drops straight down, a little way from it.
        one.way.x *= -0.2;
        one.way.z *= -0.2;
      }
      if (!world.isSolid(one.at.x, next.y, one.at.z)) one.at.y = next.y;
      else if (one.way.y > 0) one.way.y = 0;
      else {
        one.isSet = true;
        one.age = 0;
        acts.lands(one);
        return;
      }
    }
  }
  const placeOf = (one: Sentry): Place => ({ x: one.at.x, y: one.at.y + (one.isSet ? HOVERS * Math.min(1, one.age / GROWS) : 0), z: one.at.z });
  const partOf = (foe: Foe, up: number): Place => ({ x: foe.at.x, y: foe.at.y + foe.hop + foe.height * up, z: foe.at.z });

  function isClear(from: Place, way: Place, to: Place, world: World): boolean {
    const over = Math.hypot(to.x - from.x, to.z - from.z) / Math.hypot(way.x, way.z);
    const steps = Math.ceil((over * length(way)) / 1.2);
    for (let k = 1; k < steps; k++) {
      const time = (k / steps) * over;
      const at = { x: from.x + way.x * time, y: from.y + way.y * time - (ORB_FALLS / 2) * time * time, z: from.z + way.z * time };
      // So near that its ring gets there is near enough.
      if (length(less(to, at)) < RING.wide * 0.5) return true;
      if (world.isSolid(at.x, at.y, at.z)) return false;
    }
    return true;
  }
  function look(one: Sentry, foes: readonly Foe[], world: World) {
    const ways = SENTRY_WAYS[one.kind];
    const from = placeOf(one);
    const near = foes.flatMap((foe) => {
      const far = length(less(partOf(foe, 0.5), from));
      if (foe.state !== 'walking' || far < ways.near || far > ways.range) return [];
      return [{ foe, worth: far + (foe === one.target ? -5 : 0) + (sentries.some((other) => other !== one && other.target === foe) ? SHARED : 0) }];
    }).sort((a, b) => a.worth - b.worth);
    for (const { foe } of near) {
      if (one.kind === 'mortar') {
        const way = lobTo(from, foe.at);
        if (!way || !isClear(from, way, foe.at, world)) continue;
        return Object.assign(one, { target: foe, up: 0 });
      }
      // Behind a parapet only its head may be seen.
      const up = [0.55, 0.92].find((part) => world.canSee(from, partOf(foe, part)));
      if (up !== undefined) return Object.assign(one, { target: foe, up });
    }
    one.target = undefined;
  }
  /** Away from others that it would stand in, as far as there is floor to hover over. */
  function makeRoom(one: Sentry, world: World, seconds: number) {
    for (const other of sentries) {
      if (other === one || !other.isSet || Math.abs(other.at.y - one.at.y) > 2) continue;
      const [x, z] = [one.at.x - other.at.x, one.at.z - other.at.z];
      const far = Math.hypot(x, z);
      if (far >= ROOM.wide) continue;
      const angle = far > 0.01 ? Math.atan2(z, x) : rng() * 2 * Math.PI;
      const to = { x: one.at.x + Math.cos(angle) * ROOM.pace * seconds, y: one.at.y, z: one.at.z + Math.sin(angle) * ROOM.pace * seconds };
      if (!world.isSolid(to.x, to.y + HOVERS, to.z, ROUND) && world.isSolid(to.x, to.y - 0.4, to.z)) one.at = to;
    }
  }
  function guard(one: Sentry, foes: readonly Foe[], world: World, seconds: number) {
    const ways = SENTRY_WAYS[one.kind];
    const before = one.target;
    if ((one.looksIn -= seconds) <= 0 || (before && before.state !== 'walking')) {
      one.looksIn = LOOKS * (0.8 + 0.4 * rng());
      look(one, foes, world);
    }
    one.reload = Math.max(0, one.reload - seconds);
    const { target } = one;
    if (target !== before) Object.assign(one, { was: undefined, pace: { x: 0, y: 0, z: 0 } });
    if (!target) {
      // It looks about, for it to be seen that it is awake.
      if (one.kind === 'mortar') one.aim = turnTo(one.aim, { x: 0, y: 1, z: 0 }, ways.turns * 0.4 * seconds);
      else {
        const level = unit({ x: one.aim.x, y: 0, z: one.aim.z });
        const turn = 0.25 * seconds;
        one.aim = turnTo(one.aim, unit({ x: level.x + level.z * turn, y: 0, z: level.z - level.x * turn }), ways.turns * seconds);
      }
      return;
    }
    const from = placeOf(one);
    if (one.was && seconds > 0) {
      const part = Math.min(1, seconds * 3);
      const gone = less(target.at, one.was);
      one.pace = { x: one.pace.x + (gone.x / seconds - one.pace.x) * part, y: 0, z: one.pace.z + (gone.z / seconds - one.pace.z) * part };
    }
    one.was = { ...target.at };
    let way = less(partOf(target, one.up), from);
    if (one.kind === 'mortar') {
      // To where it will be by then, more or less.
      const flat = Math.hypot(way.x, way.z);
      const time = 0.7 * Math.sqrt((2 * flat) / ORB_FALLS);
      way = lobTo(from, { x: target.at.x + one.pace.x * time, y: target.at.y, z: target.at.z + one.pace.z * time }) ?? way;
    }
    const to = unit(way);
    one.aim = turnTo(one.aim, to, ways.turns * seconds);
    const off = Math.acos(Math.max(-1, Math.min(1, one.aim.x * to.x + one.aim.y * to.y + one.aim.z * to.z)));
    if (one.reload > 0 || off > ways.sure || one.age < GROWS) return;
    one.reload = ways.every;
    // Evenly over a round patch, and not most of them in the middle.
    const [angle, out] = [rng() * 2 * Math.PI, ways.strays * Math.sqrt(rng())];
    const side = unit({ x: -one.aim.z, y: 0, z: one.aim.x || 1e-6 });
    const over = { x: side.y * one.aim.z - side.z * one.aim.y, y: side.z * one.aim.x - side.x * one.aim.z, z: side.x * one.aim.y - side.y * one.aim.x };
    const [a, b] = [Math.cos(angle) * out, Math.sin(angle) * out];
    const shot = unit({ x: one.aim.x + side.x * a + over.x * b, y: one.aim.y + side.y * a + over.y * b, z: one.aim.z + side.z * a + over.z * b });
    if (one.kind !== 'mortar') return acts.shoots(one, shot, ways.range);
    const fast = length(way);
    orbs.push({ at: from, way: { x: shot.x * fast, y: shot.y * fast, z: shot.z * fast }, age: 0 });
    acts.lobs(one);
  }
  function soar(orb: Orb, world: World, seconds: number) {
    const steps = Math.max(1, Math.ceil((length(orb.way) * seconds) / 0.25));
    for (let k = 0; k < steps; k++) {
      const time = seconds / steps;
      orb.way.y -= ORB_FALLS * time;
      const next = { x: orb.at.x + orb.way.x * time, y: orb.at.y + orb.way.y * time, z: orb.at.z + orb.way.z * time };
      if (world.isSolid(next.x, next.y, next.z)) {
        rings.push({ at: orb.at, age: 0, struck: new Set() });
        acts.bursts(orb.at);
        orb.age = Infinity;
        return;
      }
      orb.at = next;
    }
    orb.age += seconds;
  }
  const keepOnly = <T>(all: T[], isKept: (one: T) => boolean) => { for (let k = all.length - 1; k >= 0; k--) if (!isKept(all[k])) all.splice(k, 1); };

  return {
    sentries: sentries as readonly Sentry[],
    orbs: orbs as readonly Orb[],
    rings: rings as readonly Ring[],
    placeOf,
    /** How much of its full size it has. */
    sizeOf: (one: Sentry) => (one.isSet ? 1 : one.held + (0.6 - one.held) * Math.min(1, one.age / GROWS)),
    throwOne(kind: SentryKind, at: Place, way: Place, ahead: Place, held: number) {
      if (sentries.length >= MOST_SENTRIES) sentries.shift();
      sentries.push({ kind, at: { ...at }, way: { ...way }, isSet: false, age: 0, held, aim: kind === 'mortar' ? { x: 0, y: 1, z: 0 } : unit({ x: ahead.x, y: 0, z: ahead.z }), reload: 0, up: 0.5, looksIn: 0, pace: { x: 0, y: 0, z: 0 } });
    },
    pass(seconds: number, foes: readonly Foe[], world: World) {
      if (!seconds) return;
      for (const one of sentries) {
        one.age += seconds;
        if (one.isSet) {
          makeRoom(one, world, seconds);
          guard(one, foes, world, seconds);
        } else fly(one, world, seconds);
      }
      keepOnly(sentries, (one) => {
        const isLost = !one.isSet && one.age > LOST_AFTER;
        if (isLost) acts.lost();
        return !isLost;
      });
      for (const orb of orbs) soar(orb, world, seconds);
      keepOnly(orbs, ({ age }) => age < ORB_LASTS);
      for (const ring of rings) {
        ring.age += seconds;
        acts.rings(ring, RING.wide * Math.min(1, ring.age / RING.lasts));
      }
      keepOnly(rings, ({ age }) => age < RING.lasts);
    },
    /** Those go whose ground has gone. */
    forget(world: World) { keepOnly(sentries, (one) => !one.isSet || (world.isUpAt?.(one.at) ?? true)); },
    clear() { sentries.length = orbs.length = rings.length = 0; },
  };
}
