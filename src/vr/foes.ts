// The mechs that hunt the player through the labyrinth: where they come from, how they keep away and when they shoot, as plain
// numbers. In metres and seconds, with x east, y up and z south. A turn of 0 faces -z, and grows to the left, as a camera's does.
import { LABYRINTH } from '../maze/space';
import { SIZES, spotBy, stepsFrom, type Place, type World } from '../maze/walking';
import type { Rng } from '../rng';

export const MOST_FOES = 3;
/** Seconds before the first comes, and from then on between one and the next. */
const FIRST = 8;
const NEXT = [3, 9] as const;
/** They come from this many steps off, of a metre and a half each, and are lost when they are further than the last. */
const COMES = [8, 26] as const;
const LOST = 44;
/** Nobody sees this far round from where they look, in a headset either. */
const SEEN_WITHIN = (75 * Math.PI) / 180;
/** They come up to `far`, and back away from whoever is nearer than `near`. */
const KEEPS = { near: 10, far: 15 };
/** Metres a second for one as tall as the player, and turns in a second. */
const PACE = 0.8;
const TURNS = 0.9;

/** Seconds between shells, those that a gun glows before one, and what pulls a shell down: less than in life, so that it can be seen to come. */
const RELOADS = [2.5, 4.5] as const;
export const AIMS = 0.9;
const FALLS = 5;
const SHELL_PACE = 7.5;
/** How near to where a shell lands is too near. */
const BLAST = 1.7;
/** Seconds that a minigun takes to spin up, those that it fires for, those that it rests, and how fast it comes round in a second. */
export const SPINS = 1.8;
const FIRES = 3;
const RESTS = [2, 3.5] as const;
const GUN_TURNS = 0.42;
const EACH = 0.1;
const BULLET_PACE = 20;
/** How near to the player's middle line a shot has to pass. */
const HITS_WITHIN = 0.3;
/** Seconds that one lies in pieces. */
export const FALLS_APART = 1.8;

export interface FoeKind { /** How tall it is, against the player. */ tall: number; /** How broad, against its own height. */ across: number; /** Where it shoots from, against its height, as it faces -z. */ muzzle: readonly number[]; gun: 'shells' | 'minigun' }
export interface Foe {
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
  /** The spots that it walks between. */
  from: number;
  to: number;
  /** Seconds that it has been in pieces, and the way that the bolt went. */
  broken: number;
  blown: Place;
  /** How far it has still to fall, of those that drop out of the sky, in metres. */
  drop: number;
}
export interface Shot { kind: 'shell' | 'bullet'; at: Place; /** Metres a second. */ way: Place; left: number }
export interface Player { /** Their eyes. */ eye: Place; /** The height of the floor that they stand on. */ floor: number; /** The way they look. */ look: Place }
export type Happening = { kind: 'steps' | 'shoots' | 'spins' | 'fires' | 'touches down'; foe: Foe } | { kind: 'lands' | 'pings' | 'hurts'; at: Place };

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
  return { x: foe.at.x + x * cos + z * sin, y: foe.at.y + y, z: foe.at.z + z * cos - x * sin };
};

/** From how high they drop, and how fast, in metres; and how far behind the player one is left for good. */
const DROPS = 45;
const DROP_PACE = 22;
const LEFT_BEHIND = 18;

