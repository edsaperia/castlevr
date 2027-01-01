// The torches that mechs carry in the dark: a beam ahead of each, as far as the next wall, where it makes a round pool. What they really
// light up, one of the lamps does that there are anyway.
import * as THREE from 'three';
import { metres } from '../scale';

const MOST = 32;
/** How broad a beam is where it ends, for each metre that it is long. */
const SPREADS = 0.24;
const HUE = new THREE.Color(1, 0.82, 0.52);

export function createTorches() {
  // From its narrow end at the middle towards -z, a unit long and a unit broad at the far end.
  const shape = new THREE.CylinderGeometry(0.06, 1, 1, 20, 1, true).translate(0, -0.5, 0).rotateX(Math.PI / 2).rotateY(Math.PI);
  const material = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, side: THREE.DoubleSide,
    blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor,
    uniforms: { hue: { value: HUE } },
    vertexShader: `
      varying float along, bright;
      varying vec3 facing, toEye;
      void main() {
        along = -position.z;
        // How bright it is goes along as the colour of each.
        bright = instanceColor.r;
        vec4 world = modelMatrix * instanceMatrix * vec4(position, 1.0);
        facing = normalize(mat3(modelMatrix * instanceMatrix) * vec3(position.xy, 0.0));
        toEye = cameraPosition - world.xyz;
        gl_Position = projectionMatrix * viewMatrix * world;
      }`,
    fragmentShader: `
      uniform vec3 hue;
      varying float along, bright;
      varying vec3 facing, toEye;
      void main() {
        // Densest where one looks through the most of it, and thinner the further it goes.
        float thick = abs(dot(normalize(facing), normalize(toEye)));
        gl_FragColor = vec4(hue * bright * 0.26 * thick * thick * pow(1.0 - along, 1.6), 1.0);
      }`,
  });
  const mesh = new THREE.InstancedMesh(shape, material, MOST);
  mesh.frustumCulled = false;
  mesh.renderOrder = 6;
  const colour = new THREE.Color();
  mesh.setColorAt(0, colour);
  const [lay, turn, size, back] = [new THREE.Matrix4(), new THREE.Quaternion(), new THREE.Vector3(), new THREE.Vector3(0, 0, -1)];
  let many = 0;
  return {
    object: mesh,
    hue: HUE,
    begin() { many = 0; },
    /** A beam from here, in grid units, `long` in metres. */
    add(at: THREE.Vector3, way: THREE.Vector3, long: number, bright: number) {
      if (many >= MOST) return;
      const broad = metres(long * SPREADS);
      mesh.setMatrixAt(many, lay.compose(at, turn.setFromUnitVectors(back, way), size.set(broad, broad, metres(long))));
      mesh.setColorAt(many++, colour.setRGB(bright, bright, bright));
    },
    end() {
      // One is always drawn, too small to see, so that its shader is there from the start.
      if (!many) mesh.setMatrixAt(many++, lay.makeScale(1e-5, 1e-5, 1e-5));
      mesh.count = many;
      mesh.instanceMatrix.needsUpdate = mesh.instanceColor!.needsUpdate = true;
    },
  };
}
