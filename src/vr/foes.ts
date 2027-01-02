// The mechs that hunt the player through the labyrinth: where they come from, how they keep away and when they shoot, as plain
// numbers. In metres and seconds, with x east, y up and z south. A turn of 0 faces -z, and grows to the left, as a camera's does.
import { LABYRINTH } from '../maze/space';
import { WORKS as WORKS_SIZE } from '../endless/settings';
import { SIZES, spotBy, stepsBy, stepsFrom, type Place, type Works, type World } from '../maze/walking';
import type { Rng } from '../rng';

/** Seconds before the first comes. */
const FIRST = 8;
/** They come from this many steps off, of a metre and a half each, and are lost when they are further than the last. */
const COMES = [8, 26] as const;
const LOST = 44;
/** The same where there is a castle to come from, which may be a good way off. */
const LOST_OUTSIDE = 190;
/** In a second it goes through so many hundreds of spots. */
const LOOKS = 1100;
/** Seconds from one time that a mech looks for the player to the next. */
const LOOKS_IN = { near: 0.08, far: 0.14 };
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
  /** How far they shoot. */
  range: number;
  /** They come up to `far`, shooting as they come, and back away from whoever is nearer than `near`. */
  keeps: { near: number; far: number };
  /** How much faster they are while they are out of range. */
  hurries: number;
  /** Now and then they dash, for so long, and as high off the ground as they leap: seconds, and metres. */
  dashes?: { every: readonly [number, number]; for: number; leaps: number };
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
  gun: 'shells', volley: { many: 1, apart: 0 }, reload: [2.5, 4.5], error: 1, pace: 0.8, range: 22, keeps: { near: 10, far: 15 }, hurries: 1.9, strafes: false, most: 3, next: [3, 9], sends: 'any',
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

export interface FoeKind {
  /** Whether it goes on tracks: it does not leap. */
  isTracked?: boolean; /** How tall it is, against the player. */ tall: number; /** How broad, against its own height. */ across: number; /** Where it shoots from, against its height, as it faces -z. */ muzzle: readonly number[]; gun: 'shells' | 'minigun' }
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
  /** How many bolts have hit it already, and the seconds that it still reels from the last. */
  struck: number;
  reels: number;
  /** The machine that it came out of, if it did. */
  made?: string;
  /** The castle that it is at home in, if it came out of a machine or guards it from within: it is not left behind there, whichever side it is on. */
  home?: number;
  /** Seconds that it still makes way for others that it stands before. */
  urged: number;
  /** Seconds that it has been in pieces, and the way that the bolt went. */
  broken: number;
  blown: Place;
  /** How far below its place it still is, of those that climb up into a balcony, in metres. */
  below: number;
  /** Whether it stands guard high up on a castle, and does not leave its post; and whether that is in the rear, to shoot after the player. */
  isPosted: boolean;
  isRear: boolean;
  /** Whether it comes after the player from the castle behind them. */
  isHunting: boolean;
  /** Which castle's guard it is one of, if it is: another does not come for it. */
  castle?: number;
  /** Which castle it is the giant of: it waits in a hall there. */
  hall?: number;
  /** Which of the two factions of its castle it is of. */
  which: 0 | 1;
  /** Seconds until its next dash, and those left of this one; and how high it is in a leap. */
  rests: number;
  dash: number;
  hop: number;
  /** What it saw when it last looked, and when it looks again. */
  sees: boolean;
  canShoot: boolean;
  looksIn: number;
}
export interface Shot { kind: Exclude<Gun, 'minigun'> | 'bullet'; at: Place; /** Metres a second. */ way: Place; left: number; hue?: number }
export interface Player { /** Their eyes. */ eye: Place; /** The height of the floor that they stand on. */ floor: number; /** The way they look. */ look: Place }
export type Happening = { kind: 'steps' | 'shoots' | 'spins' | 'fires' ; foe: Foe } | { kind: 'lands' | 'pings' | 'bounces'; at: Place } | { kind: 'hurts'; at: Place; /** Somewhere on the side that it came from. */ from: Place };

const within = (value: number, least: number, most: number) => Math.min(Math.max(value, least), Math.max(least, most));
export const turned = (angle: number) => Math.atan2(Math.sin(angle), Math.cos(angle));
const flat = (a: Place, b: Place) => Math.hypot(a.x - b.x, a.z - b.z);

/** Half of what it takes up of the floor: its shoulders may reach over a little more. */
/** How many bolts one can take, by how tall its kind is against the player: up to each of these one more. */
const TAKES = [1.55, 2.15, 3, 4.5] as const;
export const takesOf = ({ tall }: Pick<FoeKind, 'tall'>): number => 1 + TAKES.filter((most) => tall >= most).length;
/** How much quicker than usual one is, so tall: the small ones hurry, and the giants take their time. */
const briskOf = (height: number) => 1.5 * (1.75 / height) ** 0.6;
/** Seconds that one stands still as a bolt hits it. */
export const REELS = 0.6;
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
  return { x: foe.at.x + x * cos + z * sin - out * sin, y: foe.at.y + up + foe.hop, z: foe.at.z + z * cos - x * sin - out * cos };
};

