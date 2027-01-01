// What is in the ways of a castle that lead nowhere, for them not to look like ways at all: great closed doors, an alcove with a statue or a banner, or rough blocks.
import * as Exact from '../exact';
import * as THREE from 'three';
import { STATUE_FIGURES } from '../gardenFitting';
import type { Rgb } from '../maze/plan';
import { gardenShapes } from '../props/garden';
import { box } from '../props/parts';
import { metres, METRES_PER_UNIT } from '../scale';
import { hash01 } from '../materials/noise';
import { IRON, type Builder } from './builder';
import type { Spot2 } from './pictures';

/** The middle of the wall at the foot of a way, which way the room is from it, from +z towards +x, and how light it is there. */
interface Stand { x: number; y: number; z: number; turn: number; sky: number }
/** In metres. Its sides start to curve at `springing`, and meet at `top`. */
interface Arch { width: number; springing: number; top: number }

const OAK: Rgb = [1, 0.95, 0.8];
/** How far out of the middle of the wall the back of the planks is, and how thick they are. */
const PLANKS = { from: 0.1, thick: 0.08, wide: 0.26, apart: 0.014 };

/** How high an arch is over its springing, so far from its nearer side. */
function risen({ width, springing, top }: Arch, from: number): number {
  const [half, rise] = [width / 2, top - springing];
  if (rise < half) return rise * Math.sqrt(Math.max(0, 1 - (1 - from / half) ** 2));
  const radius = (half ** 2 + rise ** 2) / (2 * half);
  return Math.sqrt(Math.max(0, radius ** 2 - (radius - from) ** 2));
}

const highOf = (arch: Arch) => (at: number) => arch.springing + risen(arch, Math.max(0, arch.width / 2 - Math.abs(at))) - 0.02;

/** Two leaves of oak planks with iron across them, shut, between two torches. */
export function hangDoors(b: Builder, { x, y, z, turn, sky }: Stand, arch: Arch) {
  const put = (shape: THREE.BufferGeometry) => shape.rotateY(turn).translate(x, y, z);
  const leaf = arch.width / 2 - 0.02;
  const many = Math.max(3, Math.round(leaf / PLANKS.wide));
  const wide = leaf / many;
  const front = PLANKS.from + PLANKS.thick;
  const highAt = highOf(arch);
  for (const side of [-1, 1]) {
    for (let k = 0; k < many; k++) {
      const [near, far] = [0.012 + k * wide + PLANKS.apart / 2, 0.012 + (k + 1) * wide - PLANKS.apart / 2];
      const outline = new THREE.Shape([[near, 0.04], [far, 0.04], [far, highAt(far)], [near, highAt(near)]].map(([u, v]) => new THREE.Vector2(u * side, v)));
      const plank = new THREE.ExtrudeGeometry(outline, { depth: PLANKS.thick, bevelEnabled: false }).translate(0, 0, PLANKS.from);
      const shade = 0.86 + 0.28 * (Math.abs(Exact.sin((k + 1) * 12.9898 + side * 78.233) * 43758.5453) % 1);
      b.shape('Rough timber', put(plank), { tint: [OAK[0] * shade, OAK[1] * shade, OAK[2] * shade], sky, shadow: false });
    }
    // Straps from the hinges nearly to where the leaves meet, each with a point.
    for (const up of [0.14, 0.52, 0.94]) {
      const long = leaf * 0.86;
      b.shape('Wrought iron', put(box(long, 0.1, 0.025, side * (arch.width / 2 - long / 2), arch.springing * up, front + 0.012)), { tint: IRON, sky, shadow: false });
      b.shape('Wrought iron', put(new THREE.CircleGeometry(0.11, 4).translate(side * (arch.width / 2 - long), arch.springing * up, front + 0.026)), { tint: IRON, sky, shadow: false });
    }
    const [tx, tz] = [x + Exact.cos(turn) * side * (arch.width / 2 + 0.4) + Exact.sin(turn) * 0.72, z - Exact.sin(turn) * side * (arch.width / 2 + 0.4) + Exact.cos(turn) * 0.72];
    b.shape('Wrought iron', new THREE.ConeGeometry(0.14, 0.5, 6).rotateX(Math.PI).translate(tx, y + 2.35, tz), { tint: IRON, sky, shadow: false });
    b.flames.push({ x: tx, y: y + 2.7, z: tz, size: 0.34 });
    b.shape('Wrought iron', put(new THREE.TorusGeometry(0.12, 0.02, 5, 12).translate(side * 0.24, 1.1, front + 0.05)), { tint: IRON, sky, shadow: false });
  }
  b.shape('Rough timber', put(box(0.09, highAt(0) - 0.1, 0.035, 0, highAt(0) / 2, front + 0.01)), { tint: [OAK[0] * 0.8, OAK[1] * 0.8, OAK[2] * 0.8], sky, shadow: false });
}

