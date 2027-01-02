// The endless bridge as it is played: it has sections made ahead of the player on another thread, sends them to the graphics chip a
// little at a time, lets them rise out of the clouds, and forgets those far behind.
import * as THREE from 'three';
import type { MaterialLibrary, MaterialName } from '../materials/library';
import type { Place } from '../maze/walking';
import { setSnow, shaded, stoneMaterial } from '../maze/stone';
import { cloudsBelow, glassMaterial, waterMaterial, type SkyUniforms } from '../maze/waters';
import { flowerMaterial } from '../props/flowerMaterial';
import { sleeps } from '../render/sleeps';
import { createRng } from '../rng';
import { metres } from '../scale';
import { deriveSeed } from '../materials/noise';
import type { FireSpot, LampSite } from '../vr/lamps';
import type { Loot, Piece } from '../vr/loot';
import { anyShape } from '../vr/runes';
import { camouflages } from '../mechs/models';
import { factionsOf } from './factions';
import { createFogBank } from './fogBank';
import { createMagicCircle } from './magicCircle';
import { createHouseSets, HOUSE_STONED, SETS } from './houseSets';
import { landOf, skyOn } from './lands';
import { SHEET } from './pictures';
import { layerOf } from './layers';
import { boundsOf, castlePart, numberAt, partOf, setWidth, START, startOf, stretchOf } from './layout';
import type { Lot, Made, Spans } from './make';
import type { Order } from './section';
import { AHEAD, BEHIND, fitWidth, SLACK } from './settings';
import { createLooker, roomAt, type Sights } from './sights';
import { createBridgeWorld, DEEP, widthOf } from './world';

const NAMES: readonly MaterialName[] = ['Flagstone floor', 'Ashlar wall', 'Rubble wall', 'Carved stone', 'Meadow grass', 'Gravel', 'Box hedge', 'Rough timber', 'Wrought iron', 'Chequered tile floor', 'Roof slates', 'Gilding', 'Tapestry'];
/** How deep the clouds are under it, in metres. */
const CLOUDS_AT = -62;
/** From how deep a section rises, and in how many seconds. */
const RISES = { from: -70, for: 5 };
/** The most that goes to the graphics chip for one picture, in bytes. */
const SLICE = 220_000;
/** Small carving is left out beyond this, in metres. */
const FINE_WITHIN = 48;
/** And what stands in rooms with a roof beyond this. */
const INDOORS_WITHIN = 45;
/** The same for posts, lamps and other small things. */
const SMALL_WITHIN = 80;
/** Whoever stands no higher than this over a castle's ground sees next to nothing of what is behind it. */
const HIDES = 14;
/** Seconds of each picture that go to making a new section ready to be walked on. */
const READIES = 0.0012;
/** With less daylight than this the mechs light their torches outdoors too. */
const NIGHT = 0.22;
/** As on the walls of the castle. */
const REACH = metres(17);

const SHELL = new Set<string>(['Ashlar wall', 'Rubble wall', 'Flagstone floor', 'Chequered tile floor', 'Meadow grass', 'Roof slates']);
const [looker, seer] = [new THREE.Vector3(), new THREE.Vector3()];
/** What can be seen in a castle is asked again once the eyes have moved so far, in metres. */
const LOOKS = 0.2;

interface Shown { sights?: Sights; /** Pictures since it last moved or had something new. */ still: number; base: number; group: THREE.Group; pieces: { mesh: THREE.Mesh; box: THREE.Box3; within: number; isShell: boolean; rooms?: number[] }[]; /** Which rooms of a castle can be seen, and from where that was asked last. */ look?: ReturnType<typeof createLooker>; seen?: Uint8Array; seenFrom: THREE.Vector3; shadow: THREE.Mesh; waiting: THREE.Mesh[]; fresh: THREE.Mesh[]; age: number; sites: LampSite[]; fires: FireSpot[] }

export type Bridge = ReturnType<typeof createBridge>;

