// To throw all shadows anew is a great deal of work for one picture. Here it is done over several, into a second map that nobody sees until it is done.
import * as THREE from 'three';

/** Over how many pictures it goes. */
const TURNS = 8;

/** Gives what throws the shadows of `light` for one picture. `castersOf` gives the meshes whose shadows they are. */
export function createShadows(renderer: THREE.WebGLRenderer, light: THREE.DirectionalLight, castersOf: () => readonly THREE.Mesh[]) {
  const { shadow } = light;
  const [shown, coming, at, to] = [new THREE.Matrix4(), new THREE.Matrix4(), new THREE.Matrix4(), new THREE.Matrix4()];
  const clear = renderer.clear;
  const keep = () => {};
  let other: THREE.WebGLRenderTarget | null = null;
  let turn = -1;
  let those: readonly THREE.Mesh[] = [];

  /** Throws those of a part of each mesh, from where the light was as it began. */
  function part(throwAll: () => void, k: number) {
    const [lightAt, targetAt] = [light.matrixWorld.clone(), light.target.matrixWorld.clone()];
    light.matrixWorld.copy(at);
    light.target.matrixWorld.copy(to);
    for (const { geometry } of those) {
      const each = Math.ceil(geometry.index!.count / 3 / TURNS) * 3;
      geometry.setDrawRange(k * each, each);
    }
    if (k) renderer.clear = keep;
    renderer.shadowMap.needsUpdate = shadow.needsUpdate = true;
    throwAll();
    renderer.clear = clear;
    for (const { geometry } of those) geometry.setDrawRange(0, Infinity);
    light.matrixWorld.copy(lightAt);
    light.target.matrixWorld.copy(targetAt);
  }

  /** `isAsked` is whether new ones are wanted, and `isAtOnce` whether they must be there in this very picture. */
  return (throwAll: () => void, isAsked: boolean, isAtOnce: boolean) => {
    if (isAtOnce) {
      turn = -1;
      throwAll();
      return;
    }
    const now = castersOf();
    // What was there as it began may be gone.
    const isOld = turn >= 0 && (now.length !== those.length || now.some((mesh, k) => mesh !== those[k]));
    if (isOld || (turn < 0 && isAsked)) {
      turn = 0;
      those = [...now];
      at.copy(light.matrixWorld);
      to.copy(light.target.matrixWorld);
    }
    if (turn < 0) return;
    const front = shadow.map;
    shown.copy(shadow.matrix);
    shadow.map = other;
    part(throwAll, turn);
    other = shadow.map as THREE.WebGLRenderTarget;
    coming.copy(shadow.matrix);
    turn++;
    if (turn < TURNS) {
      shadow.map = front;
      shadow.matrix.copy(shown);
      return;
    }
    turn = -1;
    other = front as THREE.WebGLRenderTarget;
    shadow.matrix.copy(coming);
  };
}
