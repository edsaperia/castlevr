// Who the player is: a squat mage of whom one sees a hat and a coat of the same ragged, chunky knit, gloves, and two sparks in the dark
// between them. In metres, and as large as life, so that its hands are where the player's are.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { shaded } from '../maze/stone';
import { createRng } from '../rng';
import { metres } from '../scale';
import type { Glows } from './glows';
import { createSleeve, knitted, knitPictures } from './knit';

/** The yarn: a deep blue, like the sky before a storm. And the gloves. */
const YARN = new THREE.Color(0.05, 0.08, 0.17);
const LEATHER = 0x3a2417;
/** What is under the coat: trousers of thin cloth, as wide as can be and tight at the ankle, and little boots. */
const [TROUSERS, BOOTS] = [0x7ba3cf, 0x2456a8];
const SPARK = new THREE.Color(0.75, 0.88, 1);
/** How high over its feet its middle is, which it turns about, and its eyes over that. */
export const MIDDLE = 0.85;
export const EYES = 0.62;
const TURN = Math.PI * 2;

function hatShape(): THREE.BufferGeometry {
  const rng = createRng(31);
  const [BRIM, BAND] = [0.68, 0.27];
  // From its tip, which has flopped over and hangs down behind, to the edge of its brim.
  const spine = new THREE.CatmullRomCurve3([[0.3, 0.02, 0.5], [0.27, 0.19, 0.44], [0.17, 0.34, 0.27], [0.05, 0.33, 0.08], [0, 0.2, 0], [0, 0.07, 0], [0, 0, 0]].map(([x, y, z]) => new THREE.Vector3(x, y, z)));
  const [middle, way, side, over] = Array.from({ length: 4 }, () => new THREE.Vector3());
  const CROWN = 0.66;
  const crown = knitted({ columns: 15, rows: 17, thick: 0.055, ragged: 1 }, rng, (round, along, to) => {
    const turn = round * TURN;
    if (along < CROWN) {
      const part = along / CROWN;
      spine.getPoint(part, middle);
      spine.getTangent(part, way);
      side.set(1, 0, 0).addScaledVector(way, -way.x).normalize();
      over.crossVectors(way, side);
      // It has slumped, in a few thick folds.
      const r = 0.03 + (BAND - 0.03) * part ** 0.6 * (1 + 0.09 * Math.sin(part * 21 + 1.5 * Math.sin(turn))) ;
      to.copy(middle).addScaledVector(side, -Math.cos(turn) * r).addScaledVector(over, Math.sin(turn) * r);
      return;
    }
    const out = (along - CROWN) / (1 - CROWN);
    const r = BAND + (BRIM - BAND) * out * (1 + 0.1 * Math.sin(turn * 2 + 0.6) + 0.05 * Math.sin(turn * 5));
    // Too heavy to lie flat: it droops, more on one side and behind, and is lifted a little over the eyes.
    const droop = 0.13 + 0.045 * Math.sin(turn * 3 + 1) + 0.05 * Math.cos(turn - 0.6) + 0.06 * Math.sin(turn);
    to.set(-Math.cos(turn) * r, 0.02 * Math.sin(out * Math.PI) - droop * out ** 1.7, Math.sin(turn) * r);
  });
  return crown.rotateX(0.1).translate(0, EYES + 0.1, 0.01);
}

function coatShape(): THREE.BufferGeometry {
  const rng = createRng(32);
  const line = new THREE.SplineCurve([[0.37, 0.58], [0.34, 0.47], [0.32, 0.38], [0.42, 0.27], [0.5, 0.08], [0.55, -0.18], [0.62, -0.42], [0.74, -0.68]].map(([r, y]) => new THREE.Vector2(r, y)));
  const at = new THREE.Vector2();
  return knitted({ columns: 25, rows: 17, thick: 0.06, ragged: 1.3 }, rng, (round, along, to) => {
    const turn = round * TURN;
    line.getPoint(Math.min(1, along), at);
    const folds = Math.max(0, along - 0.3) * (0.13 * Math.sin(turn * 7 + 0.8 * Math.sin(turn * 2)) + 0.07 * Math.sin(turn * 11 + 2));
    // Its collar stands up behind, and is lower before the face.
    const collar = Math.max(0, 1 - along * 6) * (0.07 * Math.sin(turn) - 0.02 * Math.sin(turn * 4));
    const r = at.x * (1 + folds);
    to.set(-Math.cos(turn) * r * 1.08, at.y + collar - Math.max(0, along - 1) * 0.9, Math.sin(turn) * r * 0.95);
  });
}

