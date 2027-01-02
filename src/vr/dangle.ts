// What hangs loose on a body, and swings after it.
import * as THREE from 'three';

/**
 * Something loose that hangs on the body: it comes after where it would be, swings past it, and settles. `rest` is its place on the body, `pull` how fast
 * it comes after, `calm` how soon it is still, `hangs` how far it falls out of its place as the body is upside down, `most` how far it can get from there,
 * and `blown` how much the air holds it back as it goes: metres for each metre a second.
 */
export function createDangle(rest: THREE.Vector3, { pull, calm, hangs, most, blown }: { pull: number; calm: number; hangs: number; most: number; blown: number }) {
  const [at, pace, wanted, down, back] = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3(), new THREE.Quaternion()];
  const [was, wind] = [new THREE.Vector3(), new THREE.Vector3()];
  let isNew = true;
  return {
    forget() { isNew = true; },
    /** Gives how far it is from its place: in the world, in metres, or in the body's own space if `isOwn`. */
    pass(middle: THREE.Vector3, turned: THREE.Quaternion, seconds: number, to: THREE.Vector3, isOwn: boolean): THREE.Vector3 {
      // Made for somebody who stands upright: what it weighs shows as they turn over.
      down.set(0, 1, 0).applyQuaternion(turned);
      wanted.copy(rest).applyQuaternion(turned).add(middle).addScaledVector(down, hangs / 2);
      wanted.y -= hangs / 2;
      if (isNew || at.distanceToSquared(wanted) > 25) {
        at.copy(wanted);
        was.copy(wanted);
        pace.set(0, 0, 0);
        wind.set(0, 0, 0);
        isNew = false;
      }
      if (seconds > 0) wind.lerp(to.subVectors(was, wanted).divideScalar(seconds).clampLength(0, 20), Math.min(1, seconds * 8));
      was.copy(wanted);
      wanted.addScaledVector(wind, blown);
      // In short steps, or a slow picture would have it fly off.
      const steps = Math.max(1, Math.ceil(seconds / 0.012));
      for (let k = 0; k < steps; k++) {
        const passed = seconds / steps;
        pace.addScaledVector(to.subVectors(wanted, at), pull * pull * passed).multiplyScalar(Math.exp(-calm * passed));
        at.addScaledVector(pace, passed);
      }
      to.subVectors(at, was);
      if (to.length() > most) at.copy(was).add(to.setLength(most));
      to.addScaledVector(down, hangs / 2).y -= hangs / 2;
      return isOwn ? to.applyQuaternion(back.copy(turned).invert()) : to;
    },
  };
}
