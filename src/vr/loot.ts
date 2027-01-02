// The scrolls that lie about, each with the runes of one piece on it. In the labyrinth there are a few at a time, and another somewhere else for
// each that is taken.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { SPOTS, stepsFrom, spotBy, type Place } from '../maze/space';
import type { Rng } from '../rng';
import { metres } from '../scale';
import type { Glows } from './glows';
import type { Offer } from './ring';
import { anyShape } from './runes';

export const PIECES = 6;
/** They lie this far from the player as they come, and from each other. */
const COMES = [16, 60] as const;
const APART = 14;
/** How far over the floor a scroll is that lies on it, in metres. */
const HIGH = 0.1;

export interface Piece { /** Which of the `SHAPES` of runes is on it. */ shape: number; at: Place; /** Seconds that it has been there. */ age: number }

/** What a hoard is drawn from. */
export interface Loot { pieces: readonly Piece[]; found(): number; pass(seconds: number, player: Place): void; /** One is taken. */ take(piece: Piece): void; /** Whether a place is in a room that the player cannot see into. */ isShut?(at: Place): boolean }
/** The most pieces that any has at a time. */
const SHOWS = 32;
/** And from how far off, along and up or down. */
const SEEN = { far: 45, high: 8 };

export function createLoot(rng: Rng, start: Place): Loot {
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
    pieces.push({ shape: anyShape(rng), at: { x: best.x, y: best.y, z: best.z }, age: 0 });
  }
  return {
    pieces: pieces as readonly Piece[],
    found: () => found,
    /** Moves on. `player` is where they stand. */
    pass(seconds: number, player: Place) {
      while (pieces.length < PIECES) {
        const before = pieces.length;
        put(player);
        if (pieces.length === before) break;
      }
      for (const piece of pieces) piece.age += seconds;
    },
    take(piece) {
      found++;
      pieces.splice(pieces.indexOf(piece), 1);
    },
  };
}

/** The blue of cold runes. */
const COLD = new THREE.Color(0.16, 0.36, 1);
const SHOWN = 1.5;
/** How broad and long the sheet of a scroll is, and how thick its rolls are, in metres. */
const SCROLL = { wide: 0.86, long: 0.62, roll: 0.055 };

/** An open scroll that lies on its back: a sheet that waves a little, a roll at each end of it with two knobs, and faint writing. */
function scrollShape(): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];
  const add = (shape: THREE.BufferGeometry, tint: readonly [number, number, number]) => {
    const own = shape.index ? shape.toNonIndexed() : shape;
    own.deleteAttribute('uv');
    own.setAttribute('color', new THREE.Float32BufferAttribute(Array.from({ length: own.getAttribute('position').count }, () => tint).flat(), 3));
    parts.push(own);
  };
  const { wide, long, roll } = SCROLL;
  const sheet = new THREE.PlaneGeometry(wide, long, 8, 10).rotateX(-Math.PI / 2);
  const places = sheet.getAttribute('position');
  for (let k = 0; k < places.count; k++) {
    const [x, z] = [places.getX(k), places.getZ(k)];
    places.setXYZ(k, x + 0.008 * Math.sin(z * 31) * Math.sign(x), -0.03 + 0.018 * Math.sin(z * 9 + 1) + 0.008 * Math.sin(x * 11), z);
  }
  sheet.computeVertexNormals();
  add(sheet, [0.74, 0.6, 0.38]);
  for (const side of [-1, 1]) {
    add(new THREE.CylinderGeometry(roll, roll, wide, 12).rotateZ(Math.PI / 2).translate(0, -0.01, side * long / 2), [0.62, 0.47, 0.27]);
    for (const end of [-1, 1]) {
      add(new THREE.CylinderGeometry(0.02, 0.02, 0.09, 8).rotateZ(Math.PI / 2).translate(end * (wide / 2 + 0.045), -0.01, side * long / 2), [0.2, 0.1, 0.05]);
      add(new THREE.SphereGeometry(0.034, 8, 6).translate(end * (wide / 2 + 0.1), -0.01, side * long / 2), [0.55, 0.36, 0.1]);
    }
  }
  return mergeGeometries(parts).scale(metres(1), metres(1), metres(1));
}