export function createBridge(library: MaterialLibrary, send: (texture: THREE.Texture) => void) {
  const object = new THREE.Group();
  object.name = 'endless bridge';
  /** What throws its shadows: seen only while those are drawn. */
  const casters = new THREE.Group();
  const casterMaterial = new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false });
  const uniforms: SkyUniforms = { time: { value: 0 }, horizon: { value: new THREE.Color() }, light: { value: 1 }, fog: { value: new THREE.Vector2(1e5, 1e6) } };
  const houses = createHouseSets(library, send);
  const isStoned = (name: Lot['name']): name is MaterialName => (HOUSE_STONED as readonly string[]).includes(name);
  const water = Object.assign(waterMaterial(uniforms), { side: THREE.DoubleSide });
  // Painted on a thread of its own, while the page starts.
  const sheet = new THREE.DataTexture(new Uint8Array([90, 80, 70, 120]), 1, 1);
  Object.assign(sheet, { colorSpace: THREE.SRGBColorSpace, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter, generateMipmaps: true, anisotropy: 4, needsUpdate: true });
  const painter = new Worker(new URL('./worker.ts', import.meta.url), { type: 'module' });
  painter.onmessage = ({ data }: MessageEvent<Uint8Array<ArrayBuffer>>) => {
    painter.terminate();
    sheet.dispose();
    sheet.image = { data, width: SHEET, height: SHEET };
    sheet.needsUpdate = true;
  };
  painter.postMessage({ camo: camouflages().slice() });
  const glass = glassMaterial(uniforms, sheet);
  const cloth = shaded(new THREE.MeshLambertMaterial({ map: sheet, side: THREE.DoubleSide }));
  const flowers = shaded(flowerMaterial('summer'), { value: 1 });
  const sea = cloudsBelow(uniforms);
  sea.position.y = metres(CLOUDS_AT);
  sea.renderOrder = 0.5;
  sea.frustumCulled = false;
  object.add(sea);
  const fogBank = createFogBank(uniforms);
  object.add(fogBank.object);
  /** It is made for one width, and is as large as that is wanted. */
  const magic = createMagicCircle(108);
  object.add(magic.mesh);
  const spans: Spans = { ...Object.fromEntries(NAMES.map((name) => [name, library.span(name)])), Dyed: library.span('Carved stone') };
  const plainOf = (name: Lot['name'], stretch: number) => (name === 'Water' ? water : name === 'Flowers' ? flowers : name === 'Glass' ? glass : name === 'Cloth' ? cloth : name === 'Dyed' ? stoneMaterial(library, 'Carved stone') : stoneMaterial(isStoned(name) ? houses.libraryOf(stretch) : library, name));
  /** Where two of them are in the very same place, the one that is later in the list is seen, and neither flickers through the other. */
  const materialOf = (name: Lot['name'], stretch: number) => Object.assign(plainOf(name, stretch), layerOf(name));
  // One speck of everything goes through the graphics chip before anybody plays, for its shaders and pictures to be there.
  const speck = new THREE.BufferGeometry();
  for (const [name, size] of [['position', 3], ['normal', 3], ['uv', 2]] as const) speck.setAttribute(name, new THREE.Float32BufferAttribute(new Float32Array(3 * size), size));
  speck.setAttribute('shade', new THREE.BufferAttribute(new Uint8Array(12), 4, true));
  const warmth = new THREE.Group();
  for (const name of [...NAMES, 'Dyed', 'Water', 'Flowers', 'Glass', 'Cloth'] as const) {
    for (const set of isStoned(name) ? Array.from({ length: SETS }, (_, k) => k) : [0]) {
      const mesh = new THREE.Mesh(speck, materialOf(name, set));
      mesh.receiveShadow = name !== 'Water' && name !== 'Glass';
      mesh.frustumCulled = false;
      warmth.add(mesh);
    }
  }

  const bridge = createBridgeWorld(1, () => uniforms.light.value < NIGHT);
  const houseOf = (stretch: number) => landOf(seed, stretch).house;
  /** Whether a land's stone is ready to be shown. */
  const isDressed = (stretch: number) => houses.dress(stretch, houseOf(stretch), [...shown.keys()].some((number) => stretchOf(seed, number) !== stretch && stretchOf(seed, number) % SETS === stretch % SETS));
  const shown = new Map<number, Shown>();
  let worker: Worker | undefined;
  /** Tells what was asked for before everything was built anew from what is wanted now. */
  let run = 0;
  let asked: number | undefined;
  /** The last castle that has been thought out ahead. */
  let thoughtOut = 0;
  const ready: Made[] = [];
  let [seed, width] = [1, fitWidth(NaN)];
  /** The widths that have been settled: a section that stands has been fitted to those beside it. */
  const widths = new Map<number, number>();
  const settledWidth = (number: number) => {
    if (!widths.has(number)) widths.set(number, widthOf(seed, number, width));
    return widths.get(number)!;
  };
  let from = 0;
  let farthest = 0;
  let sites: LampSite[] = [];
  let fires: FireSpot[] = [];

  function ask(number: number) {
    if (!worker) {
      worker = new Worker(new URL('./worker.ts', import.meta.url), { type: 'module' });
      worker.onmessage = ({ data }: MessageEvent<{ made: Made; run: number }>) => {
        if (data.run !== run) return;
        asked = undefined;
        ready.push(data.made);
      };
    }
    asked = number;
    const order: Order = { seed, number, bridge: width, width: settledWidth(number), before: number ? settledWidth(number - 1) : 0, after: settledWidth(number + 1) };
    worker.postMessage({ order, spans, run });
  }
  const geometryOf = ({ attributes, index }: Lot) => {
    const shape = new THREE.BufferGeometry();
    for (const { name, array, size, normalized } of attributes) shape.setAttribute(name, new THREE.BufferAttribute(array, size, normalized));
    return shape.setIndex(new THREE.BufferAttribute(index, 1));
  };
  function show(made: Made) {
    const group = new THREE.Group();
    group.position.set(0, metres(made.base + RISES.from), metres(startOf(seed, made.number)));
    const pieces: Shown['pieces'] = [];
    const corner = new THREE.Vector3(0, metres(made.base), metres(startOf(seed, made.number)));
    const waiting = made.lots.map((lot) => {
      const mesh = new THREE.Mesh(geometryOf(lot), materialOf(lot.name, stretchOf(seed, made.number)));
      mesh.name = `${made.number} ${lot.name}${lot.strip !== undefined ? ', fine' : lot.isIndoors ? ', indoors' : lot.rooms ? ', walls' : ''}`;
      mesh.receiveShadow = lot.name !== 'Water' && lot.name !== 'Glass';
      mesh.matrixAutoUpdate = false;
      mesh.geometry.computeBoundingBox();
      pieces.push({
        mesh, box: mesh.geometry.boundingBox!.clone().translate(corner), isShell: SHELL.has(lot.name), rooms: lot.rooms,
        within: lot.strip !== undefined ? metres(FINE_WITHIN) : lot.isIndoors ? metres(INDOORS_WITHIN) : lot.isSmall ? metres(SMALL_WITHIN) : Infinity,
      });
      return mesh;
    });
    const shadow = new THREE.Mesh(geometryOf(made.shadow), casterMaterial);
    shadow.castShadow = true;
    shadow.position.set(0, metres(made.base), metres(startOf(seed, made.number)));
    const own = made.flames.map(({ x, y, z, size }) => ({ at: new THREE.Vector3(x, y + made.base, z + startOf(seed, made.number)).multiplyScalar(metres(1)), size }));
    shown.set(made.number, {
      sights: made.sights, still: 0, look: made.sights && createLooker(made.sights), seenFrom: new THREE.Vector3(Infinity, 0, 0), base: made.base, group, pieces, shadow, waiting, fresh: [], age: 0, fires: own,
      sites: own.map(({ at, size }) => ({ at: at.clone().setY(at.y + metres(0.15)), strength: 0.9 + size * 5, reach: REACH })),
    });
    sleeps(group, () => (shown.get(made.number)?.still ?? 0) > 2);
    object.add(group);
    // It can be stood on a little later, for it is far off yet.
    readying.push({ number: made.number, work: bridge.adding(made) });
    relight();
  }
  /** Sections that are shown and not all there to walk on yet, the first of them being worked on. */
  const readying: { number: number; work: Generator<void, void, void> }[] = [];
  /** Goes on with them until a time, or until none is left that `isUrgent`. */
  function makeReady(until: number, isUrgent: (number: number) => boolean) {
    while (readying.length && (performance.now() < until || readying.some(({ number }) => isUrgent(number)))) if (readying[0].work.next().done) readying.shift();
  }
  function relight() {
    // They are lit once it stands: from a hill one sees it rise.
    const up = [...shown.values()].filter(({ age }) => age >= RISES.for);
    sites = up.flatMap((one) => one.sites);
    fires = up.flatMap((one) => one.fires);
  }
  function drop(number: number) {
    const one = shown.get(number);
    if (!one) return;
    shown.delete(number);
    // One that is half there cannot be taken away.
    makeReady(0, (other) => other === number);
    for (const mesh of [...one.group.children, ...one.waiting, one.shadow] as THREE.Mesh[]) mesh.geometry.dispose();
    one.group.removeFromParent();
    one.shadow.removeFromParent();
    bridge.remove(number);
    relight();
  }
  /** The next that is missing, those ahead first, or nothing. */
  const missing = (far: number) => {
    const here = Math.max(0, numberAt(seed, START - far));
    const wanted: number[] = [];
    for (let number = here; partOf(seed, number).far < far + AHEAD; number++) wanted.push(number);
    for (let number = here - 1; number >= 0 && partOf(seed, number + 1).far > far - BEHIND; number--) wanted.push(number);
    return wanted.find((number) => !shown.has(number) && !ready.some((made) => made.number === number));
  };

  // ---------------------------------------------------------------- scrolls: the same ones in the same places, but for those taken
  const taken = new Set<string>();
  let lying: { key: string; piece: Piece }[] = [];
  let lyingFor = '';
  /** Whether a place is in a room that the player cannot see into from where they are. */
  function isShut({ x, y, z }: Place): boolean {
    const number = numberAt(seed, z);
    const one = shown.get(number);
    return !!one?.sights && !!one.seen && !one.seen[roomAt(one.sights, x, y - one.base, z - startOf(seed, number))];
  }
  const loot: Loot = {
    isShut,
    get pieces() { return lying.filter(({ piece }) => bridge.world.isUpAt!(piece.at)).map(({ piece }) => piece); },
    found: () => taken.size,
    pass(seconds) {
      const key = [...bridge.standing.keys()].join();
      if (key !== lyingFor) {
        lyingFor = key;
        const before = new Map(lying.map((one) => [one.key, one]));
        lying = [...bridge.standing].flatMap(([number, { treasures }]) => treasures.map((at, k) => ({ key: `${number} ${k}`, at })))
          .filter((one) => !taken.has(one.key))
          .map(({ key: own, at }) => before.get(own) ?? { key: own, piece: { shape: anyShape(createRng(deriveSeed(seed, `kind ${own}`))), at, age: 0 } });
      }
      for (const { piece } of lying) piece.age += seconds;
    },
    take(piece) {
      const k = lying.findIndex((one) => one.piece === piece);
      if (k < 0) return;
      taken.add(lying[k].key);
      lying.splice(k, 1);
    },
  };

  bridge.world.tallest = ({ z }) => 1.4 + (0.3 * Math.max(0, START - z)) / 144;
  bridge.world.isUpAt = ({ z }) => (shown.get(numberAt(seed, z))?.age ?? 0) >= RISES.for;
  bridge.world.isShut = isShut;
  let reached = 0;
  let floorsFor = '';
  let floors: Place[] = [];

  return {
    object, casters, warmth, loot,
    world: bridge.world,
    walkBy: bridge.walkBy, walkOff: bridge.walkOff, fly: bridge.fly, standAt: bridge.standAt, isSolid: bridge.isSolid, canSee: bridge.canSee,
    isLost: bridge.isLost,
    /** How far ahead it stands by now, as a place along it: nobody flies on from there. */
    edge: () => startOf(seed, reached),
    lands: bridge.lands,
    safeBy: bridge.safeBy,
    entryOf: bridge.entryOf,
    /** The middle of the rotunda, in metres, while that stands. */
    rotunda() {
      const first = shown.get(0);
      return first && { x: 0, y: first.group.position.y / metres(1), z: startOf(seed, 0) - width / 2, width };
    },
    sites: () => sites,
    fires: () => fires,
    /** Everywhere that a cloud may gather over. */
    floors(): readonly Place[] {
      const key = [...bridge.standing.keys()].join();
      if (key !== floorsFor) {
        floorsFor = key;
        floors = bridge.world.spots.filter(({ size, next }) => size > -2 && next.length > 3);
      }
      return floors;
    },
    /** What the sky is like on a section, and what the land there is. */
    skyOn: (number: number) => skyOn(seed, number),
    topAt: bridge.topAt,
    /** How high a section starts. */
    baseAt: (number: number) => partOf(seed, number).base,
    /** The two factions of the land here. */
    factionsAt: ({ z }: Place) => factionsOf(seed, numberAt(seed, z)),
    factionAt: ({ z }: Place, which: 0 | 1) => factionsOf(seed, numberAt(seed, z))[which],
    /** Which section somebody is on, how far they have come, in metres, and how far they ever got this time. */
    numberAt: ({ z }: Place) => Math.max(0, numberAt(seed, z)),
    farOf: ({ z }: Place) => Math.max(0, Math.round(START - z)),
    farthest: () => farthest,
    seed: () => seed,
    width: () => width,
    /** How far from the start a section begins, which castle it is of, or was the last before it, and whether that has just been left. */
    startsAt: (number: number) => partOf(seed, number).far,
    castleOf: (number: number) => stretchOf(seed, number),
    isLeft: (number: number) => { const { side } = partOf(seed, number); return side === 'after' || side === 'both'; },
    isCastle: (number: number) => castlePart(seed, number) !== undefined,
    isGate: (number: number) => castlePart(seed, number) === 0,
    /** Starts it all over: from a new seed, or as wide as is wanted now, at whichever section. */
    begin(options: { seed?: number; width?: number; number?: number }) {
      if (options.seed !== undefined && options.seed !== seed) {
        seed = options.seed;
        taken.clear();
        farthest = 0;
      }
      if (options.width !== undefined) width = fitWidth(options.width);
      setWidth(width);
      from = options.number ?? 0;
      run++;
      asked = undefined;
      thoughtOut = 0;
      ready.length = 0;
      widths.clear();
      lying = [];
      lyingFor = '';
      for (const number of [...shown.keys()]) drop(number);
      bridge.use(seed);
      fogBank.forget();
    },
    /** Whether enough of it stands to walk on. */
    isReady: () => isDressed(stretchOf(seed, from)) && [0, 1].every((k) => shown.get(from + k)?.waiting.length === 0 && !readying.some(({ number }) => number === from + k)),
    /** Builds and drops, for a player who is here, or who is about to be. It gives the sections that are gone. */
    keep(far: number): boolean {
      let isGone = false;
      for (const number of [...shown.keys()]) {
        // More is kept than is asked for, or walking to and fro over a border would have them built again and again.
        if (partOf(seed, number + 1).far > far - BEHIND - SLACK && partOf(seed, number).far < far + AHEAD + SLACK) continue;
        drop(number);
        isGone = true;
      }
      // Whoever keeps count of its spots has to hear of it before others take their numbers.
      if (isGone) return true;
      const next = missing(far);
      const here = Math.max(0, numberAt(seed, START - far));
      if (next !== undefined && asked === undefined) ask(next);
      else if (next === undefined && worker && shown.size) {
        const ahead = stretchOf(seed, Math.max(...shown.keys())) + 1;
        if (ahead > thoughtOut) worker.postMessage({ ahead: { seed, stretch: thoughtOut = ahead, width } });
      }
      houses.pass();
      // The stone of the land that the player is in, and then of the next two.
      for (const more of [0, 1, 2]) if (!isDressed(stretchOf(seed, here) + more)) break;
      if (ready.length && isDressed(stretchOf(seed, ready[0].number))) {
        const made = ready.shift()!;
        if (!shown.has(made.number)) show(made);
      }
      makeReady(performance.now() + READIES * 1000, (number) => Math.abs(number - here) < 2);
      return false;
    },
    /** `eye` is where the player looks from, in metres. */
    draw(seconds: number, passed: number, eye: Place, struck: number, sky: { horizon: THREE.Color; light: number; fog: { near: number; far: number } }) {
      uniforms.time.value = seconds;
      uniforms.horizon.value.copy(sky.horizon);
      uniforms.light.value = sky.light;
      uniforms.fog.value.set(sky.fog.near, sky.fog.far);
      const winter = [...shown.keys()].sort((p, q) => p - q).map((number) => stretchOf(seed, number)).find((stretch) => landOf(seed, stretch).season === 'winter');
      if (winter === undefined) setSnow(0, 0);
      else {
        const [first, past] = boundsOf(seed, winter);
        setSnow(metres(startOf(seed, past)), metres(startOf(seed, first)));
      }
      farthest = Math.max(farthest, Math.round(START - eye.z));
      // The first part ahead that is not there, or still on its way up.
      let next = Math.max(0, numberAt(seed, eye.z));
      while ((shown.get(next)?.age ?? 0) >= RISES.for) next++;
      reached = next;
      fogBank.draw(passed, { z: startOf(seed, next), y: partOf(seed, next).base });
      // Not with its middle right under the eye: some graphics chips draw it over everything then, for whoever looks quite level.
      sea.position.x = metres(eye.x) + 1.7;
      sea.position.z = metres(eye.z) + 2.9;
      // Its pattern is the same again after so far, and small numbers are kept.
      (sea.material.uniforms.moved.value as THREE.Vector2).set(sea.position.x, sea.position.z);
      const start0 = shown.get(0);
      // Too small to see where there is none, for its shader to be there from the first.
      magic.mesh.visible = !!start0;
      if (start0) {
        magic.mesh.position.set(0, start0.group.position.y + metres(0.02), metres(startOf(seed, 0) - width / 2));
        magic.mesh.scale.setScalar(metres(width / 108));
        magic.draw(seconds, struck);
      }
      let room = SLICE;
      looker.set(eye.x, eye.y, eye.z).multiplyScalar(metres(1));
      const here = Math.max(0, numberAt(seed, eye.z));
      /** Whether a whole part of a castle is between the player and a section. */
      const isBehind = (number: number) => {
        for (let k = Math.min(here, number) + 1; k < Math.max(here, number); k++) if (castlePart(seed, k) !== undefined && eye.y < partOf(seed, k).base + HIDES) return true;
        return false;
      };
      for (const [number, one] of shown) {
        one.still = one.waiting.length || one.fresh.length || one.age < RISES.for ? 0 : one.still + 1;
        for (const mesh of one.fresh) mesh.frustumCulled = true;
        one.fresh.length = 0;
        while (one.waiting.length && room > 0) {
          const mesh = one.waiting.shift()!;
          // Drawn once, wherever the player looks, for it to be there when they do.
          mesh.frustumCulled = false;
          one.fresh.push(mesh);
          one.group.add(mesh);
          room -= Object.values(mesh.geometry.attributes).reduce((sum, { array }) => sum + array.byteLength, mesh.geometry.index!.array.byteLength);
        }
        if (one.waiting.length) continue;
        if (one.age < RISES.for) {
          one.age += passed;
          const left = 1 - Math.min(1, one.age / RISES.for);
          one.group.position.y = metres(one.base + RISES.from * left ** 3);
          if (!left) { casters.add(one.shadow); relight(); }
        }
        // Of a castle one sees the towers over the roofs of the next part of it, and of a garden behind one hardly anything.
        const hides = isBehind(number) ? (castlePart(seed, number) === undefined ? 0 : 1) : 2;
        const start = startOf(seed, number);
        if (one.look && one.seenFrom.distanceToSquared(seer.set(eye.x, eye.y, eye.z)) > LOOKS ** 2) {
          one.seen = one.look(eye.x, eye.y - one.base, eye.z - start);
          one.seenFrom.copy(seer);
        }
        for (const { mesh, box, within, isShell, rooms } of one.pieces) {
          const far = box.distanceToPoint(looker);
          mesh.visible = (far < within && (!rooms || !one.seen || rooms.some((room) => one.seen![room])) && (hides === 2 || isShell || (hides === 1 && within === Infinity))) || !mesh.frustumCulled;
          // Walls and floors hide the most, so they go a little before what stands by them.
          mesh.userData.near = isShell ? far : far + metres(2);
        }
      }
    },
    /** Has everything risen at once, for those who have not seen it yet. */
    settle() { for (const one of shown.values()) one.age = Math.max(one.age, RISES.for - 0.01); },
    /** Whether a section stands, with nothing left to come. */
    standing: () => [...shown].map(([number, { age }]) => ({ number, isUp: age >= RISES.for })),
    deep: DEEP,
  };
}
