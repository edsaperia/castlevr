// Who the player is: a golem, a hulking heap of cut stone that holds together by magic alone. Each limb is a block or two with gaps between
// them, something blue glows within, and where its hands would be there are its crystals. In metres, and as large as life, so that its
// wrists are where the player's hands are.
import * as THREE from 'three';
import { ConvexGeometry } from 'three/addons/geometries/ConvexGeometry.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import type { MaterialLibrary } from '../materials/library';
import { shaded } from '../maze/stone';
import { projectUVs } from '../props/parts';
import { createRng, type Rng } from '../rng';
import { metres } from '../scale';
import { createDangle } from './dangle';
import type { Glows } from './glows';

/** Its stone: a cold blue grey. */
const STONE = new THREE.Color(0.25, 0.34, 0.5);
const SPARK = new THREE.Color(0.35, 0.72, 1);
/** How high over its feet its middle is, which it turns about, and its eyes over that. */
export const MIDDLE = 0.85;
export const EYES = 0.62;
/** How long its upper arm, forearm, thigh and shin are. What is further apart than that has a wider gap. */
const LONG = { upper: 0.36, fore: 0.4, thigh: 0.3, shin: 0.28 };

type Three = readonly [number, number, number];
/**
 * A block of stone: a box whose corners have been struck off, each a little differently, so that none of its faces is quite flat or square.
 * `cut` is how much of it the corners lose, and `taper` how much narrower it is below than above.
 */
function block(rng: Rng, [x, y, z]: Three, [a, b, c]: Three, { turn = [0, 0, 0] as Three, cut = 0.46, taper = 0 } = {}): THREE.BufferGeometry {
  const points: THREE.Vector3[] = [];
  const less = () => 1 - cut * (0.35 + 1.3 * rng());
  const off = () => 1.04 - 0.2 * rng();
  for (const i of [-1, 1]) for (const j of [-1, 1]) for (const k of [-1, 1]) {
    for (const one of [[less(), off(), off()], [off(), less(), off()], [off(), off(), less()]]) {
      const narrow = j < 0 ? 1 - taper : 1;
      points.push(new THREE.Vector3(i * one[0] * a * narrow, j * one[1] * b, k * one[2] * c * narrow));
    }
  }
  const shape = new ConvexGeometry(points);
  // Each block is of its own shade, and each face of it nearly so.
  const [shade, warm] = [0.62 + 0.55 * rng(), rng()];
  const { count } = shape.attributes.position;
  const colours = new Float32Array(count * 3);
  for (let k = 0; k < count; k += 3) {
    const own = shade * (0.86 + 0.28 * rng());
    for (let n = 0; n < 3; n++) colours.set([own * (1 + 0.1 * warm), own, own * (1 - 0.06 * warm)], (k + n) * 3);
  }
  shape.setAttribute('color', new THREE.BufferAttribute(colours, 3));
  const askew = () => (rng() - 0.5) * 0.22;
  return shape.rotateX(turn[0] + askew()).rotateY(turn[1] + askew()).rotateZ(turn[2] + askew()).translate(x, y, z);
}
/** Both of a pair, one on each side, each struck in its own way. */
const pair = (rng: Rng, [x, y, z]: Three, size: Three, { turn = [0, 0, 0] as Three, ...more }: { turn?: Three; cut?: number; taper?: number } = {}) =>
  [-1, 1].map((side) => block(rng, [x * side, y, z], size, { turn: [turn[0], turn[1] * side, turn[2] * side], ...more }));

/** Smaller stones, strewn over the front, the back and the sides of a mass about `at`. */
const rubble = (rng: Rng, many: number, [x, y, z]: Three, [a, b, c]: Three, size: number) => Array.from({ length: many }, (_, k) => {
  const [round, up] = [k * 2.4 + rng() * 0.8, ((k + 0.5) / many) * 1.7 - 0.85];
  const out = Math.sqrt(1 - up * up);
  const own = size * (0.7 + 0.8 * rng());
  return block(rng, [x + a * out * Math.sin(round), y + b * up, z + c * out * Math.cos(round)], [own, own * (0.6 + 0.5 * rng()), own * 0.8], { turn: [rng() * 3, rng() * 3, rng() * 3] });
});

