// A bank of fog across the bridge where the next part of it has yet to come: that rises behind it, and then the fog thins out.
import * as THREE from 'three';
import type { SkyUniforms } from '../maze/waters';
import { metres } from '../scale';

/** So many curtains one behind another, so far apart, in metres. */
const [CURTAINS, APART] = [3, 9];
const [BROAD, HIGH, LOW] = [620, 130, -66];
/** Seconds in which it thins out, and gathers where there is none. */
const [THINS, GATHERS] = [3.5, 1.2];

export function createFogBank(uniforms: SkyUniforms) {
  const there = { value: 0 };
  const shape = new THREE.PlaneGeometry(metres(BROAD), metres(HIGH - LOW), 1, 1).translate(0, metres((HIGH + LOW) / 2), 0);
  const material = new THREE.ShaderMaterial({
    uniforms: { ...uniforms, there }, transparent: true, depthWrite: false, side: THREE.DoubleSide,
    vertexShader: `
      varying vec3 at, where;
      void main() { at = position * 2.0; vec4 world = modelMatrix * vec4(position, 1.0); where = world.xyz; gl_Position = projectionMatrix * viewMatrix * world; }`,
    // In metres: thick below, in slow billows towards its top and its sides, and nothing right before the eye.
    fragmentShader: `
      uniform float time, light, there; uniform vec3 horizon; varying vec3 at, where;
      float puff(vec2 p) { return sin(p.x) * sin(p.y); }
      void main() {
        vec2 p = at.xy * 0.045 + vec2(time * 0.03 + where.z * 0.31, where.z * 0.17);
        float c = puff(p) * 0.5 + puff(p.yx * 2.1 + 1.7 + puff(p * 0.7)) * 0.3 + puff(p * 4.3 + 0.9 + puff(p * 1.9)) * 0.2;
        float thick = smoothstep(${HIGH}.0, 42.0, at.y + 26.0 * c) * smoothstep(${BROAD / 2}.0, 150.0, abs(at.x) + 30.0 * c);
        // As it goes it breaks up, its thin places first.
        float left = smoothstep(0.0, 1.0, there * 1.5 - 0.5 * (0.5 - 0.5 * c));
        float near = smoothstep(3.0, 24.0, length(where - cameraPosition) * 2.0);
        gl_FragColor = vec4(horizon * (0.97 + 0.07 * c) + light * 0.02, thick * left * near * 0.9);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
  const object = new THREE.Group();
  for (let k = 0; k < CURTAINS; k++) {
    const mesh = new THREE.Mesh(shape, material);
    mesh.position.z = -metres(APART * (CURTAINS - 1 - k) + 2);
    mesh.frustumCulled = false;
    mesh.renderOrder = 2 + k * 0.1;
    object.add(mesh);
  }
  let border: number | undefined;
  return {
    object,
    /** `next` is where the first part that does not stand yet begins, and how high, in metres, or nothing if all does. */
    draw(seconds: number, next: { z: number; y: number } | undefined) {
      // It goes on to the next border once it has thinned out here, and stands there at once: nobody could see that far through it.
      if (next && border !== next.z && (border === undefined || there.value <= 0 || next.z > border)) {
        there.value = border === undefined || next.z > border ? 1 : 0;
        border = next.z;
        object.position.set(0, metres(next.y), metres(next.z));
      }
      const isWanted = next !== undefined && next.z === border;
      there.value = Math.min(1, Math.max(0, there.value + (isWanted ? seconds / GATHERS : -seconds / THINS)));
      for (const mesh of object.children) mesh.visible = there.value > 0;
    },
    forget() { border = undefined; there.value = 0; },
  };
}
