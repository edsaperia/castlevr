// Draws the mechs of `foes.ts`: their walk, their shots, and how they come apart.
import * as THREE from 'three';
import type { MechModel } from '../mechs/models';
import { METRES_PER_UNIT, metres } from '../scale';
import { AIMS, createFoes, FALLS_APART, muzzleOf, strideOf, type Foe, type Player } from './foes';
import type { Glows } from './glows';
import type { Place } from './plan';
import type { Sounds } from './sounds';

const SHOT = new THREE.Color(1, 0.32, 0.08);
const FIRE = [new THREE.Color(1, 0.75, 0.4), new THREE.Color(1, 0.3, 0.06), new THREE.Color(0.35, 0.05, 0.02)];
/** Seconds that a shot's end is seen, and that the player sees red. */
const SPARKS = 0.35;
const HURTS = 0.8;
const PUFFS = 11;

/** The same number for the same ones each time, from -1 to 1. */
const dice = (...of: number[]) => { const x = Math.sin(of.reduce((sum, one, k) => sum + (one + 1) * (12.9898 + 65.17 * k), 0)) * 43758.5453; return (x - Math.floor(x)) * 2 - 1; };
const inUnits = ({ x, y, z }: Place, to: THREE.Vector3) => to.set(metres(x), metres(y), metres(z));

export interface Hunt {
  object: THREE.Object3D;
  /** Breaks up what a bolt hits: where it hit, if it did. In grid units. */
  strike(from: THREE.Vector3, way: THREE.Vector3, farthest: number): THREE.Vector3 | undefined;
  /** `hurt` is called as a shot hits the player. */
  draw(seconds: number, player: Player | undefined, hurt: () => void): void;
  foes: ReturnType<typeof createFoes>;
}

