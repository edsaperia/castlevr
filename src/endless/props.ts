// The castle generator's own furnishings, as stone for the bridge. They are made for a library of materials, and need only to say which
// one each part is of; their lights and glows are left out, for the bridge has its own.
import * as THREE from 'three';
import type { MaterialLibrary, MaterialName } from '../materials/library';
import type { Rgb } from '../maze/plan';
import { METRES_PER_UNIT } from '../scale';
import type { Builder } from './builder';

const named = new Map<string, THREE.Material>();
/** Stands in for the library where there is none, as on another thread. */
export const NAMES_ONLY = {
  seed: 1,
  span: () => 1,
  get: (name: string) => {
    if (!named.has(name)) named.set(name, new THREE.MeshBasicMaterial({ name }));
    return named.get(name)!;
  },
} as unknown as MaterialLibrary;

/** What stands in for materials that are no part of the library. */
const DYED: Readonly<Record<string, Rgb>> = { Wax: [1, 0.95, 0.8], 'Candle wax': [1, 0.95, 0.8], 'Red frontal': [0.45, 0.05, 0.05], 'Green frontal': [0.06, 0.24, 0.08], 'Violet frontal': [0.2, 0.07, 0.3], 'White frontal': [0.95, 0.92, 0.82] };

/** Puts one down with its foot at `y`, turned about the upright and `size` times as large, and lights its candles. */
export function furnish(b: Builder, prop: THREE.Object3D, x: number, y: number, z: number, turn: number, size: number, sky: number) {
  const scale = METRES_PER_UNIT * size;
  prop.scale.setScalar(scale);
  prop.rotation.y = turn;
  prop.position.set(x, y, z);
  prop.updateMatrixWorld(true);
  const at = new THREE.Vector3();
  prop.traverse((part) => {
    if (part.name === 'Flame') {
      part.getWorldPosition(at);
      b.flames.push({ x: at.x, y: at.y + 0.03, z: at.z, size: 0.16 * Math.min(1.6, size) });
    }
    if (!(part instanceof THREE.Mesh) || part.parent?.name === 'Flame') return;
    const { name } = part.material as THREE.Material;
    const dye = DYED[name];
    const shape = (part.geometry as THREE.BufferGeometry).clone().applyMatrix4(part.matrixWorld);
    b.shape(dye ? 'Carved stone' : name as MaterialName, shape, { tint: dye ?? (name === 'Rough timber' ? [1, 0.92, 0.84] : [1, 1, 1]), sky, shadow: false, isFine: true });
  });
}
