// Soft lights in the air, each a round glow that faces whoever looks: what a bloom would make of sparks, shots and fire, at a
// fraction of what a true one costs a headset. All are one draw.
import * as THREE from 'three';

export interface Glows {
  mesh: THREE.Mesh;
  /** Forgets those of the last picture. */
  begin(): void;
  /** `bright` over 1 makes its heart white. In grid units. */
  add(at: THREE.Vector3, radius: number, colour: THREE.Color, bright: number): void;
  end(): void;
}

export function createGlows(most: number): Glows {
  const geometry = new THREE.InstancedBufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3));
  geometry.setIndex([0, 1, 2, 0, 2, 3]);
  const place = new THREE.InstancedBufferAttribute(new Float32Array(most * 4), 4).setUsage(THREE.DynamicDrawUsage);
  const light = new THREE.InstancedBufferAttribute(new Float32Array(most * 3), 3).setUsage(THREE.DynamicDrawUsage);
  geometry.setAttribute('place', place);
  geometry.setAttribute('light', light);
  geometry.instanceCount = 0;
  const material = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.CustomBlending,
    blendSrc: THREE.OneFactor,
    blendDst: THREE.OneFactor,
    vertexShader: `
      attribute vec4 place;
      attribute vec3 light;
      varying vec2 at;
      varying vec3 colour;
      void main() {
        at = position.xy;
        colour = light;
        // Its sides are the eye's own, at the size of the world: in VR the eye's measure is another.
        vec3 right = normalize(vec3(viewMatrix[0][0], viewMatrix[1][0], viewMatrix[2][0]));
        vec3 up = normalize(vec3(viewMatrix[0][1], viewMatrix[1][1], viewMatrix[2][1]));
        gl_Position = projectionMatrix * viewMatrix * vec4(place.xyz + (right * at.x + up * at.y) * place.w, 1.0);
      }`,
    fragmentShader: `
      varying vec2 at;
      varying vec3 colour;
      void main() {
        float d = dot(at, at);
        if (d > 1.0) discard;
        float soft = (1.0 - d) * (1.0 - d) * exp(-d * 4.0);
        gl_FragColor = vec4(min(colour * soft, vec3(1.0)), 1.0);
      }`,
  });
  const mesh = new THREE.Mesh(geometry, material);
  mesh.frustumCulled = false;
  mesh.renderOrder = 7;
  let count = 0;
  return {
    mesh,
    begin() { count = 0; },
    add(at, radius, colour, bright) {
      if (count >= most || bright <= 0.004) return;
      place.setXYZW(count, at.x, at.y, at.z, radius);
      light.setXYZ(count, colour.r * bright, colour.g * bright, colour.b * bright);
      count++;
    },
    end() {
      geometry.instanceCount = count;
      place.needsUpdate = light.needsUpdate = true;
    },
  };
}
