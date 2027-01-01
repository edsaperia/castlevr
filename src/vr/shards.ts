// The player's hands: long shards of crystal, whose points show where they aim. In metres, for a hand's own space, where -z is ahead.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

/** How far ahead of the hand the point is. */
export const TIP = 0.17;

function shard(long: number, wide: number): THREE.BufferGeometry {
  // Six sides, not quite even, widest near the hand and drawn out to a point.
  const outline = [[0, -0.28], [0.75, -0.16], [1, 0.1], [0.72, 0.62], [0, 1]].map(([r, at]) => new THREE.Vector2(r * wide, at * long));
  return new THREE.LatheGeometry(outline, 6).scale(1, 1, 0.78).rotateX(-Math.PI / 2);
}

export interface Shard {
  object: THREE.Object3D;
  /** `charge` is how much lightning is in it, and `aim` whether it points at a cloud, both from 0 to 1. */
  draw(charge: number, aim: number, daylight: number): void;
}

export const crystalGeometry = () => mergeGeometries([
  shard(TIP, 0.021),
  // Little ones that grow out of its foot.
  shard(0.075, 0.011).rotateY(0.42).rotateZ(0.5).translate(-0.012, 0.004, 0.012),
  shard(0.062, 0.01).rotateY(-0.5).rotateZ(0.9).translate(0.012, 0.006, 0.014),
  shard(0.05, 0.009).rotateX(0.55).translate(0, 0.012, 0.018),
]);

/** Of many that are drawn at once, the red of each one's colour is its charge. */
export const crystalMaterial = () => new THREE.ShaderMaterial({
  uniforms: { charge: { value: 0 }, aim: { value: 0 }, daylight: { value: 1 } },
  side: THREE.DoubleSide,
  vertexShader: `
    uniform float charge;
    varying vec3 world, own;
    varying float charged;
    void main() {
      own = position;
      charged = charge;
      vec4 at = vec4(position, 1.0);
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
      float along = clamp(-own.z / ${TIP.toFixed(3)}, 0.0, 1.0);
      float light = 0.25 + 0.75 * daylight;
      // What it throws back, and what is seen through it, bent.
      vec3 back = reflect(-toEye, n);
      vec3 through = refract(-toEye, n, 0.65);
      vec3 colour = mix(vec3(0.015, 0.07, 0.22), vec3(0.2, 0.5, 0.85), smoothstep(-0.7, 0.7, through.y + 0.6 * through.x)) * light;
      colour += vec3(0.75, 0.9, 1.0) * light * (0.4 * smoothstep(0.35, 0.95, back.y) + 0.55 * pow(1.0 - facing, 4.0));
      colour += vec3(1.0) * light * pow(max(dot(back, normalize(vec3(0.4, 0.8, 0.45))), 0.0), 24.0);
      // Veins of cloudier crystal inside.
      colour += vec3(0.16, 0.24, 0.3) * light * smoothstep(0.55, 0.9, sin(own.z * 190.0 + own.x * 260.0 + through.x * 5.0) * sin(own.y * 310.0 + own.z * 70.0 + through.z * 4.0));
      colour += vec3(0.35, 0.62, 1.0) * (0.05 + 0.6 * charged) * (0.12 + 0.88 * along * along) * (0.6 + 0.4 * facing);
      colour += vec3(0.85, 0.95, 1.0) * aim * along * along * 1.3;
      gl_FragColor = vec4(colour, 1.0);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }`,
});

export function createShard(): Shard {
  const material = crystalMaterial();
  const { uniforms } = material;
  return {
    object: new THREE.Mesh(crystalGeometry(), material),
    draw(charge, aim, daylight) {
      uniforms.charge.value = charge;
      uniforms.aim.value += (aim - uniforms.aim.value) * 0.2;
      uniforms.daylight.value = daylight;
    },
  };
}