/** Walled up long ago, by someone in a hurry: rows of blocks that are no two alike, over the dark rubble behind them. */
export function wallUp(b: Builder, { x, y, z, turn, sky }: Stand, arch: Arch, dice: number) {
  const highAt = highOf(arch);
  const half = arch.width / 2 - 0.01;
  let n = Math.floor(dice * 1000);
  const roll = () => hash01(n++, 11);
  for (let low = 0; low < arch.top - 0.1;) {
    const high = low + 0.3 + 0.16 * roll();
    for (let from = -half; from < half - 0.01;) {
      let until = from + 0.4 + 0.5 * roll();
      if (until > half - 0.25) until = half;
      const [u0, u1, top] = [from + 0.012, until - 0.012, high - 0.024];
      // Cut off where the arch is.
      const steps = [0, 0.17, 0.33, 0.5, 0.67, 0.83, 1].map((part) => u0 + (u1 - u0) * part).map((u) => [u, Math.min(top, highAt(u))] as const);
      if (steps.some(([, v]) => v > low + 0.06)) {
        const outline = new THREE.Shape([new THREE.Vector2(u0, low), new THREE.Vector2(u1, low), ...steps.reverse().map(([u, v]) => new THREE.Vector2(u, Math.max(v, low)))]);
        const grey = 0.72 + 0.26 * roll();
        b.shape('Carved stone', new THREE.ExtrudeGeometry(outline, { depth: 0.07 + 0.05 * roll(), bevelEnabled: false }).translate(0, 0, 0.22).rotateY(turn).translate(x, y, z), { tint: [grey, grey * 0.96, grey * 0.9], sky, shadow: false });
      }
      from = until;
    }
    low = high;
  }
}

/** A statue or a banner, between two candles on a step. `dice` is from 0 to 1. */
export function fillAlcove(b: Builder, { x, y, z, turn, sky }: Stand, dice: number, banners: readonly [Spot2, Spot2]) {
  const put = (shape: THREE.BufferGeometry) => shape.rotateY(turn).translate(x, y, z);
  const STEP = 0.3;
  b.shape('Carved stone', put(box(2.5, STEP, 0.62, 0, STEP / 2, 0.32)), { sky, shadow: false });
  if (dice < 0.5) {
    const tall = 2.7;
    const design = STATUE_FIGURES[Math.floor(dice * 2 * STATUE_FIGURES.length)];
    for (const [name, shape] of gardenShapes({ kind: 'Statue', width: metres(0.85), height: metres(tall), design })) {
      if (name === 'Water' || name === 'Flowers') continue;
      b.shape(name, put(shape.scale(METRES_PER_UNIT, METRES_PER_UNIT, METRES_PER_UNIT).translate(0, STEP, 0.34)), { sky, shadow: false });
    }
  } else b.banner(x, y + 3.75, z, turn, 1.5, 3, banners, sky);
  for (const side of [-1, 1]) {
    const [cx, cz] = [x + Exact.cos(turn) * side * 1.02 + Exact.sin(turn) * 0.4, z - Exact.sin(turn) * side * 1.02 + Exact.cos(turn) * 0.4];
    b.shape('Dyed', new THREE.CylinderGeometry(0.05, 0.06, 0.34, 7).translate(cx, y + STEP + 0.17, cz), { tint: [0.95, 0.9, 0.75], sky: 0.45, shadow: false });
    b.flames.push({ x: cx, y: y + STEP + 0.42, z: cz, size: 0.2 });
  }
}
