// The mechs that hunt the player through the church: where they come from, how they walk and when they shoot, as plain numbers. In
// metres and seconds, with x east, y up and z south. A turn of 0 faces -z, and grows to the left, as a camera's does.
import type { Rng } from '../rng';
import { canSee, CHANCEL, GALLERY, HALF, ARM, isSolid, type Place } from './plan';

export const MOST_FOES = 3;
/** Seconds before the first comes, and from then on between one and the next. */
const FIRST = 6;
const NEXT = [3, 8] as const;
/** They come from at least this far off, and stop this near. */
const FAR = 9;
const NEAR = 4.5;
/** Nobody sees this far round from where they look, in a headset either. */
const SEEN_WITHIN = (75 * Math.PI) / 180;
/** Metres a second for one as tall as the player, and turns in a second. */
const PACE = 0.65;
const TURNS = 0.9;
/** Seconds between one shot and the next, and those that a gun glows before it. */
const RELOADS = [2.5, 5] as const;
export const AIMS = 0.9;
const SHOT_PACE = 7;
/** How near to the player's middle line a shot has to pass. */
const HITS_WITHIN = 0.3;
/** Seconds that one lies in pieces. */
export const FALLS_APART = 1.8;

export interface FoeKind { /** How tall it is, against the player. */ tall: number; /** How broad, against its own height. */ across: number; /** Where it shoots from, against its height, as it faces -z. */ muzzle: readonly number[] }
export interface Foe {
  kind: number;
  state: 'none' | 'walking' | 'broken';
  at: Place;
  turn: number;
  height: number;
  /** Metres that it has walked, for its steps. */
  walked: number;
  /** Seconds to its next shot. */
  reload: number;
  /** Seconds that it has been in pieces, and the way that the bolt went. */
  broken: number;
  blown: Place;
}
export interface Shot { at: Place; way: Place; left: number }
export interface Player { /** Their eyes. */ eye: Place; /** The height of the floor that they stand on. */ floor: number; /** The way they look. */ look: Place }
export type Happening = { kind: 'steps' | 'shoots'; foe: Foe } | { kind: 'lands' | 'hurts'; at: Place };

const within = (value: number, least: number, most: number) => Math.min(Math.max(value, least), Math.max(least, most));
const turned = (angle: number) => Math.atan2(Math.sin(angle), Math.cos(angle));

/** Half of what it takes up of the floor: its shoulders may reach over a little more. */
export const halfOf = (foe: Pick<Foe, 'kind' | 'height'>, kinds: readonly FoeKind[]) => kinds[foe.kind].across * foe.height * 0.42;

/** Whether one so broad fits here: in the middle of the nave, between the piers, or anywhere past the stairs. */
export function hasRoom(x: number, z: number, half: number): boolean {
  const aside = Math.abs(x);
  const isLong = z >= GALLERY.end + 1 + half && z <= CHANCEL - 3.5 - half && aside <= (z < GALLERY.stairFoot + 0.5 + half ? GALLERY.inner - 0.3 : HALF - 0.2) - half;
  return isLong || (Math.abs(z) <= HALF - 0.2 - half && aside <= ARM - 0.2 - half);
}

export const muzzleOf = (foe: Foe, kinds: readonly FoeKind[]): Place => {
  const [x, y, z] = kinds[foe.kind].muzzle.map((v) => v * foe.height);
  const [sin, cos] = [Math.sin(foe.turn), Math.cos(foe.turn)];
  return { x: foe.at.x + x * cos + z * sin, y: foe.at.y + y, z: foe.at.z + z * cos - x * sin };
};

