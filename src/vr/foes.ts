// The mechs that hunt the player through the labyrinth: where they come from, how they keep away and when they shoot, as plain
// numbers. In metres and seconds, with x east, y up and z south. A turn of 0 faces -z, and grows to the left, as a camera's does.
import { LABYRINTH } from '../maze/space';
import { SIZES, spotBy, stepsFrom, type Place, type World } from '../maze/walking';
import type { Rng } from '../rng';

/** Seconds before the first comes. */
const FIRST = 8;
/** They come from this many steps off, of a metre and a half each, and are lost when they are further than the last. */
const COMES = [8, 26] as const;
const LOST = 44;
/** The same where there is a castle to come from, which may be a good way off. */
const LOST_OUTSIDE = 62;
/** Nobody sees this far round from where they look, in a headset either. */
const SEEN_WITHIN = (75 * Math.PI) / 180;
/** Turns in a second. */
const TURNS = 0.9;

/**
 * What a mech shoots with. `shells` are lobbed at one's feet, and `bombs` too, which bounce before they burst; `bolts` go straight, and
 * a `lance` very fast after a long aim, that shows; `rockets` and `orbs` come after one, the first fast and the second slow.
 */
export type Gun = 'shells' | 'minigun' | 'bolts' | 'bombs' | 'lance' | 'rockets' | 'orbs';
/** How those of one faction fight. In metres and seconds. */
export interface Ways {
  /** Instead of shells: a mech with a minigun keeps that. */
  gun: Gun;
  /** So many shots at a time, and the seconds from one to the next: with 0, all at once and spread like a fan. */
  volley: { many: number; apart: number };
  /** Between one lot of shots and the next: a minigun rests by it too. */
  reload: readonly [number, number];
  /** How far they miss by, against the usual 1. */
  error: number;
  /** A second for one as tall as the player. */
  pace: number;
  /** They come up to `far`, and back away from whoever is nearer than `near`. */
  keeps: { near: number; far: number };
  /** Whether they go round whom they shoot at, and do not stand. */
  strafes: boolean;
  /** How many are about at once, and how long until one more comes. */
  most: number;
  next: readonly [number, number];
  /** Which of their mechs they like to send. */
  sends: 'any' | 'small' | 'large' | 'gunners';
  /** The colour of their shots, if they have one of their own. */
  hue?: number;
}
export const USUAL_WAYS: Ways = {
  gun: 'shells', volley: { many: 1, apart: 0 }, reload: [2.5, 4.5], error: 1, pace: 0.8, keeps: { near: 10, far: 15 }, strafes: false, most: 3, next: [3, 9], sends: 'any',
};

/** What a gun's shots are like. */
interface Shell {
  /** Seconds that the gun glows before the first. */
  aims: number;
  pace: number;
  /** What pulls it down: less than in life, so that it can be seen to come. */
  falls: number;
  /** How near to where it bursts is too near, if it does burst, and how thick it is itself. */
  blast: number;
  thick: number;
  /** How fast it comes round after whom it is meant for, in a second. */
  homes: number;
  /** How far off the way that it is meant to go it may start, in turns, for an error of 1. */
  strays: number;
  lasts: number;
}
export const GUNS: Readonly<Record<Exclude<Gun, 'minigun'>, Shell>> = {
  shells: { aims: 0.9, pace: 7.5, falls: 5, blast: 1.7, thick: 0.1, homes: 0, strays: 0, lasts: 8 },
  bombs: { aims: 0.9, pace: 8, falls: 7, blast: 1.7, thick: 0.15, homes: 0, strays: 0, lasts: 3.4 },
  bolts: { aims: 0.6, pace: 11, falls: 0, blast: 0, thick: 0.05, homes: 0, strays: 0.035, lasts: 6 },
  lance: { aims: 1.8, pace: 42, falls: 0, blast: 0, thick: 0.05, homes: 0, strays: 0.006, lasts: 2 },
  rockets: { aims: 1, pace: 8.5, falls: 0, blast: 1.4, thick: 0.1, homes: 0.55, strays: 0.12, lasts: 8 },
  orbs: { aims: 1.2, pace: 4, falls: 0, blast: 1.1, thick: 0.4, homes: 0.4, strays: 0.06, lasts: 14 },
};
/** A lance's aim is held still for so long before it goes, so that whoever keeps moving is not there. */
const HOLDS = 0.45;
/** How far each of a fan is turned from the next. */
const FAN = 0.13;
/** What a bomb keeps of its pace as it bounces: up and down, and along. */
const BOUNCES = { up: 0.55, along: 0.7 };
/** Seconds that a minigun takes to spin up, those that it fires for, those that it rests, and how fast it comes round in a second. */
export const SPINS = 1.8;
const FIRES = 3;
const GUN_TURNS = 0.42;
const EACH = 0.1;
const BULLET_PACE = 20;
/** How near to the player's middle line a shot has to pass. */
const HITS_WITHIN = 0.3;
/** Seconds that one lies in pieces. */
export const FALLS_APART = 1.8;

