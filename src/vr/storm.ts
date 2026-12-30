// What is seen, heard and felt of the lightning: the left hand draws it out of a cloud, over a few seconds, and the right hand lets
// it go at whatever it points at.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { createRng } from '../rng';
import { METRES_PER_UNIT, metres } from '../scale';
import { createArcs } from './arcs';
import { CLOUD_RADIUS, createClouds, DRAINS, type Cloud, type Spot } from './clouds';
import type { Glows } from './glows';
import type { Sounds } from './sounds';

/** A brilliant white, with only a breath of blue in the glow round it. */
const LIGHTNING = new THREE.Color(0xeef4ff);
/** What blooms round it is a little bluer. */
const BLOOM = new THREE.Color(0.55, 0.72, 1);
/** Bolts to be let go for each cloud, and the most that are held. */
const BOLTS_IN_CLOUD = 3;
export const MOST_BOLTS = 9;
/** Seconds that a bolt let go is seen, and the least from one to the next: a light must never flash more than three times a second. */
const SHOT = 0.35;
const BETWEEN_SHOTS = 0.45;
/** How fast the light of a bolt falls off: a little slower than in life, or only the nearest stones would show it. */
const FALLS = 1.4;
/** The arcs that there can be at once. */
const ARCS = { pouring: [0, 5], left: [5, 10], right: [10, 11], shot: [11, 13], struck: [13, 19] } as const;
const MOST_ARCS = 19;

/** A clump of balls whose edges fade, so that together they look soft. */
function cloudGeometry(): THREE.BufferGeometry {
  const rng = createRng(5);
  const r = metres(CLOUD_RADIUS);
  return mergeGeometries(Array.from({ length: 11 }, (_, i) => {
    const size = r * (0.36 + 0.26 * rng());
    const round = (i / 11) * Math.PI * 2;
    const out = i < 3 ? 0.2 : 0.75;
    return new THREE.IcosahedronGeometry(size, 3).translate(Math.cos(round) * r * out, (rng() - 0.35) * r * 0.5, Math.sin(round) * r * out * 0.75);
  }));
}

const cloudMaterial = () => new THREE.ShaderMaterial({
  uniforms: { daylight: { value: 1 }, lit: { value: 0 }, there: { value: 0 }, glow: { value: LIGHTNING } },
  transparent: true,
  depthWrite: false,
  vertexShader: `
    varying vec3 facing, fromEye;
    void main() {
      vec4 world = modelMatrix * vec4(position, 1.0);
      facing = mat3(modelMatrix) * normal;
      fromEye = world.xyz - cameraPosition;
      gl_Position = projectionMatrix * viewMatrix * world;
    }`,
  fragmentShader: `
    uniform float daylight, lit, there;
    uniform vec3 glow;
    varying vec3 facing, fromEye;
    void main() {
      vec3 n = normalize(facing);
      float square = max(dot(n, -normalize(fromEye)), 0.0);
      vec3 colour = mix(vec3(0.3, 0.32, 0.4), vec3(0.85, 0.85, 0.9), 0.5 + 0.5 * n.y) * daylight + glow * glow * lit * (1.5 + 3.0 * square);
      gl_FragColor = vec4(colour, there * (0.55 + 0.25 * min(lit, 1.0)) * square * square);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }`,
});

interface Hand {
  pointer: THREE.Object3D;
  orb: THREE.Mesh;
  ray: THREE.Line<THREE.BufferGeometry, THREE.LineBasicMaterial>;
  side: XRHandedness;
  gamepad?: Gamepad;
}

export interface Storm {
  object: THREE.Object3D;
  /** Puts a spark in a hand, and lets its trigger work. */
  arm(pointer: THREE.Object3D): void;
  /** Moves everything on. `daylight` is how bright it is in here, from 0 to 1, and `unit` how long Three.js takes a grid unit to be. */
  draw(seconds: number, daylight: number, unit: number): void;
  clouds: readonly Cloud[];
  /** Shakes both hands, as the player is hit. */
  shake(): void;
  /** How many bolts are held. */
  power(): number;
}

