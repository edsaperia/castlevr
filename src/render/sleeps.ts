// Three.js works out anew where everything is for every picture, also what is hidden or never moves. This leaves it out.
import type * as THREE from 'three';

/** Leaves an object, and all that is in it, where it is for as long as `isAsleep`: while it is hidden, unless told otherwise. */
export function sleeps(object: THREE.Object3D, isAsleep: () => boolean = () => !object.visible): void {
  const own = object.updateMatrixWorld;
  object.updateMatrixWorld = function (force) { if (!isAsleep()) own.call(this, force); };
}
