// The hands of the player, who is a golem: long shards of crystal, whose points show where they aim. In metres, for a hand's own space, where -z is ahead.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

/** How far ahead of the hand the point is. */
export const TIP = 0.17;
/** The same for a golem's hand, which is larger. */
export const HAND_TIP = 0.4;

function shard(long: number, wide: number): THREE.BufferGeometry {
  // Six sides, not quite even, widest near the hand and drawn out to a point.
  const outline = [[0, -0.28], [0.75, -0.16], [1, 0.1], [0.72, 0.62], [0, 1]].map(([r, at]) => new THREE.Vector2(r * wide, at * long));
  return new THREE.LatheGeometry(outline, 6).scale(1, 1, 0.78).rotateX(-Math.PI / 2);
}

export interface Shard {
  object: THREE.Object3D;
  /** How many bolts there are and can be, and from 0 to 1 how much pours in right now and whether it points at a cloud. */
  draw(now: { bolts: number; holds: number; pours: number; aim: number; daylight: number }, seconds: number): void;
}

export const crystalGeometry = () => mergeGeometries([
  shard(TIP, 0.021),
  // Little ones that grow out of its foot.
  shard(0.075, 0.011).rotateY(0.42).rotateZ(0.5).translate(-0.012, 0.004, 0.012),
  shard(0.062, 0.01).rotateY(-0.5).rotateZ(0.9).translate(0.012, 0.006, 0.014),
  shard(0.05, 0.009).rotateX(0.55).translate(0, 0.012, 0.018),
]);

/** Of many that are drawn at once, the red of each one's colour is its charge. Those of a hand fill up one spike after another. */
export const crystalMaterial = (isHand = false) => new THREE.ShaderMaterial({
  defines: isHand ? { HAND: '' } : {},
  uniforms: { spikes: { value: 1 }, bolts: { value: 0 }, charge: { value: 0 }, aim: { value: 0 }, daylight: { value: 1 } },
  side: THREE.DoubleSide,
  vertexShader: `
    uniform float charge;
    #ifdef HAND
      uniform float spikes, bolts;
      attribute float spike;
    #endif
    varying vec3 world, own;
    varying float charged;
    void main() {
      own = position;
      charged = charge;
      vec4 at = vec4(position, 1.0);
      #ifdef HAND
        at.xyz = mix(vec3(0.0, 0.0, 0.03), position, clamp(spikes - spike, 0.0, 1.0));
        charged = min(1.0, charge + 0.85 * clamp(bolts - spike, 0.0, 1.0));
      #endif
      #ifdef USE_INSTANCING
        at = instanceMatrix * at;
        charged = instanceColor.r;
      #endif
      at = modelMatrix * at;
      world = at.xyz;
      gl_Position = projectionMatrix * viewMatrix * at;
    }`,
  fragmentShader: `
    uniform float aim, daylight;
    varying vec3 world, own;
    varying float charged;
    void main() {
      // Each facet is flat, and turned to whoever looks.
      vec3 toEye = normalize(cameraPosition - world);
      vec3 n = normalize(cross(dFdx(world), dFdy(world)));
      if (dot(n, toEye) < 0.0) n = -n;
      float facing = dot(n, toEye);
      vec3 deep = own * ${isHand ? '0.4' : '1.0'};
      float along = clamp(-own.z / ${(isHand ? HAND_TIP : TIP).toFixed(3)}, 0.0, 1.0);
      float light = 0.25 + 0.75 * daylight;
      // What it throws back, and what is seen through it, bent.
      vec3 back = reflect(-toEye, n);
      vec3 through = refract(-toEye, n, 0.65);
      vec3 colour = mix(vec3(0.015, 0.07, 0.22), vec3(0.2, 0.5, 0.85), smoothstep(-0.7, 0.7, through.y + 0.6 * through.x)) * light;
      colour += vec3(0.75, 0.9, 1.0) * light * (0.4 * smoothstep(0.35, 0.95, back.y) + 0.55 * pow(1.0 - facing, 4.0));
      colour += vec3(1.0) * light * pow(max(dot(back, normalize(vec3(0.4, 0.8, 0.45))), 0.0), 24.0);
      // Veins of cloudier crystal inside.
      colour += vec3(0.16, 0.24, 0.3) * light * smoothstep(0.55, 0.9, sin(deep.z * 190.0 + deep.x * 260.0 + through.x * 5.0) * sin(deep.y * 310.0 + deep.z * 70.0 + through.z * 4.0));
      colour += vec3(0.35, 0.62, 1.0) * (0.05 + 0.6 * charged) * (0.12 + 0.88 * along * along) * (0.6 + 0.4 * facing);
      colour += vec3(0.85, 0.95, 1.0) * aim * along * along * 1.3;
      gl_FragColor = vec4(colour, 1.0);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }`,
});

/** How many bolts each of the spikes of a hand holds. */
export const PER_SPIKE = 10;
/** The spikes that a hand can have: the one that it aims with, and those that grow round it with each rune for it. Each says which it is. */
function handGeometry(): THREE.BufferGeometry {
  const spikes = [
    [shard(HAND_TIP, 0.074)],
    // Each leans out a little from the foot of the first.
    ...[[0.5, 0.31], [Math.PI - 0.5, 0.29], [-Math.PI / 2, 0.27]].map(([round, long]) => [shard(long, 0.04).rotateX(0.26).rotateZ(round - Math.PI / 2).translate(Math.cos(round) * 0.045, Math.sin(round) * 0.045, 0.01)]),
  ];
  return mergeGeometries(spikes.flatMap((shapes, k) => shapes.map((shape) => shape.setAttribute('spike', new THREE.BufferAttribute(new Float32Array(shape.attributes.position.count).fill(k), 1)))));
}

export function createShard(): Shard {
  const material = crystalMaterial(true);
  const { uniforms } = material;
  return {
    object: new THREE.Mesh(handGeometry(), material),
    draw({ bolts, holds, pours, aim, daylight }, seconds) {
      const many = Math.max(1, holds / PER_SPIKE);
      // A new one grows, and one that is lost shrinks away.
      uniforms.spikes.value += Math.max(-seconds * 2.5, Math.min(seconds * 2.5, many - uniforms.spikes.value));
      uniforms.bolts.value = bolts / PER_SPIKE;
      uniforms.charge.value = pours;
      uniforms.aim.value += (aim - uniforms.aim.value) * 0.2;
      uniforms.daylight.value = daylight;
    },
  };
}