function trunk(rng: Rng): THREE.BufferGeometry[] {
  return [
    // A chest as broad as a door, its back humped up behind the head.
    ...pair(rng, [0.17, 0.3, -0.12], [0.175, 0.15, 0.14], { turn: [0.12, 0.16, -0.1], taper: 0.12 }),
    block(rng, [0, 0.32, 0.1], [0.34, 0.2, 0.17], { turn: [-0.2, 0, 0] }),
    ...pair(rng, [0.18, 0.5, 0.15], [0.17, 0.12, 0.13], { turn: [-0.3, 0.1, -0.18] }),
    block(rng, [0, 0.55, 0.19], [0.1, 0.1, 0.1], { turn: [0.3, 0.5, 0.2] }),
    // Its belly, in two rows.
    ...pair(rng, [0.1, 0.1, -0.09], [0.105, 0.075, 0.11], { turn: [0, 0.12, 0.06] }),
    block(rng, [0, -0.02, -0.07], [0.15, 0.07, 0.115]),
    ...pair(rng, [0.2, 0.07, 0.03], [0.07, 0.13, 0.13], { turn: [0, 0, -0.18] }),
    block(rng, [0, 0.03, 0.12], [0.16, 0.12, 0.09]),
    ...rubble(rng, 26, [0, 0.33, 0.02], [0.33, 0.2, 0.24], 0.055), ...rubble(rng, 12, [0, 0.04, 0], [0.19, 0.12, 0.16], 0.045),
    // Spines of stone that stand up along its back.
    ...pair(rng, [0.13, 0.66, 0.2], [0.05, 0.1, 0.05], { turn: [0.5, 0.3, -0.2], taper: -0.6 }), block(rng, [0.02, 0.52, 0.33], [0.05, 0.11, 0.05], { turn: [0.9, 0.3, 0], taper: -0.6 }),
  ];
}
const hips = (rng: Rng) => [
  block(rng, [0, -0.17, 0], [0.2, 0.075, 0.15], { taper: 0.1 }),
  // Plates that hang before and behind, and at its sides.
  block(rng, [0, -0.3, -0.13], [0.085, 0.13, 0.045], { turn: [0.1, 0, 0], taper: 0.55 }),
  ...pair(rng, [0.13, -0.24, -0.12], [0.06, 0.085, 0.045], { turn: [0.12, 0.3, 0.1], taper: 0.3 }),
  ...pair(rng, [0.23, -0.2, 0], [0.05, 0.1, 0.12], { turn: [0, 0, 0.25], taper: 0.2 }),
  block(rng, [0, -0.25, 0.13], [0.14, 0.11, 0.05], { taper: 0.3 }),
];
/** Small, low, and far forward between the shoulders: a plain block that tells nothing. About its eyes. */
const skull = (rng: Rng) => [
  block(rng, [0, -0.015, 0], [0.125, 0.15, 0.13], { cut: 0.34, taper: 0.14 }),
  block(rng, [0, -0.06, 0.1], [0.1, 0.11, 0.08]),
];
/** A pile of slabs over a shoulder, about its joint. */
const pauldron = (rng: Rng, side: number) => [
  block(rng, [0.03 * side, 0.06, 0], [0.155, 0.12, 0.175], { turn: [0, 0, -0.3 * side] }),
  block(rng, [0.1 * side, 0.15, -0.03], [0.1, 0.06, 0.13], { turn: [0.1, 0.2 * side, -0.5 * side] }),
  block(rng, [-0.01 * side, 0.18, 0.06], [0.07, 0.075, 0.08], { turn: [0.3, 0.6, -0.1 * side], taper: -0.5 }),
  block(rng, [0.13 * side, -0.02, 0.05], [0.07, 0.1, 0.11], { turn: [0, -0.1 * side, -0.15 * side] }),
  block(rng, [0.08 * side, 0.02, -0.14], [0.075, 0.08, 0.05], { turn: [0, 0.2 * side, -0.2 * side], taper: 0.2 }),
  block(rng, [0.13 * side, 0.24, 0], [0.04, 0.1, 0.045], { turn: [0.1, 0.4, -0.5 * side], taper: -0.7 }), ...rubble(rng, 9, [0.05 * side, 0.06, 0], [0.16, 0.13, 0.17], 0.045),
];
/** About its middle, along y, with the end by the body above. */
const upperArm = (rng: Rng) => [
  block(rng, [0, 0.03, 0], [0.14, 0.16, 0.145], { taper: 0.1 }), ...rubble(rng, 11, [0, -0.01, 0], [0.125, 0.16, 0.13], 0.055),
  block(rng, [0.01, -0.14, 0.01], [0.115, 0.06, 0.12]),
];
/** Broadest just before the elbow, and from there drawn out to the breadth of the crystal that it ends in. Its end by the hand is at -z, and its back is up. */
const forearm = (rng: Rng, side: number) => [
  block(rng, [0, 0, 0.27], [0.145, 0.135, 0.12], { turn: [0.1, 0.1, 0.2] }),
  block(rng, [0.03 * side, 0.1, 0.24], [0.1, 0.055, 0.12], { turn: [-0.24, 0, -0.14 * side] }),
  block(rng, [0.115 * side, -0.01, 0.23], [0.055, 0.1, 0.12], { turn: [0, 0.22 * side, 0.05] }),
  block(rng, [0, 0, 0.12], [0.105, 0.1, 0.085], { turn: [0, 0, 0.3] }),
  block(rng, [-0.05 * side, 0.05, 0.1], [0.05, 0.045, 0.085], { turn: [-0.28, -0.25 * side, 0] }),
  block(rng, [0.05 * side, -0.05, 0.1], [0.05, 0.05, 0.085], { turn: [0.28, 0.25 * side, 0] }),
  block(rng, [0.03 * side, 0.12, 0.36], [0.06, 0.08, 0.06], { turn: [0.5, 0.3, 0], taper: -0.5 }), ...rubble(rng, 10, [0, 0, 0.26], [0.13, 0.125, 0.12], 0.045),
];
/** The last stones, thin and long, that close about the foot of the crystal and lean in along it. */
const cuff = (rng: Rng, side: number) => Array.from({ length: 7 }, (_, k) => {
  const angle = (k / 7) * 2 * Math.PI + 0.3;
  const [x, y] = [Math.cos(angle) * 0.062, Math.sin(angle) * 0.059];
  return block(rng, [x * side, y, 0.035 - 0.016 * (k % 2)], [0.029, 0.027, 0.062 + 0.018 * rng()], { turn: [-Math.sin(angle) * 0.3, Math.cos(angle) * 0.3 * side, 0], cut: 0.5 });
});
const thigh = (rng: Rng, side: number) => [
  block(rng, [0, 0.02, 0], [0.1, 0.13, 0.11], { taper: 0.1 }), ...rubble(rng, 8, [0.02 * side, 0, 0], [0.11, 0.13, 0.11], 0.045),
  block(rng, [0.06 * side, 0.03, -0.04], [0.06, 0.1, 0.08], { turn: [0, 0, 0.1 * side] }),
];
const shin = (rng: Rng, side: number) => [
  block(rng, [0, 0, 0.01], [0.11, 0.12, 0.11], { taper: -0.25 }), ...rubble(rng, 8, [0.01 * side, -0.02, 0.01], [0.11, 0.11, 0.11], 0.042),
  block(rng, [0, 0.12, -0.07], [0.075, 0.06, 0.06], { turn: [0.2, 0.1, 0] }),
  block(rng, [0.07 * side, -0.04, 0], [0.05, 0.08, 0.09], { turn: [0, 0, 0.12 * side], taper: -0.2 }),
];
/** From its ankle down, with three toes along -z. */
const foot = (rng: Rng, side: number) => [
  block(rng, [0, -0.06, 0.03], [0.1, 0.065, 0.11], { taper: -0.15 }),
  ...[-1, 0, 1].map((k) => block(rng, [0.066 * k, -0.08, -0.12 - (k ? 0 : 0.02)], [0.036, 0.045, 0.075], { turn: [0.12, -0.14 * k, 0], taper: -0.15 })),
  block(rng, [0.08 * side, -0.03, 0.05], [0.04, 0.06, 0.06], { turn: [0, 0.3, 0.1 * side] }),
];