export interface FoeKind { /** How tall it is, against the player. */ tall: number; /** How broad, against its own height. */ across: number; /** Where it shoots from, against its height, as it faces -z. */ muzzle: readonly number[]; gun: 'shells' | 'minigun' }
export interface Foe {
  /** How its faction fights. */
  ways: Ways;
  /** Shots left of its volley, and the way round that it goes. */
  volley: number;
  side: 1 | -1;
  kind: number;
  state: 'none' | 'walking' | 'broken';
  at: Place;
  turn: number;
  height: number;
  /** Metres that it has walked, for its steps: fewer as it backs away. */
  walked: number;
  /** Seconds to its next shell, or its next burst. */
  reload: number;
  /** How near its gun is to a shot, from 0 to 1: how it glows, or how fast its barrels go round. */
  heat: number;
  /** Seconds that its minigun has gone round, or less than 0. */
  spun: number;
  /** The way that its gun points: as a turn, and up. */
  aim: number;
  up: number;
  /** The turn from its gun right to the player, whom it stands a little aside of. */
  line: number;
  /** The spots that it walks between. */
  from: number;
  to: number;
  /** Seconds that it has been in pieces, and the way that the bolt went. */
  broken: number;
  blown: Place;
  /** How far below its place it still is, of those that climb up into a balcony, in metres. */
  below: number;
  /** Whether it stands guard high up on a castle, and does not leave its post. */
  isPosted: boolean;
}
export interface Shot { kind: Exclude<Gun, 'minigun'> | 'bullet'; at: Place; /** Metres a second. */ way: Place; left: number; hue?: number }
export interface Player { /** Their eyes. */ eye: Place; /** The height of the floor that they stand on. */ floor: number; /** The way they look. */ look: Place }
export type Happening = { kind: 'steps' | 'shoots' | 'spins' | 'fires' ; foe: Foe } | { kind: 'lands' | 'pings' | 'bounces' | 'hurts'; at: Place };

const within = (value: number, least: number, most: number) => Math.min(Math.max(value, least), Math.max(least, most));
export const turned = (angle: number) => Math.atan2(Math.sin(angle), Math.cos(angle));
const flat = (a: Place, b: Place) => Math.hypot(a.x - b.x, a.z - b.z);

/** Half of what it takes up of the floor: its shoulders may reach over a little more. */
export const halfOf = (foe: Pick<Foe, 'kind' | 'height'>, kinds: readonly FoeKind[]) => kinds[foe.kind].across * foe.height * 0.42;
/** The least size of spot that it has room on. */
export const sizeOf = (foe: Pick<Foe, 'kind' | 'height'>, kinds: readonly FoeKind[]): number => {
  const size = SIZES.findIndex(({ half, tall }) => halfOf(foe, kinds) <= half + 0.05 && foe.height <= tall + 0.05);
  return size < 0 ? SIZES.length - 1 : size;
};