export function createHunt(models: readonly MechModel[], glows: Glows, sounds: Sounds, head: THREE.Object3D): Hunt {
  const foes = createFoes(Math.random, models);
  const object = new THREE.Group();
  const shade = new THREE.CircleGeometry(1, 24).rotateX(-Math.PI / 2);
  const shadeMaterial = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    vertexShader: 'varying vec2 at; void main() { at = position.xz; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: 'varying vec2 at; void main() { float d = 1.0 - min(dot(at, at), 1.0); gl_FragColor = vec4(0.0, 0.0, 0.0, 0.75 * d * d); }',
  });
  const drawn = models.map(({ mesh, parts }) => {
    const shadow = new THREE.Mesh(shade, shadeMaterial);
    shadow.frustumCulled = false;
    object.add(mesh, shadow);
    return { mesh, shadow, parts, bones: mesh.skeleton.bones, rest: mesh.skeleton.bones.map((bone) => bone.position.clone()) };
  });
  // Red round the edge of what the player sees, and always there, so that no shader is built as they are first hit.
  const red = new THREE.Mesh(new THREE.SphereGeometry(0.3, 24, 16), new THREE.ShaderMaterial({
    uniforms: { hurt: { value: 0 } },
    transparent: true, depthWrite: false, depthTest: false, side: THREE.BackSide,
    vertexShader: 'varying vec3 at; void main() { at = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: 'uniform float hurt; varying vec3 at; void main() { float edge = smoothstep(0.92, 0.5, -normalize(at).z); gl_FragColor = vec4(0.7, 0.02, 0.0, hurt * (0.04 + 0.42 * edge)); }',
  }));
  red.frustumCulled = false;
  red.renderOrder = 20;
  head.add(red);
  let hurtFor = 0;
  const sparks: { at: THREE.Vector3; age: number }[] = [];
  const [at, way, colour] = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Color()];

  /** A leg goes back with the ground while its foot is down, and is lifted forward again. */
  function pose(foe: Foe, player: Player | undefined, seconds: number) {
    const { mesh, parts, bones, rest } = drawn[foe.kind];
    const phase = foe.walked / (strideOf(foe) * 2);
    // Its weight goes over the foot that is down.
    const sway = Math.sin(phase * 2 * Math.PI);
    const bob = Math.abs(Math.cos(phase * 2 * Math.PI));
    inUnits(foe.at, mesh.position);
    mesh.rotation.set(0, foe.turn, 0);
    mesh.scale.setScalar(metres(foe.height));
    let [aside, up] = [0, 0];
    if (player) {
      const angle = Math.atan2(foe.at.x - player.eye.x, foe.at.z - player.eye.z) - foe.turn;
      aside = THREE.MathUtils.clamp(Math.atan2(Math.sin(angle), Math.cos(angle)), -0.9, 0.9);
      up = THREE.MathUtils.clamp(Math.atan2(player.eye.y - 0.35 - foe.height * 0.7, Math.hypot(player.eye.x - foe.at.x, player.eye.z - foe.at.z)), -0.6, 0.7);
    }
    const ease = Math.min(1, seconds * 3);
    parts.forEach(({ is, at: from }, k) => {
      const bone = bones[k];
      bone.position.copy(rest[k]);
      bone.scale.setScalar(1);
      if (is === 'leg') {
        const part = (phase + (from[0] > 0 ? 0.5 : 0)) % 1;
        const isDown = part < 0.5;
        const reach = isDown ? 1 - part * 4 : -Math.cos((part - 0.5) * 2 * Math.PI);
        bone.rotation.set(Math.asin(Math.min(0.9, (0.15 / from[1]) * 1)) * reach, 0, 0);
        bone.position.y += isDown ? 0 : 0.05 * Math.sin((part - 0.5) * 2 * Math.PI);
      } else if (is === 'pelvis') {
        bone.position.y += 0.008 * bob;
        bone.rotation.set(0, 0.06 * sway, 0.02 * sway);
      } else if (is === 'torso') {
        bone.position.y += 0.012 * bob;
        bone.rotation.set(0, bone.rotation.y + (aside * 0.7 - bone.rotation.y) * ease, 0.035 * sway);
      } else if (is === 'head') bone.rotation.y += (aside * 0.4 - bone.rotation.y) * ease;
      else if (is === 'arm') bone.rotation.x += (up + 0.04 * sway * Math.sign(from[0]) - bone.rotation.x) * ease;
      else if (is === 'launcher') bone.rotation.x += (up * 0.6 - bone.rotation.x) * ease;
      else if (is === 'spin') bone.rotation.z += seconds * (foe.reload < AIMS ? 22 : 2);
    });
  }

  function fall(foe: Foe, seconds: number) {
    const { parts, bones, rest } = drawn[foe.kind];
    const { broken: age, blown } = foe;
    // The way that the bolt went, as the mech sees it.
    const [sin, cos] = [Math.sin(foe.turn), Math.cos(foe.turn)];
    const [bx, bz] = [blown.x * cos - blown.z * sin, blown.x * sin + blown.z * cos];
    const size = THREE.MathUtils.smoothstep(FALLS_APART - age, 0, 0.7);
    parts.forEach(({ on, at: from }, k) => {
      if (on < 0) return;
      const pace = [1.1 * dice(k, foe.kind, 1) + 1.2 * bx, 1.6 + 1.2 * Math.abs(dice(k, foe.kind, 2)), 1.1 * dice(k, foe.kind, 3) + 1.2 * bz].map((v) => (v * 1.4) / foe.height);
      const bone = bones[k];
      const fell = pace[1] * age - (4.9 / foe.height) * age * age;
      bone.position.set(rest[k].x + pace[0] * age, rest[k].y + Math.max(fell, 0.05 - from[1]), rest[k].z + pace[2] * age);
      for (const [n, axis] of (['x', 'y', 'z'] as const).entries()) bone.rotation[axis] += 5 * dice(k, foe.kind, 4 + n) * seconds * (fell > 0.05 - from[1] ? 1 : 0);
      bone.scale.setScalar(Math.max(size, 1e-3));
    });
    const middle = foe.height * 0.55;
    for (let k = 0; k < PUFFS; k++) {
      const own = age - 0.05 * Math.abs(dice(k, foe.kind, 9)) * (k ? 1 : 0);
      const life = own / (0.55 + 0.45 * Math.abs(dice(k, foe.kind, 8)));
      if (own < 0 || life > 1) continue;
      const out = foe.height * 0.6 * (1 - Math.exp(-own * 5)) * (k ? 1 : 0);
      at.set(foe.at.x + out * dice(k, foe.kind, 5), middle + out * dice(k, foe.kind, 6) + own * 0.6, foe.at.z + out * dice(k, foe.kind, 7)).multiplyScalar(metres(1));
      const heat = life * 2;
      colour.lerpColors(FIRE[Math.floor(heat)], FIRE[Math.min(2, Math.floor(heat) + 1)], heat % 1);
      glows.add(at, metres(foe.height * (0.35 + 0.5 * Math.sqrt(life)) * (k ? 1 : 1.7)), colour, 1.7 * (1 - life) ** 1.3);
    }
  }

  return {
    object,
    foes,
    strike(from, direction, farthest) {
      const place = { x: from.x * METRES_PER_UNIT, y: from.y * METRES_PER_UNIT, z: from.z * METRES_PER_UNIT };
      const hit = foes.hitBy(place, direction);
      if (!hit || metres(hit.far) > farthest) return undefined;
      foes.breakUp(hit.foe, { x: direction.x, y: direction.y, z: direction.z });
      const struck = from.clone().addScaledVector(direction, metres(hit.far));
      sounds.play('blast', 2.2, 1.25 - 0.12 * hit.foe.height, struck);
      return struck;
    },
    draw(seconds, player, hurt) {
      if (player) {
        for (const told of foes.pass(seconds, player)) {
          if ('at' in told) {
            const spark = { at: inUnits(told.at, new THREE.Vector3()), age: 0 };
            sparks.push(spark);
            sounds.play('crack', told.kind === 'hurts' ? 0.7 : 0.35, 0.6, spark.at);
            if (told.kind === 'hurts') {
              hurtFor = HURTS;
              hurt();
            }
          } else if (told.kind === 'steps') sounds.play('tread', 0.35 * told.foe.height, 1.4 - 0.15 * told.foe.height, inUnits(told.foe.at, at));
          else sounds.play('shotAway', 0.6, 1.2 - 0.1 * told.foe.height, inUnits(told.foe.at, at));
        }
      }
      for (const foe of foes.foes) {
        const { mesh, shadow } = drawn[foe.kind];
        // One that is not about is still drawn, too small to see, so that no shader is built as it comes.
        if (foe.state === 'none') {
          mesh.scale.setScalar(1e-5);
          shadow.scale.setScalar(1e-5);
          continue;
        }
        const half = metres(foe.height * models[foe.kind].across * 0.6);
        shadow.position.set(metres(foe.at.x), 0.006, metres(foe.at.z));
        shadow.scale.setScalar(foe.state === 'broken' ? half * Math.max(1e-4, 1 - foe.broken / 0.6) : half);
        if (foe.state === 'broken') fall(foe, seconds);
        else {
          pose(foe, player, seconds);
          const heat = 1 - foe.reload / AIMS;
          if (heat > 0) glows.add(inUnits(muzzleOf(foe, models), at), metres(0.1 + 0.35 * heat), SHOT, 2 * heat);
        }
      }
      for (const shot of foes.shots) {
        inUnits(shot.at, at);
        inUnits(shot.way, way);
        glows.add(at, metres(0.42), SHOT, 1.6);
        glows.add(at, metres(0.13), FIRE[0], 3);
        for (let k = 1; k < 4; k++) glows.add(at.addScaledVector(way, -0.14), metres(0.26 - 0.05 * k), SHOT, 1.2 - 0.3 * k);
      }
      for (let k = sparks.length - 1; k >= 0; k--) {
        const spark = sparks[k];
        spark.age += seconds;
        if (spark.age > SPARKS) sparks.splice(k, 1);
        else glows.add(spark.at, metres(0.3 + 1.2 * spark.age), SHOT, 2 * (1 - spark.age / SPARKS) ** 2);
      }
      hurtFor = Math.max(0, hurtFor - seconds);
      // It comes and goes softly, however often they are hit.
      const wanted = hurtFor / HURTS;
      const { hurt: shown } = red.material.uniforms;
      shown.value += (wanted - shown.value) * Math.min(1, seconds * 9);
    },
  };
}
