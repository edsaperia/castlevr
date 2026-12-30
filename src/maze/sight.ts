// What can be seen from where, worked out beforehand by `tools/sight/run.sh`, so that nothing is drawn that walls hide anyway.
import { CELL, LEVEL, ROOMS, WAYS } from './plan';
import { SOLIDS } from './solids';

export interface Sight {
  /** Tells the map that it was made for. */
  map: number;
  /** The names of all meshes, and for each area those that can be seen from it: a bit each, in base 64. */
  meshes: string[];
  areas: Record<string, string>;
}
interface Place { x: number; y: number; z: number }

/** A number that changes whenever the map does. */
export function mapNumber(): number {
  let hash = 7;
  for (const letter of JSON.stringify([ROOMS, WAYS, SOLIDS.map((solid) => Object.values(solid))])) hash = Math.imul(hash ^ letter.charCodeAt(0), 0x01000193) >>> 0;
  return hash;
}

/** The area of somebody who stands here. */
export const areaOf = ({ x, y, z }: Place) => `${Math.round(x / CELL)} ${Math.round(y / LEVEL)} ${Math.round(z / CELL)}`;
/** One this near to another area sees what is seen from there too, and nothing appears late. */
const NEAR = 1.5;

/** Shows the meshes that can be seen from where the player stands, and hides the rest. */
export function createSight(meshes: readonly { name: string; visible: boolean }[], sight: Sight) {
  const numbers = new Map(sight.meshes.map((name, k) => [name, k]));
  // Drawn from another map, it would hide the wrong things: then everything is shown.
  const isTrue = sight.map === mapNumber() && meshes.every(({ name }) => numbers.has(name));
  if (!isTrue) console.warn('What can be seen from where is out of date: run tools/sight/run.sh');
  const bits = new Map(Object.entries(sight.areas).map(([area, code]) => [area, Uint8Array.from(atob(code), (one) => one.charCodeAt(0))]));
  let before = '';
  return {
    isTrue,
    /** Works all of it out again the next time, for somebody has shown or hidden things meanwhile. */
    forget() { before = ''; },
    look({ x, y, z }: Place) {
      if (!isTrue) return;
      const areas = new Set<string>();
      for (const a of [-NEAR, 0, NEAR]) for (const b of [-NEAR, 0, NEAR]) for (const c of [-NEAR, NEAR]) areas.add(areaOf({ x: x + a, y: y + c, z: z + b }));
      const key = [...areas].join();
      if (key === before) return;
      before = key;
      const own = bits.get(areaOf({ x, y, z }));
      const seen = [...areas].flatMap((area) => bits.get(area) ?? []);
      for (const mesh of meshes) {
        const k = numbers.get(mesh.name)!;
        mesh.visible = !own || seen.some((one) => (one[k >> 3] >> (k & 7)) & 1);
      }
    },
  };
}
