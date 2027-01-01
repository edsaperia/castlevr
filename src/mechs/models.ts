// Nightfactor's mechs (https://github.com/edsaperia/nightfactor), as `tools/mechs/` took them out of it. Each is drawn at once, with
// a bone for each part that moves.
import * as THREE from 'three';
import { shaded } from '../maze/stone';
import file from './mechs.bin?url';

export interface MechPart { is: 'root' | 'leg' | 'pelvis' | 'torso' | 'head' | 'arm' | 'launcher' | 'spin' | 'base' | 'wheel' | 'tread'; /** What it turns about, in heights of the mech. */ at: [number, number, number]; /** The part that it moves with. */ on: number;
  /** Of tracks: how broad a wheel is, and how far the treads of a side go on, or how far they turn round an end, until each is where the next one was. */
  round?: number; slide?: [number, number]; turn?: number }
export interface MechModel {
  name: string;
  tall: number;
  across: number;
  muzzle: number[];
  parts: MechPart[];
  /** A height of 1, facing -z. Its bones are in the order of its parts. */
  mesh: THREE.SkinnedMesh;
}
interface Baked { name: string; tall: number; across: number; muzzle: number[]; parts: MechPart[]; pattern: number; paints: number[]; corners: number; triangles: number; places: number; normals: number; colours: number; own: number; uvs: number; index: number }

const SIZE = 256;
const SMALL = 1.4;

/** Its paint: a pattern of four colours. */
function paintOf(pattern: Uint8Array, which: number, paints: readonly number[]): THREE.DataTexture {
  const data = new Uint8Array(SIZE * SIZE * 4);
  for (let i = 0; i < SIZE * SIZE; i++) {
    const k = which * SIZE * SIZE + i;
    const paint = paints[(pattern[k >> 2] >> ((k % 4) * 2)) & 3];
    data.set([(paint >> 16) & 255, (paint >> 8) & 255, paint & 255, 255], i * 4);
  }
  const texture = new THREE.DataTexture(data, SIZE, SIZE);
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
  texture.magFilter = THREE.NearestFilter;
  texture.minFilter = THREE.LinearMipmapLinearFilter;
  texture.generateMipmaps = true;
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.needsUpdate = true;
  return texture;
}

function materialOf(paint: THREE.Texture): THREE.MeshLambertMaterial {
  const material = new THREE.MeshLambertMaterial();
  const sky = { value: 0.3 };
  const worn = { value: paint };
  const burnt = { value: 0 };
  Object.assign(material.userData, { sky, worn, burnt, own: paint });
  material.onBeforeCompile = (shader) => {
    shader.uniforms.paint = worn;
    shader.uniforms.burnt = burnt;
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nattribute vec3 tone;\nattribute float sort;\nattribute vec2 laid;\nvarying vec3 vTone;\nvarying float vSort;\nvarying vec2 vLaid;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvTone = tone * tone;\nvSort = sort;\nvLaid = laid;');
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform sampler2D paint;\nuniform float burnt;\nvarying vec3 vTone;\nvarying float vSort;\nvarying vec2 vLaid;')
      // A sort of 1 is a light, and of 2 has the pattern on it. All of it shows a little in the dark, most from above.
      .replace('#include <color_fragment>', 'vec3 laidOn = texture2D(paint, vLaid).rgb;\nbool isLight = vSort > 0.5 && vSort < 1.5;\ndiffuseColor.rgb = isLight ? vec3(0.0) : vSort > 1.5 ? vTone * laidOn : vTone;\n// Scorched in patches, more of them with each hit.\nfloat patches = 0.5 + 0.25 * (sin(vLaid.x * 9.0 + 2.0 * sin(vLaid.y * 5.0)) + sin(vLaid.y * 11.0 + 2.0 * sin(vLaid.x * 7.0)));\ndiffuseColor.rgb *= 1.0 - 0.85 * smoothstep(1.0 - burnt - 0.15, 1.0 - burnt + 0.15, patches) * step(0.01, burnt);')
      .replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance = isLight ? vTone * 4.0 : diffuseColor.rgb * (0.05 + 0.13 * (0.5 + 0.5 * dot(normalize(vNormal), normalize(viewMatrix[1].xyz))));');
  };
  material.customProgramCacheKey = () => 'mech';
  return shaded(material, sky);
}

