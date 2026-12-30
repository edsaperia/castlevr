// Looks round from many places in every area, and tells which meshes are seen from there. Only `tools/sight/run.sh` uses it.
import * as THREE from 'three';
import { metres } from '../scale';
import { areaOf, mapNumber, type Sight } from './sight';
import { SPOTS, spotBy, stepsFrom, type Place } from './space';

/** Places looked from in each area, the heights of an eye there, and how many dots wide each picture is. */
const LOOKS = 14;
const EYES = [1.2, 1.8] as const;
const DOTS = 320;

export function bakeSight(renderer: THREE.WebGLRenderer, meshes: readonly THREE.Mesh[], start: Place, part: number, parts: number): Sight {
  renderer.setAnimationLoop(null);
  const scene = new THREE.Scene();
  meshes.forEach((mesh, k) => {
    const own = Array.isArray(mesh.material) ? mesh.material[0] : mesh.material;
    const material = new THREE.MeshBasicMaterial({ side: own.side, toneMapped: false });
    material.color.setRGB(((k + 1) & 255) / 255, ((k + 1) >> 8) / 255, 0, THREE.LinearSRGBColorSpace);
    const copy = mesh instanceof THREE.InstancedMesh ? Object.assign(new THREE.InstancedMesh(mesh.geometry, material, mesh.count), { instanceMatrix: mesh.instanceMatrix, boundingSphere: mesh.boundingSphere }) : new THREE.Mesh(mesh.geometry, material);
    copy.matrixAutoUpdate = false;
    copy.matrix.copy(mesh.matrixWorld);
    scene.add(copy);
  });
  const target = new THREE.WebGLRenderTarget(DOTS, DOTS);
  const camera = new THREE.PerspectiveCamera(92, 1, 0.04, 900);
  const dots = new Uint8Array(DOTS * DOTS * 4);
  const steps = stepsFrom(spotBy(start), -1);
  const areas = new Map<string, Place[]>();
  SPOTS.forEach((spot, k) => { if (steps[k] >= 0) areas.set(areaOf(spot), [...(areas.get(areaOf(spot)) ?? []), spot]); });
  const seenFrom: Sight['areas'] = {};
  [...areas].forEach(([area, spots], n) => {
    if (n % parts !== part) return;
    const seen = new Uint8Array(Math.ceil((meshes.length + 1) / 8));
    // Each as far as can be from those before it, so that its corners come first.
    const chosen = [spots[0]];
    const far = (spot: Place) => Math.min(...chosen.map((one) => Math.hypot(one.x - spot.x, one.y - spot.y, one.z - spot.z)));
    while (chosen.length < Math.min(LOOKS, spots.length)) chosen.push(spots.reduce((best, spot) => (far(spot) > far(best) ? spot : best)));
    chosen.forEach((spot, look) => {
      camera.position.set(spot.x, spot.y + EYES[look % 2], spot.z).multiplyScalar(metres(1));
      for (const [x, y] of [[0, 0], [0, 1], [0, 2], [0, 3], [1, 0], [-1, 0]]) {
        camera.rotation.set((x * Math.PI) / 2, (y * Math.PI) / 2, 0, 'YXZ');
        renderer.setRenderTarget(target);
        renderer.render(scene, camera);
        renderer.readRenderTargetPixels(target, 0, 0, DOTS, DOTS, dots);
        for (let k = 0; k < dots.length; k += 4) {
          const mesh = dots[k] + dots[k + 1] * 256 - 1;
          if (mesh >= 0) seen[mesh >> 3] |= 1 << (mesh & 7);
        }
      }
    });
    seenFrom[area] = btoa(String.fromCharCode(...seen));
  });
  return { map: mapNumber(), meshes: meshes.map(({ name }) => name), areas: seenFrom };
}
