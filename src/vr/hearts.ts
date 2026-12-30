// Hearts, for friendly mechs to shoot: always facing the player, and all in one draw.
import * as THREE from 'three';

const MOST = 160;
const ROSE = new THREE.Color(0.95, 0.03, 0.16);
const PALE = new THREE.Color(1, 0.2, 0.42);

/** One, a unit wide or so, about its middle. */
function heart(): THREE.BufferGeometry {
  const half = Array.from({ length: 24 }, (_, k) => {
    const a = (k / 24) * 2 * Math.PI;
    return new THREE.Vector2(16 * Math.sin(a) ** 3, 13 * Math.cos(a) - 5 * Math.cos(2 * a) - 2 * Math.cos(3 * a) - Math.cos(4 * a) + 2).divideScalar(32);
  });
  const shape = new THREE.ExtrudeGeometry(new THREE.Shape(half.reverse()), { depth: 0.1, bevelEnabled: true, bevelThickness: 0.08, bevelSize: 0.06, bevelOffset: -0.06, bevelSegments: 2 });
  return shape.translate(0, 0, -0.05);
}

export function createHearts() {
  const material = new THREE.MeshLambertMaterial({ emissive: ROSE, emissiveIntensity: 0.35 });
  const mesh = new THREE.InstancedMesh(heart(), material, MOST);
  mesh.frustumCulled = false;
  const [lay, turn, big, tip, up] = [new THREE.Matrix4(), new THREE.Quaternion(), new THREE.Vector3(), new THREE.Quaternion(), new THREE.Vector3(0, 0, 1)];
  for (let k = 0; k < MOST; k++) mesh.setColorAt(k, ROSE);
  let many = 0;
  return {
    object: mesh,
    begin(head: THREE.Object3D) {
      many = 0;
      head.getWorldQuaternion(turn);
    },
    /** `size` is in grid units, and `lean` how far it is tipped to a side. `pale` makes it a lighter pink. */
    add(at: THREE.Vector3, size: number, lean = 0, pale = false) {
      if (many >= MOST) return;
      mesh.setMatrixAt(many, lay.compose(at, tip.setFromAxisAngle(up, lean).premultiply(turn), big.setScalar(Math.max(size, 1e-5))));
      mesh.setColorAt(many++, pale ? PALE : ROSE);
    },
    end() {
      // One is always drawn, too small to see, so that its shader is there from the start.
      if (!many) mesh.setMatrixAt(many++, lay.makeScale(1e-5, 1e-5, 1e-5));
      mesh.count = many;
      mesh.instanceMatrix.needsUpdate = mesh.instanceColor!.needsUpdate = true;
    },
  };
}
