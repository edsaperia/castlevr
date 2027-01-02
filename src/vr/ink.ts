// The light that magic is written with: blue when it is cold, over violet and rose to gold as it gets hotter, wavering slowly in hue like a
// lava lamp, and with its colours split apart right at the edges.
import * as THREE from 'three';
import type { Strokes } from './signs';

/** The tube that is written on, in metres: how wide it is, how far before the eyes its first row starts, how broad each place is, and how long: longer than broad, for it is seen from so far aside that it looks square. */
export interface Tube { radius: number; ahead: number; cell: number; reach: number }

type Lab = [number, number, number];
const labOf = (hex: number): Lab => {
  const { r, g, b } = new THREE.Color(hex);
  const [l, m, s] = [0.4122 * r + 0.5363 * g + 0.0515 * b, 0.2119 * r + 0.6807 * g + 0.1074 * b, 0.0883 * r + 0.2817 * g + 0.63 * b].map(Math.cbrt);
  return [0.2105 * l + 0.7936 * m - 0.0041 * s, 1.978 * l - 2.4286 * m + 0.4506 * s, 0.0259 * l + 0.7828 * m - 0.8087 * s];
};
/** With nothing, and with one, two and three runes. */
const WARM = [0x2f62ff, 0x9a4dff, 0xff3f6c, 0xffb031].map(labOf);
/** The colour of so much heat, from 0 to 3, mixed as the eye sees it. */
export function heatTo(to: THREE.Color, heat: number): THREE.Color {
  const t = Math.max(0, Math.min(3, heat));
  const k = Math.min(2, Math.floor(t));
  const [L, A, B] = WARM[k].map((v, n) => v + (WARM[k + 1][n] - v) * (t - k));
  const [l, m, s] = [(L + 0.3963 * A + 0.2158 * B) ** 3, (L - 0.1056 * A - 0.0639 * B) ** 3, (L - 0.0895 * A - 1.2915 * B) ** 3];
  const fit = (v: number) => Math.max(0, Math.min(1, v));
  return to.setRGB(fit(4.0767 * l - 3.3077 * m + 0.231 * s), fit(-1.2684 * l + 2.6098 * m - 0.3413 * s), fit(-0.0042 * l - 0.7034 * m + 1.7076 * s), THREE.LinearSRGBColorSpace);
}

/** One `time` for all that is written. */
export const inkTime = { value: 0 };
export type Ink = THREE.ShaderMaterial & { uniforms: { place: { value: THREE.Vector4[] }; tint: { value: THREE.Vector4[] } } };

/**
 * Each slot of it has a `place`, which is how far round the tube it is in cells from its top, how far along, how far off the wall it stands, and its
 * size in cells; and a `tint`, with how much of it there is. With a `tube` all is bent round that, and without one it lies flat, in cells of a metre.
 */