/** A thick glove, shut round a crystal that sticks out of it along -z. `side` is -1 for the left hand. */
function gloveShape(side: number): THREE.BufferGeometry {
  const ball = (x: number, y: number, z: number, a: number, b: number, c: number, turn = 0) => new THREE.SphereGeometry(1, 14, 10).scale(a, b, c).rotateZ(turn).translate(x * side, y, z);
  const fingers = [0, 1, 2, 3].flatMap((k) => {
    const z = -0.03 + k * 0.026;
    return [ball(0.032, 0.012, z, 0.02, 0.026, 0.0165), ball(0.022, -0.02, z + 0.002, 0.024, 0.018, 0.016), ball(-0.008, -0.03, z + 0.004, 0.02, 0.015, 0.0155)];
  });
  const shape = mergeGeometries([
    ball(-0.008, 0.008, 0.018, 0.034, 0.036, 0.056), ...fingers,
    ball(-0.02, 0.036, -0.012, 0.019, 0.017, 0.036, 0.3 * side), ball(-0.004, 0.04, -0.038, 0.016, 0.015, 0.022),
    // Its wrist, which goes into the sleeve.
    new THREE.CylinderGeometry(0.036, 0.045, 0.1, 14, 1, true).rotateX(Math.PI / 2).translate(0, 0, 0.1),
  ]);
  return shape;
}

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

/** A little round boot, from its ankle at 0, with a toe that turns up and a rolled top. It points along -z. */
function bootShape(): THREE.BufferGeometry {
  const ball = (y: number, z: number, a: number, b: number, c: number) => new THREE.SphereGeometry(1, 16, 12).scale(a, b, c).translate(0, y, z);
  return mergeGeometries([
    new THREE.CylinderGeometry(0.062, 0.066, 0.1, 16).translate(0, -0.03, 0), ball(-0.075, -0.005, 0.07, 0.055, 0.078), ball(-0.072, -0.08, 0.072, 0.052, 0.09), ball(-0.045, -0.155, 0.035, 0.032, 0.035),
    new THREE.TorusGeometry(0.062, 0.02, 8, 18).rotateX(Math.PI / 2).translate(0, 0.02, 0),
  ]);
}

export interface Mage {
  object: THREE.Object3D;
  /** Where the crystals are held: what is put in there goes along with the gloves. */
  grips: readonly THREE.Object3D[];
  /** Where a hand dangles that holds on to nothing. `k` is 0 for the left one. */
  limp(k: number, middle: THREE.Vector3, turned: THREE.Quaternion, seconds: number, to: THREE.Matrix4): THREE.Matrix4;
  /**
   * Puts it where it is. `hands` are where the hands are, in the world, or nothing for one that is not there. `middle` and `turned` are its body's. Its clothes
   * come after it as they will. From within, `isWhole` is false: one sees only one's own sleeves.
   */
  pose(at: { middle: THREE.Vector3; turned: THREE.Quaternion; hands: readonly (THREE.Matrix4 | undefined)[]; isWhole: boolean; sky: number }, seconds: number): void;
}