export function createFoes(rng: Rng, kinds: readonly FoeKind[]) {
  const between = ([least, most]: readonly [number, number]) => least + rng() * (most - least);
  // Of each kind one, of which three at the most are about.
  const foes: Foe[] = kinds.map((_, kind) => ({ kind, state: 'none', at: { x: 0, y: 0, z: 0 }, turn: 0, height: 1, walked: 0, reload: 0, broken: 0, blown: { x: 0, y: 0, z: 0 } }));
  const shots: Shot[] = [];
  let next = FIRST;

  function isSeen(at: Place, height: number, half: number, { eye, look }: Player): boolean {
    const isAhead = [-half, 0, half].some((aside) => {
      const [x, z] = [at.x + aside - eye.x, at.z + aside - eye.z];
      return Math.abs(turned(Math.atan2(x, z) - Math.atan2(look.x, look.z))) < SEEN_WITHIN;
    });
    return isAhead && [0.1, 0.5, 0.95].some((part) => [-half, 0, half].some((x) => [-half, half].some((z) => canSee(eye, { x: at.x + x, y: at.y + part * height, z: at.z + z }))));
  }

  function come(player: Player) {
    const free = foes.filter(({ state }) => state === 'none');
    if (!free.length || foes.length - free.length >= MOST_FOES) return;
    const foe = free[Math.floor(rng() * free.length)];
    const height = kinds[foe.kind].tall * within(player.eye.y - player.floor + 0.12, 1.5, 2);
    const half = halfOf({ kind: foe.kind, height }, kinds);
    for (let tries = 0; tries < 12; tries++) {
      const at = { x: (rng() * 2 - 1) * ARM, y: 0, z: GALLERY.end + rng() * (CHANCEL - GALLERY.end) };
      if (!hasRoom(at.x, at.z, half) || Math.hypot(at.x - player.eye.x, at.z - player.eye.z) < FAR || isSeen(at, height, half, player)) continue;
      if (foes.some((other) => other.state === 'walking' && Math.hypot(other.at.x - at.x, other.at.z - at.z) < half + halfOf(other, kinds) + 1)) continue;
      Object.assign(foe, { state: 'walking', at, height, walked: 0, reload: between(RELOADS), broken: 0, turn: Math.atan2(at.x - player.eye.x, at.z - player.eye.z) });
      next = between(NEXT);
      return;
    }
    // Nowhere this time: it looks again soon.
    next = 0.3;
  }

  /** Where it walks to: the player, or first the crossing, from which it gets to everywhere. */
  function goalOf({ at }: Foe, half: number, { x, z }: Place): { x: number; z: number } {
    const [isLong, isAcross] = [(aside: number) => Math.abs(aside) <= HALF - 0.2 - half, (along: number) => Math.abs(along) <= HALF - 0.2 - half];
    const goal = Math.abs(x) > HALF
      ? { x: within(x, -ARM + 0.2 + half, ARM - 0.2 - half), z: within(z, -HALF + 0.3 + half, HALF - 0.3 - half) }
      : { x: within(x, -GALLERY.inner + 0.4 + half, GALLERY.inner - 0.4 - half), z: within(z, GALLERY.end + 1.1 + half, CHANCEL - 3.6 - half) };
    const isStraight = (isLong(at.x) && isLong(goal.x) && (Math.abs(at.x) <= GALLERY.inner - 0.3 - half || goal.z > GALLERY.stairFoot + 0.5 + half)) || (isAcross(at.z) && isAcross(goal.z));
    return isStraight ? goal : { x: 0, z: 0 };
  }

  function walk(foe: Foe, player: Player, seconds: number, tell: (one: Happening) => void) {
    const half = halfOf(foe, kinds);
    const { at } = foe;
    const goal = goalOf(foe, half, player.eye);
    const away = Math.hypot(player.eye.x - at.x, player.eye.z - at.z);
    const sees = canSee({ x: at.x, y: foe.height * 0.8, z: at.z }, player.eye);
    const isThere = Math.hypot(goal.x - at.x, goal.z - at.z) < 0.3 || (sees && away < NEAR + half);
    // Once it is there it turns to the player.
    const to = isThere ? player.eye : goal;
    const gap = turned(Math.atan2(at.x - to.x, at.z - to.z) - foe.turn);
    foe.turn = turned(foe.turn + within(gap, -TURNS * seconds, TURNS * seconds));
    if (!isThere && Math.abs(gap) < 0.6) {
      const far = PACE * Math.sqrt(foe.height / 1.75) * seconds;
      const isClear = (x: number, z: number) => hasRoom(x, z, half)
        && !foes.some((other) => other !== foe && other.state === 'walking' && Math.hypot(other.at.x - x, other.at.z - z) < Math.min(half + halfOf(other, kinds), Math.hypot(other.at.x - at.x, other.at.z - at.z)));
      const [x, z] = [at.x - Math.sin(foe.turn) * far, at.z - Math.cos(foe.turn) * far];
      const step = [[x, z], [x, at.z], [at.x, z]].find(([a, b]) => isClear(a, b));
      if (step) {
        foe.at = { x: step[0], y: 0, z: step[1] };
        const [before, after] = [foe.walked, foe.walked + far];
        foe.walked = after;
        if (Math.floor(before / strideOf(foe)) !== Math.floor(after / strideOf(foe))) tell({ kind: 'steps', foe });
      }
    }
    // It shoots only at what it sees, and more or less ahead of it.
    const isAimed = sees && Math.abs(turned(Math.atan2(at.x - player.eye.x, at.z - player.eye.z) - foe.turn)) < 0.9;
    if (foe.reload > AIMS || isAimed) foe.reload -= seconds;
    else foe.reload = AIMS;
    if (foe.reload > 0) return;
    foe.reload = between(RELOADS);
    const from = muzzleOf(foe, kinds);
    // At the chest, and not too well.
    const aim = [player.eye.x - from.x, player.eye.y - 0.35 - from.y, player.eye.z - from.z].map((v) => v + (rng() - 0.5) * 0.5);
    const long = Math.hypot(...aim);
    shots.push({ at: from, way: { x: aim[0] / long, y: aim[1] / long, z: aim[2] / long }, left: 6 });
    tell({ kind: 'shoots', foe });
  }

  function fly(shot: Shot, player: Player, seconds: number, tell: (one: Happening) => void) {
    // In short steps, so that it goes through nothing.
    for (let gone = 0; gone < seconds && shot.left > 0; gone += 0.02) {
      const far = SHOT_PACE * Math.min(0.02, seconds - gone);
      shot.at = { x: shot.at.x + shot.way.x * far, y: shot.at.y + shot.way.y * far, z: shot.at.z + shot.way.z * far };
      const { x, y, z } = shot.at;
      const { eye, floor } = player;
      if (Math.hypot(x - eye.x, y - within(y, floor, eye.y), z - eye.z) < HITS_WITHIN) {
        shot.left = 0;
        tell({ kind: 'hurts', at: shot.at });
      } else if (isSolid(x, y, z)) {
        shot.left = 0;
        tell({ kind: 'lands', at: shot.at });
      }
    }
    shot.left -= seconds;
  }

  return {
    foes: foes as readonly Foe[],
    shots: shots as readonly Shot[],
    pass(seconds: number, player: Player): Happening[] {
      const told: Happening[] = [];
      const tell = (one: Happening) => { told.push(one); };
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
    /** The first that a bolt would hit, and where along it: a little beside will do. */
    hitBy(from: Place, way: Place): { foe: Foe; far: number } | undefined {
      let best: { foe: Foe; far: number } | undefined;
      for (const foe of foes) {
        if (foe.state !== 'walking') continue;
        const [x, z] = [foe.at.x - from.x, foe.at.z - from.z];
        const flat = way.x * way.x + way.z * way.z;
        const far = flat > 1e-6 ? (x * way.x + z * way.z) / flat : 0;
        const beside = Math.hypot(x - way.x * far, z - way.z * far);
        const high = from.y + way.y * far;
        const reach = kinds[foe.kind].across * foe.height * 0.45 + 0.15;
        if (far > 0 && beside < reach && high > -0.2 && high < foe.height * 1.08 && far < (best?.far ?? Infinity)) best = { foe, far: Math.max(0.3, far - foe.height * 0.15) };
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
