// Which stone is laid on which. Many of the surfaces of a section lie in the very same place, such as a floor over the top of the wall
// under it, and would flicker through each other. So each material has a rank, and its shapes are a hair thicker than those of the ones below it. From afar
// that is too little to tell, so they are drawn a few steps of depth apart too.
import type * as THREE from 'three';
import type { Lot } from './make';

/** From the lowest up. What is not named here is with the carved stone. */
const RANKS: readonly (readonly Lot['name'][])[] = [['Rubble wall'], ['Ashlar wall'], ['Meadow grass', 'Water'], ['Flagstone floor', 'Gravel'], ['Chequered tile floor', 'Plank floor'], ['Carved stone', 'Roof slates'], ['Gilding']];
const USUAL = 3;
/** How far one lies over the next, in metres, and in the least steps that the depth of a picture has: more would show them through what is before them, far away. */
const APART = { metres: 0.003, steps: 2 };

export const rankOf = (name: Lot['name']): number => { const rank = RANKS.findIndex((names) => names.includes(name)); return (rank < 0 ? 5 : rank) - USUAL; };
export const layerOf = (name: Lot['name']) => ({ polygonOffset: true, polygonOffsetFactor: 0, polygonOffsetUnits: -APART.steps * rankOf(name) });
/** How much thicker its shapes are, in metres. */
export const thicknessOf = (name: Lot['name']): number => APART.metres * (rankOf(name) + USUAL);
/** Makes a shape thicker by its rank, in metres. Its faces go outwards, and its corners so far that they stay closed. */
export function laid(name: Lot['name'], shape: THREE.BufferGeometry): THREE.BufferGeometry {
  const by = thicknessOf(name);
  const { position, normal } = shape.attributes;
  if (!by || !normal) return shape;
  const corners = new Map<string, number[]>();
  const round = (value: number) => Math.round(value * 1000);
  for (let k = 0; k < position.count; k++) {
    const key = `${round(position.getX(k))} ${round(position.getY(k))} ${round(position.getZ(k))}`;
    const corner = corners.get(key);
    if (corner) corner.push(k);
    else corners.set(key, [k]);
  }
  const from = (k: number): [number, number, number] => [normal.getX(k), normal.getY(k), normal.getZ(k)];
  for (const corner of corners.values()) {
    // Each way that a face at it looks counts once, however many triangles that face has there.
    const ways: [number, number, number][] = [];
    for (const k of corner) { const [x, y, z] = from(k); if (!ways.some(([a, b, c]) => a * x + b * y + c * z > 0.999)) ways.push([x, y, z]); }
    // Where all of these faces meet again, once each has gone out by one.
    const to: [number, number, number] = [0, 0, 0];
    for (let round = 0; round < (ways.length > 1 ? 12 : 1); round++) for (const way of ways) {
      const short = 1 - way[0] * to[0] - way[1] * to[1] - way[2] * to[2];
      for (const n of [0, 1, 2]) to[n] += short * way[n];
    }
    // One that is seen from both sides has no outside.
    const isOpen = Math.hypot(...to) > 4 || ways.some(([a, b, c]) => a * to[0] + b * to[1] + c * to[2] < 0.5);
    for (const k of corner) {
      const [a, b, c] = isOpen ? from(k) : to;
      position.setXYZ(k, position.getX(k) + by * a, position.getY(k) + by * b, position.getZ(k) + by * c);
    }
  }
  return shape;
}