export function createMage(glows: Glows): Mage {
  const object = new THREE.Group();
  const sky = { value: 1 };
  const [hem, tip, brim] = [0, 1, 2].map(() => ({ value: new THREE.Vector3() }));
  const pictures = knitPictures(YARN);
  const knit = (isLoose: boolean) => {
    const material = shaded(new THREE.MeshLambertMaterial({ ...pictures, normalScale: new THREE.Vector2(0.9, 0.9), side: THREE.DoubleSide }), sky);
    if (!isLoose) return material;
    const before = material.onBeforeCompile.bind(material);
    const key = material.customProgramCacheKey();
    material.onBeforeCompile = (shader, renderer) => {
      before(shader, renderer);
      Object.assign(shader.uniforms, { hem, tip, brim });
      shader.vertexShader = shader.vertexShader.replace('#include <common>', '#include <common>\nuniform vec3 hem, tip, brim;')
        .replace('#include <begin_vertex>', `#include <begin_vertex>
          // All of it is loose, and the more so the further it is from what holds it.
          float low = smoothstep(0.25, -0.85, position.y), high = smoothstep(0.8, 1.1, position.y), wide = smoothstep(0.25, 0.7, length(position.xz)) * step(0.5, position.y) * (1.0 - high);
          float back = smoothstep(0.02, 0.45, position.z) * step(0.68, position.y) * (1.0 - step(0.45, abs(position.x - 0.15))) * step(0.72, position.y - 0.25 * position.z + 0.1);
          // It swings, and does not stretch: whatever is moved stays as far from what holds it as it was.
          vec3 held = vec3(position.x * 0.6, 0.25, position.z * 0.6);
          float reach = distance(position, held);
          transformed += hem * low * (0.35 + 0.65 * low);
          // As it comes up it opens out, over whatever is under it.
          transformed.xz *= 1.0 + 0.5 * low * max(0.0, hem.y);
          if (low > 0.0) transformed = held + (transformed - held) * min(1.0, 1.08 * reach / max(distance(transformed, held), 1e-3));
          float free = max(high, back);
          held = vec3(0.0, 0.8, 0.0);
          reach = distance(position, held);
          transformed += tip * free + brim * wide * wide;
          if (free > 0.0) transformed = held + (transformed - held) * min(1.0, 1.05 * reach / max(distance(transformed, held), 1e-3));
          // What is pushed one way ripples a little.
          transformed.xz *= 1.0 + 0.5 * low * length(hem) * sin(atan(position.z, position.x) * 5.0 + position.y * 4.0) * 0.4;`);
    };
    material.customProgramCacheKey = () => `${key} loose`;
    return material;
  };
  const cloth = knit(true);
  const body = new THREE.Group();
  const [hat, coat] = [hatShape(), coatShape()].map((shape) => new THREE.Mesh(shape, cloth));
  // What is between them is only dark.
  const dark = new THREE.Mesh(mergeGeometries([new THREE.SphereGeometry(0.2, 20, 14).scale(1, 1.3, 1).translate(0, EYES - 0.04, 0.06), new THREE.CylinderGeometry(0.25, 0.22, 0.36, 20, 1).translate(0, 0.12, 0)]), new THREE.MeshBasicMaterial({ color: 0x020308 }));
  // It has no edge: the dark is thinner all round.
  const gloom = new THREE.Mesh(new THREE.SphereGeometry(0.29, 24, 18).scale(1, 1.05, 0.98).translate(0, EYES - 0.06, 0.03), new THREE.ShaderMaterial({
    transparent: true, depthWrite: false,
    vertexShader: `
      varying vec3 facing, fromEye;
      void main() {
        vec4 at = modelMatrix * vec4(position, 1.0);
        facing = mat3(modelMatrix) * normal;
        fromEye = at.xyz - cameraPosition;
        gl_Position = projectionMatrix * viewMatrix * at;
      }`,
    fragmentShader: `
      varying vec3 facing, fromEye;
      void main() { gl_FragColor = vec4(0.006, 0.008, 0.016, smoothstep(0.05, 0.75, dot(normalize(facing), -normalize(fromEye)))); }`,
  }));
  gloom.renderOrder = 3;
  body.add(hat, coat, dark, gloom);
  body.scale.setScalar(metres(1));
  object.add(body);

  const leather = shaded(new THREE.MeshLambertMaterial({ color: LEATHER }), sky);
  const sleeveCloth = knit(false);
  const arms = [-1, 1].map((side, k) => {
    const sleeve = createSleeve(9, 9, 0.045, createRng(40 + k));
    const mesh = new THREE.Mesh(sleeve.shape, sleeveCloth);
    mesh.scale.setScalar(metres(1));
    const grip = new THREE.Group();
    grip.matrixAutoUpdate = false;
    grip.add(new THREE.Mesh(gloveShape(side), leather));
    object.add(mesh, grip);
    return { side, sleeve, mesh, grip };
  });
  const [thin, blue] = [TROUSERS, BOOTS].map((color) => shaded(new THREE.MeshLambertMaterial({ color, side: THREE.DoubleSide }), sky));
  // The seat of the trousers hangs nearly to the knees.
  const seat = new THREE.Mesh(new THREE.SphereGeometry(1, 24, 16).scale(0.27, 0.27, 0.22), thin);
  seat.scale.setScalar(metres(1));
  const legs = [-1, 1].map((side) => {
    const leg = createSleeve(8, 9, 0, createRng(50 + side), 0.09);
    const mesh = new THREE.Mesh(leg.shape, thin);
    mesh.scale.setScalar(metres(1));
    const boot = new THREE.Mesh(bootShape(), blue);
    boot.scale.setScalar(metres(1));
    object.add(mesh, boot);
    return { side, leg, mesh, boot, foot: new THREE.Vector3(0.17 * side, -0.72, -0.02), dangle: createDangle(new THREE.Vector3(0.17 * side, -0.72, -0.02), { pull: 9 + side, calm: 2.2, hangs: 0.16, most: 0.32, blown: 0.02 }) };
  });
  const sags = createDangle(new THREE.Vector3(0, -0.24, 0), { pull: 11, calm: 2.2, hangs: 0.14, most: 0.16, blown: 0.01 });
  object.add(seat);
  object.traverse((part) => { part.frustumCulled = false; });

  const [wrist, elbow, shoulder, across, back, at, scaled, down] = Array.from({ length: 8 }, () => new THREE.Vector3());
  const loose = [
    { dangle: createDangle(new THREE.Vector3(0, -0.75, 0), { pull: 7, calm: 2.6, hangs: 0.85, most: 0.6, blown: 0.055 }), shown: hem },
    { dangle: createDangle(new THREE.Vector3(0.25, 0.85, 0.45), { pull: 9, calm: 1.9, hangs: 0.3, most: 0.5, blown: 0.05 }), shown: tip },
    { dangle: createDangle(new THREE.Vector3(0, 0.7, 0), { pull: 13, calm: 3, hangs: 0.22, most: 0.3, blown: 0.025 }), shown: brim },
  ];
  const elbows = [-1, 1].map((side) => createDangle(new THREE.Vector3(0.45 * side, 0, -0.1), { pull: 10, calm: 2.4, hangs: 0, most: 0.3, blown: 0.02 }));
  const wrists = [-1, 1].map((side) => createDangle(new THREE.Vector3(0.5 * side, 0.02, -0.12), { pull: 7, calm: 1.8, hangs: 0.5, most: 0.5, blown: 0.05 }));
  let wasWhole = false;
  let time = 0;
  return {
    object,
    grips: arms.map(({ grip }) => grip),
    limp(k, middle, turned, seconds, to) {
      wrist.set(0.5 * (k ? 1 : -1), 0.02, -0.12).applyQuaternion(turned).add(middle).add(wrists[k].pass(middle, turned, seconds, at, false));
      return to.compose(wrist.multiplyScalar(metres(1)), turned, scaled.setScalar(metres(1)));
    },
    pose({ middle, turned, hands, isWhole, sky: open }, seconds) {
      time += seconds;
      sky.value = open;
      // As it is seen again, it does not come from where it was last.
      if (isWhole && !wasWhole) for (const dangle of [...loose, ...legs].map((one) => one.dangle).concat(sags)) dangle.forget();
      wasWhole = isWhole;
      if (isWhole) for (const { dangle, shown } of loose) dangle.pass(middle, turned, seconds, shown.value, true);
      // To the sides the coat gives way only so far: there is a body in it.
      const aside = Math.hypot(hem.value.x, hem.value.z);
      if (aside > 0.3) { hem.value.x *= 0.3 / aside; hem.value.z *= 0.3 / aside; }
      body.visible = isWhole;
      body.position.copy(middle).multiplyScalar(metres(1));
      body.quaternion.copy(turned);
      if (isWhole) for (const side of [-1, 1]) {
        // Two sparks, never still, but never dark either.
        const shine = 0.8 + 0.2 * Math.sin(time * 9 + side) * Math.sin(time * 5.3 + side * 2);
        at.set(0.085 * side, EYES - 0.035, -0.27).applyQuaternion(turned).add(middle).multiplyScalar(metres(1));
        glows.add(at, metres(0.1), SPARK, 0.4 * shine);
        // Each is a few that swarm about one place, like those of a wire that touches another.
        for (let k = 0; k < 7; k++) {
          const turn = time * (1.3 + 0.37 * k) * side + k * 2.4;
          const far = 0.005 + 0.024 * Math.abs(Math.sin(time * (0.9 + 0.23 * k) + k));
          back.set(0.085 * side + far * Math.cos(turn), EYES - 0.035 + far * 1.2 * Math.sin(turn), -0.275).applyQuaternion(turned).add(middle).multiplyScalar(metres(1));
          glows.add(back, metres(0.02 - 0.45 * far), SPARK, 1.9 * shine);
        }
      }
      seat.visible = isWhole;
      if (isWhole) {
        seat.position.set(0, -0.24, 0).applyQuaternion(turned).add(middle).add(sags.pass(middle, turned, seconds, at, false)).multiplyScalar(metres(1));
        seat.quaternion.copy(turned);
      }
      for (const { side, leg, mesh, boot, foot, dangle } of legs) {
        mesh.visible = boot.visible = isWhole;
        if (!isWhole) continue;
        wrist.copy(foot).applyQuaternion(turned).add(middle).add(dangle.pass(middle, turned, seconds, at, false));
        shoulder.set(0.12 * side, -0.12, 0).applyQuaternion(turned).add(middle);
        // A leg is only so long, and its knee gives.
        down.subVectors(wrist, shoulder);
        if (down.length() > 0.64) wrist.copy(shoulder).add(down.setLength(0.64));
        elbow.set(0.24 * side, -0.42, -0.1).applyQuaternion(turned).add(middle).addScaledVector(at, 0.6);
        across.set(1, 0, 0).applyQuaternion(turned);
        leg.bend(wrist, elbow, shoulder, across, 1, [0.06, 0.2, 0.17]);
        // The boot goes on from the shin, half way to where the body would have it.
        boot.quaternion.setFromUnitVectors(scaled.set(0, -1, 0).applyQuaternion(turned), down.subVectors(wrist, elbow).normalize()).multiply(turned).slerp(turned, 0.5);
        boot.position.copy(wrist).multiplyScalar(metres(1));
      }
      arms.forEach(({ side, sleeve, mesh, grip }, k) => {
        const hand = hands[k];
        mesh.visible = grip.visible = hand !== undefined;
        if (!hand) return;
        grip.matrix.copy(hand);
        grip.matrixWorldNeedsUpdate = true;
        across.setFromMatrixColumn(hand, 0).normalize();
        back.setFromMatrixColumn(hand, 2).normalize();
        wrist.setFromMatrixPosition(hand).divideScalar(metres(1)).addScaledVector(back, 0.055);
        shoulder.set(0.34 * side, 0.25, 0.02).applyQuaternion(turned).add(middle);
        // Straight out of the cuff for a little, and then towards the shoulder by an elbow that hangs.
        elbow.lerpVectors(wrist, shoulder, 0.5).addScaledVector(back, 0.1);
        elbow.add(elbows[k].pass(middle, turned, seconds, at, false));
        elbow.y -= isWhole ? 0.2 : 0.1;
        if (isWhole) sleeve.bend(wrist, elbow, shoulder, across, 1, [0.17, 0.165, 0.2]);
        else {
          // To oneself the cuff is slimmer and pushed back a little, so that the glove and its crystal are seen.
          wrist.addScaledVector(back, 0.07);
          sleeve.bend(wrist, scaled.lerpVectors(wrist, elbow, 0.9), shoulder, across, 0.6, [0.072, 0.078, 0.1]);
        }
      });
    },
  };
}
