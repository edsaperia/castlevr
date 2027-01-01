// The machines in the castles that mechs come out of: a furnace with a broad mouth, drawn as it works and as it lies broken.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { WORKS } from '../endless/settings';
import type { Place, Works } from '../maze/walking';
import { metres } from '../scale';
import type { Glows } from './glows';
import type { MechPaint } from '../mechs/models';
import { shieldMaterial, shieldOf, shieldShape } from './shields';

/** The most that stand at a time: those of three castles. */
const SHOWS = 12;
const FIRE = new THREE.Color(1, 0.42, 0.1);
const PINK = new THREE.Color(1, 0.25, 0.5);
const SMOKE = new THREE.Color(0.35, 0.16, 0.08);
/** Seconds that its mouth is bright as one comes out, and that it burns as it breaks. */
const OPENS = 1.6;
const BURNS = 2.5;
type Hue = readonly [number, number, number];
const [IRON, DARK, BRASS, RUST, BLACK]: Hue[] = [[0.2, 0.21, 0.24], [0.09, 0.09, 0.11], [0.62, 0.42, 0.14], [0.36, 0.15, 0.07], [0.012, 0.01, 0.01]];

/** All of it in metres from the middle of its foot, with its mouth towards +z. */
function machine(isBroken: boolean): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];
  const add = (shape: THREE.BufferGeometry, hue: Hue) => {
    const own = shape.index ? shape.toNonIndexed() : shape;
    own.deleteAttribute('uv');
    const dim = isBroken ? 0.35 : 1;
    const colours = new Float32Array(own.attributes.position.count * 3);
    for (let k = 0; k < colours.length; k++) colours[k] = hue[k % 3] * dim;
    parts.push(own.setAttribute('color', new THREE.BufferAttribute(colours, 3)));
  };
  const box = (w: number, h: number, d: number, x: number, y: number, z: number, hue: Hue) => add(new THREE.BoxGeometry(w, h, d).translate(x, y, z), hue);
  const { wide, deep } = WORKS;
  const front = deep / 2;
  // The foot, two sides, a back and a lintel round a dark hollow.
  box(wide, 0.3, deep, 0, 0.13, 0, DARK);
  for (const side of [-1, 1]) {
    box(1, 3.5, deep - 0.3, side * (wide / 2 - 0.55), 2, 0, IRON);
    // Bands with rivets.
    for (const y of [0.7, 1.9, 3.1]) {
      box(1.08, 0.16, deep - 0.2, side * (wide / 2 - 0.55), y, 0, BRASS);
      for (const z of [-1.2, -0.4, 0.4, 1.2]) add(new THREE.OctahedronGeometry(0.09).translate(side * (wide / 2 - 0.01), y, z), BRASS);
    }
    // Wheels on its flanks.
    for (const [z, r] of [[-0.8, 0.8], [0.75, 0.55]]) {
      add(new THREE.CylinderGeometry(r, r, 0.14, 14).rotateZ(Math.PI / 2).translate(side * (wide / 2 + 0.05), 1.3, z), RUST);
      add(new THREE.CylinderGeometry(r * 0.3, r * 0.3, 0.24, 8).rotateZ(Math.PI / 2).translate(side * (wide / 2 + 0.07), 1.3, z), BRASS);
    }
  }
  box(wide - 2, 3.4, 0.4, 0, 2, -front + 0.4, BLACK);
  box(wide - 2, 0.05, deep - 0.8, 0, 0.31, 0, BLACK);
  box(wide - 0.15, 0.7, deep - 0.35, 0, 3.75, 0, IRON);
  box(wide - 1.6, 0.22, 0.3, 0, 3.35, front - 0.1, BRASS);
  // Teeth over the mouth, where its shutter has gone up.
  for (let k = 0; k < 6; k++) add(new THREE.ConeGeometry(0.16, 0.4, 4).rotateX(Math.PI).translate(-1.4 + 0.56 * k, 3.05, front - 0.12), DARK);
  // The boiler on top, with its pipes and chimneys.
  add(new THREE.CylinderGeometry(0.85, 0.85, 3.2, 14).rotateZ(Math.PI / 2 + (isBroken ? 0.16 : 0)).translate(0, isBroken ? 4 : 4.4, -0.3), isBroken ? RUST : IRON);
  for (const x of [-1.1, 0, 1.1]) if (!isBroken) add(new THREE.TorusGeometry(0.88, 0.07, 5, 16).rotateY(Math.PI / 2).translate(x, 4.4, -0.3), BRASS);
  for (const side of [-1, 1]) {
    const chimney = new THREE.CylinderGeometry(0.28, 0.36, isBroken ? 0.8 : 1.5, 10).translate(0, isBroken ? 0.4 : 0.75, 0);
    if (isBroken) chimney.rotateZ(side * -0.7);
    add(chimney.translate(side * 2.15, 4, -1.1), RUST);
    if (!isBroken) add(new THREE.CylinderGeometry(0.42, 0.42, 0.16, 10).translate(side * 2.15, 5.45, -1.1), BRASS);
  }
  if (isBroken) for (let k = 0; k < 9; k++) add(new THREE.BoxGeometry(0.5 + 0.1 * (k % 4), 0.3, 0.7).rotateY(k * 1.3).rotateZ(0.4 * Math.sin(k * 5)).translate(-1.6 + 0.4 * k, 0.45, 0.9 * Math.sin(k * 2.3)), k % 2 ? IRON : RUST);
  return mergeGeometries(parts).scale(metres(1), metres(1), metres(1));
}