export function createInk(slots: number, { tube, isOver = false }: { tube?: Tube; /** Whether nothing hides it. */ isOver?: boolean } = {}): Ink {
  return new THREE.ShaderMaterial({
    uniforms: {
      place: { value: Array.from({ length: slots }, () => new THREE.Vector4(0, 0, 0, 1)) },
      tint: { value: Array.from({ length: slots }, () => new THREE.Vector4(0, 0, 0, 0)) },
      tube: { value: tube ?? { radius: 0, ahead: 0, cell: 0, reach: 0 } },
      time: inkTime,
    },
    transparent: true, depthWrite: false, depthTest: !isOver, side: THREE.DoubleSide, polygonOffset: !tube, polygonOffsetFactor: -2, polygonOffsetUnits: -2,
    vertexShader: `
      #define SLOTS ${slots}
      struct Tube { float radius, ahead, cell, reach; };
      uniform vec4 place[SLOTS], tint[SLOTS];
      uniform Tube tube;
      uniform float time;
      attribute vec4 edge;
      attribute float slot;
      varying vec4 ink, way;
      varying float waver;
      // Soft blobs, from -1 to 1, that run into each other and part again.
      float lava(vec3 q) {
        float t = time * 0.16;
        q += 0.75 * sin(q.yzx * 1.9 + vec3(t, t * 1.3, -t * 0.8));
        q += 0.45 * sin(q.zxy * 2.9 - vec3(t * 1.1, -t * 0.7, t));
        return smoothstep(-0.75, 0.75, (sin(q.x * 2.3 + t) + sin(q.y * 2.5 - t * 0.8) + sin(q.z * 2.1 + t * 0.6)) * 0.5) * 2.0 - 1.0;
      }
      void main() {
        int k = int(slot + 0.5);
        vec4 own = place[k];
        ink = tint[k];
        way = edge;
        vec3 at = position * own.w;
        ${tube ? `
        // To the right of a letter is against the clock, for it to be read at the bottom.
        float round = (own.x - at.x) * ${((2 * Math.PI) / 18).toFixed(6)};
        float along = own.y + at.y;
        float far = tube.radius - (own.z + at.z) * tube.cell;
        waver = lava(vec3(cos(round) * 1.7, sin(round) * 1.7, along * 0.45));
        at = vec3(sin(round) * far, cos(round) * far, -(tube.ahead + along * tube.reach));` : `
        at = vec3(own.x + at.x, own.z + at.z, -(own.y + at.y));
        waver = lava(vec3(at.x, at.z, 0.0) * 0.06);`}
        gl_Position = projectionMatrix * modelViewMatrix * vec4(at, 1.0);
      }`,
    fragmentShader: `
      varying vec4 ink, way;
      varying float waver;
      vec3 turned(vec3 c, float angle) {
        vec3 k = vec3(0.57735);
        float n = cos(angle);
        return max(vec3(0.0), c * n + cross(k, c) * sin(angle) + k * dot(k, c) * (1.0 - n));
      }
      void main() {
        vec3 colour = turned(ink.rgb, waver * 0.26) * (1.0 + 0.14 * waver);
        float there = ink.a;
        if (way.x < -0.5) there *= 0.2 * way.w * way.w;
        else {
          float out1 = max(way.x, 0.0);
          // As strong as the stroke at its edge, and gone a hair's breadth away.
          there *= way.w * pow(1.0 - out1, 2.2);
          float side = dot(way.yz, vec2(0.83, 0.55)) * smoothstep(0.0, 0.5, out1);
          float much = 0.3 + 0.7 * smoothstep(0.1, 0.6, ink.r);
          colour = mix(colour, side > 0.0 ? vec3(1.0, 0.12, 0.05) : vec3(0.02, 0.75, 1.0), min(1.0, abs(side)) * much * 0.75);
        }
        gl_FragColor = vec4(colour, there);
        #include <colorspace_fragment>
      }`,
  }) as unknown as Ink;
}

/** A shape that is written anew as what is on it changes: it has room for so many corners. */
export function createSheet(ink: Ink, most: number): { mesh: THREE.Mesh<THREE.BufferGeometry, Ink>; lay(what: Strokes): void } {
  const geometry = new THREE.BufferGeometry();
  const kept = [['position', 3], ['edge', 4], ['slot', 1]] as const;
  for (const [name, size] of kept) geometry.setAttribute(name, new THREE.BufferAttribute(new Float32Array(most * size), size).setUsage(THREE.DynamicDrawUsage));
  geometry.setIndex(new THREE.BufferAttribute(new Uint32Array(most * 5), 1).setUsage(THREE.DynamicDrawUsage));
  // Before anything is on it, it is one speck, for its shader to be there.
  geometry.setDrawRange(0, 3);
  const mesh = new THREE.Mesh(geometry, ink);
  mesh.frustumCulled = false;
  return {
    mesh,
    lay({ at, edge, slot, sides, blooms, faces }) {
      const many = Math.min(most, slot.length);
      const index = [...sides, ...blooms, ...faces].filter((_, k, all) => { const first = k - (k % 3); return all[first] < many && all[first + 1] < many && all[first + 2] < many; });
      for (const [name, from] of [['position', at], ['edge', edge], ['slot', slot]] as const) {
        const attribute = geometry.getAttribute(name) as THREE.BufferAttribute;
        attribute.array.set(from.slice(0, many * attribute.itemSize));
        attribute.needsUpdate = true;
      }
      geometry.index!.array.set(index);
      geometry.index!.needsUpdate = true;
      geometry.setDrawRange(0, Math.max(3, index.length));
    },
  };
}
