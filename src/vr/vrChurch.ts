// A church, and a labyrinth round it, to walk about in with a VR headset (WebXR).
import * as THREE from 'three';
import { VRButton } from 'three/addons/webxr/VRButton.js';
import { eyesUsedTo } from '../lighting/shaft';
import { createWindowLights } from '../lighting/windowLights';
import type { MaterialLibrary } from '../materials/library';
import { createFlicker } from '../props/candles';
import { METRES_PER_UNIT, metres } from '../scale';
import { buildChurch } from './church';
import { buildMaze, cornersOf } from '../maze/build';
import { bakeSight } from '../maze/bakeSight';
import { CELL, ROOM, roomAt } from '../maze/plan';
import { createSight, type Sight } from '../maze/sight';
import sightData from '../maze/sight.json';
import { canSee, isSolid, isUnderSky, SPOTS, spotBy, stepsFrom, strikes, walkBy, type Place } from '../maze/space';
import { setInside } from '../maze/stone';
import { lightThriftily } from '../render/thriftyLights';
import { createSkyDome, skyward } from '../render/skyDome';
import { ARM, CHANCEL, NAVE } from './plan';
import { createSky } from '../sky/sky';
import type { MechModel } from '../mechs/models';
import { createGlows } from './glows';
import { createHunt, type Hunt } from './hunt';
import { createHaunts } from './haunts';
import { createLamps, type LampSite } from './lamps';
import { createHoard, type Hoard } from './loot';
import { createMenu, wantsPause } from './menu';
import { createSounds } from './sounds';
import { hourAfter, stepOf, turnOf } from './steps';
import { createStorm, type Storm } from './storm';

