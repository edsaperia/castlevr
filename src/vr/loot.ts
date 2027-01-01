// The loot that lies about the labyrinth: a few pieces at a time, and another somewhere else for each that is found.
import * as THREE from 'three';
import { SPOTS, stepsFrom, spotBy, type Place } from '../maze/space';
import { LOOT_THINGS, lootThing } from '../props/lootThings';
import type { Rng } from '../rng';
import { metres } from '../scale';
import type { Glows } from './glows';
import type { Sounds } from './sounds';

export const PIECES = 6;
/** One is picked up by whoever comes this near, in metres. */
const TAKES = 1.4;
/** They lie this far from the player as they come, and from each other. */
const COMES = [16, 60] as const;
const APART = 14;
const HIGH = 1.15;

export interface Piece { kind: number; at: Place; /** Seconds that it has been there. */ age: number }

/** What a hoard is drawn from. */
export interface Loot { pieces: readonly Piece[]; found(): number; pass(seconds: number, player: Place): Piece | undefined; /** Whether a place is in a room that the player cannot see into. */ isShut?(at: Place): boolean }
/** The most pieces that any has at a time. */
const SHOWS = 32;
/** And from how far off, along and up or down. */
const SEEN = { far: 45, high: 8 };

export function createLoot(rng: Rng, kinds: number, start: Place): Loot {
  const steps = stepsFrom(spotBy(start), -1);
  // Only where one can get to.
  const spots = SPOTS.filter((_, k) => steps[k] > 0);
  const pieces: Piece[] = [];
  let found = 0;
  function put(player: Place) {
    let best: Place | undefined;
    for (let tries = 0; tries < 80; tries++) {
      const spot = spots[Math.floor(rng() * spots.length)];
      const far = Math.hypot(spot.x - player.x, spot.y - player.y, spot.z - player.z);
      if (far < COMES[0] || pieces.some(({ at }) => Math.hypot(at.x - spot.x, at.y - spot.y, at.z - spot.z) < APART)) continue;
      best = spot;
      if (far < COMES[1]) break;
    }
    if (!best) return;
    const free = Array.from({ length: kinds }, (_, k) => k).filter((k) => !pieces.some(({ kind }) => kind === k));
    pieces.push({ kind: free[Math.floor(rng() * free.length)], at: { x: best.x, y: best.y, z: best.z }, age: 0 });
  }
  return {
    pieces: pieces as readonly Piece[],
    found: () => found,
    /** Moves on, and gives what is picked up. `player` is where they stand. */
    pass(seconds: number, player: Place): Piece | undefined {
      while (pieces.length < PIECES) {
        const before = pieces.length;
        put(player);
        if (pieces.length === before) break;
      }
      for (const piece of pieces) piece.age += seconds;
      const k = pieces.findIndex(({ at }) => Math.hypot(at.x - player.x, at.z - player.z) < TAKES && Math.abs(at.y - player.y) < 1.5);
      if (k < 0) return undefined;
      found++;
      return pieces.splice(k, 1)[0];
    },
  };
}

const GOLD = new THREE.Color(1, 0.72, 0.28);
/** Seconds that a piece flies to the player, and that its name is shown. */
const FLIES = 0.45;
const SHOWN = 1.5;

export interface Hoard {
  object: THREE.Object3D;
  draw(seconds: number, player: Place | undefined): void;
  loot: Loot;
  /** Shows another hoard from now on. */
  enter(loot: Loot): void;
  /** Shows words before the player for a while, as it does for what they find. */
  tell(words: string, more: string): void;
}