export interface StormParts {
  /** Thinks of a place for a cloud. */
  placeOne: () => Spot | undefined;
  /** What a bolt can strike. */
  solid: THREE.Object3D[];
  glows: Glows;
  sounds: Sounds;
  /** Whether a bolt hits something that moves, nearer than `farthest`: then where. */
  strike(from: THREE.Vector3, way: THREE.Vector3, farthest: number): THREE.Vector3 | undefined;
}

export function createStorm({ placeOne, solid, glows, sounds, strike }: StormParts): Storm {
  const object = new THREE.Group();
  const sky = createClouds(Math.random, placeOne);
  const geometry = cloudGeometry();
  // All are in the picture from the start, though too small to see, so that no shader is built as the first one comes.
  const meshes = sky.clouds.map((_, i) => {
    const mesh = new THREE.Mesh(geometry, cloudMaterial());
    mesh.frustumCulled = false;
    mesh.renderOrder = 4;
    mesh.rotation.y = i * 2;
    object.add(mesh);
    return mesh;
  });
  const lit = sky.clouds.map(() => 0);
  // The light of the bolts themselves, one lamp by the hand and one at the far end, strongest on what is near. They are always there:
  // another lamp would have every material built again.
  const [nearLamp, farLamp] = [0, 1].map(() => new THREE.PointLight(0xffffff, 0, 0, FALLS));
  const arcs = createArcs(MOST_ARCS);
  object.add(nearLamp, farLamp, arcs.object);

  const hands: Hand[] = [];
  let power = 0;
  let pour: { cloud: Cloud; hand: Hand; isOver: boolean; /** Where the hand was. */ held: THREE.Vector3 } | undefined;
  /** A hand that asked for another cloud while one was still pouring. */
  let waits: Hand | undefined;
  let shot: { hand: Hand; at: THREE.Vector3; facing: THREE.Vector3; age: number; hasGhost: boolean } | undefined;
  let sinceBuzz = 0;
  const [palm, from, pointing, end] = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()];
  /** Where each arc leaves from or goes to, beside its middle: new each time that it takes a new shape. */
  const wander = Array.from({ length: MOST_ARCS }, () => new THREE.Vector3().randomDirection());
  const raycaster = new THREE.Raycaster();

  const aim = ({ pointer }: Hand) => {
    pointer.getWorldPosition(from);
    pointer.getWorldDirection(pointing).negate();
  };
  function pointedAt(hand: Hand): Cloud | undefined {
    aim(hand);
    return sky.pointedAt(from.multiplyScalar(METRES_PER_UNIT), pointing);
  }
  function buzz({ gamepad }: Hand, strength: number, ms: number) {
    // Not every headset can do it, and the types leave out `pulse` where it may be missing.
    const motor = (gamepad as { hapticActuators?: { pulse?: (strength: number, ms: number) => Promise<unknown> }[] } | undefined)?.hapticActuators?.[0];
    motor?.pulse?.(strength, ms)?.catch(() => {});
  }
  function absorb(hand: Hand) {
    if (pour) {
      waits = hand;
      return;
    }
    const cloud = pointedAt(hand);
    if (!cloud) return;
    sky.drain(cloud);
    pour = { cloud, hand, isOver: false, held: hand.pointer.getWorldPosition(new THREE.Vector3()) };
    sounds.play('pouring', 0.9);
    sounds.play('thunder', 0.5, 1.2);
  }
  function fire(hand: Hand) {
    if (shot && shot.age < BETWEEN_SHOTS) return;
    // The last of three thirds may come to a hair less than a whole.
    if (power < 0.99) {
      buzz(hand, 0.2, 40);
      return;
    }
    power = Math.max(0, power - 1);
    aim(hand);
    raycaster.set(from, pointing);
    const [hit] = raycaster.intersectObjects(solid, false);
    const struck = strike(from, pointing, hit?.distance ?? metres(60));
    shot = {
      hand, age: 0, hasGhost: false,
      at: struck ?? hit?.point.clone() ?? from.clone().addScaledVector(pointing, metres(40)),
      facing: hit?.face && !struck ? hit.face.normal.clone() : pointing.clone().negate(),
    };
    sounds.play('crack', 1, 0.9 + Math.random() * 0.2);
    sounds.play('thunder', 0.8, 1.3 + Math.random() * 0.3);
    buzz(hand, 1, 200);
  }

  const each = ([first, last]: readonly [number, number], act: (a: number, k: number) => void) => {
    for (let a = first; a < last; a++) act(a, a - first);
  };
  function drawPour(poured: NonNullable<typeof pour>): number {
    const { cloud, hand } = poured;
    const isLast = !poured.isOver && cloud.drained > 0.9;
    poured.isOver ||= isLast;
    const bright = Math.min(1, cloud.drained * 8, (1 - cloud.drained) * 8);
    hand.pointer.getWorldPosition(palm);
    // The cloud goes along with a player who walks on, so that the lightning never has to stretch.
    cloud.at.x += (palm.x - poured.held.x) * METRES_PER_UNIT;
    cloud.at.z += (palm.z - poured.held.z) * METRES_PER_UNIT;
    poured.held.copy(palm);
    const middle = meshes[sky.clouds.indexOf(cloud)].position.set(cloud.at.x, cloud.at.y, cloud.at.z).multiplyScalar(metres(1));
    each(ARCS.pouring, (a, k) => {
      from.copy(middle).addScaledVector(wander[a], metres(CLOUD_RADIUS * 0.5));
      arcs.draw(a, from, palm, { stray: metres(k ? 0.45 : 0.22), bright: bright * (k ? 0.6 : 1), start: k ? 0.8 : 1.5, end: k ? 0.12 : 0.25 }, isLast ? 0.7 : 0);
    });
    each(ARCS.left, (a, k) => {
      end.copy(palm).addScaledVector(wander[a], metres(0.07 + 0.04 * k));
      arcs.draw(a, palm, end, { stray: metres(0.02), bright: bright * 0.8, start: 0.12, end: 0.05 });
    });
    glows.add(middle, metres(CLOUD_RADIUS * 1.7), BLOOM, 0.9 * bright);
    glows.add(palm, metres(0.2), BLOOM, 0.8 * bright);
    return bright;
  }
  /** While any is held, a little of it plays round the hands. */
  function drawHeld(hand: Hand, a: number) {
    hand.pointer.getWorldPosition(palm);
    const share = power / MOST_BOLTS;
    arcs.draw(a, palm, end.copy(palm).addScaledVector(wander[a], metres(0.04 + 0.07 * share)), { stray: metres(0.015), bright: 0.7, start: 0.1, end: 0.05 });
    glows.add(palm, metres(0.07 + 0.06 * share), BLOOM, 0.5);
  }
  function drawShot(fired: NonNullable<typeof shot>): number {
    const { hand, at, facing, age } = fired;
    const ghost = fired.hasGhost ? 0 : 1;
    fired.hasGhost = true;
    const bright = Math.max(0, 1 - age / SHOT) ** 1.5;
    hand.pointer.getWorldPosition(palm);
    const far = palm.distanceTo(at);
    each(ARCS.shot, (a, k) => arcs.draw(a, palm, at, { stray: Math.min(metres(0.3), far * 0.03) * (1 + k), bright: bright * (k ? 0.5 : 1), start: 0.15, end: k ? 0.7 : 1.6 }, k ? 0 : ghost));
    each(ARCS.struck, (a) => {
      // Along the wall or floor that it struck, and a little off it.
      end.copy(wander[a]).addScaledVector(facing, -wander[a].dot(facing) * 0.8).multiplyScalar(metres(0.7)).add(at).addScaledVector(facing, metres(0.08));
      arcs.draw(a, at, end, { stray: metres(0.1), bright, start: 0.9, end: 0.2 }, ghost * 0.6);
    });
    glows.add(end.copy(at).addScaledVector(facing, metres(0.15)), metres(1.5), BLOOM, 1.4 * bright);
    glows.add(palm, metres(0.25), BLOOM, bright);
    return bright;
  }

  return {
    object,
    clouds: sky.clouds,
    power: () => power,
    shake() { for (const hand of hands) buzz(hand, 0.9, 250); },
    arm(pointer) {
      const orb = new THREE.Mesh(new THREE.IcosahedronGeometry(0.012, 3), new THREE.MeshBasicMaterial({ color: LIGHTNING, toneMapped: false }));
      const ray = new THREE.Line(new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(), new THREE.Vector3(0, 0, -1.2)]), new THREE.LineBasicMaterial({ color: LIGHTNING, transparent: true, opacity: 0.25 }));
      pointer.add(orb, ray);
      const hand: Hand = { pointer, orb, ray, side: 'none' };
      hands.push(hand);
      const events = pointer as unknown as THREE.EventDispatcher<{ connected: { data: XRInputSource }; disconnected: object; selectstart: object }>;
      events.addEventListener('connected', ({ data }) => {
        hand.gamepad = data.gamepad;
        hand.side = data.handedness;
      });
      events.addEventListener('disconnected', () => { hand.gamepad = undefined; });
      events.addEventListener('selectstart', () => (hand.side === 'right' ? fire : absorb)(hand));
    },
      draw(seconds, daylight, unit) {
      sky.pass(seconds);
      arcs.pass(seconds).forEach((isNew, a) => { if (isNew) wander[a].randomDirection(); });
      let [near, far] = [0, 0];

      if (pour) {
        power = Math.min(MOST_BOLTS, power + (BOLTS_IN_CLOUD * seconds) / DRAINS);
        sinceBuzz += seconds;
        if (sinceBuzz > 0.1) {
          sinceBuzz = 0;
          buzz(pour.hand, 0.5 + 0.5 * Math.random(), 110);
        }
        if (pour.cloud.state === 'draining') {
          // Its light rises and holds: the arcs dance, but the room must not flicker, for those whom flicker harms.
          const bright = drawPour(pour);
          [near, far] = [2.5 * bright, 9 * bright];
          nearLamp.position.copy(palm).y += metres(0.4);
          farLamp.position.copy(meshes[sky.clouds.indexOf(pour.cloud)].position).y -= metres(CLOUD_RADIUS);
        } else {
          pour = undefined;
          if (waits) absorb(waits);
          waits = undefined;
        }
      }
      if (shot) {
        shot.age += seconds;
        if (shot.age < SHOT) {
          const bright = drawShot(shot);
          // While both go on, each lamp goes to the brighter.
          if (6 * bright > near) {
            near = 6 * bright;
            nearLamp.position.copy(palm).y += metres(0.4);
          }
          if (22 * bright > far) {
            far = 22 * bright;
            farLamp.position.copy(shot.at).addScaledVector(shot.facing, metres(1.2));
          }
        } else shot = undefined;
      }
      nearLamp.intensity = near * unit ** FALLS;
      farLamp.intensity = far * unit ** FALLS;

      const aimed = new Set<Cloud>();
      for (const hand of hands) {
        const isHeld = hand.gamepad !== undefined && hand.pointer.visible;
        const isRight = hand.side === 'right';
        const isPouring = pour?.hand === hand;
        hand.orb.scale.setScalar(1 + 1.5 * (power / MOST_BOLTS) + (isPouring ? 0.5 : 0));
        const cloud = isHeld && !isRight && !pour ? pointedAt(hand) : undefined;
        if (cloud) aimed.add(cloud);
        hand.ray.material.opacity = cloud || (isRight && power >= 0.99) ? 0.8 : 0.2;
        if (isHeld && power >= 0.99 && !isPouring) drawHeld(hand, (isRight ? ARCS.right : ARCS.left)[0]);
      }
      arcs.finish();

      const now = performance.now() / 1000;
      sky.clouds.forEach((cloud, i) => {
        const mesh = meshes[i];
        const { uniforms } = mesh.material;
        const wanted = cloud.state === 'draining' ? 1.6 : aimed.has(cloud) ? 1 : 0;
        lit[i] += (wanted - lit[i]) * Math.min(1, seconds * 7);
        mesh.position.set(cloud.at.x, cloud.at.y + 0.12 * Math.sin(now * 0.7 + i * 2), cloud.at.z).multiplyScalar(metres(1));
        mesh.scale.setScalar(cloud.state === 'gone' ? 1e-4 : (0.5 + 0.5 * cloud.there) * (1 - 0.35 * cloud.drained) * (1 + 1.4 * Math.sqrt(cloud.puffed)));
        uniforms.there.value = cloud.state === 'gone' ? 0 : Math.max(cloud.there, 0) * (1 - cloud.puffed) ** 1.5;
        uniforms.lit.value = lit[i];
        uniforms.daylight.value = 0.12 + 0.6 * daylight;
      });
    },
  };
}