export interface MechPaint { /** Digital, fleck, splinter, woodland or hazard, by number. */ pattern: number; colours: readonly number[] }
let patterns: Uint8Array | undefined;
const painted = new Map<MechPaint, THREE.DataTexture>();
/** Paints a mech as its faction does, or as it came for `undefined`. */
export function wear(mesh: THREE.Mesh, paint: MechPaint | undefined): void {
  const { worn, own } = (mesh.material as THREE.Material).userData as { worn: { value: THREE.Texture }; own: THREE.Texture };
  if (paint && patterns && !painted.has(paint)) painted.set(paint, paintOf(patterns, paint.pattern, paint.colours));
  worn.value = (paint && painted.get(paint)) ?? own;
}

/** All of the camouflages, once the mechs are there. */
export const camouflages = (): Uint8Array => patterns ?? new Uint8Array((SIZE * SIZE * 5) / 4);
export async function loadMechs(): Promise<MechModel[]> {
  const buffer = await (await fetch(file)).arrayBuffer();
  const start = new DataView(buffer).getUint32(0, true);
  const { patterns: from, mechs } = JSON.parse(new TextDecoder().decode(new Uint8Array(buffer, 4, start - 4))) as { patterns: number; mechs: Baked[] };
  const pattern = new Uint8Array(buffer, start + from, (SIZE * SIZE * 5) / 4);
  patterns = pattern;
  const models = mechs.map((baked) => {
    const { corners } = baked;
    const geometry = new THREE.BufferGeometry();
    const places = new Int16Array(buffer, start + baked.places, corners * 4);
    geometry.setAttribute('position', new THREE.BufferAttribute(Float32Array.from({ length: corners * 3 }, (_, i) => places[Math.floor(i / 3) * 4 + (i % 3)] / 16000), 3));
    geometry.setAttribute('normal', new THREE.BufferAttribute(new Int8Array(buffer, start + baked.normals, corners * 4), 4, true));
    geometry.setAttribute('tone', new THREE.BufferAttribute(new Uint8Array(buffer, start + baked.colours, corners * 4), 4, true));
    const own = new Uint8Array(buffer, start + baked.own, corners * 2);
    const uvs = new Int16Array(buffer, start + baked.uvs, corners * 2);
    const [bones, weights, sorts] = [new Uint8Array(corners * 4), new Uint8Array(corners * 4), new Float32Array(corners)];
    for (let i = 0; i < corners; i++) {
      bones[i * 4] = own[i * 2];
      weights[i * 4] = 255;
      sorts[i] = own[i * 2 + 1];
    }
    geometry.setAttribute('skinIndex', new THREE.BufferAttribute(bones, 4));
    geometry.setAttribute('skinWeight', new THREE.BufferAttribute(weights, 4, true));
    geometry.setAttribute('sort', new THREE.BufferAttribute(sorts, 1));
    geometry.setAttribute('laid', new THREE.BufferAttribute(Float32Array.from(uvs, (v) => v / 8192), 2));
    geometry.setIndex(new THREE.BufferAttribute(new Uint16Array(buffer, start + baked.index, baked.triangles * 3), 1));

    return { baked, geometry };
  });
  // Three of each of the small ones, for the factories to have enough of them.
  return [...models, ...models.filter(({ baked }) => baked.tall < SMALL), ...models.filter(({ baked }) => baked.tall < SMALL)].map(({ baked, geometry }) => {
    const mesh = new THREE.SkinnedMesh(geometry, materialOf(paintOf(pattern, baked.pattern, baked.paints)));
    mesh.name = baked.name;
    mesh.frustumCulled = false;
    const all = baked.parts.map(() => new THREE.Bone());
    baked.parts.forEach(({ at, on }, k) => {
      const from = on < 0 ? [0, 0, 0] : baked.parts[on].at;
      all[k].position.set(at[0] - from[0], at[1] - from[1], at[2] - from[2]);
      (on < 0 ? mesh : all[on]).add(all[k]);
    });
    mesh.updateMatrixWorld(true);
    mesh.bind(new THREE.Skeleton(all));
    return { name: baked.name, tall: baked.tall, across: baked.across, muzzle: baked.muzzle, parts: baked.parts, mesh };
  });
}
