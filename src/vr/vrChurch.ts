// A church, and a labyrinth round it, to walk about in with a VR headset (WebXR).
import * as THREE from 'three';
import { VRButton } from 'three/addons/webxr/VRButton.js';
import { eyesUsedTo } from '../lighting/shaft';
import { createWindowLights } from '../lighting/windowLights';
import type { MaterialLibrary } from '../materials/library';
import { createSharpness } from './sharpness';
import { GENERATION } from '../endless/settings';
import { nameOf, SEEDS, spotOf } from './spotName';
import { numberAt, START } from '../endless/layout';
import { createFlicker } from '../props/candles';
import { METRES_PER_UNIT, metres } from '../scale';
import { buildChurch } from './church';
import { buildMaze, cornersOf } from '../maze/build';
import { bakeSight } from '../maze/bakeSight';
import { CELL, ROOM, roomAt } from '../maze/plan';
import { createSight, type Sight } from '../maze/sight';
import sightData from '../maze/sight.json';
import { isSolid, LABYRINTH, SPOTS, spotBy, stepsFrom, type Place } from '../maze/space';
import { createBridge, type Bridge } from '../endless/bridge';
import { fitWidth, WIDTHS } from '../endless/settings';
import { setInside } from '../maze/stone';
import { lightThriftily } from '../render/thriftyLights';
import { createSkyDome, skyward } from '../render/skyDome';
import { ARM, CHANCEL, NAVE } from './plan';
import { mixColours } from '../sky/colour';
import { mixSky } from '../sky/mixSky';
import type { SkySettings, Weather } from '../sky/settings';
import { createSky } from '../sky/sky';
import { sleeps } from '../render/sleeps';
import { createShadows } from '../render/shadowsInTurn';
import { toneMapped } from '../render/toneMapped';
import { createRain } from '../endless/rain';
import type { MechModel } from '../mechs/models';
import { createGlows } from './glows';
import { createHunt, type Hunt } from './hunt';
import { createHaunts } from './haunts';
import { createBearings, type Standing } from './bearings';
import { WORKS_TAKE } from './foes';
import { createLamps, type LampSite } from './lamps';
import { createHoard, type Hoard } from './loot';
import { COSTS } from './chamber';
import { createDesk } from './desk';
import { fallFrom, glide, push, recoilOf, upAndAhead, type Flight } from './flight';
import { LEAP_COSTS } from './leap';
import { createGolem, EYES, type Golem } from './golem';
import { createMenu, wantsPause } from './menu';
import { createSounds } from './sounds';
import { createAwakening } from '../endless/awakening';
import { createRing, type Ring } from './ring';
import { hourAfter, PACE, stepOf, turnOf } from './steps';
import { createSentriesShown, type SentriesShown } from './sentriesShown';
import { createStunt, trickOf } from './stunt';
import { createStorm, type Storm } from './storm';

export interface VrChurch {
  /** Enters VR, or says that there is none. */
  button: HTMLElement;
  /** Plays without a headset, with the mouse and keys. It has to be a click that asks for it. */
  playHere(): void;
  /** The player's place in the church, in grid units; the headset moves about within it, in metres. */
  rig: THREE.Object3D;
  hour(): number;
  renderer: THREE.WebGLRenderer;
  storm: Storm;
  sentries: SentriesShown;
  hunt: Hunt;
  hoard: Hoard;
  ring: Ring;
  golem: Golem;
  menu: ReturnType<typeof createMenu>;
  /** All that stands still. */
  scenery: THREE.Mesh[];
  /** For `tools/sight`. */
  bakeSight(part: number, parts: number): Sight;
  look(from: Place): void;
  /** Where the player stands, in metres. */
  place: Place;
  /** Puts them somewhere else. */
  goTo(to: Place): void;
  bridge: Bridge;
  /** Takes the player to the endless bridge, or back to the castle. */
  travel(to: 'bridge' | 'castle'): void;
}

/** The share of the light outside that finds its way in without a direction: little, so that the corners are dark and the sun tells. */
const DAYLIGHT_INSIDE = 0.05;
/** And the share of it in the open, where the sun's own light comes too. */
const DAYLIGHT_OUTSIDE = 0.55;
/** What comes off the stone that the sun falls on, for all the windows together. */
const OFF_THE_STONE = 0.05;
/** The sun in here is yellower than outside, and stronger. */
const SUN = { colour: 0xffe066, strength: 1.6 };
/** The sky is made anew at most this often, in seconds, as the sun moves: its pools and shadows are too. */
const SKY_EVERY = 1 / 20;
/** The same for one who is not in the church, or by it: there are no pools to be seen, only shadows, in metres. */
const SKY_AWAY = 1 / 6;
/** And from one time that the bridge's shadows are thrown to the next: it is a great deal of work at once. */
const SHADOWS_AWAY = 1.2;
/** A picture that takes so many times as long as the others is felt as a jerk. */
const JERK = 2.5;
const BY_CHURCH = 12;
/** Seconds that everything takes to fade to the colour of the sky, and back, as the player is taken elsewhere. */
const VEIL = { out: 0.45, in: 0.8 };
/** In a stunt the golem comes to be seen whole from this far, in metres, and stays so until this near; nearer there are only their forearms. */
const NEAREST = { comes: 1.7, stays: 0.95 };
/** And as the view goes from one place to another near by. */
const BLINK = { out: 0.13, in: 0.3 };
/** Seconds that one weather or season takes to turn into the next. */
const TURNS_IN = 14;
/** How much falls out of the sky, by the weather. */
const FALLS: Partial<Record<Weather, { rain?: number; snow?: number }>> = { rain: { rain: 0.6 }, storm: { rain: 1 }, snow: { snow: 1 } };
/** Fog is thinner than in the open air of the castle's own pictures, or one would see no way ahead; and thinner still indoors. */
const FOG = { reach: 1.5, indoors: 2 };
/** Seconds from one thunder to the next, far off, in a storm. It is only heard: no sky here ever flashes. */
const THUNDER = [14, 32] as const;
/** The sky over the castle. */
const FINE: Pick<SkySettings, 'season' | 'weather'> = { season: 'autumn', weather: 'clear' };
/** Where the best distance is kept, in this browser alone. */
const BEST = 'castlevr best';
/** What runes give: from how many metres off clouds pour in by themselves, how many bolts one can hold, how many seconds pass until one comes back, and how many times as fast one walks. */
const HARVESTS = [0, 25, 50, 100];
const CARRIES = [10, 20, 30, 40];
const COMES_BACK = [0, 10, 6, 3];
const QUICK = [1, 1.2, 1.45, 1.75];
/** How far a head may lean from where its feet are, in metres. */
const LEANS = 0.3;