export const muzzleOf = (foe: Foe, kinds: readonly FoeKind[]): Place => {
  const [x, y, z] = kinds[foe.kind].muzzle.map((v) => v * foe.height);
  const [sin, cos] = [Math.sin(foe.aim), Math.cos(foe.aim)];
  // On guard it holds its gun out over the parapet.
  const [out, up] = foe.isPosted ? [1.7, Math.max(y, 1.5)] : [0, y];
  return { x: foe.at.x + x * cos + z * sin - out * sin, y: foe.at.y + up, z: foe.at.z + z * cos - x * sin - out * cos };
};

/** How far behind the player one is left for good, in metres. */
const LEFT_BEHIND = 18;
/** Up to this broad they have room on a balcony, from the middle to a side. */
const BALCONY = 1.5;
/** Those who guard a castle: how near and how far the player is when they take their posts, how far they shoot, and how fast they climb up. */
const GUARDS = { from: 9, to: 54, unseen: 20, shoots: 50, climbs: 2.2 };
/** Out of its gates they come from as far as this, in steps, and as patrols from so far, where there is no gate near. */
const SORTIES = [5, 58] as const;
const PATROLS = [16, 40] as const;
/** They hurry until they are near. */
const HURRIES = 1.9;

export function createFoes(rng: Rng, kinds: readonly FoeKind[], first: World = LABYRINTH) {
  let world = first;
  let waysAt: ((at: Place) => Partial<Ways> | undefined) | undefined;
  const waysOf = (at: Place): Ways => ({ ...USUAL_WAYS, ...waysAt?.(at) });
  const between = ([least, most]: readonly [number, number]) => least + rng() * (most - least);
  const nowhere = () => ({ x: 0, y: 0, z: 0 });
  const foes: Foe[] = kinds.map((_, kind) => ({ ways: USUAL_WAYS, volley: 0, side: 1, kind, state: 'none', at: nowhere(), turn: 0, height: 1, walked: 0, reload: 0, heat: 0, spun: -1, aim: 0, up: 0, line: 0, from: 0, to: 0, broken: 0, blown: nowhere(), below: 0, isPosted: false }));
  const shots: Shot[] = [];
  let next = FIRST;
  /** How far every spot is from the player, for each size of mech: worked out again as they move on, one size at a time. */
  const steps: Int16Array[] = [];
  let playerAt = -1;
  let sinceLooked = Infinity;
  let turnToLook = 0;

  function lookRound(seconds: number, { eye, floor }: Player) {
    sinceLooked += seconds;
    if (steps.length === SIZES.length && sinceLooked < 0.25) return;
    sinceLooked = 0;
    playerAt = spotBy(world.spots, { x: eye.x, y: floor, z: eye.z });
    while (steps.length < SIZES.length) steps.push(stepsFrom(world.spots, playerAt, steps.length, world.defence ? LOST_OUTSIDE : LOST));
    steps[turnToLook] = stepsFrom(world.spots, playerAt, turnToLook, world.defence ? LOST_OUTSIDE : LOST);
    turnToLook = (turnToLook + 1) % SIZES.length;
  }

  function isSeen(at: Place, height: number, half: number, { eye, look }: Player): boolean {
    const isAhead = [-half, 0, half].some((aside) => Math.abs(turned(Math.atan2(at.x + aside - eye.x, at.z + aside - eye.z) - Math.atan2(look.x, look.z))) < SEEN_WITHIN);
    return isAhead && [0.1, 0.5, 0.95].some((part) => [-half, 0, half].some((x) => [-half, half].some((z) => world.canSee(eye, { x: at.x + x, y: at.y + part * height, z: at.z + z }))));
  }
  const isTaken = (at: Place, half: number, but?: Foe) => foes.some((other) => other !== but && other.state === 'walking' && Math.abs(other.at.y - at.y) < 4
    && Math.min(flat(other.at, at), flat(world.spots[other.to], at)) < half + halfOf(other, kinds) + 0.2);

  function come(player: Player) {
    const absent = foes.filter(({ state }) => state === 'none');
    const ways = waysOf(player.eye);
    if (!absent.length || foes.length - absent.length >= ways.most) return;
    const tallest = world.tallest?.(player.eye) ?? Infinity;
    const free = absent.filter(({ kind }) => kinds[kind].tall <= tallest).sort((a, b) => kinds[a.kind].tall - kinds[b.kind].tall);
    if (!free.length) return;
    // A faction with a gun of its own seldom sends a mech that has another.
    const isGunner = ({ kind }: Foe) => kinds[kind].gun === 'minigun';
    const liked = ways.sends === 'gunners' ? free.filter(isGunner) : ways.gun !== 'shells' && rng() < 0.85 ? free.filter((one) => !isGunner(one)) : free;
    const those = liked.length ? liked : free;
    const draw = ways.sends === 'small' ? rng() ** 2.5 : ways.sends === 'large' ? 1 - rng() ** 2.5 : rng();
    const foe = those[Math.min(those.length - 1, Math.floor(draw * those.length))];
    const height = kinds[foe.kind].tall * within(player.eye.y - player.floor + 0.12, 1.5, 2);
    const half = halfOf({ kind: foe.kind, height }, kinds);
    const size = sizeOf({ kind: foe.kind, height }, kinds);
    const place = (spot: number, isPosted = false, below = 0) => {
      const at = world.spots[spot];
      const turn = Math.atan2(at.x - player.eye.x, at.z - player.eye.z);
      const own = waysOf(at);
      Object.assign(foe, { ways: own, volley: 0, side: rng() < 0.5 ? 1 : -1, state: 'walking', isPosted, below, at: { x: at.x, y: at.y - below, z: at.z }, from: spot, to: spot, height, walked: 0, reload: between(own.reload), heat: 0, spun: -1, aim: turn, up: 0, broken: 0, turn });
      next = between(ways.next);
    };
    const pick = <T>(list: readonly T[]) => list[Math.floor(rng() * list.length)];
    const defence = world.defence?.(player.eye);
    if (defence) {
      const { gates, posts } = defence;
      const onGuard = foes.filter(({ state, isPosted }) => state === 'walking' && isPosted).length;
      // Half of them keep to the castle.
      if (onGuard < Math.ceil(ways.most / 2)) for (let tries = 0; tries < 12 && posts.length; tries++) {
        const { spot, isBalcony } = pick(posts);
        const at = world.spots[spot];
        const far = flat(at, player.eye);
        if ((isBalcony ? half > BALCONY : at.size < size) || far < GUARDS.from || far > GUARDS.to || isTaken(at, half + 1) || !world.canSee({ ...at, y: at.y + 1.9 }, player.eye)) continue;
        if (!isSeen(at, height, half, player)) return place(spot, true);
        if (isBalcony && far > GUARDS.unseen) return place(spot, true, height + 0.3);
      }
      const near = gates.filter((spot) => { const far = steps[size][spot]; return world.spots[spot].size >= size && far >= SORTIES[0] && far <= SORTIES[1]; });
      for (let tries = 0; tries < 20 && near.length; tries++) {
        const spot = pick(near);
        const at = world.spots[spot];
        // At last from deep inside the hall, where it is dark.
        if (flat(at, player.eye) < 7 || isTaken(at, half) || (isSeen(at, height, half, player) && (tries < 14 || flat(at, player.eye) < 22))) continue;
        return place(spot);
      }
      // Right before the gates they come from further in.
    }
    const [least, most] = defence ? PATROLS : COMES;
    for (let tries = 0; tries < 60; tries++) {
      const spot = Math.floor(rng() * world.spots.length);
      const at = world.spots[spot];
      const far = steps[size][spot];
      if (far < least || far > most || at.size < size || flat(at, player.eye) < 7 || !world.comesHere(at, player.eye) || isTaken(at, half) || isSeen(at, height, half, player)) continue;
      return place(spot);
    }
    // Nowhere this time: it looks again soon.
    next = 0.3;
  }

  /** The next spot to walk to, towards the player or away, or none that is better than here. */
  function choose(foe: Foe, way: 'up' | 'back' | 'round', player: Player): number {
    const size = sizeOf(foe, kinds);
    const mine = steps[size];
    const half = halfOf(foe, kinds);
    const worth = (spot: number) => {
      const far = flat(world.spots[spot], player.eye);
      if (way === 'round') {
        const here = world.spots[foe.to];
        const [x, z] = [here.x - player.eye.x, here.z - player.eye.z];
        const aside = ((world.spots[spot].x - here.x) * z - (world.spots[spot].z - here.z) * x) / Math.max(1, Math.hypot(x, z));
        return aside * foe.side - 0.6 * Math.abs(far - flat(here, player.eye));
      }
      if (way === 'up') return -mine[spot] - 0.1 * far;
      // Away, but not where it could no longer see whom it shoots at, if it can help it.
      return mine[spot] + 0.8 * far + (world.canSee({ ...world.spots[spot], y: world.spots[spot].y + foe.height * 0.8 }, player.eye) ? 2.5 : 0);
    };
    let [best, most] = [foe.to, worth(foe.to) + 0.05];
    for (const spot of world.spots[foe.to].next) {
      if (world.spots[spot].size < size || mine[spot] < 0 || isTaken(world.spots[spot], half, foe)) continue;
      const value = worth(spot);
      if (value > most) [best, most] = [spot, value];
    }
    return best;
  }

  function walk(foe: Foe, player: Player, seconds: number, tell: (one: Happening) => void) {
    const { eye } = player;
    const size = sizeOf(foe, kinds);
    if (foe.below > 0) {
      foe.below = Math.max(0, foe.below - GUARDS.climbs * seconds);
      foe.at = { ...foe.at, y: world.spots[foe.to].y - foe.below };
      return;
    }
    const isLeft = !!world.defence && !world.comesHere(foe.at, eye) && flat(foe.at, eye) > LEFT_BEHIND;
    const isLost = foe.isPosted ? flat(foe.at, eye) > GUARDS.to + 12 : steps[size][foe.to] < 0;
    if ((isLeft || isLost) && !isSeen(foe.at, foe.height, halfOf(foe, kinds), player)) {
      // The player has left it far behind, so that another may come.
      foe.state = 'none';
      return;
    }
    const away = flat(foe.at, eye);
    const sees = world.canSee({ x: foe.at.x, y: foe.at.y + (foe.isPosted ? Math.max(1.9, foe.height * 0.8) : foe.height * 0.8), z: foe.at.z }, eye);
    // It may see them over an edge that its gun is under, and then it comes on.
    const canShoot = sees && world.canSee(muzzleOf(foe, kinds), { ...eye, y: eye.y - 0.4 });
    const isFiring = foe.spun > SPINS;
    const { keeps, strafes, pace } = foe.ways;
    const way = foe.isPosted ? undefined : sees && away < keeps.near ? 'back' : !canShoot || away > keeps.far ? 'up' : strafes ? 'round' : undefined;
    let isBacking = false;
    // Whoever aims a lance stands still for it.
    const isAiming = foe.ways.gun === 'lance' && foe.heat > 0;
    if (foe.from === foe.to && way && !isFiring && !isAiming) {
      foe.to = choose(foe, way, player);
      if (way === 'round' && foe.to === foe.from) foe.side = foe.side > 0 ? -1 : 1;
    }
    const goal = world.spots[foe.to];
    const left = flat(goal, foe.at);
    const ahead = Math.atan2(foe.at.x - goal.x, foe.at.z - goal.z);
    // It keeps its face to whoever it sees, and walks backwards or sideways if it must.
    const wanted = sees || left < 0.01 ? Math.atan2(foe.at.x - eye.x, foe.at.z - eye.z) : ahead;
    const isGunner = kinds[foe.kind].gun === 'minigun';
    const most = (isGunner && foe.spun >= 0 ? GUN_TURNS : TURNS) * seconds;
    const gap = turned(wanted - foe.turn);
    foe.turn = turned(foe.turn + within(gap, -most, most));
    if (left > 0.01) {
      isBacking = Math.abs(turned(ahead - foe.turn)) > Math.PI / 2;
      // Out of sight it turns first, and does not slide along.
      if (sees || Math.abs(gap) < 0.7) {
        const far = Math.min(left, pace * Math.sqrt(foe.height / 1.75) * (isFiring ? 0.35 : world.defence && away > keeps.far + 8 ? HURRIES : 1) * seconds);
        const part = far / left;
        foe.at = { x: foe.at.x + (goal.x - foe.at.x) * part, y: foe.at.y + (goal.y - foe.at.y) * part, z: foe.at.z + (goal.z - foe.at.z) * part };
        const before = Math.floor(foe.walked / strideOf(foe));
        foe.walked += isBacking ? -far : far;
        if (before !== Math.floor(foe.walked / strideOf(foe))) tell({ kind: 'steps', foe });
      }
    } else foe.from = foe.to;
    (isGunner ? spray : shoot)(foe, player, canShoot, seconds, tell);
  }

  function shoot(foe: Foe, { eye, floor }: Player, sees: boolean, seconds: number, tell: (one: Happening) => void) {
    const { ways } = foe;
    const gun = ways.gun === 'minigun' ? 'shells' : ways.gun;
    const { aims, pace, falls, strays, lasts } = GUNS[gun];
    const isHeld = gun === 'lance' && foe.reload < HOLDS && foe.volley === 0;
    const from = muzzleOf(foe, kinds);
    if (!isHeld) {
      foe.aim = foe.turn;
      foe.line = Math.atan2(from.x - eye.x, from.z - eye.z);
      foe.up = Math.atan2(eye.y - 0.35 - from.y, Math.max(1, flat(from, eye)));
    }
    if (foe.volley === 0) {
      const isAimed = isHeld || (sees && Math.abs(turned(Math.atan2(foe.at.x - eye.x, foe.at.z - eye.z) - foe.turn)) < 0.6);
      if (foe.reload > aims || isAimed) foe.reload -= seconds;
      else foe.reload = aims;
      foe.heat = within(1 - foe.reload / aims, 0, 1);
      if (foe.reload > 0) return;
      foe.volley = ways.volley.many;
    } else if ((foe.reload -= seconds) > 0) return;
    const isFan = ways.volley.apart === 0;
    const many = isFan ? foe.volley : 1;
    for (let k = 0; k < many; k++) {
      const shot: Shot = { kind: gun, at: { ...from }, way: { x: 0, y: 0, z: 0 }, left: lasts, hue: ways.hue };
      if (falls) {
        // At the player's feet, where they are now: whoever walks on is not there when it lands.
        const wide = 0.8 * ways.error + (many > 1 ? 1.5 : 0);
        const to = { x: eye.x + (rng() - 0.5) * wide, y: floor + 0.5, z: eye.z + (rng() - 0.5) * wide };
        const time = within(flat(from, to) / pace, 0.9, 2.6);
        shot.way = { x: (to.x - from.x) / time, y: (to.y - from.y) / time + (falls * time) / 2, z: (to.z - from.z) / time };
      } else {
        const turn = foe.line + (rng() - 0.5) * 2 * strays * ways.error + (k - (many - 1) / 2) * FAN;
        const rise = foe.up + (rng() - 0.5) * strays * ways.error;
        shot.way = { x: -Math.sin(turn) * Math.cos(rise) * pace, y: Math.sin(rise) * pace, z: -Math.cos(turn) * Math.cos(rise) * pace };
      }
      shots.push(shot);
    }
    tell({ kind: 'shoots', foe });
    foe.volley -= many;
    foe.reload = foe.volley ? ways.volley.apart : between(ways.reload);
    foe.heat = foe.volley ? 1 : 0;
  }

  function spray(foe: Foe, { eye }: Player, sees: boolean, seconds: number, tell: (one: Happening) => void) {
    foe.aim = foe.turn;
    if (foe.spun < 0) {
      foe.heat = Math.max(0, foe.heat - seconds);
      if (sees && flat(foe.at, eye) < (foe.isPosted ? GUARDS.shoots : foe.ways.keeps.far + 6)) foe.reload -= seconds;
      if (foe.reload > 0) return;
      foe.spun = 0;
      tell({ kind: 'spins', foe });
    }
    const before = foe.spun;
    foe.spun += seconds;
    foe.heat = within(foe.spun / SPINS, 0, 1);
    const from = muzzleOf(foe, kinds);
    const up = Math.atan2(eye.y - 0.4 - from.y, Math.max(1, flat(from, eye)));
    foe.up += within(up - foe.up, -GUN_TURNS * seconds, GUN_TURNS * seconds);
    if (foe.spun > SPINS) {
      const many = Math.floor((foe.spun - SPINS) / EACH) - Math.floor((Math.max(before, SPINS) - SPINS) / EACH);
      for (let k = 0; k < many; k++) {
        const [turn, rise] = [foe.aim + (rng() - 0.5) * 0.05 * foe.ways.error, foe.up + (rng() - 0.5) * 0.04 * foe.ways.error];
        shots.push({ kind: 'bullet', at: { ...from }, way: { x: -Math.sin(turn) * Math.cos(rise) * BULLET_PACE, y: Math.sin(rise) * BULLET_PACE, z: -Math.cos(turn) * Math.cos(rise) * BULLET_PACE }, left: 3.5, hue: foe.ways.hue });
      }
      if (many) tell({ kind: 'fires', foe });
    }
    if (foe.spun > SPINS + FIRES) {
      foe.spun = -1;
      foe.reload = between(foe.ways.reload) * 0.8;
    }
  }

  /** Has a shot come round towards the player, by no more than it can. */
  function home(shot: Shot, eye: Place, most: number) {
    const to = { x: eye.x - shot.at.x, y: eye.y - 0.35 - shot.at.y, z: eye.z - shot.at.z };
    const pace = Math.hypot(shot.way.x, shot.way.y, shot.way.z);
    // What has gone by does not come back.
    if (to.x * shot.way.x + to.y * shot.way.y + to.z * shot.way.z < 0) return;
    const long = Math.hypot(to.x, to.y, to.z) || 1;
    const next = { x: shot.way.x + (to.x / long) * pace * most, y: shot.way.y + (to.y / long) * pace * most, z: shot.way.z + (to.z / long) * pace * most };
    const now = pace / (Math.hypot(next.x, next.y, next.z) || 1);
    shot.way = { x: next.x * now, y: next.y * now, z: next.z * now };
  }
  function fly(shot: Shot, { eye, floor }: Player, seconds: number, tell: (one: Happening) => void) {
    const { falls, blast, thick, homes } = shot.kind === 'bullet' ? { falls: 0, blast: 0, thick: 0, homes: 0 } : GUNS[shot.kind];
    // In short steps, so that it goes through nothing.
    const each = shot.kind === 'lance' ? 0.006 : shot.kind === 'bullet' ? 0.012 : 0.02;
    const beside = (y: number) => y - within(y, floor, eye.y);
    const farOf = () => Math.hypot(shot.at.x - eye.x, beside(shot.at.y), shot.at.z - eye.z);
    if (homes) home(shot, eye, homes * seconds);
    for (let gone = 0; gone < seconds && shot.left > 0; gone += each) {
      const time = Math.min(each, seconds - gone);
      const before = shot.at;
      if (falls) shot.way = { ...shot.way, y: shot.way.y - falls * time };
      shot.at = { x: before.x + shot.way.x * time, y: before.y + shot.way.y * time, z: before.z + shot.way.z * time };
      const { x, y, z } = shot.at;
      const hits = farOf() < HITS_WITHIN + thick;
      if (!hits && !world.isSolid(x, y, z)) continue;
      if (!hits && shot.kind === 'bombs') {
        // Off whatever is in its way, by the way that it cannot go on.
        const [isLow, isAside, isAlong] = [world.isSolid(before.x, y, before.z), world.isSolid(x, before.y, before.z), world.isSolid(before.x, before.y, z)];
        const { up, along } = BOUNCES;
        const { way } = shot;
        shot.at = before;
        shot.way = { x: way.x * (isAside ? -along : isLow ? along : 1), y: way.y * (isLow || (!isAside && !isAlong) ? -up : 1), z: way.z * (isAlong ? -along : isLow ? along : 1) };
        if (Math.abs(way.y) > 0.8) tell({ kind: 'bounces', at: before });
        continue;
      }
      shot.left = 0;
      if (blast) tell({ kind: 'lands', at: shot.at });
      if (hits || (blast && farOf() < blast)) tell({ kind: 'hurts', at: shot.at });
      else if (!blast) tell({ kind: 'pings', at: shot.at });
    }
    if (shot.left <= 0) return;
    shot.left -= seconds;
    // Its time is up in the air: what can burst does.
    if (shot.left <= 0 && blast) {
      tell({ kind: 'lands', at: shot.at });
      if (farOf() < blast) tell({ kind: 'hurts', at: shot.at });
    }
  }

  return {
    foes: foes as readonly Foe[],
    shots: shots as readonly Shot[],
    pass(seconds: number, player: Player): Happening[] {
      const told: Happening[] = [];
      const tell = (one: Happening) => { told.push(one); };
      lookRound(seconds, player);
      next -= seconds;
      if (next <= 0) come(player);
      for (const foe of foes) {
        if (foe.state === 'walking') walk(foe, player, seconds, tell);
        else if (foe.state === 'broken' && (foe.broken += seconds) > FALLS_APART) foe.state = 'none';
      }
      for (const shot of shots) fly(shot, player, seconds, tell);
      for (let k = shots.length - 1; k >= 0; k--) if (shots[k].left <= 0) shots.splice(k, 1);
      return told;
    },
    /** Takes them to another world, and sends away those that were about. */
    enter(next: World, ways?: (at: Place) => Partial<Ways> | undefined) {
      world = next;
      waysAt = ways;
      this.clear();
      steps.length = 0;
      sinceLooked = Infinity;
    },
    /** Those that stand where nothing is any more are gone too. */
    forget() {
      for (const foe of foes) if (foe.state === 'walking' && (world.spots[foe.to].size < -1 || world.spots[foe.from].size < -1)) foe.state = 'none';
      steps.length = 0;
    },
    /** Sends them all away, with their shots. Others come after a while, for as long as time passes for them. */
    clear() {
      for (const foe of foes) foe.state = 'none';
      shots.length = 0;
      next = USUAL_WAYS.next[0];
    },
    /** The first that a bolt would hit, and where along it: a little beside will do. */
    hitBy(from: Place, way: Place): { foe: Foe; far: number } | undefined {
      let best: { foe: Foe; far: number } | undefined;
      for (const foe of foes) {
        if (foe.state !== 'walking') continue;
        const [x, z] = [foe.at.x - from.x, foe.at.z - from.z];
        const level = way.x * way.x + way.z * way.z;
        const far = level > 1e-6 ? (x * way.x + z * way.z) / level : 0;
        const beside = Math.hypot(x - way.x * far, z - way.z * far);
        const high = from.y + way.y * far - foe.at.y;
        // From far off a hand shakes more.
        const reach = kinds[foe.kind].across * foe.height * 0.45 + 0.15 + 0.012 * Math.max(0, far);
        if (far > 0 && beside < reach && high > -0.3 && high < foe.height * 1.08 + 0.1 && far < (best?.far ?? Infinity)) best = { foe, far: Math.max(0.3, far - foe.height * 0.15) };
      }
      return best;
    },
    breakUp(foe: Foe, blown: Place) {
      Object.assign(foe, { state: 'broken', broken: 0, blown });
    },
  };
}
export type Foes = ReturnType<typeof createFoes>;

/** How far it goes with each step. */
export const strideOf = (foe: Pick<Foe, 'height'>): number => foe.height * 0.3;
