// A great bank of thunder clouds that hangs in the dome of the rotunda, and the one bolt from it that strikes the middle of the magic
// circle and wakes the player. It is a single stroke that stays and fades: nothing here flickers, for those whom flicker harms.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { createRng } from '../rng';
import { metres } from '../scale';
import { createArcs } from '../vr/arcs';
import type { Glows } from '../vr/glows';
import type { Sounds } from '../vr/sounds';
import { BLOOM, cloudMaterial } from '../vr/storm';

/** How far the bank reaches from its middle and how high it hangs, in metres, in a rotunda of the plain width. */
const BANK = { broad: 27, high: 27, balls: 84 };
/** Seconds of darkness until the bolt comes, in which the eyes are open again, that it stays, and that it then fades. */
const WAKES = { strikes: 1.3, opens: 0.9, stays: 0.45, fades: 2.2 };
/** Its arcs: the bolt, its branches, and those that run out over the floor. */
const [BRANCHES, RUNS] = [5, 6];

function bankGeometry(): THREE.BufferGeometry {
  const rng = createRng(11);
  return mergeGeometries(Array.from({ length: BANK.balls }, (_, k) => {
    // Evenly strewn, and both larger and deeper towards the middle.
    const [out, round] = [Math.sqrt((k + 0.5) / BANK.balls), k * 2.4];
    const r = 8.5 - 3.5 * out + 2.5 * rng();
    return new THREE.IcosahedronGeometry(metres(r), 2).scale(1, 0.62, 1)
      .translate(metres(Math.sin(round) * out * (BANK.broad - r * 0.6)), metres((rng() - 0.35) * 6 * (1 - 0.6 * out)), metres(Math.cos(round) * out * (BANK.broad - r * 0.6)));
  }));
}

/** How bright the bolt is so many seconds after it struck: it only ever comes once, and goes. */
export const strokeAt = (since: number) => {
  if (since <= 0) return 0;
  if (since < WAKES.stays) return Math.min(1, since / 0.1);
  const left = Math.max(0, 1 - (since - WAKES.stays) / WAKES.fades);
  return left * left * left;
};
/** How dark it is before the eyes of whoever wakes, so many seconds after they were laid there. */
export const sleepAt = (age: number) => Math.min(1, Math.max(0, 1 - (age - WAKES.strikes) / WAKES.opens));

export function createAwakening(glows: Glows, sounds: Sounds) {
  const object = new THREE.Group();
  const bank = new THREE.Mesh(bankGeometry(), cloudMaterial());
  bank.renderOrder = 4;
  const arcs = createArcs(1 + BRANCHES + RUNS);
  object.add(bank, arcs.object);
  const [middle, from, to] = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()];
  let age: number | undefined;

  function drawBolt(bright: number, scale: number) {
    const high = BANK.high * scale - 2;
    from.copy(middle).y += metres(high);
    arcs.draw(0, from, middle, { stray: metres(2.6), bright, start: 13, end: 5 });
    for (let k = 0; k < BRANCHES; k++) {
      const angle = k * 2.4 + 0.5;
      // Each leaves from about the bolt, and ends in the air.
      const starts = high * (0.92 - 0.13 * k);
      from.copy(middle).y += metres(starts);
      to.set(Math.sin(angle), 0, Math.cos(angle)).multiplyScalar(metres(5 + k)).add(middle).y += metres(starts - 6);
      arcs.draw(1 + k, from, to, { stray: metres(1.1), bright: bright * 0.7, start: 4, end: 0.5 });
    }
    for (let k = 0; k < RUNS; k++) {
      const angle = (k / RUNS) * 2 * Math.PI;
      from.copy(middle).y += metres(0.05);
      to.set(Math.sin(angle), 0, Math.cos(angle)).multiplyScalar(metres(3.7)).add(from);
      arcs.draw(1 + BRANCHES + k, from, to, { stray: metres(0.25), bright: bright * 0.8, start: 2, end: 0.3 });
    }
    glows.add(from.copy(middle).setY(middle.y + metres(0.3)), metres(2.6), BLOOM, 1.1 * bright);
  }

  return {
    object,
    /** Lays the player down in the dark, until the bolt comes. */
    begin() { age = 0; },
    forget() { age = undefined; },
    /** How dark it is before their eyes, from 0 to 1. */
    sleep: () => (age === undefined ? 0 : sleepAt(age)),
    /** `at` is the middle of the rotunda, in metres, if it stands, and `isOn` whether anybody is there to be woken. Gives how bright the bolt is. */
    draw(seconds: number, at: { x: number; y: number; z: number; width: number } | undefined, daylight: number, isOn: boolean): number {
      object.visible = !!at;
      if (!at) { age = undefined; return 0; }
      const scale = at.width / 108;
      middle.set(metres(at.x), metres(at.y), metres(at.z));
      bank.position.copy(middle).y += metres(BANK.high * scale);
      bank.scale.setScalar(scale);
      bank.rotation.y += seconds * 0.008;
      let bright = 0;
      let isNew = false;
      if (age !== undefined && isOn) {
        const before = age;
        if (!before) sounds.play('thunder', 0.25, 0.6);
        age += seconds;
        isNew = before < WAKES.strikes && age >= WAKES.strikes;
        if (isNew) {
          sounds.play('crack', 0.9, 0.75);
          sounds.play('thunder', 0.8, 0.9);
        }
        bright = strokeAt(age - WAKES.strikes);
        if (age > WAKES.strikes + WAKES.stays + WAKES.fades) age = undefined;
      }
      // It takes its shape as it strikes, and keeps it.
      arcs.pass(isNew ? 1 : 0);
      if (bright > 0) drawBolt(bright, scale);
      arcs.finish();
      const { uniforms } = bank.material;
      uniforms.daylight.value = daylight * 0.75;
      uniforms.there.value = 1;
      uniforms.lit.value = 0.9 * bright;
      return bright;
    },
  };
}