export interface Hoard {
  object: THREE.Object3D;
  /** `player` is where the player stands, and `eyes` how high they look from. */
  draw(seconds: number, player: Place | undefined, eyes: number): void;
  loot: Loot;
  /** Shows another hoard from now on. */
  enter(loot: Loot): void;
  /** Shows words before the player for a while. */
  tell(words: string, more: string): void;
}

/** Draws it. `head` carries the words, and `dock` is offered the nearest scroll: it gives whether its runes have been taken. */
export function createHoard(glows: Glows, head: THREE.Object3D, start: Place, dock: (one: Offer | undefined, head: Place, seconds: number) => boolean): Hoard {
  let loot = createLoot(Math.random, start);
  const object = new THREE.Group();
  const material = new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide });
  material.onBeforeCompile = (shader) => {
    // Bright enough to be seen from afar, by day and by night.
    shader.fragmentShader = shader.fragmentShader.replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance = diffuseColor.rgb * 0.3;');
  };
  const shape = scrollShape();
  const meshes = Array.from({ length: SHOWS }, () => {
    const mesh = new THREE.Mesh(shape, material);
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

  let shown = Infinity;
  let time = 0;
  /** What is offered to the ring: the same thing for as long as it is the same scroll. */
  const offers = new WeakMap<Piece, Offer>();
  const at = new THREE.Vector3();
  return {
    object,
    get loot() { return loot; },
    enter(next) { loot = next; },
    tell(name, more) {
      say(name, more);
      shown = -2;
    },
    draw(seconds, player, eyes) {
      time += seconds;
      if (player) loot.pass(seconds, player);
      // A castle has several, and only those near by can be seen.
      const near = loot.pieces.filter(({ at: { x, y, z } }) => !player || (Math.hypot(x - player.x, z - player.z) < SEEN.far && Math.abs(y - player.y) < SEEN.high));
      if (player) {
        const farOf = (one: Piece) => Math.hypot(one.at.x - player.x, one.at.z - player.z);
        const [first] = near.filter((one) => one.age > 1 && Math.abs(one.at.y - player.y) < 2.2 && !loot.isShut?.({ ...one.at, y: one.at.y + 1 })).sort((a, b) => farOf(a) - farOf(b));
        if (first && !offers.has(first)) offers.set(first, { shape: first.shape, at: { ...first.at, y: first.at.y + HIGH } });
        if (dock(first && offers.get(first), { x: player.x, y: eyes, z: player.z }, seconds)) loot.take(first);
      }
      meshes.forEach((mesh, k) => {
        const own = near[k];
        // Those that are not there are drawn for a while at first, too small to see, so that nothing is built as they come.
        mesh.visible = !!own || time < 3;
        if (!own) {
          mesh.scale.setScalar(1e-4);
          return;
        }
        if (time >= 3 && loot.isShut?.({ ...own.at, y: own.at.y + 1 })) { mesh.visible = false; return; }
        mesh.frustumCulled = time >= 3;
        at.set(own.at.x, own.at.y + HIGH, own.at.z).multiplyScalar(metres(1));
        mesh.position.copy(at);
        // Each lies some way round of its own.
        mesh.rotation.y = own.at.x * 1.7 + own.at.z * 2.3;
        const there = Math.min(1, own.age / 0.8);
        mesh.scale.setScalar(Math.max(there, 1e-4));
        // A light over it that breathes slowly, to be found by.
        const breath = 0.85 + 0.15 * Math.sin(time * 1.2 + k);
        glows.add(at, metres(0.95), COLD, 0.4 * there * breath);
        for (let n = 1; n <= 4; n++) glows.add(at.setY(metres(own.at.y + HIGH + 0.45 * n)), metres(0.5 - 0.06 * n), COLD, 0.3 * there * breath * (1 - n / 5));
      });
      shown += seconds;
      words.material.opacity = Math.max(0, Math.min(1, (shown + 2) / 0.2, (SHOWN - shown) / 0.6));
    },
  };
}