export function createFoes(rng: Rng, kinds: readonly FoeKind[], first: World = LABYRINTH) {
  let world = first;
  const between = ([least, most]: readonly [number, number]) => least + rng() * (most - least);
  const nowhere = () => ({ x: 0, y: 0, z: 0 });
  // Of each kind one, of which three at the most are about.
  const foes: Foe[] = kinds.map((_, kind) => ({ kind, state: 'none', at: nowhere(), turn: 0, height: 1, walked: 0, reload: 0, heat: 0, spun: -1, aim: 0, up: 0, from: 0, to: 0, broken: 0, blown: nowhere(), drop: 0 }));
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
    while (steps.length < SIZES.length) steps.push(stepsFrom(world.spots, playerAt, steps.length, LOST));
    steps[turnToLook] = stepsFrom(world.spots, playerAt, turnToLook, LOST);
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
    if (!absent.length || foes.length - absent.length >= MOST_FOES) return;
    const tallest = world.tallest?.(player.eye) ?? Infinity;
    const free = absent.filter(({ kind }) => kinds[kind].tall <= tallest);
    if (!free.length) return;
    const foe = free[Math.floor(rng() * free.length)];
    const height = kinds[foe.kind].tall * within(player.eye.y - player.floor + 0.12, 1.5, 2);
    const half = halfOf({ kind: foe.kind, height }, kinds);
    const size = sizeOf({ kind: foe.kind, height }, kinds);
    for (let tries = 0; tries < 60; tries++) {
      const spot = Math.floor(rng() * world.spots.length);
      const at = world.spots[spot];
      const far = steps[size][spot];
      if (far < COMES[0] || far > COMES[1] || at.size < size || flat(at, player.eye) < 7 || !world.comesHere(at, player.eye) || isTaken(at, half)) continue;
      const isWatched = isSeen(at, height, half, player);
      if (isWatched && !(world.isOpen && world.isUnderSky(at))) continue;
      const drop = isWatched ? DROPS : 0;
      const turn = Math.atan2(at.x - player.eye.x, at.z - player.eye.z);
      Object.assign(foe, { state: 'walking', drop, at: { x: at.x, y: at.y + drop, z: at.z }, from: spot, to: spot, height, walked: 0, reload: between(RELOADS), heat: 0, spun: -1, aim: turn, up: 0, broken: 0, turn });
      next = between(NEXT);
      return;
    }
    // Nowhere this time: it looks again soon.
    next = 0.3;
  }

  /** The next spot to walk to, towards the player or away, or none that is better than here. */
  function choose(foe: Foe, way: 'up' | 'back', player: Player): number {
    const size = sizeOf(foe, kinds);
    const mine = steps[size];
    const half = halfOf(foe, kinds);
    const worth = (spot: number) => {
      const far = flat(world.spots[spot], player.eye);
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
    if (foe.drop > 0) {
      foe.drop = Math.max(0, foe.drop - DROP_PACE * seconds);
      foe.at = { ...foe.at, y: world.spots[foe.to].y + foe.drop };
      if (!foe.drop) tell({ kind: 'touches down', foe });
      return;
    }
    const isLeft = world.isOpen && !world.comesHere(foe.at, eye) && flat(foe.at, eye) > LEFT_BEHIND;
    if ((isLeft || steps[size][foe.to] < 0) && !isSeen(foe.at, foe.height, halfOf(foe, kinds), player)) {
      // The player has left it far behind, so that another may come.
      foe.state = 'none';
      return;
    }
    const away = flat(foe.at, eye);
    const sees = world.canSee({ x: foe.at.x, y: foe.at.y + foe.height * 0.8, z: foe.at.z }, eye);
    // It may see them over an edge that its gun is under, and then it comes on.
    const canShoot = sees && world.canSee(muzzleOf(foe, kinds), { ...eye, y: eye.y - 0.4 });
    const isFiring = foe.spun > SPINS;
    const way = sees && away < KEEPS.near ? 'back' : !canShoot || away > KEEPS.far ? 'up' : undefined;
    let isBacking = false;
    if (foe.from === foe.to && way && !isFiring) foe.to = choose(foe, way, player);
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
        const far = Math.min(left, PACE * Math.sqrt(foe.height / 1.75) * (isFiring ? 0.35 : 1) * seconds);
        const part = far / left;
        foe.at = { x: foe.at.x + (goal.x - foe.at.x) * part, y: foe.at.y + (goal.y - foe.at.y) * part, z: foe.at.z + (goal.z - foe.at.z) * part };
        const before = Math.floor(foe.walked / strideOf(foe));
        foe.walked += isBacking ? -far : far;
        if (before !== Math.floor(foe.walked / strideOf(foe))) tell({ kind: 'steps', foe });
      }
    } else foe.from = foe.to;
    (isGunner ? spray : lob)(foe, player, canShoot, seconds, tell);
  }

  function lob(foe: Foe, { eye, floor }: Player, sees: boolean, seconds: number, tell: (one: Happening) => void) {
    foe.aim = foe.turn;
    const isAimed = sees && Math.abs(turned(Math.atan2(foe.at.x - eye.x, foe.at.z - eye.z) - foe.turn)) < 0.6;
    if (foe.reload > AIMS || isAimed) foe.reload -= seconds;
    else foe.reload = AIMS;
    foe.heat = within(1 - foe.reload / AIMS, 0, 1);
    if (foe.reload > 0) return;
    foe.reload = between(RELOADS);
    const at = muzzleOf(foe, kinds);
    // At the player's feet, where they are now: whoever walks on is not there when it lands.
    const to = { x: eye.x + (rng() - 0.5) * 0.8, y: floor + 0.5, z: eye.z + (rng() - 0.5) * 0.8 };
    const time = within(flat(at, to) / SHELL_PACE, 0.9, 2.6);
    shots.push({ kind: 'shell', at, way: { x: (to.x - at.x) / time, y: (to.y - at.y) / time + (FALLS * time) / 2, z: (to.z - at.z) / time }, left: 8 });
    tell({ kind: 'shoots', foe });
  }

  function spray(foe: Foe, { eye }: Player, sees: boolean, seconds: number, tell: (one: Happening) => void) {
    foe.aim = foe.turn;
    if (foe.spun < 0) {
      foe.heat = Math.max(0, foe.heat - seconds);
      if (sees && flat(foe.at, eye) < KEEPS.far + 6) foe.reload -= seconds;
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
        const [turn, rise] = [foe.aim + (rng() - 0.5) * 0.05, foe.up + (rng() - 0.5) * 0.04];
        shots.push({ kind: 'bullet', at: { ...from }, way: { x: -Math.sin(turn) * Math.cos(rise) * BULLET_PACE, y: Math.sin(rise) * BULLET_PACE, z: -Math.cos(turn) * Math.cos(rise) * BULLET_PACE }, left: 3 });
      }
      if (many) tell({ kind: 'fires', foe });
    }
    if (foe.spun > SPINS + FIRES) {
      foe.spun = -1;
      foe.reload = between(RESTS);
    }
  }

  function fly(shot: Shot, { eye, floor }: Player, seconds: number, tell: (one: Happening) => void) {
    // In short steps, so that it goes through nothing.
    const isShell = shot.kind === 'shell';
    const each = isShell ? 0.02 : 0.012;
    const beside = (y: number) => y - within(y, floor, eye.y);
    for (let gone = 0; gone < seconds && shot.left > 0; gone += each) {
      const time = Math.min(each, seconds - gone);
      if (isShell) shot.way = { ...shot.way, y: shot.way.y - FALLS * time };
      shot.at = { x: shot.at.x + shot.way.x * time, y: shot.at.y + shot.way.y * time, z: shot.at.z + shot.way.z * time };
      const { x, y, z } = shot.at;
      const near = Math.hypot(x - eye.x, beside(y), z - eye.z);
      const hits = near < HITS_WITHIN + (isShell ? 0.1 : 0);
      if (!hits && !world.isSolid(x, y, z)) continue;
      shot.left = 0;
      if (isShell) tell({ kind: 'lands', at: shot.at });
      if (hits || (isShell && near < BLAST)) tell({ kind: 'hurts', at: shot.at });
      else if (!isShell) tell({ kind: 'pings', at: shot.at });
    }
    shot.left -= seconds;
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
    enter(next: World) {
      world = next;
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
      next = NEXT[0];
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