/** How far behind the player one is left for good, in metres. */
const LEFT_BEHIND = 18;
/** Those from the castle behind come so many steps from the player, this often, and are given up at so many metres. */
const HUNTS = { from: 14, to: 60, often: 0.35, far: 90 };
/** How many bolts a machine that mechs come out of can take, and how many steps from the player it is as it makes one. */
export const WORKS_TAKE = 3;
const OUT_OF = { from: 4, to: 185 };
/** The seconds from one that a machine makes to its next, for a faction that is as quick as most, and how many of its own it has about at once: fewer or more for a faction that comes in small or great numbers. */
const MAKES = { every: [2, 4], usual: 6, fewest: 2, most: 3, /** All of a castle's machines together. */ together: 9 } as const;
/** Up to this broad they have room on a balcony, from the middle to a side. */
const BALCONY = 1.5;
/** The giants in the halls of castles: of what size they are at least, and how near and far from the player they are put there. */
const GIANTS = { least: 2, from: 25, to: 110 };
/** Those who guard a castle: how near the player is when they take their posts, how far they shoot at least, and how fast they climb up. */
const GUARDS = { from: 9, shoots: 100, unseen: 20, climbs: 2.2 };
/** How many guard a castle: those that are left when the player has gone by shoot after them. Of a faction that comes in numbers there are more. */
const GARRISON = { usual: 5, many: 7 };
/** Out of its gates they come from as far as this, in steps, and as patrols from so far, where there is no gate near. */
const SORTIES = [5, 160] as const;
const PATROLS = [16, 80] as const;
/** Out of sight and further than so many steps they run, the faster the further they have to go, up to so many times as fast. */
const RUNS = { beyond: 8, each: 14, least: 1.5, most: 4 };
/** Nearer than this, in metres, they do not come even for that. */
const CLOSEST = 5;
/** Seconds that one makes way for those behind it. */
const MAKES_WAY = 1.5;
/** In the castle itself, so many steps from the player, at so much of the usual time from one to the next, and so many more at once. */
const WITHIN = { from: 6, to: 60, sooner: 0.55, more: 1 };
/** Those of a size over this seldom fit through a gate. If none does, they come from as far as this, in steps, and beyond so many metres it does not matter whether they are seen to come. */
const GATED = 2;
const MARCHES = [30, 180] as const;
const FAR_OFF = 110;
/** Metres that a shell is lobbed under a roof. */
const UNDER_ROOFS = 22;
/** So many times faster in a dash. */
const DASHES = 4.5;
/** Shots go faster where they have far to go, to be there within so many seconds; and those that are lobbed go up higher. */
const THERE_IN = { shells: 5, bombs: 4.5, bolts: 2.6, lance: 1.6, rockets: 4.5, orbs: 7, bullet: 2.2 } as const;
/** From further than this they aim more closely, in metres. */
const SURE_WITHIN = 30;

