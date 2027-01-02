// What is seen, heard and felt of the lightning: a hand that points at a cloud draws it out, and one that points anywhere else lets it
// go there.
import * as THREE from 'three';
import { COSTS, createChamber, TOGETHER, type Came, type SentryKind } from './chamber';
import { aimOf } from './desk';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { createRng, type Rng } from '../rng';
import { METRES_PER_UNIT, metres } from '../scale';
import { createArcs } from './arcs';
import { createClouds, sizeAt, type Cloud, type Gap, type Spot } from './clouds';
import type { Glows } from './glows';
import { createLeap, isDownwards, LEAP_COSTS, type Leapt } from './leap';
import { createShard, HAND_TIP, type Shard } from './shards';
import type { SentriesShown } from './sentriesShown';
import type { Sounds } from './sounds';

/** A brilliant white, with only a breath of blue in the glow round it. */
const LIGHTNING = new THREE.Color(0xeef4ff);
/** What blooms round it is a little bluer. */
export const BLOOM = new THREE.Color(0.55, 0.72, 1);
/** The most bolts that anybody can hold, with all the runes there are for it. */
export const MOST_BOLTS = 40;
/** Seconds that a bolt let go is seen, and the least from one to the next: a light must never flash more than three times a second. */
const SHOT = 0.35;
const BETWEEN_SHOTS = 0.45;
/** How far the lightning of a jump goes, in metres. */
const LEAPS = 14;
/** A sentry goes so many times as fast as the hands that throw it, and no faster than this, in metres a second; and with a key, so fast ahead and up. */
const THROWS = { times: 1.8, most: 17, ahead: 9, up: 2.5 };
/** Seconds over which the pace of the hands is taken. */
const PACED = 0.09;
/** How fast the light of a bolt falls off: a little slower than in life, or only the nearest stones would show it. */
const FALLS = 1.4;
/** Clouds that pour at once are each drawn with three arcs, for as many as this: nobody presses faster. */
const POURS = 10;
/** Seconds from one cloud that pours by itself to the next. */
const HARVESTS = 1.2;
/** The arcs that there can be at once. */
const ARCS = { left: [0, 4], right: [4, 8], shot: [8, 10], struck: [10, 16], teased: [16, 26], pouring: [26, 26 + POURS * 3], held: [26 + POURS * 3, 26 + POURS * 3 + MOST_BOLTS] } as const;
const MOST_ARCS = ARCS.held[1];

/** How many shapes of clouds there are, from the plainest to those with the most to them: the larger a cloud, the later in the row its own is. */
const SHAPES = 15;
/** How many of these may do for any one size. */
const ALIKE = 6;
/**
 * A clump of balls whose edges fade, so that together they look soft. It is one heap after another along a line that bends, each highest in
 * its middle, and all of them flat below. It is a unit long from its middle to an end. `grand` goes from 0 to 1.
 */
function cloudGeometry(rng: Rng, grand: number): THREE.BufferGeometry {
  const between = (least: number, most: number) => least + rng() * (most - least);
  const [heaps, broad, tall, bend] = [1 + Math.floor(between(0.3, 1.6) + 2.4 * grand), between(0.3, 0.85), between(0.35, 0.75), between(-0.5, 0.5)];
  const balls: { x: number; y: number; z: number; r: number }[] = [];
  for (let h = 0; h < heaps; h++) {
    const along = heaps > 1 ? (h / (heaps - 1)) * 2 - 1 : 0;
    const big = between(0.55, 1) * (1 - 0.3 * Math.abs(along));
    const many = 4 + Math.floor(between(0, 3) + 2 * grand);
    for (let k = 0; k < many; k++) {
      const [round, out] = [k * 2.4 + between(0, 0.9), big * (k ? between(0.35, 0.8) : 0)];
      const r = big * between(0.34, 0.52) * (k ? 1 : 1.25);
      balls.push({
        x: along * 0.36 * heaps + Math.cos(round) * out * 0.9, z: bend * (along * along - 0.5) + Math.sin(round) * out * broad,
        // On one level below, and heaped up in the middle.
        y: r * 0.55 + tall * Math.max(0, big - out) * between(0.3, 0.9), r,
      });
    }
  }
  const [long, high] = [Math.max(...balls.map(({ x, z, r }) => Math.hypot(x, z) + r)), Math.max(...balls.map(({ y, r }) => y + r))];
  const s = metres(1) / long;
  return mergeGeometries(balls.map(({ x, y, z, r }) => new THREE.IcosahedronGeometry(r * s, 1).translate(x * s, (y - high / 2) * s, z * s)));
}