export function createVrChurch(canvas: HTMLCanvasElement, library: MaterialLibrary, mechs: readonly MechModel[], wanted: { width?: number; seed?: number; from?: number; onBridge?: boolean; /** The name of a spot on the bridge to start at. */ spot?: string } = {}): VrChurch {
  const named = wanted.spot ? spotOf(wanted.spot) : undefined;
  if (named) wanted = { ...wanted, onBridge: true, width: named.width, seed: named.seed, from: numberAt(named.seed, START - named.far) };
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  lightThriftily();
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.autoUpdate = false;
  renderer.xr.enabled = true;
  renderer.xr.setFoveation(1);
  // What is near goes first, whatever it is made of, so that what it hides is never worked out. Three.js would go by material.
  // The bridge's pieces say how far off the nearest of them is: their middles say little, as they are large.
  // Of those about as far off as each other, all of one material go together: to change from one to the next takes long.
  const nearOf = ({ object }: { object: THREE.Object3D }): number => object.userData.near ?? -1;
  const ringOf = (near: number) => (near < 0 ? 0 : near < metres(8) ? 1 : near < metres(28) ? 2 : 3);
  renderer.setOpaqueSort((a, b) => a.groupOrder - b.groupOrder || a.renderOrder - b.renderOrder || ringOf(nearOf(a)) - ringOf(nearOf(b)) || a.material.id - b.material.id || nearOf(a) - nearOf(b) || a.z - b.z || a.id - b.id);

  const scene = new THREE.Scene();
  // Always there, or every shader would be built anew for the first mist: in the castle it is too far off to see.
  const fog = scene.fog = new THREE.Fog(0xffffff, 1e5, 1e6);
  const church = buildChurch(library);
  const lights = createWindowLights(church.windows, { stoneOf: church.stoneOf, reach: metres(40), haze: 0.07 });
  const ambient = new THREE.HemisphereLight();
  const maze = buildMaze(library, church.glazier);
  // One shape without any finery throws the shadows of everything, in one draw, and is seen by nobody.
  church.object.updateMatrixWorld(true);
  const casters: THREE.BufferGeometry[] = [];
  const stones: THREE.Mesh[] = [];
  church.object.traverse((part) => {
    if (!(part instanceof THREE.Mesh)) return;
    part.name = `church ${stones.length}`;
    stones.push(part);
    if (part.castShadow) casters.push(cornersOf(part.geometry, part.matrixWorld));
    part.castShadow = false;
  });
  const caster = new THREE.Mesh(maze.shadows(casters), new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false }));
  caster.castShadow = true;
  caster.frustumCulled = false;
  // It shrinks to nothing for the eyes, right after the shadows are thrown.
  caster.visible = false;
  const throwShadows = renderer.shadowMap.render.bind(renderer.shadowMap);
  const bridge = createBridge(library, (texture) => renderer.initTexture(texture));
  const rain = createRain(bridge.topAt);
  bridge.casters.visible = false;
  let isOnBridge = false;
  const scenery = [...stones, ...maze.object.children as THREE.Mesh[]];
  const sight = createSight(scenery, sightData);
  const dome = createSkyDome();
  // The sun or the moon, for everything that is not in the church: there it comes through the windows' own lights.
  const sun = new THREE.DirectionalLight();
  sun.target.position.set(0, 0, metres(-12));
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  Object.assign(sun.shadow.camera, { left: -metres(96), right: metres(96), top: metres(96), bottom: -metres(96), near: 1, far: metres(300) });
  // It is thrown anew less often than the church's own pools of light.
  sun.shadow.autoUpdate = false;
  sun.shadow.bias = -0.0004;
  sun.shadow.normalBias = 0.06;
  // On the bridge they are thrown bit by bit, but not when the player has just come there.
  const shadows = createShadows(renderer, sun, () => bridge.casters.children as THREE.Mesh[]);
  let threwOnBridge = false;
  renderer.shadowMap.render = (...all) => {
    const thrower = isOnBridge ? bridge.casters : caster;
    thrower.visible = true;
    shadows(() => throwShadows(...all), renderer.shadowMap.needsUpdate && sun.shadow.needsUpdate, !isOnBridge || !threwOnBridge || !sun.shadow.map);
    thrower.visible = false;
    threwOnBridge = isOnBridge;
  };
  const place = { x: 0, y: 0, z: -9 };
  const camera = new THREE.PerspectiveCamera(70, 1, 0.05, 900);
  const rig = new THREE.Group();
  /** What the camera stands on: where the player is, but for when they see themselves from behind. */
  const stand = new THREE.Group();
  rig.add(stand);
  stand.add(camera);
  /** Where the player's head is, in the world, wherever they see it from. In VR the camera's own place is written only as it draws, so it is worked out here. */
  const headTo = (to: THREE.Vector3) => rig.localToWorld(to.copy(camera.position));
  const glows = createGlows(900);
  const sounds = createSounds();
  let world = LABYRINTH;
  // The lightning in a mech comes out of it as clouds: more from the big ones.
  const hunt = createHunt(mechs, glows, sounds, camera, (foot, height) => {
    const many = height < 2.2 ? 1 : height < 3 ? 2 : 3;
    for (let k = 0; k < many; k++) {
      const angle = Math.random() * 0.8 + (k / many) * 2 * Math.PI;
      const out = many > 1 ? 1.3 : 0;
      const high = [3, 2.2, 1.6].find((y) => !world.isSolid(foot.x + out * Math.cos(angle), foot.y + y, foot.z + out * Math.sin(angle), 0.4));
      if (high) storm.put({ x: foot.x + out * Math.cos(angle), y: foot.y + high + 0.2 * k, z: foot.z + out * Math.sin(angle) }, high);
    }
  }, (left) => hoard.tell('Factory destroyed', left ? `${left} more ${left === 1 ? 'works' : 'work'} in this castle` : 'No more mechs are made here'));
  const bearings = createBearings(camera);
  /** The factories of the castle that the player is in, each faction's side by side. */
  const factoriesHere = (): Standing[] => {
    const number = bridge.numberAt(place);
    if (!bridge.isCastle(number)) return [];
    return (world.works?.() ?? []).filter(({ castle }) => castle === bridge.castleOf(number)).sort((a, b) => a.which - b.which).map(({ key, at, which }) => {
      const left = hunt.foes.leftOf(key);
      return { key, paint: bridge.factionAt(at, which), left, hits: Math.round((1 - left) * WORKS_TAKE) };
    });
  };
  const awakening = createAwakening(glows, sounds);
  const ring: Ring = createRing({ stand, glows, sounds, tell: (words, more) => hoard.tell(words, more), buzz: (k, strength, ms) => storm.buzz(k, strength, ms) });
  /** How strong a row of a system is: how many runes it has. */
  const runesIn = (system: number, row: number) => ring.strengths()[system][row];
  const hoard = createHoard(glows, camera, place, ring.offer);
  const eye = new THREE.Vector3();
  const ahead = new THREE.Vector3();
  const head = { x: 0, y: 1.6, z: 0 };
  // Clouds gather over whatever can be walked to from the start.
  const steps = stepsFrom(spotBy(place), -1);
  const castleHaunts = createHaunts(Math.random, SPOTS.filter((_, k) => steps[k] >= 0), isSolid);
  let haunts = castleHaunts;
  const sentries = createSentriesShown(hunt, glows, sounds, () => world, () => {
    storm.refund();
    hoard.tell('Your sentry is lost in the clouds', 'They have given you its bolts back');
  });
  const golem = createGolem(library, glows);
  const storm: Storm = createStorm({
    placeOne: (others) => haunts.placeOne(head, others),
    placeNeeded: (here, others) => (world.isUnderSky(head) ? haunts.placeNeeded(head, here, others, (from, to) => world.canSee(from, to)) : undefined),
    isClear: (at) => haunts.isClear(at), taken: (at) => haunts.take(at), isLost: (cloud) => haunts.isLost(cloud, head),
    canSee: (from, to) => world.canSee(from, to), strikes: (from, way) => world.strikes(from, way), glows, sounds, strike: hunt.strike, isAimedAt: hunt.isAimedAt,
    sentries, head: camera, tooFew: (wanted) => hoard.tell(wanted === 'sentry' ? `A sentry takes ${COSTS} bolts` : `A thunder jump takes ${LEAP_COSTS} bolts`, 'Draw more out of the clouds'),
    carries: () => CARRIES[runesIn(2, 1)], reaches: () => (isPlaying() && !trip ? HARVESTS[runesIn(2, 0)] : 0),
    isTaken: (k, isDown) => (isDown ? ring.press(k) : ring.release(k)),
    // In the labyrinth there is a wall round everything, and nothing is made to be seen from above.
    mayLeap: () => isOnBridge && !trip && isPlaying(),
    leapt(ways, strength, by, isSecond, hand) {
      camera.getWorldDirection(ahead);
      const way = by === 'key' ? upAndAhead(ahead) : recoilOf(...ways);
      if (by !== 'one') return leap(way, strength);
      if (isSecond && stunt.mode() === 'spins' && flight) {
        const { x, z } = flight.pace;
        const isBack = x * way.x + z * way.z < -0.35 * Math.hypot(x, z) * Math.hypot(way.x, way.z) && Math.hypot(x, z) > 2 && Math.hypot(way.x, way.z) > 0.3;
        const trick = trickOf(stunt.turns(), isBack);
        stunt.save();
        leap(way, strength * 0.6);
        if (trick) storm.give(1);
        hoard.tell(trick ?? 'Saved!', trick ? 'That gives you a bolt back' : 'Let it spin for longer');
        return;
      }
      leap(way, strength * 0.6);
      if (isSecond) return;
      headed = Math.atan2(-ahead.x, -ahead.z) - rig.rotation.y;
      if (stunt.mode() === 'off') stoodAt.copy(camera.position);
      sounds.play('pouring', 0.25, 1.6);
      stunt.start(hand ? 1 : -1, way, strength, headed + rig.rotation.y, headTo(new THREE.Vector3()).multiplyScalar(METRES_PER_UNIT));
    },
  });

  // The church's own lamps give way to the few that go about.
  church.object.updateMatrixWorld(true);
  const sites: LampSite[] = [];
  church.object.traverse((object) => {
    if (object instanceof THREE.PointLight) sites.push({ at: object.getWorldPosition(new THREE.Vector3()), strength: object.userData.strength, reach: object.distance });
  });
  church.object.traverse((object) => { for (const child of [...object.children]) if (child instanceof THREE.PointLight) child.removeFromParent(); });
  const fires = maze.flames.map(({ x, y, z, size }) => ({ at: new THREE.Vector3(x, y, z).multiplyScalar(metres(1)), size }));
  for (const { at, size } of fires) {
    // One lamp for all the flames of a crown.
    const near = sites.find((site) => site.at.distanceTo(at) < metres(3.6));
    if (near) near.strength = Math.min(4, near.strength + size * 2);
    else sites.push({ at: at.clone().setY(at.y + metres(0.2)), strength: 0.9 + size * 4, reach: metres(17) });
  }
  const lamps = createLamps(sites, fires, glows);
  scene.add(church.object, lights.object, ambient, sun, sun.target, caster, maze.object, dome.object, lamps.object, storm.object, golem.object, sentries.object, hunt.object, hoard.object, awakening.object, ...ring.pieces, glows.mesh, bridge.object, bridge.casters, bridge.warmth, rain.object);
  // The scene stays where it is, and what is hidden does not matter.
  scene.matrixAutoUpdate = false;
  for (const one of [church.object, maze.object]) sleeps(one);
  const [heardRain, heardWind] = [sounds.goingOn('rain'), sounds.goingOn('wind')];
  const flicker = createFlicker(church.object);

  rig.scale.setScalar(metres(1));
  rig.position.set(metres(place.x), 0, metres(place.z));
  rig.rotation.y = Math.PI;
  camera.position.y = 1.6;
  scene.add(rig);
  // All that the player sees, as they are taken elsewhere.
  const veil = new THREE.Mesh(new THREE.SphereGeometry(0.25, 16, 12), new THREE.MeshBasicMaterial({ transparent: true, opacity: 0, side: THREE.BackSide, depthTest: false, depthWrite: false, toneMapped: false }));
  veil.renderOrder = 25;
  veil.frustumCulled = false;
  camera.add(veil);

  /** Their way through the air, once they have jumped, or stepped off something. */
  let flight: Flight | undefined;
  /** What they have flown into this time: nothing is struck twice. */
  let trampled = new Set<object | string>();
  function land() {
    if (!flight) return;
    const { pace: { y }, isThrown } = flight;
    flight = undefined;
    if (y < -2) sounds.play('tread', Math.min(0.8, 0.25 - y * 0.04), 0.9);
    // Whoever is right under them has had it.
    if (isThrown && y < -5) hunt.ring(place, 1.4, 1, trampled);
  }
  const stunt = createStunt(() => (isOnBridge ? bridge : world));
  /** The way that they face in a stunt, against the rig's own, and where their head was in their room as it began. */
  let headed = 0;
  const stoodAt = new THREE.Vector3();
  /** A short dark, and what happens in it. */
  let blink: { then?: () => void } | undefined;
  let dimmed = 0;
  function passBlink(seconds: number) {
    if (blink?.then) {
      dimmed = Math.min(1, dimmed + seconds / BLINK.out);
      if (dimmed < 1) return;
      blink.then();
      blink = {};
    } else if (blink) {
      dimmed = Math.max(0, dimmed - seconds / BLINK.in);
      if (!dimmed) blink = undefined;
    }
  }
  /** Back into the golem's own eyes. */
  function endStunt() {
    stunt.end();
    storm.limp(false);
    stand.position.set(0, 0, 0);
    if (blink) blink = {};
  }
  function fallOver() {
    stunt.drop();
    storm.limp(true);
    sounds.play(`${mood === 'friendly' ? 'aww' : 'oof'} ${Math.floor(Math.random() * 3)}` as 'oof 0', 0.7);
    sounds.play('thump', 0.5, 1.4);
  }
  /** Moves the golem on as they spin, and the view after them. */
  function passStunt(seconds: number) {
    if (stunt.mode() === 'off' || !seconds) return;
    const isDown = !flight;
    const { isOver, isCut } = stunt.pass(place, flight?.pace, headed + rig.rotation.y, isDown || flight?.pace.y === 0, seconds);
    if (isCut && !blink) blink = { then: () => stunt.cut() };
    // On their feet again, one way or the other.
    if ((isOver || (stunt.mode() === 'saved' && isDown)) && !blink) blink = { then: endStunt };
    if (stunt.mode() === 'off') return;
    rig.updateMatrixWorld(true);
    stand.position.copy(rig.worldToLocal(eye.copy(stunt.view()).multiplyScalar(metres(1)))).sub(stoodAt);
  }
  function soar(stick: { x: number; z: number }, seconds: number) {
    if (!flight || !seconds) return;
    const isLimp = stunt.mode() === 'limp';
    const fast = Math.hypot(flight.pace.x, flight.pace.z);
    if (isLimp) stick = { x: 0, z: 0 };
    const went = glide(flight, place, stick, seconds, bridge, bridge.edge() + 1);
    rig.position.x += metres(went.place.x - place.x);
    rig.position.z += metres(went.place.z - place.z);
    Object.assign(place, went.place);
    rig.position.y = metres(place.y);
    if (flight.isThrown && Math.hypot(flight.pace.x, flight.pace.y, flight.pace.z) > 6) hunt.ring(place, 0.5, 1, trampled);
    if (isLimp) {
      if (went.struck && fast > 3) for (const k of ['x', 'z'] as const) flight.pace[k] *= 0.5;
      if (went.landed && stunt.bounce(flight.pace)) sounds.play('tread', 0.35, 1.3);
    } else if (stunt.mode() === 'spins' && (went.landed || (went.struck && fast > 4))) {
      // Whoever comes down on their feet by luck has landed.
      if (went.landed && stunt.uprightness() > 0.8) {
        stunt.save();
        storm.dropLeap();
        land();
        hoard.tell('On your feet!', 'Let go of the other trigger to save a spin');
      } else {
        fallOver();
        if (went.struck) for (const k of ['x', 'z'] as const) flight.pace[k] *= -0.4;
        if (went.landed) stunt.bounce(flight.pace);
      }
    } else if (stunt.mode() === 'rises' && went.landed) flight = undefined;
    else if (went.landed) land();
    if (flight && bridge.isLost(place) && !trip) {
      const { from } = flight;
      travel(() => {}, () => true, () => {
        flight = undefined;
        endStunt();
        goTo(bridge.safeBy(from) ?? bridge.entryOf(bridge.numberAt(from)));
        hoard.tell('You fell off the bridge', 'The clouds have put you back');
      });
    }
  }
  /** A thunder jump throws them. */
  function leap(way: Place, strength: number) {
    if (!flight) trampled = new Set();
    flight ??= fallFrom(place);
    push(flight, way, strength);
  }
  /** Walks the player on the way they look, over floors, stairs and bridges. */
  function walk(stick: { x: number; y: number }, seconds: number) {
    camera.getWorldDirection(ahead);
    const step = stepOf(stick, Math.atan2(-ahead.x, -ahead.z), seconds, PACE * QUICK[runesIn(3, 0)]);
    headTo(eye).multiplyScalar(METRES_PER_UNIT);
    // They may have walked about their own room too, and their feet go after their head as far as there is room to stand.
    if (flight) {
      // As far as they push the stick, and not as far as they would walk.
      const { x, z } = stepOf(stick, Math.atan2(-ahead.x, -ahead.z), 1 / PACE);
      return soar({ x, z }, seconds);
    }
    if (stunt.mode() === 'limp' || stunt.mode() === 'rises') return;
    const feet = isOnBridge ? bridge : world;
    const here = feet.walkBy({ ...place }, { x: eye.x - place.x, z: eye.z - place.z });
    const [aside, beyond] = [eye.x - here.x, eye.z - here.z];
    const leant = Math.hypot(aside, beyond);
    let next = here;
    if (step.x || step.z) {
      if (isOnBridge) {
        const { place: gone, falling } = bridge.walkOff(here, step);
        next = gone;
        if (falling) {
          flight = fallFrom(here);
          Object.assign(flight.pace, { x: step.x / seconds * 0.6, z: step.z / seconds * 0.6 });
        }
      } else next = world.walkBy(here, step);
    }
    // A head goes through no wall, nor out over an edge: the whole place is held back with it.
    const kept = leant > LEANS ? LEANS / leant : 1;
    const isWalking = next !== here;
    rig.position.x += metres(next.x - here.x - aside * (isWalking ? 1 : 1 - kept));
    rig.position.z += metres(next.z - here.z - beyond * (isWalking ? 1 : 1 - kept));
    Object.assign(place, next);
    // Up and down without a jolt.
    rig.position.y += (metres(place.y) - rig.position.y) * Math.min(1, seconds * 14);
  }
  /** Turns the player where they stand. */
  function turn(angle: number) {
    const { x, z } = headTo(eye);
    rig.rotation.y += angle;
    rig.updateMatrixWorld(true);
    const now = headTo(new THREE.Vector3());
    rig.position.x += x - now.x;
    rig.position.z += z - now.z;
  }

  /** Puts the player somewhere, and turns them to face -z if they are to. */
  function goTo(to: Place, isForwards = false) {
    Object.assign(place, { x: to.x, y: to.y, z: to.z });
    if (isForwards) {
      camera.getWorldDirection(ahead);
      turn(-Math.atan2(-ahead.x, -ahead.z));
    }
    headTo(eye);
    rig.position.x += metres(to.x) - eye.x;
    rig.position.z += metres(to.z) - eye.z;
    rig.position.y = metres(to.y);
    rig.updateMatrixWorld(true);
  }

  /** On the way to somewhere else: all fades, and comes back once it is ready there. */
  let trip: { leave(): void; isReady(): boolean; arrive(): void; phase: 'out' | 'away' | 'in' } | undefined;
  let shade = 0;
  function travel(leave: () => void, isReady: () => boolean, arrive: () => void) { trip = { leave, isReady, arrive, phase: 'out' }; }
  function passTrip(seconds: number) {
    if (trip?.phase === 'out') {
      shade = Math.min(1, shade + seconds / VEIL.out);
      if (shade === 1) {
        trip.leave();
        trip.phase = 'away';
      }
    } else if (trip?.phase === 'away') {
      if (trip.isReady()) {
        trip.arrive();
        trip.phase = 'in';
      }
    } else if (trip) {
      shade = Math.max(0, shade - seconds / VEIL.in);
      if (!shade) trip = undefined;
    }
    // Whoever has yet to be woken sees nothing at all. Without anybody here it waits.
    const asleep = isOnBridge && isPlaying() ? awakening.sleep() : 0;
    const dark = Math.max(shade, dimmed, asleep);
    veil.visible = dark > 0;
    veil.material.opacity = dark * dark * (3 - 2 * dark);
    veil.material.color.copy(horizon).multiplyScalar((0.25 + 0.6 * daylight) * (1 - 0.95 * asleep));
  }

  /** The sky that was, the one that comes, and how far it has got. */
  let skies = { from: FINE, to: FINE, part: 1 };
  let best = 0;
  try { best = Number(localStorage.getItem(BEST)) || 0; } catch { /* A browser may keep nothing. */ }
  /** Has everything that knows of a world know of this one. */
  function settle(onBridge: boolean) {
    isOnBridge = onBridge;
    world = onBridge ? bridge.world : LABYRINTH;
    flight = undefined;
    endStunt();
    maze.object.visible = church.object.visible = !onBridge;
    bridge.object.visible = onBridge;
    if (onBridge) hideChurchLights();
    else {
      sun.target.position.set(0, 0, metres(-12));
      sight.forget();
      lamps.enter(sites, fires);
    }
    storm.clear();
    sentries.clear();
    haunts = onBridge ? createHaunts(Math.random, bridge.floors, world.isSolid, 4) : castleHaunts;
    hunt.enter(world, onBridge ? bridge.factionAt : undefined);
    hoard.enter(onBridge ? bridge.loot : castleLoot);
    skies = { from: FINE, to: FINE, part: 1 };
    rain.forget();
    glassShown = sunShown = skyShown = -Infinity;
  }
  const castleLoot = hoard.loot;
  let stoodOn = -1;
  /** To the bridge: a new one unless it is to go on where the player is, only as wide as is wanted now. */
  function toBridge(width: number | undefined, isSame: boolean, greeting?: readonly [string, string]) {
    const number = isSame ? bridge.numberAt(place) : wanted.from ?? 0;
    let isAsked = false;
    travel(() => {
      if (!isSame) settle(true);
      bridge.begin({ seed: isSame ? bridge.seed() : wanted.seed ?? Math.floor(Math.random() * SEEDS), width, number });
      isAsked = true;
    }, () => {
      if (isAsked) bridge.keep(bridge.startsAt(number));
      return bridge.isReady();
    }, () => {
      settle(true);
      bridge.settle();
      stoodOn = number;
      if (!isSame) ring.clear();
      if (!isSame && !number && !named) awakening.begin(); else awakening.forget();
      goTo(bridge.entryOf(number), true);
      let isOlder = false;
      if (named && !isSame && !wasNamed) {
        wasNamed = true;
        const at = { x: named.x, y: bridge.baseAt(number) + named.up, z: START - named.far };
        // The spot that is nearest, and rather on the same storey.
        const farOf = (one: Place) => Math.hypot(one.x - at.x, (one.y - at.y) * 2.5, one.z - at.z);
        goTo(bridge.world.spots.reduce((best, one) => (one.size > -2 && farOf(one) < farOf(best) ? one : best)));
        turn(named.turn);
        isOlder = named.generation !== GENERATION;
      }
      skies = { from: bridge.skyOn(number), to: bridge.skyOn(number), part: 1 };
      if (isOlder) hoard.tell('This spot is from an older version', 'It may look different now');
      else if (greeting) hoard.tell(...greeting);
      else if (!isSame) hoard.tell('The endless bridge', bridge.factionsAt(place).map(({ name }) => name).join(' & '));
    });
  }
  /** A shot came from a side: it breaks a rune there, and if there is none it gets through, and that is the end. */
  function struck(from: Place) {
    storm.shake();
    if (mood !== 'hostile' || trip) return;
    if (ring.hit(from)) { sounds.play('pop', 0.9, 0.5); return; }
    sounds.play('thump', 1, 0.5);
    if (!isOnBridge) travel(() => {}, () => true, () => {
      ring.clear();
      goTo({ x: 0, y: 0, z: -9 });
      hoard.tell('That one got through', 'You wake in the church');
    });
    else toBridge(bridgeWidth, false, ['That one got through', `You came ${bridge.farOf(place)} m, and wake on a new bridge`]);
  }
  const toCastle = () => travel(() => {}, () => true, () => {
    settle(false);
    ring.clear();
    goTo({ x: 0, y: 0, z: -9 });
  });
  let bridgeWidth = bridge.width();

  /** What the mechs are like: friendly until the player asks for something else. */
  const MOODS = ['friendly', 'hostile', 'off'] as const;
  let mood: typeof MOODS[number] = 'friendly';
  hunt.befriend(true);
  /** How smoothly it went before the pause, and where, to be told to whoever can mend it. */
  let paused = '';
  let pausedAt = '';
  let wasNamed = false;
  const sharpness = createSharpness();
  const took: number[] = [];
  /** Milliseconds that the processor itself was at work on each of these pictures: what else a picture took went on the graphics. */
  const worked: number[] = [];
  function pause(isPaused: boolean) {
    if (isPaused && took.length) {
      const rate = took.length / took.reduce((sum, one) => sum + one, 0);
      camera.getWorldDirection(ahead);
      pausedAt = (isOnBridge && !trip && nameOf({ seed: bridge.seed(), width: bridge.width(), far: START - place.z, x: place.x, up: place.y - bridge.baseAt(bridge.numberAt(place)), turn: Math.atan2(-ahead.x, -ahead.z) }, { rate, sharpness: sharpness.scale(), isJerky: Math.max(...took) > JERK * [...took].sort((a, b) => a - b)[took.length >> 1] })) || '';
      const [i, j] = [place.x, place.z].map((v) => Math.round(v / CELL));
      const where = isOnBridge ? `section ${bridge.numberAt(place)}, seed ${bridge.seed()}` : `${ROOM[roomAt(i, j)]?.name ?? 'somewhere'}, ${i} ${j}`;
      paused = `${isOnBridge ? `${bridge.farOf(place)} m, best ${best} m. ` : ''}${Math.round(rate)} frames a second${sharpness.scale() < 1 ? ` at ${Math.round(sharpness.scale() * 100)}% sharpness` : ''}, ${(worked.reduce((sum, one) => sum + one, 0) / Math.max(1, worked.length)).toFixed(1)} ms of processor (${where})`;
    }
    // The hands point at the board from where the eyes are.
    if (isPaused && stunt.mode() !== 'off') {
      endStunt();
      rig.updateMatrixWorld(true);
    }
    if (isPaused) menu.open(camera);
    else {
      menu.close();
      // Another width has it built anew, from the section that the player is on.
      if (isOnBridge && !trip && bridgeWidth !== bridge.width()) toBridge(bridgeWidth, true);
    }
    storm.hold(isPaused);
    sounds.hush(isPaused);
    if (!isPaused && desk.isOn()) desk.grab();
  }
  const menu = createMenu([
    { says: () => 'Resume', choose: () => pause(false) },
    {
      says: () => `Mechs: ${mood}`,
      choose() {
        mood = MOODS[(MOODS.indexOf(mood) + 1) % MOODS.length];
        hunt.befriend(mood === 'friendly');
        if (mood === 'off') hunt.foes.clear();
      },
    },
    {
      says: () => (isOnBridge ? 'Back to the castle' : 'The endless bridge'),
      choose() {
        if (trip) return;
        pause(false);
        if (isOnBridge) toCastle();
        else toBridge(bridgeWidth, false);
      },
    },
    {
      says: () => `Bridge: ${bridgeWidth} m wide`,
      choose() { bridgeWidth = WIDTHS.find((one) => one > bridgeWidth) ?? WIDTHS[0]; },
    },
  ], () => paused, () => pausedAt);
  scene.add(menu.object);
  let wantedPause = false;

  const sticks: Partial<Record<XRHandedness, Gamepad>> = {};
  for (const k of [0, 1]) {
    const controller = renderer.xr.getController(k);
    let hand: XRHandedness = 'none';
    controller.addEventListener('connected', ({ data }) => {
      hand = data.handedness;
      sticks[hand] = data.gamepad;
    });
    controller.addEventListener('disconnected', () => { delete sticks[hand]; });
    storm.arm(controller, golem.grips[k]);
    menu.arm(controller);
    rig.add(controller);
  }
  const desk = createDesk(canvas, camera, [0, 1].map((k) => renderer.xr.getController(k)), (isPaused) => { if (isPaused !== menu.isOpen()) pause(isPaused); }, (kind) => { if (!trip) storm.make(kind); }, storm.jump, ring.turn);
  const isPlaying = () => renderer.xr.isPresenting || desk.isOn();
  // A thumbstick is the third and fourth of the standard axes; the first two are a touchpad's.
  const stickOf = (hand: XRHandedness) => ({ x: sticks[hand]?.axes[2] ?? 0, y: sticks[hand]?.axes[3] ?? 0 });

  let hour = 14.5;
  /** How far one is indoors, from 0 to 1, and how long until it thunders. */
  let sheltered = 0;
  let thunder = 10;
  let fogged = { near: 1e5, far: 1e6 };
  const [white, overhead] = [new THREE.Color(), new THREE.Vector3()];
  /** Rain and snow, what one hears of them, and the fog. `unit` is how long the eye's measure is. */
  function passWeather(seconds: number, unit: number) {
    camera.getWorldPosition(overhead).y += 1;
    if (!isOnBridge) {
      Object.assign(fog, { near: 1e5, far: 1e6 });
      heardRain(0, overhead);
      heardWind(0, overhead);
      rain.object.visible = false;
      return;
    }
    const wantedSky = bridge.skyOn(bridge.numberAt(place));
    if (skies.part < 1) skies.part = Math.min(1, skies.part + seconds / TURNS_IN);
    else if (wantedSky.season !== skies.to.season || wantedSky.weather !== skies.to.weather) skies = { from: skies.to, to: wantedSky, part: 0 };
    const amount = (of: 'rain' | 'snow') => (FALLS[skies.from.weather]?.[of] ?? 0) * (1 - skies.part) + (FALLS[skies.to.weather]?.[of] ?? 0) * skies.part;
    const falls = { rain: amount('rain'), snow: amount('snow'), wind };
    sheltered += ((world.isUnderSky(head) ? 0 : 1) - sheltered) * Math.min(1, seconds * 1.5);
    const reach = FOG.reach * (1 + FOG.indoors * sheltered);
    fogged = { near: skyFog.near * reach, far: skyFog.far * reach };
    fog.near = fogged.near * unit;
    fog.far = fogged.far * unit;
    toneMapped(horizon, fog.color);
    rain.object.visible = true;
    rain.draw(seconds, head, falls, white.setScalar(0.25 + 0.75 * daylight).lerp(horizon, 0.4));
    // Both are heard from all round.
    heardRain(falls.rain * (0.32 - 0.2 * sheltered), overhead);
    heardWind(Math.max(0, wind - 0.45) * (0.5 - 0.3 * sheltered), overhead);
    if (falls.rain > 0.9 && (thunder -= seconds) < 0) {
      thunder = THUNDER[0] + Math.random() * (THUNDER[1] - THUNDER[0]);
      sounds.play('thunder', 0.35 - 0.15 * sheltered, 0.7 + 0.2 * Math.random());
    }
  }
  let daylight = 1;
  const horizon = new THREE.Color();
  let skyFog = { near: 1e5, far: 1e6 };
  let wind = 0;
  const WARM = new THREE.Color(1, 0.85, 0.6);
  let glassShown = -Infinity;
  let sunShown = -Infinity;
  const hasLamp = (object: THREE.Object3D) => { let found = false; object.traverse((part) => { found ||= part instanceof THREE.Light; }); return found; };
  /** From elsewhere nobody sees them, and there are many. */
  const hideChurchLights = () => { for (const group of lights.object.children) for (const part of group.children) if (!hasLamp(part)) part.visible = false; };
  function showSky(seconds: number, isBy: boolean) {
    // In steps, so that the shadows do not swim.
    if (isOnBridge) sun.target.position.set(0, 0, metres(Math.floor((place.z - 45) / 12) * 12));
    const outside = skies.part < 1 ? mixSky(createSky({ hour, ...skies.from }), createSky({ hour, ...skies.to }), skies.part) : createSky({ hour, ...skies.to });
    skyFog = outside.fog;
    wind = outside.wind;
    const { direct } = outside;
    const sky = direct.source === 'sun' ? { ...outside, direct: { ...direct, colour: isOnBridge ? mixColours(SUN.colour, direct.colour, 0.4) : SUN.colour, strength: direct.strength * SUN.strength } } : outside;
    const strength = eyesUsedTo(sky);
    if (!isOnBridge && (isBy || seconds - glassShown > 1)) {
      lights.show(sky);
      glassShown = seconds;
      if (!isBy) hideChurchLights();
    }
    ambient.color.setHex(sky.ambient.sky);
    ambient.groundColor.setHex(sky.ambient.ground);
    const [within, without] = [sky.ambient.strength * DAYLIGHT_INSIDE + sky.direct.strength * OFF_THE_STONE, sky.ambient.strength * DAYLIGHT_OUTSIDE];
    ambient.intensity = strength * without;
    // The castles on the bridge say themselves what gets into each corner of them, so the rest is nearly dark.
    setInside((within / without) * (isOnBridge ? 0.35 : 1));
    sun.color.setHex(sky.direct.colour);
    sun.intensity = sky.direct.strength * strength;
    sun.position.copy(sun.target.position).addScaledVector(skyward(sky.direct.direction), metres(150));
    dome.show(sky);
    horizon.setHex(sky.gradient.horizon);
    const shine = Math.max(0.2, sky.ambient.strength * strength * 0.36);
    for (const material of maze.glass) material.color.setHex(sky.ambient.sky).lerp(WARM, 0.4).multiplyScalar(shine);
    daylight = Math.min(sky.ambient.strength / 2.3, 1);
    if (!isOnBridge) renderer.shadowMap.needsUpdate = true;
    if (Math.abs(seconds - sunShown) > (isOnBridge ? SHADOWS_AWAY : SKY_AWAY)) {
      renderer.shadowMap.needsUpdate = true;
      sun.shadow.needsUpdate = true;
      sunShown = seconds;
    }
  }
  showSky(0, true);
  // Every new sky makes new pools, and Three.js forgets a shader as soon as nothing uses it. This one, too small to see, goes on
  // using the pools' shader, or it would be built again for each sky.
  const pool = lights.object.getObjectByName('Light pool') as THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial> | undefined;
  if (pool) {
    // Of the same attributes as a pool, or it would have a shader of its own.
    const speck = new THREE.BufferGeometry().setFromPoints([0, 1, 2].map(() => new THREE.Vector3()));
    speck.setAttribute('lit', speck.getAttribute('position'));
    const keeper = new THREE.Mesh(speck, pool.material.clone());
    keeper.frustumCulled = false;
    scene.add(keeper);
  }

  function resize() {
    const { clientWidth: width, clientHeight: height } = canvas;
    // While a headset is drawn to, its size is the headset's own.
    if (!width || !height || renderer.xr.isPresenting) return;
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    renderer.setSize(width, height, false);
    camera.aspect = width / height;
    camera.updateProjectionMatrix();
  }
  new ResizeObserver(resize).observe(canvas);
  renderer.xr.addEventListener('sessionstart', () => {
    if (desk.isOn()) {
      desk.leave();
      pause(false);
    }
    sounds.wake();
    hoard.tell('Press A, B, X or Y to pause', 'and to make the mechs friendly, hostile or gone');
  });
  renderer.xr.addEventListener('sessionend', () => {
    pause(false);
    camera.position.set(0, 1.6, 0);
    camera.quaternion.identity();
    camera.scale.setScalar(1);
    resize();
  });

  /** Has the next pictures drawn with fewer dots if these come too late. Not every browser can do it. */
  function keepUp(passed: number, picture: XRFrame) {
    const space = renderer.xr.getReferenceSpace();
    const views = space && picture.getViewerPose(space)?.views;
    if (!views?.length || typeof views[0].requestViewportScale !== 'function' || passed > 0.25) return;
    const scale = sharpness.pass(passed, 1 / (picture.session.frameRate || 72));
    for (const view of views) view.requestViewportScale(scale);
  }
  const [facing, upright, over, middle] = [new THREE.Vector3(), new THREE.Quaternion(), new THREE.Vector3(0, 1, 0), new THREE.Vector3()];
  const limbs = [0, 1].map(() => new THREE.Matrix4());
  let faced: number | undefined;
  let wasWhole = false;
  let open = 1;
  /** Puts the golem where the player is: all of them in a stunt, and else only the forearms that they see of themselves. */
  function dressUp(seconds: number) {
    const isStunt = stunt.mode() !== 'off';
    // Nobody sees the inside of their own chest.
    const isWhole = isStunt && stunt.view().distanceTo(stunt.middle) > (wasWhole ? NEAREST.stays : NEAREST.comes);
    wasWhole = isWhole;
    const isLimp = stunt.mode() === 'limp';
    headTo(middle).multiplyScalar(METRES_PER_UNIT).y -= EYES;
    if (!isStunt) {
      // The body turns after the head.
      camera.getWorldDirection(facing);
      const to = Math.atan2(-facing.x, -facing.z);
      const off = Math.atan2(Math.sin(to - (faced ?? to)), Math.cos(to - (faced ?? to)));
      faced = (faced ?? to) + off * Math.min(1, seconds * 6);
      upright.setFromAxisAngle(over, faced);
    } else faced = undefined;
    open += ((world.isUnderSky(head) ? 1 : 0.15) - open) * Math.min(1, seconds * 3);
    const [body, turned] = isStunt ? [stunt.middle, stunt.turned] : [middle, upright];
    const hands = [0, 1].map((k) => {
      const pointer = renderer.xr.getController(k);
      if (!isPlaying() || !pointer.visible) return undefined;
      return isLimp ? golem.limp(k, body, turned, seconds, limbs[k]) : limbs[k].copy(pointer.matrixWorld);
    });
    golem.pose({ middle: body, turned, hands, isWhole, sky: open, charge: Math.min(1, storm.power() / CARRIES[runesIn(2, 1)]) }, seconds);
    golem.object.updateMatrixWorld(true);
  }
  let before = 0;
  /** Seconds that have passed, but for those in a pause. */
  let seconds = 0;
  let recharged = 0;
  const ringHead = { at: new THREE.Vector3(), way: new THREE.Quaternion() };
  let skyShown = 0;
  let knowsLeap = false;
  let wasBy = true;
  // All of it is sent to the graphics chip now, for it would halt the player when a room is first looked into.
  for (const part of scenery) part.frustumCulled = false;
  renderer.render(scene, camera);
  for (const part of scenery) part.frustumCulled = true;
  bridge.warmth.removeFromParent();
  bridge.object.visible = veil.visible = false;

  renderer.setAnimationLoop((now: number, picture?: XRFrame) => {
    const began = performance.now();
    const frame = Math.min(Math.max(now / 1000 - before, 0), 0.1);
    if (!menu.isOpen() && now / 1000 > before) took.push(now / 1000 - before);
    // Of the last few seconds.
    if (took.length > 200) took.shift();
    if (picture && !trip && now / 1000 > before) keepUp(now / 1000 - before, picture);
    before = now / 1000;
    if (renderer.xr.isPresenting) {
      const isWanted = wantsPause(Object.values(sticks));
      if (isWanted && !wantedPause) pause(!menu.isOpen());
      wantedPause = isWanted;
    }
    const isPaused = menu.isOpen();
    passBlink(frame);
    passTrip(frame);
    const isAway = isPaused || trip?.phase === 'away' || trip?.phase === 'out';
    const passed = isPaused ? 0 : frame;
    seconds += passed;
    const looked = desk.isOn() ? desk.look(isPaused, frame) : 0;
    if (isPlaying()) {
      walk(isAway && !flight ? { x: 0, y: 0 } : stickOf('left'), isPaused ? 0 : frame);
      const side = turnOf(stickOf('right').x, isAway ? 0 : frame) + (isAway ? 0 : looked);
      if (side) turn(side);
      passStunt(isPaused ? 0 : frame);
    }
    hour = hourAfter(hour, passed);
    const isBy = !isOnBridge && Math.abs(place.x) < ARM + BY_CHURCH && place.z > NAVE - BY_CHURCH && place.z < CHANCEL + BY_CHURCH;
    if (wasBy && !isBy) hideChurchLights();
    if (seconds - skyShown > (isBy ? SKY_EVERY : SKY_AWAY) || (isBy && !wasBy)) {
      showSky(seconds, isBy);
      skyShown = seconds;
    }
    wasBy = isBy;
    // The dust is sized by how far off it is: in metres in VR, as the lamps are.
    const layer = renderer.xr.isPresenting ? renderer.xr.getBaseLayer() as XRWebGLLayer | null : null;
    camera.userData.pixelsHigh = layer ? layer.framebufferHeight * METRES_PER_UNIT : canvas.height;
    if (!isOnBridge) sight.look(place);
    else if (trip?.phase !== 'away') {
      const number = bridge.numberAt(place);
      if (bridge.keep(bridge.farOf(place))) {
        hunt.foes.forget();
        sentries.forget();
        rain.forget();
      }
      if (!wanted.from && bridge.farOf(place) > best) best = bridge.farOf(place);
      // Once there is enough for it, and nothing else to be told.
      if (!knowsLeap && !trip && seconds > 20 && storm.power() >= 4) {
        knowsLeap = true;
        hoard.tell('Thunder jump', renderer.xr.isPresenting ? 'Point both wands down, hold both triggers, and let go' : 'Hold the space bar, or A, and let go');
      }
      if (number > stoodOn && !trip) {
        stoodOn = number;
        try { localStorage.setItem(BEST, String(best)); } catch { /* Then it is forgotten. */ }
        // Whoever was left upstairs shoots after them.
        const guards = hunt.foes.guardsOf(bridge.castleOf(number));
        const left = hunt.foes.worksOf(bridge.castleOf(number));
        if (bridge.isLeft(number) && mood !== 'off' && left) hoard.tell(`${left} ${left === 1 ? 'factory' : 'factories'} left working`, 'Mechs will come after you until the next castle');
        else if (bridge.isLeft(number) && mood !== 'off') hoard.tell(guards ? `${guards} ${guards === 1 ? 'guard' : 'guards'} left upstairs` : 'The castle is cleared', guards ? 'Mind your back' : 'Nobody is left to shoot after you');
        if (bridge.isGate(number)) {
          const two = bridge.factionsAt(place);
          const known = two.map((one) => one.known).join('; ');
          hoard.tell(two.map(({ name }) => name).join(' & '), `${known[0].toUpperCase()}${known.slice(1)}`);
        }
      }
      lamps.enter([...bridge.sites(), ...hunt.torches()], bridge.fires());
    }
    // Where the eyes and the hands are. All the rest is asked for as it is drawn.
    rig.updateMatrixWorld();
    glows.begin();
    dressUp(passed);
    sounds.listen(camera);
    headTo(eye).multiplyScalar(METRES_PER_UNIT);
    camera.getWorldDirection(ahead);
    Object.assign(head, { x: eye.x, y: eye.y, z: eye.z });
    // The mechs come only once the player is in here.
    const player = { eye: { x: eye.x, y: eye.y, z: eye.z }, floor: place.y, look: { x: ahead.x, y: ahead.y, z: ahead.z } };
    hunt.draw(passed, isPlaying() && mood !== 'off' && !trip && !awakening.sleep() ? player : undefined, struck);
    const unit = renderer.xr.isPresenting ? METRES_PER_UNIT : 1;
    passWeather(passed, unit);
    bearings.draw(passed, renderer.xr.isPresenting, isOnBridge && isPlaying(), isOnBridge && isPlaying() && mood !== 'off' ? factoriesHere() : []);
    const seenFrom = picture && renderer.xr.isPresenting ? picture.getViewerPose(renderer.xr.getReferenceSpace()!)?.transform : undefined;
    // Right where the head is now: the camera's own place is from the last picture.
    if (seenFrom) { ringHead.at.copy(seenFrom.position); ringHead.way.copy(seenFrom.orientation); } else { ringHead.at.copy(camera.position); ringHead.way.copy(camera.quaternion); }
    ring.draw(passed, {
      head: ringHead, isInHeadset: renderer.xr.isPresenting, isOn: isPlaying() && !isPaused && !trip && awakening.sleep() < 1 && stunt.mode() === 'off',
      pointers: [0, 1].map((k) => { const hand = renderer.xr.getController(k); return hand.visible && !hand.userData.aim ? hand : undefined; }),
    });
    const every = COMES_BACK[runesIn(2, 2)];
    if (every && storm.power() < CARRIES[runesIn(2, 1)] && isPlaying()) { if ((recharged += passed) > every) { recharged = 0; storm.give(1); } } else recharged = 0;
    const stroke = awakening.draw(passed, isOnBridge ? bridge.rotunda() : undefined, daylight, isPlaying() && !trip);
    if (stroke) {
      const { x, y, z } = bridge.rotunda()!;
      storm.shine(middle.set(metres(x), metres(y + 2.5), metres(z)), 2.2 * stroke);
    }
    hoard.draw(passed, isPlaying() ? { x: eye.x, y: place.y, z: eye.z } : undefined, eye.y);
    lamps.draw(passed, seconds, camera.getWorldPosition(eye), unit);
    eye.multiplyScalar(METRES_PER_UNIT);
    haunts.pass(passed);
    storm.draw(passed, world.isUnderSky(head) ? daylight : daylight * 0.8, unit);
    sentries.draw(passed, world.isUnderSky(head) ? daylight : daylight * 0.8);
    if (isOnBridge) bridge.draw(seconds, frame, { x: eye.x, y: eye.y, z: eye.z }, stroke, { horizon, light: daylight, fog: fogged });
    else maze.draw(seconds, { horizon, light: daylight });
    glows.end();
    menu.draw();
    if (!isOnBridge) flicker(seconds);
    if (isBy) lights.draw(seconds, camera);
    renderer.render(scene, camera);
    if (!isPaused) worked.push(performance.now() - began);
    if (worked.length > took.length) worked.splice(0, worked.length - took.length);
  });

  if (wanted.width) bridgeWidth = fitWidth(wanted.width);
  if (wanted.onBridge) toBridge(bridgeWidth, false);

  /** Starts without a headset, with the mouse and keys. */
  function playHere() {
    sounds.wake();
    desk.start();
    hoard.tell('Press Esc or Start to pause', 'and to make the mechs friendly, hostile or gone');
  }

  return { button: VRButton.createButton(renderer), playHere, rig, hour: () => hour, renderer, storm, golem, sentries, hunt, hoard, ring, place, menu, scenery, bakeSight: (part, parts) => bakeSight(renderer, scenery, { x: 0, y: 0, z: -9 }, part, parts), look: sight.look, goTo, bridge, travel(to) {
    if (to === 'castle') toCastle();
    else toBridge(bridgeWidth, false);
  } };
}