export function createWorksShown(glows: Glows) {
  const object = new THREE.Group();
  const material = new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide });
  const [whole, broken] = [machine(false), machine(true)];
  const plaque = shieldShape(metres(1.5));
  const shields: THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>[] = [];
  const meshes = Array.from({ length: SHOWS }, () => {
    const mesh = new THREE.Mesh(whole, material);
    // Always drawn, too small to see, for nothing to be built as the first comes near.
    mesh.scale.setScalar(1e-4);
    object.add(mesh);
    // Whose it is, over its mouth.
    const shield = new THREE.Mesh(plaque, shieldMaterial(false));
    shield.position.set(0, metres(4.05), metres(WORKS.deep / 2 + 0.32));
    shield.material.color.setScalar(0.8);
    shield.frustumCulled = false;
    mesh.add(shield);
    shields.push(shield);
    return mesh;
  });
  meshes[0].frustumCulled = false;
  /** Seconds since each let one out, was hit, and broke. */
  const opened = new Map<string, number>();
  const jolted = new Map<string, number>();
  const burnt = new Map<string, number>();
  const at = new THREE.Vector3();
  const mouthOf = ({ at: foot, turn }: Works, out: number, up: number) => at.set(foot.x + Math.sin(turn) * out, foot.y + up, foot.z + Math.cos(turn) * out).multiplyScalar(metres(1));
  let time = 0;
  return {
    object,
    jolt(key: string) { jolted.set(key, 0); },
    /** Lights its mouth up, and gives where that is. */
    open(key: string, all: readonly Works[]): THREE.Vector3 | undefined {
      opened.set(key, 0);
      const one = all.find((other) => other.key === key);
      return one && mouthOf(one, WORKS.deep / 2, 1.5).clone();
    },
    draw(seconds: number, all: readonly Works[], leftOf: (key: string) => number, isFriendly: boolean, isShut: (at: Place) => boolean, paintAt?: (at: Place, which: 0 | 1) => MechPaint | undefined) {
      time += seconds;
      for (const ages of [opened, jolted, burnt]) for (const [key, age] of ages) ages.set(key, age + seconds);
      meshes.forEach((mesh, k) => {
        const own = all[k];
        mesh.visible = !!own || time < 3;
        if (!own) { mesh.scale.setScalar(1e-4); mesh.position.set(0, 0, 0); return; }
        const left = leftOf(own.key);
        const { x, y, z } = own.at as Place;
        const jolt = Math.max(0, 1 - (jolted.get(own.key) ?? 9) / 0.4);
        mesh.geometry = left > 0 ? whole : broken;
        const faction = paintAt?.(own.at, own.which);
        shields[k].visible = left > 0 && !!faction;
        if (faction) shields[k].material.map = shieldOf(faction);
        mesh.position.set(metres(x), metres(y), metres(z));
        mesh.rotation.set(0, own.turn, 0.03 * jolt * Math.sin(time * 40));
        mesh.scale.setScalar(1);
        if (time >= 3 && isShut({ x, y: y + 1, z })) { mesh.visible = false; return; }
        const hue = isFriendly ? PINK : FIRE;
        if (left > 0) {
          // It burns lower the more it has been hit, and flares as one comes out. It breathes slowly.
          const open = Math.max(0, 1 - (opened.get(own.key) ?? 9) / OPENS);
          const bright = (0.35 + 0.35 * left) * (1 + 0.15 * Math.sin(time * 1.7 + k)) + 0.9 * open;
          glows.add(mouthOf(own, 0.6, 1.5), metres(2.1), hue, bright);
          glows.add(mouthOf(own, WORKS.deep / 2 + 0.3, 0.5), metres(1.7), hue, bright * 0.6);
          for (let n = 0; n < 3; n++) {
            // Smoke with a glow in it, up from both chimneys.
            const part = (time * 0.35 + n / 3) % 1;
            for (const side of [-1, 1]) {
              const aside = side * 2.15;
              at.set(x + Math.cos(own.turn) * aside - Math.sin(own.turn) * 1.1, y + 5.6 + 1.7 * part, z - Math.sin(own.turn) * aside - Math.cos(own.turn) * 1.1).multiplyScalar(metres(1));
              glows.add(at, metres(0.35 + 0.6 * part), isFriendly ? PINK : SMOKE, 0.5 * (1 - part));
            }
          }
          return;
        }
        if (!burnt.has(own.key)) burnt.set(own.key, 0);
        const life = burnt.get(own.key)! / BURNS;
        if (life >= 1) return;
        for (let n = 0; n < 9; n++) {
          const out = 3.4 * (1 - Math.exp(-life * 5));
          at.set(x + out * Math.sin(n * 2.4), y + 2.6 + out * 0.5 * Math.cos(n * 3.7) + life * 1.5, z + out * Math.cos(n * 2.4)).multiplyScalar(metres(1));
          glows.add(at, metres(1.4 + 1.6 * life), hue, 1.2 * (1 - life) ** 1.6);
        }
      });
    },
  };
}