export const cloudMaterial = () => new THREE.ShaderMaterial({
  uniforms: { daylight: { value: 1 }, lit: { value: 0 }, there: { value: 0 }, glow: { value: LIGHTNING } },
  transparent: true,
  depthWrite: false,
  vertexShader: `
    varying vec3 facing, fromEye;
    void main() {
      vec4 world = modelMatrix * vec4(position, 1.0);
      facing = mat3(modelMatrix) * normal;
      fromEye = world.xyz - cameraPosition;
      gl_Position = projectionMatrix * viewMatrix * world;
    }`,
  fragmentShader: `
    uniform float daylight, lit, there;
    uniform vec3 glow;
    varying vec3 facing, fromEye;
    void main() {
      vec3 n = normalize(facing);
      float square = max(dot(n, -normalize(fromEye)), 0.0);
      vec3 colour = mix(vec3(0.3, 0.32, 0.4), vec3(0.85, 0.85, 0.9), 0.5 + 0.5 * n.y) * daylight + glow * glow * lit * (1.5 + 3.0 * square);
      gl_FragColor = vec4(colour, there * (0.55 + 0.25 * min(lit, 1.0)) * square * square);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }`,
});

interface Hand {
  pointer: THREE.Object3D;
  grip: THREE.Object3D;
  shard: Shard;
  side: XRHandedness;
  gamepad?: Gamepad;
  /** Whether its trigger has been held since it drew on a cloud: then it draws on each that it comes to point at. */
  isSweeping?: boolean;
}

export interface Storm {
  object: THREE.Object3D;
  /** Puts a crystal in what is seen of a hand, its `grip`, and lets its trigger work. */
  arm(pointer: THREE.Object3D, grip: THREE.Object3D): void;
  /** As the player has gone limp, their hands do nothing. */
  limp(isLimp: boolean): void;
  /** Lets go of what is charged, and pays back what was not used. */
  dropLeap(): void;
  /** Gives them bolts. */
  give(many: number): void;
  /** Moves everything on. `daylight` is how bright it is in here, from 0 to 1, and `unit` how long Three.js takes a grid unit to be. */
  draw(seconds: number, daylight: number, unit: number): void;
  clouds: readonly Cloud[];
  /** Puts a cloud somewhere, or right beside it, so high over the floor. In metres. */
  put(at: Spot, high: number): void;
  /** Sends all clouds away. */
  clear(): void;
  /** While it is still, the hands do nothing to it. */
  hold(still: boolean): void;
  /** Shakes both hands, as the player is hit. */
  shake(): void;
  /** Shakes one of them, if the headset can. */
  buzz(hand: number, strength: number, ms: number): void;
  /** Lights up what is about a place, in grid units, with the lamp of the bolts, for one picture. */
  shine(at: THREE.Vector3, bright: number): void;
  /** How many bolts are held. */
  power(): number;
  /** Makes a sentry without the hands' gesture, turns it into another, or takes it back. A trigger throws it. */
  make(kind: SentryKind): void;
  /** The key for a thunder jump goes down, or up. */
  jump(isDown: boolean): void;
  /** Gives back what a sentry cost. */
  refund(): void;
}

export interface StormParts {
  /** Thinks of a place for a cloud. */
  placeOne: (others: readonly Gap[]) => Gap | undefined;
  /** A place for one that is needed, if there is none in the sky to be seen, where there should be. */
  placeNeeded: (here: readonly Gap[], others: readonly Gap[]) => Gap | undefined;
  /** Whether there is room for one here. */
  isClear(at: Gap): boolean;
  /** Hears where a cloud is taken from. */
  taken(at: Spot): void;
  /** Whether a cloud is too far off to be of use. */
  isLost(cloud: Cloud): boolean;
  /** Whether a hand can see a cloud there, and what a bolt would strike, in metres. */
  canSee(from: Spot, to: Spot): boolean;
  strikes(from: Spot, way: Spot): { far: number; facing: Spot } | undefined;
  glows: Glows;
  sounds: Sounds;
  /** Whether a bolt hits something that moves, nearer than `farthest`: then where. */
  strike(from: THREE.Vector3, way: THREE.Vector3, farthest: number): THREE.Vector3 | undefined;
  /** Whether a hand points at something to shoot, rather than at a cloud beyond it. */
  isAimedAt(from: THREE.Vector3, way: THREE.Vector3): boolean;
  sentries: Pick<SentriesShown, 'hold' | 'throwOne'>;
  head: THREE.Object3D;
  /** Hears that there are too few bolts for a sentry, or for a jump. */
  tooFew(wanted: 'sentry' | 'jump'): void;
  /** How many bolts the player can hold, and from how far off clouds pour into them by themselves, in metres. */
  carries(): number;
  reaches(): number;
  /** Whether a trigger that is pulled, or let go, is for something else: then a hand does nothing with it. */
  isTaken(hand: number, isDown: boolean): boolean;
  /** Whether a thunder jump can be made now. */
  mayLeap(): boolean;
  /** Hears of one, where the hands point that made it: none if it was a key. It is told as `isSecond` if the other hand had gone before. */
  leapt(ways: readonly THREE.Vector3[], strength: number, by: 'both' | 'one' | 'key', isSecond: boolean, hand: number): void;
}