export interface VrChurch {
  /** Enters VR, or says that there is none. */
  button: HTMLElement;
  /** The player's place in the church, in grid units; the headset moves about within it, in metres. */
  rig: THREE.Object3D;
  hour(): number;
  renderer: THREE.WebGLRenderer;
  storm: Storm;
  hunt: Hunt;
  hoard: Hoard;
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
const BY_CHURCH = 12;
/** How far a head may lean from where its feet are, in metres. */
const LEANS = 0.3;

export function createVrChurch(canvas: HTMLCanvasElement, library: MaterialLibrary, mechs: readonly MechModel[]): VrChurch {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  lightThriftily();
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.autoUpdate = false;
  renderer.xr.enabled = true;
  renderer.xr.setFoveation(1);
  // What is near goes first, whatever it is made of, so that what it hides is never worked out. Three.js would go by material.
  renderer.setOpaqueSort((a, b) => a.groupOrder - b.groupOrder || a.renderOrder - b.renderOrder || a.z - b.z || a.id - b.id);

  const scene = new THREE.Scene();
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
  renderer.shadowMap.render = (...all) => {
    caster.visible = true;
    throwShadows(...all);
    caster.visible = false;
  };
  const scenery = [...stones, ...maze.object.children as THREE.Mesh[]];
  const sight = createSight(scenery, sightData);
  const dome = createSkyDome();
  // The sun or the moon, for everything that is not in the church: there it comes through the windows' own lights.
  const sun = new THREE.DirectionalLight();
  sun.target.position.set(0, 0, metres(-12));
  sun.castShadow = true;
  sun.shadow.mapSize.set(3072, 3072);
  Object.assign(sun.shadow.camera, { left: -metres(96), right: metres(96), top: metres(96), bottom: -metres(96), near: 1, far: metres(300) });
  // It is thrown anew less often than the church's own pools of light.
  sun.shadow.autoUpdate = false;
  sun.shadow.bias = -0.0004;
  sun.shadow.normalBias = 0.06;
  const place = { x: 0, y: 0, z: -9 };
  const camera = new THREE.PerspectiveCamera(70, 1, 0.05, 900);
  const glows = createGlows(900);
  const sounds = createSounds();
  const hunt = createHunt(mechs, glows, sounds, camera);
  const hoard = createHoard(glows, sounds, camera, place);
  const eye = new THREE.Vector3();
  const ahead = new THREE.Vector3();
  const head = { x: 0, y: 1.6, z: 0 };
  // Clouds gather over whatever can be walked to from the start.
  const steps = stepsFrom(spotBy(place), -1);
  const haunts = createHaunts(Math.random, SPOTS.filter((_, k) => steps[k] >= 0), isSolid);
  const storm = createStorm({
    placeOne: (others) => haunts.placeOne(head, others), taken: haunts.take, isLost: (at) => haunts.isLost(at, head),
    canSee, strikes, glows, sounds, strike: hunt.strike, isAimedAt: hunt.isAimedAt,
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
  scene.add(church.object, lights.object, ambient, sun, sun.target, caster, maze.object, dome.object, lamps.object, storm.object, hunt.object, hoard.object, glows.mesh);
  const flicker = createFlicker(church.object);

  const rig = new THREE.Group();
  rig.scale.setScalar(metres(1));
  rig.position.set(metres(place.x), 0, metres(place.z));
  rig.rotation.y = Math.PI;
  camera.position.y = 1.6;
  rig.add(camera);
  scene.add(rig);

  /** Walks the player on the way they look, over floors, stairs and bridges. */
  function walk(stick: { x: number; y: number }, seconds: number) {
    camera.getWorldDirection(ahead);
    const step = stepOf(stick, Math.atan2(-ahead.x, -ahead.z), seconds);
    camera.getWorldPosition(eye).multiplyScalar(METRES_PER_UNIT);
    // They may have walked about their own room too, and their feet go after their head as far as there is room to stand.
    const here = walkBy({ ...place }, { x: eye.x - place.x, z: eye.z - place.z });
    const [aside, beyond] = [eye.x - here.x, eye.z - here.z];
    const leant = Math.hypot(aside, beyond);
    const next = step.x || step.z ? walkBy(here, step) : here;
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
    const { x, z } = camera.getWorldPosition(eye);
    rig.rotation.y += angle;
    rig.updateMatrixWorld(true);
    // In VR the camera's own place is written only as it draws, so it is worked out here from where it is on the rig.
    const now = rig.localToWorld(camera.position.clone());
    rig.position.x += x - now.x;
    rig.position.z += z - now.z;
  }

  /** What the mechs are like: friendly until the player asks for something else. */
  const MOODS = ['friendly', 'hostile', 'off'] as const;
  let mood: typeof MOODS[number] = 'friendly';
  hunt.befriend(true);
  /** How smoothly it went before the pause, and where, to be told to whoever can mend it. */
  let paused = '';
  const took: number[] = [];
  function pause(isPaused: boolean) {
    if (isPaused && took.length) {
      const rate = took.length / took.reduce((sum, one) => sum + one, 0);
      const [i, j] = [place.x, place.z].map((v) => Math.round(v / CELL));
      paused = `${Math.round(rate)} frames a second here (${ROOM[roomAt(i, j)]?.name ?? 'somewhere'}, ${i} ${j})`;
    }
    if (isPaused) menu.open(camera);
    else menu.close();
    storm.hold(isPaused);
    sounds.hush(isPaused);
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
  ], () => paused);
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
    storm.arm(controller);
    menu.arm(controller);
    rig.add(controller);
  }
  // A thumbstick is the third and fourth of the standard axes; the first two are a touchpad's.
  const stickOf = (hand: XRHandedness) => ({ x: sticks[hand]?.axes[2] ?? 0, y: sticks[hand]?.axes[3] ?? 0 });

  let hour = 14.5;
  let daylight = 1;
  const horizon = new THREE.Color();
  const WARM = new THREE.Color(1, 0.85, 0.6);
  let glassShown = -Infinity;
  let sunShown = -Infinity;
  const hasLamp = (object: THREE.Object3D) => { let found = false; object.traverse((part) => { found ||= part instanceof THREE.Light; }); return found; };
  /** From elsewhere nobody sees them, and there are many. */
  const hideChurchLights = () => { for (const group of lights.object.children) for (const part of group.children) if (!hasLamp(part)) part.visible = false; };
  function showSky(seconds: number, isBy: boolean) {
    const outside = createSky({ hour, season: 'autumn', weather: 'clear' });
    const { direct } = outside;
    const sky = direct.source === 'sun' ? { ...outside, direct: { ...direct, colour: SUN.colour, strength: direct.strength * SUN.strength } } : outside;
    const strength = eyesUsedTo(sky);
    if (isBy || seconds - glassShown > 1) {
      lights.show(sky);
      glassShown = seconds;
      if (!isBy) hideChurchLights();
    }
    ambient.color.setHex(sky.ambient.sky);
    ambient.groundColor.setHex(sky.ambient.ground);
    const [within, without] = [sky.ambient.strength * DAYLIGHT_INSIDE + sky.direct.strength * OFF_THE_STONE, sky.ambient.strength * DAYLIGHT_OUTSIDE];
    ambient.intensity = strength * without;
    setInside(within / without);
    sun.color.setHex(sky.direct.colour);
    sun.intensity = sky.direct.strength * strength;
    sun.position.copy(sun.target.position).addScaledVector(skyward(sky.direct.direction), metres(150));
    dome.show(sky);
    horizon.setHex(sky.gradient.horizon);
    const shine = Math.max(0.2, sky.ambient.strength * strength * 0.36);
    for (const material of maze.glass) material.color.setHex(sky.ambient.sky).lerp(WARM, 0.4).multiplyScalar(shine);
    daylight = Math.min(sky.ambient.strength / 2.3, 1);
    renderer.shadowMap.needsUpdate = true;
    if (Math.abs(seconds - sunShown) > SKY_AWAY) {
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

  let before = 0;
  /** Seconds that have passed, but for those in a pause. */
  let seconds = 0;
  let skyShown = 0;
  let wasBy = true;
  // All of it is sent to the graphics chip now, for it would halt the player when a room is first looked into.
  for (const part of scenery) part.frustumCulled = false;
  renderer.render(scene, camera);
  for (const part of scenery) part.frustumCulled = true;

  renderer.setAnimationLoop((now: number) => {
    const frame = Math.min(Math.max(now / 1000 - before, 0), 0.1);
    if (!menu.isOpen() && now / 1000 > before) took.push(now / 1000 - before);
    // Of the last few seconds.
    if (took.length > 200) took.shift();
    before = now / 1000;
    if (renderer.xr.isPresenting) {
      const isWanted = wantsPause(Object.values(sticks));
      if (isWanted && !wantedPause) pause(!menu.isOpen());
      wantedPause = isWanted;
    }
    const isPaused = menu.isOpen();
    const passed = isPaused ? 0 : frame;
    seconds += passed;
    if (renderer.xr.isPresenting) {
      walk(isPaused ? { x: 0, y: 0 } : stickOf('left'), frame);
      const side = turnOf(stickOf('right').x, isPaused ? 0 : frame);
      if (side) turn(side);
    }
    hour = hourAfter(hour, passed);
    const isBy = Math.abs(place.x) < ARM + BY_CHURCH && place.z > NAVE - BY_CHURCH && place.z < CHANCEL + BY_CHURCH;
    if (wasBy && !isBy) hideChurchLights();
    if (seconds - skyShown > (isBy ? SKY_EVERY : SKY_AWAY) || (isBy && !wasBy)) {
      showSky(seconds, isBy);
      skyShown = seconds;
    }
    wasBy = isBy;
    // The dust is sized by how far off it is: in metres in VR, as the lamps are.
    const layer = renderer.xr.isPresenting ? renderer.xr.getBaseLayer() as XRWebGLLayer | null : null;
    camera.userData.pixelsHigh = layer ? layer.framebufferHeight * METRES_PER_UNIT : canvas.height;
    sight.look(place);
    scene.updateMatrixWorld();
    glows.begin();
    sounds.listen(camera);
    camera.getWorldPosition(eye).multiplyScalar(METRES_PER_UNIT);
    camera.getWorldDirection(ahead);
    Object.assign(head, { x: eye.x, y: eye.y, z: eye.z });
    // The mechs come only once the player is in here.
    const player = { eye: { x: eye.x, y: eye.y, z: eye.z }, floor: place.y, look: { x: ahead.x, y: ahead.y, z: ahead.z } };
    hunt.draw(passed, renderer.xr.isPresenting && mood !== 'off' ? player : undefined, storm.shake);
    const unit = renderer.xr.isPresenting ? METRES_PER_UNIT : 1;
    hoard.draw(passed, renderer.xr.isPresenting ? { x: eye.x, y: place.y, z: eye.z } : undefined);
    lamps.draw(passed, seconds, eye.multiplyScalar(metres(1)), unit);
    haunts.pass(passed);
    storm.draw(passed, isUnderSky(head) ? daylight : daylight * 0.8, unit);
    maze.draw(seconds, { horizon, light: daylight });
    glows.end();
    menu.draw();
    flicker(seconds);
    if (isBy) lights.draw(seconds, camera);
    renderer.render(scene, camera);
  });

  return { button: VRButton.createButton(renderer), rig, hour: () => hour, renderer, storm, hunt, hoard, place, menu, scenery, bakeSight: (part, parts) => bakeSight(renderer, scenery, { x: 0, y: 0, z: -9 }, part, parts), look: sight.look, goTo(to) {
    Object.assign(place, to);
    camera.getWorldPosition(eye);
    rig.position.x += metres(to.x) - eye.x;
    rig.position.z += metres(to.z) - eye.z;
    rig.position.y = metres(to.y);
  } };
}