export interface Golem {
  object: THREE.Object3D;
  /** Where the crystals grow: what is put in there goes along with the wrists. */
  grips: readonly THREE.Object3D[];
  /** Where an arm dangles that holds itself up no more. `k` is 0 for the left one. */
  limp(k: number, middle: THREE.Vector3, turned: THREE.Quaternion, seconds: number, to: THREE.Matrix4): THREE.Matrix4;
  /**
   * Puts it where it is. `hands` are where the hands are, in the world, or nothing for one that is not there. `middle` and `turned` are its body's.
   * From within, `isWhole` is false: one sees only one's own forearms. `charge` is how much lightning is in it, from 0 to 1.
   */
  pose(at: { middle: THREE.Vector3; turned: THREE.Quaternion; hands: readonly (THREE.Matrix4 | undefined)[]; isWhole: boolean; sky: number; charge: number }, seconds: number): void;
}

export function createGolem(library: MaterialLibrary, glows: Glows): Golem {
  const object = new THREE.Group();
  const sky = { value: 1 };
  const full = library.get('Carved stone');
  const stone = shaded(new THREE.MeshLambertMaterial({ normalMap: full.normalMap, normalScale: new THREE.Vector2(0.8, 0.8), color: STONE, vertexColors: true }), sky);
  const unit = metres(1);
  const made = (shapes: THREE.BufferGeometry[]) => {
    const shape = projectUVs(mergeGeometries(shapes).scale(unit, unit, unit), library.span('Carved stone')).scale(1 / unit, 1 / unit, 1 / unit);
    const mesh = new THREE.Mesh(shape, stone);
    mesh.scale.setScalar(unit);
    object.add(mesh);
    return mesh;
  };
  const rng = createRng(71);
  const [body, pelvis, head] = [trunk(rng), hips(rng), skull(rng)].map(made);

  // What shines out from between its stones, and from its eyes.
  const light = new THREE.MeshBasicMaterial({ color: 0x2f9dff });
  const core = new THREE.Mesh(mergeGeometries([
    new THREE.BoxGeometry(0.58, 0.3, 0.34).translate(0, 0.33, 0.01), new THREE.BoxGeometry(0.28, 0.44, 0.2).translate(0, 0, 0.01),
  ]), light);
  core.scale.setScalar(unit);
  // Two eyes, sunk into it, and nothing else.
  const face = new THREE.Mesh(mergeGeometries([-1, 1].map((side) => new THREE.BoxGeometry(0.036, 0.02, 0.05).translate(0.052 * side, 0, -0.116))), new THREE.MeshBasicMaterial({ color: 0xa8e4ff, toneMapped: false }));
  head.add(face);
  object.add(core);

  const arms = [-1, 1].map((side) => {
    const grip = new THREE.Group();
    grip.matrixAutoUpdate = false;
    const stones = made(cuff(rng, side));
    stones.scale.setScalar(1);
    grip.add(stones);
    object.add(grip);
    return { side, grip, shoulder: made(pauldron(rng, side)), upper: made(upperArm(rng)), fore: made(forearm(rng, side)), swings: createDangle(new THREE.Vector3(0.52 * side, 0.43, 0.03), { pull: 16, calm: 4, hangs: 0.05, most: 0.09, blown: 0.01 }) };
  });
  const legs = [-1, 1].map((side) => ({
    side, thigh: made(thigh(rng, side)), shin: made(shin(rng, side)), foot: made(foot(rng, side)), rest: new THREE.Vector3(0.24 * side, -0.72, -0.02),
    dangle: createDangle(new THREE.Vector3(0.24 * side, -0.72, -0.02), { pull: 10 + side, calm: 2.6, hangs: 0.14, most: 0.28, blown: 0.02 }),
  }));
  const [nods, sags] = [createDangle(new THREE.Vector3(0, EYES, -0.13), { pull: 15, calm: 3.5, hangs: 0.05, most: 0.08, blown: 0.01 }), createDangle(new THREE.Vector3(0, -0.2, 0), { pull: 14, calm: 3, hangs: 0.06, most: 0.1, blown: 0.01 })];
  const wrists = [-1, 1].map((side) => createDangle(new THREE.Vector3(0.58 * side, -0.05, -0.12), { pull: 7, calm: 1.8, hangs: 0.5, most: 0.5, blown: 0.05 }));
  object.traverse((part) => { part.frustumCulled = false; });

  const [wrist, elbow, shoulder, back, over, at, way, side3, pole] = Array.from({ length: 9 }, () => new THREE.Vector3());
  const basis = new THREE.Matrix4();
  /** Lays a limb between two places, in metres, with its `y` from the second up to the first. */
  function between(mesh: THREE.Mesh, top: THREE.Vector3, end: THREE.Vector3, ahead: THREE.Vector3) {
    way.subVectors(top, end).normalize();
    side3.crossVectors(ahead, way).normalize();
    mesh.quaternion.setFromRotationMatrix(basis.makeBasis(side3, way, over.crossVectors(side3, way)));
    mesh.position.addVectors(top, end).multiplyScalar(0.5 * unit);
  }
  /** Where a joint is between two places, with limbs so long on either side of it, out towards `pole`. */
  function joint(from: THREE.Vector3, to: THREE.Vector3, first: number, second: number, to3: THREE.Vector3) {
    way.subVectors(to, from);
    const far = Math.max(1e-3, way.length());
    way.divideScalar(far);
    const along = far >= first + second ? (far * first) / (first + second) : Math.min(first, Math.max(-first, (first * first - second * second + far * far) / (2 * far)));
    const out = Math.sqrt(Math.max(0, first * first - along * along));
    pole.addScaledVector(way, -pole.dot(way)).normalize();
    return to3.copy(from).addScaledVector(way, along).addScaledVector(pole, far >= first + second ? 0 : out);
  }
  let wasWhole = false;
  let time = 0;
  return {
    object,
    grips: arms.map(({ grip }) => grip),
    limp(k, middle, turned, seconds, to) {
      wrist.set(0.58 * (k ? 1 : -1), -0.05, -0.12).applyQuaternion(turned).add(middle).add(wrists[k].pass(middle, turned, seconds, at, false));
      return to.compose(wrist.multiplyScalar(unit), turned, at.setScalar(unit));
    },
    pose({ middle, turned, hands, isWhole, sky: open, charge }, seconds) {
      time += seconds;
      sky.value = open;
      // As it is seen again, it does not come from where it was last.
      if (isWhole && !wasWhole) for (const dangle of [...legs.map((one) => one.dangle), ...arms.map(({ swings }) => swings), nods, sags]) dangle.forget();
      wasWhole = isWhole;
      body.visible = pelvis.visible = head.visible = core.visible = isWhole;
      if (isWhole) {
        // The light in it swells and sinks slowly, and is stronger the more lightning it holds.
        const shine = 0.35 + 0.4 * charge + 0.08 * Math.sin(time * 1.7);
        light.color.setRGB(0.02 * shine, 0.3 * shine, 1.1 * shine);
        for (const mesh of [body, core]) { mesh.position.copy(middle).multiplyScalar(unit); mesh.quaternion.copy(turned); }
        pelvis.position.copy(middle).add(sags.pass(middle, turned, seconds, at, false)).multiplyScalar(unit);
        pelvis.quaternion.copy(turned);
        head.position.set(0, EYES, -0.13).applyQuaternion(turned).add(middle).add(nods.pass(middle, turned, seconds, at, false)).multiplyScalar(unit);
        head.quaternion.copy(turned);
        for (const side of [-1, 1]) glows.add(at.set(0.052 * side, 0, -0.15).applyQuaternion(turned).multiplyScalar(unit).add(head.position), metres(0.07), SPARK, 0.8);
      }
      for (const { side, rest, dangle, ...leg } of legs) {
        for (const mesh of [leg.thigh, leg.shin, leg.foot]) mesh.visible = isWhole;
        if (!isWhole) continue;
        wrist.copy(rest).applyQuaternion(turned).add(middle).add(dangle.pass(middle, turned, seconds, at, false));
        shoulder.set(0.17 * side, -0.24, 0).applyQuaternion(turned).add(middle);
        back.set(0.25 * side, 0, -1).applyQuaternion(turned);
        pole.copy(back);
        joint(shoulder, wrist, LONG.thigh, LONG.shin, elbow);
        between(leg.thigh, shoulder, elbow, back);
        between(leg.shin, elbow, wrist, back);
        leg.foot.quaternion.copy(leg.shin.quaternion).slerp(turned, 0.6);
        leg.foot.position.copy(wrist).multiplyScalar(unit);
      }
      arms.forEach(({ side, grip, shoulder: pile, upper, fore, swings }, k) => {
        const hand = hands[k];
        grip.visible = fore.visible = hand !== undefined;
        pile.visible = upper.visible = isWhole;
        shoulder.set(0.52 * side, 0.43, 0.03).applyQuaternion(turned).add(middle);
        if (isWhole) {
          pile.position.copy(shoulder).add(swings.pass(middle, turned, seconds, at, false)).multiplyScalar(unit);
          pile.quaternion.copy(turned);
        }
        if (!hand) { upper.visible = false; return; }
        grip.matrix.copy(hand);
        grip.matrixWorldNeedsUpdate = true;
        back.setFromMatrixColumn(hand, 2).normalize();
        wrist.setFromMatrixPosition(hand).divideScalar(unit).addScaledVector(back, 0.04);
        // Its elbow hangs out to the side and down. From within its shoulders are not as broad, or the arm would come from aside.
        if (!isWhole) shoulder.set(0.34 * side, 0.3, 0.05).applyQuaternion(turned).add(middle);
        pole.set(0.7 * side, -0.9, 0.45).applyQuaternion(turned);
        joint(shoulder, wrist, LONG.upper, LONG.fore, elbow);
        // The crystal is the end of the forearm, and not something in its hand: there is hardly a wrist to bend.
        at.subVectors(elbow, wrist).normalize().lerp(back, 0.8).normalize();
        elbow.copy(wrist).addScaledVector(at, LONG.fore);
        way.setFromMatrixColumn(hand, 1).normalize();
        side3.crossVectors(way, at).normalize();
        fore.quaternion.setFromRotationMatrix(basis.makeBasis(side3, over.crossVectors(at, side3), at));
        fore.position.copy(wrist).multiplyScalar(unit);
        if (isWhole) between(upper, shoulder, elbow, back.set(0, 0, -1).applyQuaternion(turned));
      });
    },
  };
}