export function createFoes(rng: Rng, kinds: readonly FoeKind[], first: World = LABYRINTH) {
  let world = first;
  let waysAt: ((at: Place, which: 0 | 1) => Partial<Ways> | undefined) | undefined;
  const waysOf = (at: Place, which: 0 | 1): Ways => ({ ...USUAL_WAYS, ...waysAt?.(at, which) });
  /** How many of each castle's guard have been destroyed. */
  const felled = new Map<number, number>();
  const garrison = new Map<number, number>();
  /** The castles whose giants have been destroyed. */
  const slain = new Set<number>();
  /** The machines of each castle that have been seen to be there, and how many bolts have hit each. */
  const known = new Map<number, Set<string>>();
  const hits = new Map<string, number>();
  /** The one that has just let one out, until that has been told. */
  const madeBy: string[] = [];
  /** Seconds until each machine is done with its next. */
  const due = new Map<string, number>();
  const worksOf = (castle: number) => [...(known.get(castle) ?? [])].filter((key) => (hits.get(key) ?? 0) < WORKS_TAKE).length;
  const guardsOf = (castle: number) => Math.max(0, (garrison.get(castle) ?? GARRISON.usual) - (felled.get(castle) ?? 0));
  const between = ([least, most]: readonly [number, number]) => least + rng() * (most - least);
  const nowhere = () => ({ x: 0, y: 0, z: 0 });
  const foes: Foe[] = kinds.map((_, kind) => ({ ways: USUAL_WAYS, volley: 0, side: 1, kind, state: 'none', at: nowhere(), turn: 0, height: 1, walked: 0, reload: 0, heat: 0, spun: -1, aim: 0, up: 0, line: 0, from: 0, to: 0, struck: 0, reels: 0, urged: 0, broken: 0, blown: nowhere(), below: 0, isPosted: false, isRear: false, isHunting: false, which: 0, rests: 0, dash: 0, hop: 0, sees: false, canShoot: false, looksIn: 0 }));
  const shots: Shot[] = [];
  let next = FIRST;
  /** How far every spot is from the player, for each size of mech: worked out again as they move on, one size at a time. */
  const steps: Int16Array[] = [];
  let playerAt = -1;
  let sinceLooked = Infinity;
  let turnToLook = 0;
  /** The one that is being worked out now, a little in each picture, for none to take longer than the others. */
  let looking: ReturnType<typeof stepsBy> | undefined;

  function lookRound(seconds: number, { eye, floor }: Player) {
    sinceLooked += seconds;
    const most = world.defence ? LOST_OUTSIDE : LOST;
    if (steps.length < SIZES.length) looking = undefined;
    else if (looking) {
      for (let rests = Math.max(4, Math.ceil(seconds * LOOKS)); rests > 0; rests--) {
        const { done, value } = looking.next();
        if (!done) continue;
        steps[turnToLook] = value;
        turnToLook = (turnToLook + 1) % SIZES.length;
        looking = undefined;
        break;
      }
      return;
    } else if (sinceLooked < 0.15) return;
    sinceLooked = 0;
    playerAt = spotBy(world.spots, { x: eye.x, y: floor, z: eye.z });
    while (steps.length < SIZES.length) steps.push(stepsFrom(world.spots, playerAt, steps.length, most));
    looking = stepsBy(world.spots, playerAt, turnToLook, most);
  }

  function isSeen(at: Place, height: number, half: number, { eye, look }: Player): boolean {
    const isAhead = [-half, 0, half].some((aside) => Math.abs(turned(Math.atan2(at.x + aside - eye.x, at.z + aside - eye.z) - Math.atan2(look.x, look.z))) < SEEN_WITHIN);
    if (!isAhead || (world.isShut?.({ ...at, y: at.y + 0.3 }) && world.isShut({ ...at, y: at.y + height }))) return false;
    // From afar one look at its middle and one at its head will do.
    if (flat(at, eye) > 45) return [0.5, 0.95].some((part) => world.canSee(eye, { x: at.x, y: at.y + part * height, z: at.z }));
    return [0.1, 0.5, 0.95].some((part) => [-half, 0, half].some((x) => [-half, half].some((z) => world.canSee(eye, { x: at.x + x, y: at.y + part * height, z: at.z + z }))));
  }
  /** Nobody goes where another is, nor on to what is still rising. */
  const isTaken = (at: Place, half: number, but?: Foe) => !(world.isUpAt?.(at) ?? true) || foes.some((other) => other !== but && other.state === 'walking' && Math.abs(other.at.y - at.y) < 4
    && Math.min(flat(other.at, at), flat(world.spots[other.to], at)) < half + halfOf(other, kinds) + 0.2);

  /** One more mech: what there is to choose from, and how it is put somewhere. Nothing if all of them are about. */
  function another(player: Player) {
    const { eye } = player;
    const absent = foes.filter(({ state }) => state === 'none');
    const tallest = world.tallest?.(eye) ?? Infinity;
    const free = absent.filter(({ kind }) => kinds[kind].tall <= tallest).sort((a, b) => kinds[a.kind].tall - kinds[b.kind].tall);
    if (!free.length) return undefined;
    const which: 0 | 1 = rng() < 0.5 ? 0 : 1;
    /** One of those that a faction likes to send, and what room it needs. */
    const bodyOf = (foe: Foe) => {
      const height = kinds[foe.kind].tall * within(eye.y - player.floor + 0.12, 1.5, 2);
      return { foe, height, half: halfOf({ kind: foe.kind, height }, kinds), size: sizeOf({ kind: foe.kind, height }, kinds) };
    };
    const drawn = (ways: Ways, fitting: readonly Foe[]) => {
      // A faction with a gun of its own seldom sends a mech that has another.
      const isGunner = ({ kind }: Foe) => kinds[kind].gun === 'minigun';
      const liked = ways.sends === 'gunners' ? fitting.filter(isGunner) : ways.gun !== 'shells' && rng() < 0.85 ? fitting.filter((one) => !isGunner(one)) : fitting;
      const those = liked.length ? liked : fitting;
      const draw = ways.sends === 'small' ? rng() ** 2.5 : ways.sends === 'large' ? 1 - rng() ** 2.5 : rng();
      return bodyOf(those[Math.min(those.length - 1, Math.floor(draw * those.length))]);
    };
    function oneOf(ways: Ways): ReturnType<typeof bodyOf>;
    function oneOf(ways: Ways, fits: (size: number) => boolean): ReturnType<typeof bodyOf> | undefined;
    function oneOf(ways: Ways, fits?: (size: number) => boolean) {
      const fitting = fits ? free.filter((foe) => fits(bodyOf(foe).size)) : free;
      return fitting.length ? drawn(ways, fitting) : undefined;
    }
    const place = ({ foe, height }: { foe: Foe; height: number }, spot: number, more: Partial<Foe> = {}) => {
      const at = world.spots[spot];
      const turn = Math.atan2(at.x - eye.x, at.z - eye.z);
      const side = more.which ?? which;
      const own = waysOf(at, side);
      const below = more.below ?? 0;
      Object.assign(foe, { ways: own, which: side, struck: 0, reels: 0, urged: 0, made: undefined, home: undefined, volley: 0, side: rng() < 0.5 ? 1 : -1, state: 'walking', isPosted: false, isRear: false, isHunting: false, castle: undefined, hall: undefined, below, at: { x: at.x, y: at.y - below, z: at.z }, from: spot, to: spot, height, walked: 0, reload: between(own.reload), heat: 0, spun: -1, aim: turn, up: 0, broken: 0, turn, rests: own.dashes ? between(own.dashes.every) : 0, dash: 0, hop: 0, sees: false, canShoot: false, looksIn: 0 }, more);
      return own;
    };
    return { free, which, oneOf, place };
  }
  /** The castle that the player is in. */
  let inCastle: number | undefined;
  const pick = <T>(list: readonly T[]) => list[Math.floor(rng() * list.length)];

  /** Each machine of the castle that the player is in makes one after another, for as long as it works and fewer of its own than it likes are about. */
  function makeMore(seconds: number, player: Player) {
    const defence = world.works && world.defence?.(player.eye);
    inCastle = defence?.isInside ? defence.castle : undefined;
    if (!defence?.isInside || !steps.length) return;
    for (const { key, castle, mouth, most, which } of world.works!()) {
      if (castle !== defence.castle || (hits.get(key) ?? 0) >= WORKS_TAKE || most < 0) continue;
      const left = (due.get(key) ?? between(MAKES.every) / 2) - seconds;
      due.set(key, left);
      if (left > 0) continue;
      // It looks again soon, if it cannot be now.
      due.set(key, 0.5);
      const ways = waysOf(world.spots[mouth], which);
      const many = within(Math.round(ways.most), MAKES.fewest, MAKES.most);
      const far = steps[0][mouth];
      if (foes.filter(({ state, made, home }) => state === 'walking' && made !== undefined && home === castle).length >= MAKES.together) return;
      if (foes.filter(({ state, made }) => state === 'walking' && made === key).length >= many || far < OUT_OF.from || far > OUT_OF.to || isTaken(world.spots[mouth], 1.2)) continue;
      const more = another(player);
      if (!more) return;
      // Each lets out only such as find their way out from there, and to the player.
      const body = more.oneOf(ways, (size) => size <= most && steps[size][mouth] >= 0);
      if (!body) continue;
      more.place(body, mouth, { which, made: key, home: castle });
      madeBy.push(key);
      due.set(key, between(MAKES.every) * within((ways.next[0] + ways.next[1]) / 2 / MAKES.usual, 0.6, 1.4));
    }
  }

  function come(player: Player) {
    // It looks again soon, if there is nowhere this time.
    next = world.defence ? 0.4 : 0.3;
    const { eye } = player;
    const more = another(player);
    if (!more) return;
    const { free, which, oneOf } = more;
    const place = (...of: Parameters<typeof more.place>) => { next = between(more.place(...of).next) * (of[2]?.castle === undefined ? 1 : 0.4); };
    const defence = world.defence?.(eye);
    // A giant waits in one of the halls of a castle, the largest that has come yet and that finds room in one. It is there before the player is.
    for (const { castle, halls, isInside } of defence?.holds ?? []) {
      if (!halls.length || slain.has(castle) || foes.some((one) => one.state !== 'none' && one.hall === castle)) continue;
      const own = waysOf(world.spots[halls[0]], which);
      for (const foe of [...free].reverse().slice(0, 3)) {
        const height = kinds[foe.kind].tall * within(eye.y - player.floor + 0.12, 1.5, 2);
        const [size, half] = [sizeOf({ kind: foe.kind, height }, kinds), halfOf({ kind: foe.kind, height }, kinds)];
        if (size < GIANTS.least) break;
        for (let tries = 0; tries < 12; tries++) {
          const spot = pick(halls);
          const at = world.spots[spot];
          const far = flat(at, eye);
          if (at.size < size || far < GIANTS.from || far > GIANTS.to || (isInside && at.z > eye.z) || isTaken(at, half) || isSeen(at, height, half, player)) continue;
          return place({ foe, height }, spot, { hall: castle, ways: own });
        }
      }
    }
    // The guards of a castle keep to it, on its walls or on its upper floors.
    for (const { castle, posts, isInside } of defence?.holds ?? []) {
      if (!posts.length) continue;
      const own = waysOf(world.spots[pick(posts).spot], which);
      if (!garrison.has(castle)) garrison.set(castle, own.most > 4 ? GARRISON.many : GARRISON.usual);
      const about = foes.filter((one) => one.state === 'walking' && one.castle === castle).length;
      if (about >= Math.min(guardsOf(castle), Math.ceil(own.most / 2) + (isInside ? 1 : 0))) continue;
      const body = oneOf(own);
      const { height, half, size } = body;
      for (let tries = 0; tries < 12; tries++) {
        const { spot, isBalcony, isRear } = pick(posts);
        const at = world.spots[spot];
        const far = flat(at, eye);
        if (isInside) {
          if (at.size < size || far < 8 || far > 60 || steps[size][spot] < 0 || isTaken(at, half) || isSeen(at, height, half, player)) continue;
          return place(body, spot, { castle, home: castle });
        }
        if ((isBalcony ? half > BALCONY : at.size < size) || far < GUARDS.from || far > Math.max(own.range, GUARDS.shoots) || isTaken(at, half + 1) || !world.canSee({ ...at, y: at.y + 1.9 }, eye)) continue;
        if (!isSeen(at, height, half, player)) return place(body, spot, { castle, isPosted: true, isRear });
        if (isBalcony && far > GUARDS.unseen) return place(body, spot, { castle, isPosted: true, isRear, below: height + 0.3 });
      }
    }
    // As long as one of its machines works more keep coming, in the castle and after whoever has left it, until they are at the next.
    if (defence) for (const { key, castle } of world.works?.() ?? []) {
      if (!known.has(castle)) known.set(castle, new Set());
      known.get(castle)!.add(key);
    }
    const isWorking = defence !== undefined && (!known.get(defence.castle)?.size || worksOf(defence.castle) > 0);
    const home = defence?.gates.length ? world.spots[defence.gates[0]] : eye;
    const ways = waysOf(home, which);
    // Inside they come out of the machines alone, if it has any.
    if (defence?.isInside && worksOf(defence.castle) > 0) return;
    if (foes.filter(({ state, castle, hall }) => state !== 'none' && castle === undefined && hall === undefined).length >= ways.most + (defence?.isInside ? WITHIN.more : 0)) return;
    const body = oneOf(ways);
    const { height, half, size } = body;
    if (defence && !defence.isInside && worksOf(defence.castle) > 0 && rng() < HUNTS.often) {
      for (let tries = 0; tries < 40; tries++) {
        const spot = Math.floor(rng() * world.spots.length);
        const at = world.spots[spot];
        const far = steps[size][spot];
        if (far < HUNTS.from || far > HUNTS.to || at.size < size || at.z < eye.z + 12 || isTaken(at, half) || isSeen(at, height, half, player)) continue;
        return place(body, spot, { isHunting: true });
      }
    }
    if (defence && (!defence.isInside || isWorking)) {
      const near = defence.gates.filter((spot) => { const far = steps[size][spot]; return world.spots[spot].size >= size && (defence.isInside ? far >= WITHIN.from && far <= WITHIN.to : far >= SORTIES[0] && far <= SORTIES[1]); });
      for (let tries = 0; tries < 20 && near.length; tries++) {
        const spot = pick(near);
        const at = world.spots[spot];
        // At last from deep inside the hall, where it is dark.
        if (flat(at, eye) < 7 || isTaken(at, half) || ((defence.isInside || tries < 14 || flat(at, eye) < 22) && isSeen(at, height, half, player))) continue;
        place(body, spot);
        if (defence.isInside) next *= WITHIN.sooner;
        return;
      }
      // Right before the gates they come from further in.
    }
    // A giant is seen from far off, so it marches up from the distance.
    const isGiant = defence !== undefined && size > GATED;
    const [least, most] = isGiant ? MARCHES : defence ? PATROLS : COMES;
    for (let tries = 0; tries < 60; tries++) {
      const spot = Math.floor(rng() * world.spots.length);
      const at = world.spots[spot];
      const far = steps[size][spot];
      if (far < least || far > most || at.size < size || flat(at, eye) < 7 || !world.comesHere(at, eye) || (defence?.isInside && !isWorking && at.z > defence.end) || isTaken(at, half) || ((!isGiant || flat(at, eye) < FAR_OFF) && isSeen(at, height, half, player))) continue;
      return place(body, spot);
    }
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
      if (world.spots[spot].size < size || mine[spot] < 0) continue;
      if (isTaken(world.spots[spot], half, foe)) {
        // Whoever stands there and shoots is to go on or aside, for the others to come through.
        if (way === 'up' && mine[spot] < mine[foe.to]) for (const other of foes) if (other !== foe && other.state === 'walking' && !other.isPosted && Math.abs(other.at.y - world.spots[spot].y) < 4 && flat(other.at, world.spots[spot]) < half + halfOf(other, kinds) + 0.2) other.urged = MAKES_WAY;
        continue;
      }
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
    const isLeft = !foe.isPosted && foe.hall === undefined && !!world.defence && !(foe.home !== undefined && foe.home === inCastle) && !world.comesHere(foe.at, eye) && flat(foe.at, eye) > (foe.isHunting || foe.made ? HUNTS.far : LEFT_BEHIND);
    // A guard goes in again once the player is past its side of the castle.
    const isLost = foe.hall !== undefined ? foe.at.z > eye.z + GIANTS.to || flat(foe.at, eye) > 2 * GIANTS.to : foe.isPosted ? flat(foe.at, eye) > Math.max(foe.ways.range, GUARDS.shoots) + 15 || (foe.isRear ? foe.at.z < eye.z : foe.at.z > eye.z + 3) : steps[size][foe.to] < 0;
    if ((isLeft || isLost) && !isSeen(foe.at, foe.height, halfOf(foe, kinds), player)) {
      // The player has left it far behind, so that another may come.
      foe.state = 'none';
      return;
    }
    if (foe.reels > 0) {
      foe.reels = Math.max(0, foe.reels - seconds);
      return;
    }
    const away = flat(foe.at, eye);
    foe.looksIn -= seconds;
    if (foe.looksIn <= 0) {
      // Those far off look less often, for it takes the longer.
      foe.looksIn = away > 25 ? LOOKS_IN.far + 0.08 * rng() : LOOKS_IN.near + 0.03 * rng();
      const isShut = !foe.isPosted && world.isShut?.({ ...foe.at, y: foe.at.y + foe.height * 0.8 });
      foe.sees = !isShut && world.canSee({ x: foe.at.x, y: foe.at.y + (foe.isPosted ? Math.max(1.9, foe.height * 0.8) : foe.height * 0.8), z: foe.at.z }, eye);
      // It may see them over an edge that its gun is under, and then it comes on.
      foe.canShoot = foe.sees && world.canSee(muzzleOf(foe, kinds), { ...eye, y: eye.y - 0.4 });
    }
    const { sees } = foe;
    // What is lobbed far goes up high, and needs the sky above it.
    const isRoofed = away > UNDER_ROOFS && GUNS[foe.ways.gun === 'minigun' ? 'shells' : foe.ways.gun].falls && kinds[foe.kind].gun !== 'minigun' && !world.isUnderSky({ ...foe.at, y: foe.at.y + foe.height });
    const reach = isRoofed ? UNDER_ROOFS : foe.isPosted ? Math.max(foe.ways.range, GUARDS.shoots) : foe.ways.range;
    const canShoot = foe.canShoot && away <= reach;
    const isFiring = foe.spun > SPINS;
    const { keeps, strafes, pace, dashes } = foe.ways;
    if (dashes && !foe.isPosted) {
      if (foe.dash > 0) foe.dash = Math.max(0, foe.dash - seconds);
      else if (sees && away < 2 * reach && (foe.rests -= seconds) <= 0) {
        foe.dash = dashes.for;
        foe.rests = between(dashes.every);
        foe.side = rng() < 0.5 ? 1 : -1;
      }
      const part = 1 - foe.dash / dashes.for;
      foe.hop = dashes.leaps && !kinds[foe.kind].isTracked && world.isUnderSky({ ...foe.at, y: foe.at.y + foe.height }) ? dashes.leaps * 4 * part * (1 - part) : 0;
    }
    foe.urged = Math.max(0, foe.urged - seconds);
    const isUrged = foe.urged > 0 && foe.hall === undefined;
    const way = foe.isPosted ? undefined : isUrged ? (away > CLOSEST ? 'up' : 'round') : sees && away < keeps.near ? 'back' : !canShoot || away > keeps.far ? 'up' : strafes || foe.dash > 0 ? 'round' : undefined;
    let isBacking = false;
    // Whoever aims a lance stands still for it.
    const isAiming = foe.ways.gun === 'lance' && foe.heat > 0;
    if (foe.from === foe.to && way && !isFiring && !isAiming) {
      foe.to = choose(foe, way, player);
      if (way === 'round' && foe.to === foe.from) foe.side = foe.side > 0 ? -1 : 1;
    }
    const toGo = steps[size][foe.to] - RUNS.beyond;
    const runs = world.defence && !sees && foe.hall === undefined && toGo > 0 ? within(toGo / RUNS.each, RUNS.least, RUNS.most) : 1;
    const goal = world.spots[foe.to];
    const left = flat(goal, foe.at);
    const ahead = Math.atan2(foe.at.x - goal.x, foe.at.z - goal.z);
    // It keeps its face to whoever it sees, and walks backwards or sideways if it must.
    const wanted = sees || left < 0.01 ? Math.atan2(foe.at.x - eye.x, foe.at.z - eye.z) : ahead;
    const isGunner = kinds[foe.kind].gun === 'minigun';
    const most = (isGunner && foe.spun >= 0 ? GUN_TURNS : TURNS * Math.max(1, briskOf(foe.height)) * runs) * seconds;
    const gap = turned(wanted - foe.turn);
    foe.turn = turned(foe.turn + within(gap, -most, most));
    if (left > 0.01) {
      isBacking = Math.abs(turned(ahead - foe.turn)) > Math.PI / 2;
      // Out of sight it turns first, and does not slide along.
      if (sees || Math.abs(gap) < 0.7) {
        const far = Math.min(left, pace * briskOf(foe.height) * (foe.dash > 0 ? DASHES : isFiring ? 0.35 : Math.max(runs, world.defence && away > reach ? foe.ways.hurries : 1)) * seconds);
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
    const far = flat(from, eye);
    // What has far to go goes faster, and is aimed more closely.
    const quick = Math.max(1, far / (pace * THERE_IN[gun]));
    const sure = Math.min(1, (SURE_WITHIN / Math.max(1, far)) ** 0.8);
    const isFan = ways.volley.apart === 0;
    const many = isFan ? foe.volley : 1;
    for (let k = 0; k < many; k++) {
      const shot: Shot = { kind: gun, at: { ...from }, way: { x: 0, y: 0, z: 0 }, left: lasts, hue: ways.hue };
      if (falls) {
        // At the player's feet, where they are now: whoever walks on is not there when it lands.
        const wide = 0.8 * ways.error + (many > 1 ? 1.5 : 0);
        const to = { x: eye.x + (rng() - 0.5) * wide, y: floor + 0.5, z: eye.z + (rng() - 0.5) * wide };
        const time = within(flat(from, to) / pace, 0.9, Math.min(THERE_IN[gun === 'bombs' ? 'bombs' : 'shells'], 2.6 + Math.max(0, far - 20) * 0.03));
        shot.left = Math.max(lasts, time + 1.2);
        shot.way = { x: (to.x - from.x) / time, y: (to.y - from.y) / time + (falls * time) / 2, z: (to.z - from.z) / time };
      } else {
        const turn = foe.line + (rng() - 0.5) * 2 * strays * sure * ways.error + (k - (many - 1) / 2) * FAN * sure;
        const rise = foe.up + (rng() - 0.5) * strays * sure * ways.error;
        const fast = pace * quick;
        shot.way = { x: -Math.sin(turn) * Math.cos(rise) * fast, y: Math.sin(rise) * fast, z: -Math.cos(turn) * Math.cos(rise) * fast };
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
      if (sees) foe.reload -= seconds;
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
      const far = flat(from, eye);
      const fast = Math.max(BULLET_PACE, far / THERE_IN.bullet);
      const wide = foe.ways.error * Math.min(1, (SURE_WITHIN / Math.max(1, far)) ** 0.8);
      for (let k = 0; k < many; k++) {
        const [turn, rise] = [foe.aim + (rng() - 0.5) * 0.05 * wide, foe.up + (rng() - 0.5) * 0.04 * wide];
        shots.push({ kind: 'bullet', at: { ...from }, way: { x: -Math.sin(turn) * Math.cos(rise) * fast, y: Math.sin(rise) * fast, z: -Math.cos(turn) * Math.cos(rise) * fast }, left: 3.5, hue: foe.ways.hue });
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
    const each = Math.min(0.02, 0.25 / Math.max(1, Math.hypot(shot.way.x, shot.way.y, shot.way.z)));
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
      if (hits || (blast && farOf() < blast)) tell({ kind: 'hurts', at: shot.at, from: hits ? { x: x - shot.way.x, y: y - shot.way.y, z: z - shot.way.z } : shot.at });
      else if (!blast) tell({ kind: 'pings', at: shot.at });
    }
    if (shot.left <= 0) return;
    shot.left -= seconds;
    // Its time is up in the air: what can burst does.
    if (shot.left <= 0 && blast) {
      tell({ kind: 'lands', at: shot.at });
      if (farOf() < blast) tell({ kind: 'hurts', at: shot.at, from: shot.at });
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
      makeMore(seconds, player);
      for (const foe of foes) {
        if (foe.state === 'walking') walk(foe, player, seconds, tell);
        else if (foe.state === 'broken' && (foe.broken += seconds) > FALLS_APART) foe.state = 'none';
      }
      for (const shot of shots) fly(shot, player, seconds, tell);
      for (let k = shots.length - 1; k >= 0; k--) if (shots[k].left <= 0) shots.splice(k, 1);
      return told;
    },
    /** Takes them to another world, and sends away those that were about. */
    enter(next: World, ways?: (at: Place, which: 0 | 1) => Partial<Ways> | undefined) {
      world = next;
      waysAt = ways;
      felled.clear();
      garrison.clear();
      slain.clear();
      known.clear();
      hits.clear();
      due.clear();
      this.clear();
      steps.length = 0;
      sinceLooked = Infinity;
    },
    /** Those that stand where nothing is any more are gone too. */
    forget() {
      for (const foe of foes) if (foe.state === 'walking' && (world.spots[foe.to].size < -1 || world.spots[foe.from].size < -1)) foe.state = 'none';
      // Their numbers go to others, which nobody has been to yet.
      for (const own of steps) for (let k = 0; k < own.length; k++) if (world.spots[k].size < -1) own[k] = -1;
      looking = undefined;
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
        const high = from.y + way.y * far - foe.at.y - foe.hop;
        // From far off a hand shakes more.
        const reach = kinds[foe.kind].across * foe.height * 0.45 + 0.15 + 0.012 * Math.min(110, Math.max(0, far));
        if (far > 0 && beside < reach && high > -0.3 && high < foe.height * 1.08 + 0.1 && far < (best?.far ?? Infinity)) best = { foe, far: Math.max(0.3, far - foe.height * 0.15) };
      }
      return best;
    },
    /** How many of a castle's guard are left. */
    guardsOf,
    /** How many of a castle's machines still work, as far as is known, and how much of one is left, from 1 to 0. */
    worksOf,
    leftOf: (key: string) => 1 - Math.min(1, (hits.get(key) ?? 0) / WORKS_TAKE),
    /** Which machine has let a mech out since this was last asked. */
    takeMade: () => madeBy.shift(),
    /** The first machine that still works and that a bolt would hit, and how far along it. */
    worksHitBy(from: Place, way: Place): { works: Works; far: number } | undefined {
      let best: { works: Works; far: number } | undefined;
      for (const works of world.works?.() ?? []) {
        if ((hits.get(works.key) ?? 0) >= WORKS_TAKE) continue;
        const [w, d] = Math.abs(Math.sin(works.turn)) > 0.5 ? [WORKS_SIZE.deep, WORKS_SIZE.wide] : [WORKS_SIZE.wide, WORKS_SIZE.deep];
        let [near, far] = [0.01, Infinity];
        for (const [p, v, least, most] of [[from.x, way.x, works.at.x - w / 2, works.at.x + w / 2], [from.z, way.z, works.at.z - d / 2, works.at.z + d / 2], [from.y, way.y, works.at.y, works.at.y + WORKS_SIZE.high]]) {
          if (Math.abs(v) < 1e-6) { if (p < least || p > most) near = Infinity; continue; }
          near = Math.max(near, Math.min((least - p) / v, (most - p) / v));
          far = Math.min(far, Math.max((least - p) / v, (most - p) / v));
        }
        if (near <= far && near < (best?.far ?? Infinity)) best = { works, far: near };
      }
      return best;
    },
    /** Whether that was the last that it could take. */
    hitWorks({ key, castle }: Works): boolean {
      if (!known.has(castle)) known.set(castle, new Set());
      known.get(castle)!.add(key);
      hits.set(key, (hits.get(key) ?? 0) + 1);
      return hits.get(key) === WORKS_TAKE;
    },
    /** A bolt hits one that walks. Whether that was the last that it could take: then it is to be broken up. What it was about to shoot it does not. */
    hit(foe: Foe): boolean {
      foe.struck++;
      Object.assign(foe, { reels: REELS, heat: 0, volley: 0, spun: -1, reload: Math.max(foe.reload, 1) });
      return foe.struck >= takesOf(kinds[foe.kind]);
    },
    breakUp(foe: Foe, blown: Place) {
      if (foe.hall !== undefined) slain.add(foe.hall);
      if (foe.castle !== undefined && foe.state === 'walking') felled.set(foe.castle, (felled.get(foe.castle) ?? 0) + 1);
      Object.assign(foe, { state: 'broken', broken: 0, blown });
    },
  };
}
export type Foes = ReturnType<typeof createFoes>;

/** How far it goes with each step. */
export const strideOf = (foe: Pick<Foe, 'height'>): number => foe.height * 0.3;