export function createStorm({ placeOne, placeNeeded, isClear, taken, isLost, canSee, strikes, glows, sounds, strike, isAimedAt, sentries, head, tooFew, carries, reaches, isTaken, mayLeap, leapt }: StormParts): Storm {
  const object = new THREE.Group();
  const sky = createClouds(Math.random, placeOne, placeNeeded);
  const own = createRng(5);
  const shapes = Array.from({ length: SHAPES }, (_, k) => cloudGeometry(own, k / (SHAPES - 1)));
  /** Its shape is one of those for about its size. */
  const shapeOf = ({ size, shape }: Cloud) => shapes[Math.min(SHAPES - 1, Math.floor(Math.min(1, size / 7) * (SHAPES - ALIKE) + shape * ALIKE))];
  // All are in the picture from the start, though too small to see, so that no shader is built as the first one comes.
  const meshes = sky.clouds.map((_, i) => {
    const mesh = new THREE.Mesh(shapes[i % SHAPES], cloudMaterial());
    // One is always drawn, though too small to see, for its shader to be there; the others only where they are looked at.
    mesh.frustumCulled = i > 0;
    mesh.renderOrder = 4;
    mesh.rotation.y = i * 2;
    object.add(mesh);
    return mesh;
  });
  const lit = sky.clouds.map(() => 0);
  // The light of the bolts themselves, one lamp by the hand and one at the far end, strongest on what is near. They are always there:
  // another lamp would have every material built again.
  const [nearLamp, farLamp] = [0, 1].map(() => new THREE.PointLight(0xffffff, 0, 0, FALLS));
  const arcs = createArcs(MOST_ARCS, ARCS.held[0]);
  object.add(nearLamp, farLamp, arcs.object);

  const hands: Hand[] = [];
  const shone = { at: new THREE.Vector3(), bright: 0 };
  /** Bolts that are held, without what still pours. */
  let bolts = 0;
  /** Those that pour, each with its own arcs. */
  interface Pour { cloud: Cloud; hand: Hand; isOver: boolean; /** Where the hand was. */ held: THREE.Vector3; slot: number }
  let pours: Pour[] = [];
  const powerNow = () => pours.reduce((sum, { cloud }) => sum + cloud.drained, bolts);
  let sinceThunder = Infinity;
  /** The bolts that are seen: one, or two at once of a jump, each with its own arcs. */
  interface Shot { hand: Hand; at: THREE.Vector3; facing: THREE.Vector3; age: number; hasGhost: boolean; bright: number; lines: readonly [number, number]; struck: readonly [number, number] }
  let shots: Shot[] = [];
  let sinceShot = Infinity;
  let sinceBuzz = 0;
  /** The clouds that were pointed at in the last picture. */
  let teased = new Set<Cloud>();
  const [palm, from, pointing, end] = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()];
  /** Where each arc leaves from or goes to, beside its middle: new each time that it takes a new shape. */
  const wander = Array.from({ length: MOST_ARCS }, () => new THREE.Vector3().randomDirection());
  const [fizz, hum] = [sounds.goingOn('fizz'), sounds.goingOn('fizz')];

  /** The point of a hand's crystal, where all that it does starts and ends. */
  const tipOf = ({ grip }: Hand, to: THREE.Vector3) => grip.localToWorld(to.set(0, 0, -HAND_TIP));
  const aim = ({ pointer }: Hand) => {
    aimOf(pointer).getWorldPosition(from);
    aimOf(pointer).getWorldDirection(pointing).negate();
  };
  function pointedAt(hand: Hand): Cloud | undefined {
    aim(hand);
    if (isAimedAt(from, pointing)) return undefined;
    // Whoever has all that they can hold leaves the rest for later.
    if (bolts + pours.length >= carries()) return undefined;
    from.multiplyScalar(METRES_PER_UNIT);
    return sky.pointedAt(from, pointing, (at) => canSee(from, at));
  }
  function buzz({ gamepad }: Hand, strength: number, ms: number) {
    // Not every headset can do it, and the types leave out `pulse` where it may be missing.
    const motor = (gamepad as { hapticActuators?: { pulse?: (strength: number, ms: number) => Promise<unknown> }[] } | undefined)?.hapticActuators?.[0];
    motor?.pulse?.(strength, ms)?.catch(() => {});
  }
  let [isStill, isLimp] = [false, false];
  let sinceHarvest = 0;
  function pull(hand: Hand) {
    if (isStill || isLimp) return;
    if (!chamber.isGoing() && !(aim(hand), isAimedAt(from, pointing)) && isTaken(hands.indexOf(hand), true)) return;
    const kind = chamber.kind();
    const came = chamber.press(hands.indexOf(hand), apartNow(), bolts);
    if (came === 'thrown' && kind) return letGo(kind, hand);
    if (came) return happens(came, hand);
    // At a desk nobody can point both wands down: there a key does it.
    if (!hand.pointer.userData.aim && mayLeap() && (aim(hand), isDownwards(pointing))) return leaps(leap.press(hands.indexOf(hand), bolts));
    act(hand);
  }
  /** What a trigger does that is for nothing else. */
  function act(hand: Hand) {
    const cloud = pointedAt(hand);
    if (!cloud) fire(hand);
    else {
      hand.isSweeping = true;
      absorb(hand, cloud);
    }
  }
  const leap = createLeap();
  let endHum = () => {};
  const giveBack = (many: number) => { bolts = Math.max(bolts, Math.min(carries(), bolts + many)); };
  function dropLeap() {
    if (leap.isBusy()) endHum();
    if (leap.drop()) giveBack(LEAP_COSTS);
  }
  const below = new THREE.Vector3(0, -1, 0);
  function leaps(came: Leapt | undefined) {
    if (!came) return;
    if (came.kind === 'shot') {
      act(hands[came.hand]);
      if (!came.isHeld) hands[came.hand].isSweeping = false;
    } else if (came.kind === 'poor') {
      for (const own of hands) buzz(own, 0.2, 40);
      tooFew('jump');
    } else if (came.kind === 'starts') {
      bolts -= LEAP_COSTS;
      endHum = sounds.play('charging', 0.7);
    } else if (came.kind === 'full') for (const own of hands) buzz(own, 1, 90);
    else if (came.kind === 'nothing') {
      endHum();
      giveBack(LEAP_COSTS);
      sounds.play('pop', 0.3, 0.7);
    } else {
      endHum();
      const by = came.kind === 'one' ? [hands[came.hand]] : hands;
      const isByKey = came.kind === 'both' && came.byKey;
      // A light soon after another is a dim one.
      const bright = sinceShot < BETWEEN_SHOTS ? 0.35 : 1;
      shots = by.map((hand, k) => {
        aim(hand);
        if (isByKey) pointing.copy(below).addScaledVector(from.clone().sub(head.getWorldPosition(end)).setY(0), 0.35).normalize();
        return bolt(hand, LEAPS, bright, [ARCS.shot[0] + k, ARCS.shot[0] + k + 1], [ARCS.struck[0] + k * 3, ARCS.struck[0] + k * 3 + 3]);
      });
      sinceShot = 0;
      const ways = isByKey ? [] : by.map((hand) => { aim(hand); return pointing.clone(); });
      sounds.play('crack', 0.9, 0.75);
      sounds.play('blast', 0.5 + 0.4 * came.strength, 1.25);
      for (const hand of by) buzz(hand, 1, 250);
      leapt(ways, came.strength, came.kind === 'one' ? 'one' : isByKey ? 'key' : 'both', came.kind === 'one' && came.isSecond, came.kind === 'one' ? came.hand : 0);
    }
  }
  /** Light that gathers at the points of the wands that hold a charge, and sparks that reach out of them. It gives how much there is. */
  function drawCharge(): number {
    const charge = leap.charge() ?? 0;
    hum(charge === 1 ? 0.4 : 0, palm);
    if (!charge) return 0;
    for (const k of leap.held()) {
      const hand = hands[k];
      if (!hand) continue;
      aim(hand);
      tipOf(hand, palm);
      each(k ? ARCS.right : ARCS.left, (a) => {
        end.copy(palm).addScaledVector(leap.charge() && hand.pointer.userData.aim ? below : pointing, metres(0.1 + 0.5 * charge)).addScaledVector(wander[a], metres(0.05 + 0.22 * charge));
        arcs.draw(a, palm, end, { stray: metres(0.05), bright: 0.35 + 0.5 * charge, start: 0.3, end: 0.05 });
      });
      glows.add(palm, metres(0.08 + 0.12 * charge), BLOOM, 0.3 + 0.6 * charge);
    }
    if (sinceBuzz === 0) for (const k of leap.held()) if (hands[k]) buzz(hands[k], 0.15 + 0.45 * charge, 110);
    return charge;
  }
  const chamber = createChamber();
  const isThere = ({ gamepad, pointer }: Hand) => gamepad !== undefined && pointer.visible;
  const [one, two, middle, apart, right, ahead] = Array.from({ length: 6 }, () => new THREE.Vector3());
  /** Where the middle between the points was in the last few pictures, and how long each took. */
  let trail: { at: THREE.Vector3; seconds: number }[] = [];
  let wereTogether = false;
  /** How far the points are apart, in metres, and in `middle`, `apart`, `right` and `ahead` where and how the player holds them. */
  function apartNow(): number {
    if (hands.length < 2 || !hands.every(isThere)) return Infinity;
    tipOf(hands[0], one);
    tipOf(hands[1], two);
    middle.addVectors(one, two).multiplyScalar(0.5);
    apart.subVectors(two, one).multiplyScalar(METRES_PER_UNIT);
    right.setFromMatrixColumn(head.matrixWorld, 0);
    ahead.set(right.z, 0, -right.x).normalize();
    return apart.length();
  }
  /** As long as the hands are apart, but small enough to see past. */
  const longNow = () => Math.min(0.7, Math.max(0.12, apart.length() * 0.95));
  function happens(came: NonNullable<Came> | 'new' | 'other', hand?: Hand) {
    const shaken = hand ? [hand] : hands;
    if (came === 'poor') {
      for (const own of hands) buzz(own, 0.2, 40);
      tooFew('sentry');
    } else if (came === 'joined') for (const own of hands) buzz(own, 0.4, 60);
    else if (came === 'new') {
      bolts -= COSTS;
      sounds.play('pouring', 0.5, 1.5);
      for (const own of hands) buzz(own, 0.8, 120);
    } else if (came === 'other') {
      sounds.play('fizz', 0.25, 1.3);
      for (const own of shaken) buzz(own, 0.4, 50);
    } else if (came === 'cancelled') {
      refund();
      sounds.play('pop', 0.4, 0.8);
    }
  }
  const refund = () => giveBack(COSTS);
  const dropIt = () => { if (chamber.drop()) refund(); };
  /** The sentry goes the way that the hands do, or ahead if it was made with a key. */
  function letGo(kind: SentryKind, by?: Hand) {
    const pace = new THREE.Vector3();
    if (by) {
      aim(by);
      pace.copy(pointing).multiplyScalar(THROWS.ahead).y += THROWS.up;
    } else if (trail.length > 1) {
      const time = trail.slice(1).reduce((sum, { seconds }) => sum + seconds, 0);
      pace.subVectors(trail[trail.length - 1].at, trail[0].at).multiplyScalar((METRES_PER_UNIT * THROWS.times) / Math.max(time, 1e-3)).clampLength(0, THROWS.most);
    }
    sentries.throwOne(kind, middle, pace, longNow(), ahead);
    sounds.play('thump', 0.35, 1.8);
    for (const hand of hands) buzz(hand, 0.6, 80);
  }
  function release(hand: Hand) {
    hand.isSweeping = false;
    if (isTaken(hands.indexOf(hand), false)) return;
    const kind = chamber.kind();
    const came = chamber.release(hands.indexOf(hand), apartNow());
    if (came === 'thrown' && kind) letGo(kind);
    else if (came) happens(came, hand);
    leaps(leap.release(hands.indexOf(hand)));
  }
  /** The sentry between the hands, and a light at their points while they are together. It gives whether they are busy with that. */
  function passChamber(seconds: number): boolean {
    const far = apartNow();
    if (far === Infinity) {
      dropIt();
      return false;
    }
    trail.push({ at: middle.clone(), seconds });
    while (trail.length > 2 && trail.slice(1).reduce((sum, one) => sum + one.seconds, 0) > PACED) trail.shift();
    const came = chamber.move(apart, right);
    if (came) happens(came);
    const isTogether = far < TOGETHER;
    if (isTogether && !wereTogether && !chamber.isGoing() && bolts >= COSTS) for (const hand of hands) buzz(hand, 0.25, 40);
    wereTogether = isTogether;
    const kind = chamber.kind();
    if (kind) sentries.hold(kind, middle, longNow(), ahead);
    else if (chamber.isGoing() || (isTogether && bolts >= COSTS)) glows.add(middle, metres(chamber.isGoing() ? 0.16 : 0.09), BLOOM, chamber.isGoing() ? 1.6 : 0.9);
    return isTogether || chamber.isGoing();
  }
  function absorb(hand: Hand, cloud: Cloud) {
    sky.drain(cloud);
    taken(cloud.at);
    const slot = Array.from({ length: POURS }, (_, k) => k).find((k) => !pours.some((other) => other.slot === k)) ?? 0;
    pours.push({ cloud, hand, isOver: false, held: tipOf(hand, new THREE.Vector3()), slot });
    // Many at once are not many times as loud.
    sounds.play('pouring', 0.8 / Math.sqrt(pours.length), 1 + 0.06 * (pours.length - 1));
    if (sinceThunder > 1) {
      sinceThunder = 0;
      sounds.play('thunder', 0.4, 1.2);
    }
  }
  /** Draws in the nearest cloud within reach, with the hand that is nearer to it, now and then. */
  function harvest(seconds: number) {
    sinceHarvest += seconds;
    const reach = reaches();
    if (!reach || sinceHarvest < HARVESTS || isStill || isLimp || pours.length >= 2 || bolts + pours.length + 1 > carries()) return;
    const there = hands.filter(isThere);
    if (!there.length) return;
    sinceHarvest = HARVESTS * 0.7;
    const eye = head.getWorldPosition(from).multiplyScalar(METRES_PER_UNIT);
    const at = { x: eye.x, y: eye.y, z: eye.z };
    const farOf = (cloud: Cloud) => Math.hypot(cloud.at.x - at.x, cloud.at.y - at.y, cloud.at.z - at.z);
    const near = sky.clouds.filter((cloud) => cloud.state === 'here' && cloud.there > 0.9 && farOf(cloud) < reach).sort((p, q) => farOf(p) - farOf(q)).find((cloud) => canSee(at, cloud.at));
    if (!near) return;
    sinceHarvest = 0;
    const handFar = (hand: Hand) => tipOf(hand, from).multiplyScalar(METRES_PER_UNIT).distanceTo(end.set(near.at.x, near.at.y, near.at.z));
    absorb(there.reduce((best, hand) => (handFar(hand) < handFar(best) ? hand : best)), near);
  }
  function fire(hand: Hand) {
    if (sinceShot < BETWEEN_SHOTS) return;
    if (bolts < 1) {
      buzz(hand, 0.2, 40);
      return;
    }
    bolts--;
    aim(hand);
    shots = [bolt(hand, Infinity, 1, ARCS.shot, ARCS.struck)];
    sinceShot = 0;
    sounds.play('crack', 1, 0.9 + Math.random() * 0.2);
    sounds.play('thunder', 0.8, 1.3 + Math.random() * 0.3);
    buzz(hand, 1, 200);
  }

  /** Lightning from a hand, the way that `aim` has found or that has been put in its place, and what it strikes within `most` metres. */
  function bolt(hand: Hand, most: number, bright: number, lines: Shot['lines'], struckBy: Shot['struck']): Shot {
    const found = strikes(from.clone().multiplyScalar(METRES_PER_UNIT), pointing);
    const hit = found && found.far < most ? found : undefined;
    const struck = strike(from, pointing, metres(Math.min(most, hit?.far ?? 230)));
    return {
      hand, age: 0, hasGhost: false, bright, lines, struck: struckBy,
      at: struck ?? from.clone().addScaledVector(pointing, metres(hit?.far ?? Math.min(most, 90))),
      facing: hit && !struck ? new THREE.Vector3(hit.facing.x, hit.facing.y, hit.facing.z) : pointing.clone().negate(),
    };
  }

  const each = ([first, last]: readonly [number, number], act: (a: number, k: number) => void) => {
    for (let a = first; a < last; a++) act(a, a - first);
  };
  function drawPour(poured: Pour): number {
    const { cloud, hand } = poured;
    const isLast = !poured.isOver && cloud.drained > 0.9;
    poured.isOver ||= isLast;
    const bright = Math.min(1, cloud.drained * 4, (1 - cloud.drained) * 4);
    tipOf(hand, palm);
    // The cloud goes along with a player who walks on, so that the lightning never has to stretch.
    cloud.at.x += (palm.x - poured.held.x) * METRES_PER_UNIT;
    cloud.at.z += (palm.z - poured.held.z) * METRES_PER_UNIT;
    poured.held.copy(palm);
    const middle = meshes[sky.clouds.indexOf(cloud)].position.set(cloud.at.x, cloud.at.y, cloud.at.z).multiplyScalar(metres(1));
    const first = ARCS.pouring[0] + poured.slot * 3;
    each([first, first + 3], (a, k) => {
      from.copy(middle).addScaledVector(wander[a], metres(cloud.size * 0.5));
      arcs.draw(a, from, palm, { stray: Math.min(metres(4), Math.max(metres(0.22), from.distanceTo(palm) * 0.06)) * (k ? 2 : 1), bright: bright * (k ? 0.6 : 1), start: (k ? 0.8 : 1.5) * Math.sqrt(cloud.size), end: k ? 0.12 : 0.25 }, isLast ? 0.5 : 0);
    });
    each(hand === hands[0] ? ARCS.left : ARCS.right, (a, k) => {
      end.copy(palm).addScaledVector(wander[a], metres(0.07 + 0.04 * k));
      arcs.draw(a, palm, end, { stray: metres(0.02), bright: bright * 0.8, start: 0.12, end: 0.05 });
    });
    glows.add(middle, metres(cloud.size * 1.7), BLOOM, 0.9 * bright);
    glows.add(palm, metres(0.2), BLOOM, (0.8 * bright) / pours.length);
    return bright;
  }
  /** A cloud that is pointed at spits sparks all round, and shines. `nth` is 0 for one hand's and 1 for the other's. */
  function tease(cloud: Cloud, nth: number) {
    const middle = meshes[sky.clouds.indexOf(cloud)].position;
    const own = [ARCS.teased[0] + nth * 5, ARCS.teased[0] + nth * 5 + 5] as const;
    each(own, (a, k) => {
      from.copy(middle).addScaledVector(wander[a], metres(cloud.size * 0.45));
      // From inside it, out and round to beside where it left.
      end.copy(wander[own[0] + ((k + 1) % 5)]).multiplyScalar(0.5).add(wander[a]).normalize().multiplyScalar(metres(cloud.size * 1.35)).add(middle);
      arcs.draw(a, from, end, { stray: metres(0.28 * cloud.size), bright: 0.9, start: 0.8 * Math.sqrt(cloud.size), end: 0.15 * Math.sqrt(cloud.size) });
    });
    glows.add(middle, metres(cloud.size * 2.6), BLOOM, 0.75);
    glows.add(middle, metres(cloud.size * 1.2), BLOOM, 0.8);
  }
  /** How much of each bolt that is held is seen, from 0 to 1, and how far they have all gone round. */
  const seen = Array.from({ length: MOST_BOLTS }, () => 0);
  let round = 0;
  const [along, side, over, bow, other] = Array.from({ length: 5 }, () => new THREE.Vector3());
  /** A thin quiet arc from hand to hand for each bolt that is held, side by side like the strings of a cat's cradle. */
  function drawBolts(one: Hand, two: Hand, seconds: number) {
    tipOf(one, palm);
    tipOf(two, other);
    along.subVectors(other, palm);
    const long = along.length();
    side.crossVectors(along, over.set(0, 1, 0));
    // With one hand right over the other, any way across will do.
    if (side.length() < long * 0.05) side.set(long, 0, 0);
    side.normalize();
    over.crossVectors(side, along).normalize();
    round += seconds * 0.35;
    const power = powerNow();
    // Few are bright and many are dimmer, so that all of them together stay quiet.
    const shine = 0.34 * Math.min(1, 6 / Math.max(power, 1)) ** 0.8;
    const thin = 0.2 * Math.min(1, long / metres(0.45));
    each(ARCS.held, (a, k) => {
      const wanted = Math.min(1, Math.max(0, power - k));
      seen[k] += (wanted - seen[k]) * Math.min(1, seconds * 8);
      if (seen[k] < 0.02) return;
      // The first few near the middle, and the rest round them, evenly.
      const [angle, out] = [round + k * 2.4, long * 0.05 * Math.sqrt(k + 1.2)];
      bow.copy(side).multiplyScalar(out * Math.cos(angle)).addScaledVector(over, out * Math.sin(angle));
      arcs.draw(a, palm, other, { stray: long * 0.15, bright: shine * seen[k], start: thin, end: thin, bow });
    });
    for (const at of [palm, other]) glows.add(at, metres(0.05 + 0.05 * (power / MOST_BOLTS)), BLOOM, 0.4 * Math.min(1, power));
  }
  /** With one hand alone, a little of what is held plays round it. */
  function drawHeld(hand: Hand, a: number) {
    tipOf(hand, palm);
    const share = powerNow() / MOST_BOLTS;
    arcs.draw(a, palm, end.copy(palm).addScaledVector(wander[a], metres(0.04 + 0.07 * share)), { stray: metres(0.015), bright: 0.7, start: 0.1, end: 0.05 });
    glows.add(palm, metres(0.07 + 0.06 * share), BLOOM, 0.5);
  }
  function drawShot(fired: Shot): number {
    const { hand, at, facing, age } = fired;
    const ghost = fired.hasGhost ? 0 : 1;
    fired.hasGhost = true;
    const bright = fired.bright * Math.max(0, 1 - age / SHOT) ** 1.5;
    tipOf(hand, palm);
    const far = palm.distanceTo(at);
    each(fired.lines, (a, k) => arcs.draw(a, palm, at, { stray: Math.min(metres(0.3), far * 0.03) * (1 + k), bright: bright * (k ? 0.5 : 1), start: 0.15, end: k ? 0.7 : 1.6 }, k ? 0 : ghost));
    each(fired.struck, (a) => {
      // Along the wall or floor that it struck, and a little off it.
      end.copy(wander[a]).addScaledVector(facing, -wander[a].dot(facing) * 0.8).multiplyScalar(metres(0.7)).add(at).addScaledVector(facing, metres(0.08));
      arcs.draw(a, at, end, { stray: metres(0.1), bright, start: 0.9, end: 0.2 }, ghost * 0.6);
    });
    glows.add(end.copy(at).addScaledVector(facing, metres(0.15)), metres(1.5), BLOOM, 1.4 * bright);
    glows.add(palm, metres(0.25), BLOOM, bright);
    return bright;
  }

  return {
    object,
    clouds: sky.clouds,
    power: powerNow,
    put: (at, high) => sky.put({ ...at, size: sizeAt(high) }, isClear),
    clear() {
      sky.clear();
      dropIt();
      dropLeap();
    },
    hold(still: boolean) {
      isStill = still;
      if (!still) return;
      dropIt();
      dropLeap();
    },
    make(kind) {
      if (isStill || apartNow() === Infinity) return;
      const came = chamber.pick(kind, bolts);
      if (came) happens(came);
    },
    jump(isDown) {
      if (isDown ? isStill || isLimp || !mayLeap() || chamber.isGoing() || hands.length < 2 : false) return;
      leaps(leap.key(isDown, bolts));
    },
    refund,
    buzz(k, strength, ms) { if (hands[k]) buzz(hands[k], strength, ms); },
    shine(at, bright) { shone.at.copy(at); shone.bright = bright; },
    shake() { for (const hand of hands) buzz(hand, 0.9, 250); },
    give: giveBack,
    dropLeap,
    limp(now) {
      isLimp = now;
      if (now) dropLeap();
    },
    arm(pointer, grip) {
      const shard = createShard();
      grip.add(shard.object);
      const hand: Hand = { pointer, grip, shard, side: 'none' };
      hands.push(hand);
      const events = pointer as unknown as THREE.EventDispatcher<{ connected: { data: XRInputSource }; disconnected: object; selectstart: object; selectend: object }>;
      events.addEventListener('connected', ({ data }) => {
        hand.gamepad = data.gamepad;
        hand.side = data.handedness;
      });
      events.addEventListener('disconnected', () => { hand.gamepad = undefined; hand.isSweeping = false; });
      events.addEventListener('selectstart', () => pull(hand));
      events.addEventListener('selectend', () => release(hand));
    },
    draw(seconds, daylight, unit) {
      sky.pass(seconds, isLost);
      arcs.pass(seconds).forEach((isNew, a) => { if (isNew) wander[a].randomDirection(); });
      let [near, far] = [0, 0];

      sinceThunder += seconds;
      sinceBuzz += seconds;
      const isBuzzing = sinceBuzz > 0.1;
      if (isBuzzing) sinceBuzz = 0;
      for (const pour of pours) {
        if (pour.cloud.state !== 'draining') {
          giveBack(1);
          continue;
        }
        if (isBuzzing) buzz(pour.hand, 0.5 + 0.5 * Math.random(), 110);
        // Its light rises and holds: the arcs dance, but the room must not flicker, for those whom flicker harms.
        const bright = drawPour(pour);
        // Of several, the brightest has the lamps.
        if (9 * bright <= far) continue;
        [near, far] = [2.5 * bright, 9 * bright];
        nearLamp.position.copy(palm).y += metres(0.4);
        farLamp.position.copy(meshes[sky.clouds.indexOf(pour.cloud)].position).y -= metres(pour.cloud.size);
      }
      pours = pours.filter(({ cloud }) => cloud.state === 'draining');
      sinceShot += seconds;
      for (const shot of shots) {
        shot.age += seconds;
        if (shot.age < SHOT) {
          const bright = drawShot(shot);
          // While both go on, each lamp goes to the brighter.
          if (6 * bright > near) {
            near = 6 * bright;
            nearLamp.position.copy(palm).y += metres(0.4);
          }
          if (22 * bright > far) {
            far = 22 * bright;
            farLamp.position.copy(shot.at).addScaledVector(shot.facing, metres(1.2));
          }
        }
      }
      shots = shots.filter(({ age }) => age < SHOT);
      leaps(leap.pass(seconds));
      const charge = drawCharge();
      if (0.6 * charge > near) {
        near = 0.6 * charge;
        nearLamp.position.copy(palm);
      }
      if (shone.bright > far) {
        far = shone.bright;
        farLamp.position.copy(shone.at);
      }
      shone.bright = 0;
      nearLamp.intensity = near * unit ** FALLS;
      farLamp.intensity = far * unit ** FALLS;

      const isBusy = isLimp || !isStill && (passChamber(seconds) || leap.isBusy());
      const hasBoth = hands.length > 1 && hands.every(isThere);
      if (hasBoth) drawBolts(hands[0], hands[1], seconds);
      harvest(seconds);
      const aimed = new Set<Cloud>();
      const power = powerNow();
      for (const hand of hands) {
        const isHeld = !isStill && isThere(hand);
        const isPouring = pours.some((pour) => pour.hand === hand);
        const cloud = isHeld && !isBusy ? pointedAt(hand) : undefined;
        if (cloud && hand.isSweeping && pours.length < POURS) absorb(hand, cloud);
        else if (cloud && !aimed.has(cloud)) {
          if (!teased.has(cloud)) buzz(hand, 0.35, 60);
          tease(cloud, aimed.size);
          aimed.add(cloud);
        }
        hand.shard.draw({ bolts: power, holds: carries(), pours: isPouring ? 0.4 : 0, aim: cloud ? 1 : 0, daylight }, seconds);
        if (isHeld && !hasBoth && power >= 0.99 && !isPouring) drawHeld(hand, (hand === hands[0] ? ARCS.left : ARCS.right)[0]);
      }
      teased = aimed;
      const [first] = aimed;
      fizz(first ? 0.55 : 0, first ? meshes[sky.clouds.indexOf(first)].position : palm);
      arcs.finish();

      const now = performance.now() / 1000;
      sky.clouds.forEach((cloud, i) => {
        const mesh = meshes[i];
        const { uniforms } = mesh.material;
        const wanted = cloud.state === 'draining' ? 2 : aimed.has(cloud) ? 2.2 : 0;
        lit[i] += (wanted - lit[i]) * Math.min(1, seconds * 7);
        // As one comes it takes another shape, and lies another way round.
        if (cloud.state !== 'gone' && mesh.geometry !== shapeOf(cloud)) { mesh.geometry = shapeOf(cloud); mesh.rotation.y = cloud.shape * 40; }
        mesh.position.set(cloud.at.x, cloud.at.y + 0.12 * cloud.size * Math.sin(now * 0.7 + i * 2), cloud.at.z).multiplyScalar(metres(1));
        mesh.visible = i === 0 || cloud.state !== 'gone';
        mesh.scale.setScalar(cloud.state === 'gone' ? 1e-4 : cloud.size * (0.5 + 0.5 * cloud.there) * (1 - 0.35 * cloud.drained) * (1 + 1.4 * Math.sqrt(cloud.puffed)));
        uniforms.there.value = cloud.state === 'gone' ? 0 : Math.max(cloud.there, 0) * (1 - cloud.puffed) ** 1.5;
        uniforms.lit.value = lit[i];
        uniforms.daylight.value = 0.12 + 0.6 * daylight;
      });
    },
  };
}