/** Draws it. `head` carries the words that say what was found. */
export function createHoard(glows: Glows, sounds: Sounds, head: THREE.Object3D, start: Place): Hoard {
  let loot = createLoot(Math.random, LOOT_THINGS.length, start);
  const object = new THREE.Group();
  const material = new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide });
  material.onBeforeCompile = (shader) => {
    // Bright enough to be seen from afar, by day and by night.
    shader.fragmentShader = shader.fragmentShader.replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance = diffuseColor.rgb * 0.45;');
  };
  const shapes = LOOT_THINGS.map((kind) => {
    const shape = lootThing(kind);
    shape.computeBoundingBox();
    const { min, max } = shape.boundingBox!;
    // All about as big as each other, and turning about their middles.
    const size = metres(0.62) / Math.max(max.x - min.x, max.y - min.y, max.z - min.z);
    return shape.translate(-(min.x + max.x) / 2, -(min.y + max.y) / 2, -(min.z + max.z) / 2).scale(size, size, size);
  });
  const meshes = Array.from({ length: SHOWS + 1 }, () => {
    const mesh = new THREE.Mesh(shapes[0], material);
    mesh.scale.setScalar(1e-4);
    mesh.frustumCulled = false;
    object.add(mesh);
    return mesh;
  });

  const canvas = document.createElement('canvas');
  [canvas.width, canvas.height] = [512, 128];
  const picture = new THREE.CanvasTexture(canvas);
  picture.colorSpace = THREE.SRGBColorSpace;
  const words = new THREE.Mesh(new THREE.PlaneGeometry(0.72, 0.18), new THREE.MeshBasicMaterial({ map: picture, transparent: true, opacity: 0, depthTest: false, depthWrite: false, toneMapped: false }));
  words.position.set(0, -0.26, -1.3);
  words.renderOrder = 19;
  words.frustumCulled = false;
  head.add(words);
  function say(name: string, more: string) {
    const pen = canvas.getContext('2d')!;
    pen.clearRect(0, 0, 512, 128);
    pen.textAlign = 'center';
    pen.shadowColor = '#000';
    pen.shadowBlur = 8;
    for (let k = 0; k < 2; k++) {
      /** As small as it has to be to fit. */
      const write = (text: string, y: number, size: number, weight = '') => {
        pen.font = `${weight}${size}px Georgia, serif`;
        pen.font = `${weight}${Math.floor(size * Math.min(1, 500 / pen.measureText(text).width))}px Georgia, serif`;
        pen.fillText(text, 256, y);
      };
      pen.fillStyle = '#ffd98a';
      write(name, 54, 46, '600 ');
      pen.fillStyle = '#fff';
      write(more, 102, 30);
    }
    picture.needsUpdate = true;
  }
  say(' ', ' ');

  let taken: { kind: number; from: THREE.Vector3; age: number } | undefined;
  let shown = Infinity;
  let time = 0;
  const [at, to] = [new THREE.Vector3(), new THREE.Vector3()];
  return {
    object,
    get loot() { return loot; },
    enter(next) { loot = next; },
    tell(name, more) {
      say(name, more);
      shown = -2;
    },
    draw(seconds, player) {
      time += seconds;
      const piece = player && loot.pass(seconds, player);
      if (piece) {
        taken = { kind: piece.kind, from: new THREE.Vector3(piece.at.x, piece.at.y + HIGH, piece.at.z).multiplyScalar(metres(1)), age: 0 };
        say(LOOT_THINGS[piece.kind], loot.found() === 1 ? '1 treasure found' : `${loot.found()} treasures found`);
        shown = -1.8;
        sounds.play('found', 0.8);
      }
      // A castle has many, and only those near by can be seen.
      const near = loot.pieces.filter(({ at: { x, y, z } }) => !player || (Math.hypot(x - player.x, z - player.z) < SEEN.far && Math.abs(y - player.y) < SEEN.high));
      meshes.forEach((mesh, k) => {
        const own = near[k];
        // Those that are not there are drawn for a while at first, too small to see, so that nothing is built as they come.
        mesh.visible = !!own || time < 3 || (k === meshes.length - 1 && !!taken);
        if (!own) {
          mesh.scale.setScalar(1e-4);
          return;
        }
        if (time >= 3 && loot.isShut?.({ ...own.at, y: own.at.y + HIGH })) { mesh.visible = false; return; }
        mesh.frustumCulled = time >= 3;
        mesh.geometry = shapes[own.kind];
        at.set(own.at.x, own.at.y + HIGH + 0.08 * Math.sin(time * 1.6 + k), own.at.z).multiplyScalar(metres(1));
        mesh.position.copy(at);
        mesh.rotation.y = time * 0.9 + k;
        const there = Math.min(1, own.age / 0.8);
        mesh.scale.setScalar(Math.max(there, 1e-4));
        glows.add(at, metres(0.9), GOLD, 0.34 * there);
        // Three sparks go round it, and a glow lies on the floor.
        for (let n = 0; n < 3; n++) {
          const angle = time * 1.7 + (n * Math.PI * 2) / 3;
          to.set(at.x + metres(0.42) * Math.cos(angle), at.y + metres(0.28) * Math.sin(time * 2.3 + n * 2), at.z + metres(0.42) * Math.sin(angle));
          glows.add(to, metres(0.07), GOLD, 1.6 * there);
        }
        glows.add(to.set(at.x, metres(own.at.y + 0.1), at.z), metres(0.8), GOLD, 0.16 * there);
      });
      if (taken) {
        taken.age += seconds;
        const part = taken.age / FLIES;
        const mesh = meshes[meshes.length - 1];
        if (part >= 1) taken = undefined;
        else {
          mesh.frustumCulled = false;
          mesh.geometry = shapes[taken.kind];
          head.getWorldPosition(to).y -= metres(0.35);
          mesh.position.lerpVectors(taken.from, to, part * part);
          mesh.rotation.y += seconds * 14;
          mesh.scale.setScalar(1 - 0.8 * part);
          glows.add(mesh.position, metres(0.8 * (1 - part) + 0.2), GOLD, 1.2 * (1 - part));
        }
      }
      shown += seconds;
      words.material.opacity = Math.max(0, Math.min(1, (shown + 2) / 0.2, (SHOWN - shown) / 0.6));
    },
  };
}
