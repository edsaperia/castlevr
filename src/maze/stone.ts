// The labyrinth's stone: the castle's own materials, drawn with the simplest light there is, for a headset. One light from all round
// has to do for the courts and for the halls, so each corner says how much of the sky it sees.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import type { MaterialLibrary, MaterialName } from '../materials/library';
import { lessRepeated, varietyOf } from '../materials/variedMaterial';
import { projectUVs } from '../props/parts';
import { metres } from '../scale';
import type { Rgb } from './plan';
import { weld } from './weld';

/** What is left indoors of the light from all round. */
const inside = { value: 0.1 };
export const setInside = (share: number) => { inside.value = share; };

/** Where snow lies: from the first of these to the second along z, in grid units. Nowhere, to begin with. */
const snowy = { value: new THREE.Vector2(0, 0) };
export const setSnow = (from: number, to: number) => { snowy.value.set(from, to); };

/** Has a material take only its share of the light from all round: each corner's own, or `sky` for all of it, from 0 to 1. `open` is
 * GLSL that says, from `vPlace` in grid units, what is outdoors after all. */
export function shaded<T extends THREE.Material>(material: T, sky?: { value: number }, open?: string): T {
  const before = material.onBeforeCompile.bind(material);
  const key = material.customProgramCacheKey();
  material.onBeforeCompile = (shader, renderer) => {
    before(shader, renderer);
    shader.uniforms.inside = inside;
    if (sky) {
      shader.uniforms.skyShare = sky;
      if (open) shader.vertexShader = shader.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vPlace;')
        .replace('#include <project_vertex>', '#include <project_vertex>\nvPlace = (modelMatrix * vec4(transformed, 1.0)).xyz;');
    }
    else {
      shader.vertexShader = shader.vertexShader.replace('#include <common>', '#include <common>\nattribute vec4 shade;\nvarying vec4 vShade;\nuniform vec2 snowy;\nvarying vec3 vSnow;')
        .replace('#include <begin_vertex>', `#include <begin_vertex>
          vShade = shade;
          // Wherever it can fall and lie: on what faces up, under the sky.
          vSnow = (modelMatrix * vec4(position, 1.0)).xyz;
          vSnow.y = smoothstep(0.3, 0.75, normal.y) * smoothstep(0.55, 0.9, shade.a) * smoothstep(snowy.x, snowy.x + 3.0, vSnow.z) * (1.0 - smoothstep(snowy.y - 3.0, snowy.y, vSnow.z));`);
      shader.uniforms.snowy = snowy;
      shader.fragmentShader = shader.fragmentShader.replace('#include <map_fragment>', `#include <map_fragment>
        // Thin in places, by the stone under it and by slow waves.
        float bare = dot(diffuseColor.rgb, vec3(0.33)) * 0.5 + 0.13 * (sin(vSnow.x * 0.9 + 1.3 * sin(vSnow.z * 0.37)) + sin(vSnow.z * 1.1 + 1.7 * sin(vSnow.x * 0.43)));
        diffuseColor.rgb = mix(diffuseColor.rgb * vShade.rgb, vec3(0.8, 0.85, 0.93), smoothstep(0.3, 0.6, vSnow.y - bare * 0.55));`);
    }
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>\nuniform float inside;\n${sky ? `uniform float skyShare;${open ? '\nvarying vec3 vPlace;' : ''}` : 'varying vec4 vShade;\nvarying vec3 vSnow;'}`)
      .replace('#include <lights_fragment_begin>', `#include <lights_fragment_begin>\nirradiance *= mix(inside, 1.0, ${sky ? (open ? `max(skyShare, ${open})` : 'skyShare') : 'vShade.a'});`);
  };
  material.customProgramCacheKey = () => `${key} shaded ${sky ? `whole ${open ?? ''}` : 'corners'}`;
  return material;
}

const stones = new WeakMap<MaterialLibrary, Map<MaterialName, THREE.MeshLambertMaterial>>();
/** One of the castle's materials, as the simplest light shows it: the same one each time. */
export function stoneMaterial(library: MaterialLibrary, name: MaterialName): THREE.MeshLambertMaterial {
  const mine = stones.get(library) ?? new Map<MaterialName, THREE.MeshLambertMaterial>();
  stones.set(library, mine);
  if (!mine.has(name)) {
    const full = library.get(name);
    // With the castle's own way of having its pictures not look repeated.
    mine.set(name, lessRepeated(shaded(new THREE.MeshLambertMaterial({ map: full.map, normalMap: full.normalMap })), varietyOf(full)));
  }
  return mine.get(name)!;
}

const INDOORS = 0.08;
/** A big room is drawn in blocks this wide, in metres, so that what is behind the player or a wall can be left out. */
const BLOCK = 24;

/** How much of the sky a stone sees: by its height, and the way that it faces, if that matters. */
export type Sky = number | ((y: number, nx: number, ny: number, nz: number) => number);

/** Collects stone, given in metres, by the room it is in and what it is made of, and joins each such lot into one mesh. */
export class Mason {
  private readonly lots = new Map<string, THREE.BufferGeometry[]>();
  /** All that throws a shadow, by its corners alone. */
  private readonly casters: THREE.BufferGeometry[] = [];

  constructor(private readonly library: Pick<MaterialLibrary, 'span'>, private readonly block = BLOCK) {}

  add(room: string, name: MaterialName, geometry: THREE.BufferGeometry, tint: Rgb = [1, 1, 1], sky: Sky = 0, castsShadow = true): void {
    const laid = projectUVs(geometry.scale(metres(1), metres(1), metres(1)), this.library.span(name));
    for (const attribute of Object.keys(laid.attributes)) if (!['position', 'normal', 'uv'].includes(attribute)) laid.deleteAttribute(attribute);
    // Small carving is not worth a shadow.
    if (castsShadow) this.casters.push(new THREE.BufferGeometry().setAttribute('position', laid.attributes.position));
    const { count } = laid.attributes.position;
    // What is indoors still gets a little of it, through the gates.
    const shade = new Uint8Array(count * 4);
    for (let k = 0; k < count; k++) {
      const share = typeof sky === 'number' ? sky : sky(laid.attributes.position.getY(k) / metres(1), laid.attributes.normal.getX(k), laid.attributes.normal.getY(k), laid.attributes.normal.getZ(k));
      shade.set([...tint, Math.max(INDOORS, share)].map((v) => Math.round(Math.min(1, v) * 255)), k * 4);
    }
    laid.setAttribute('shade', new THREE.BufferAttribute(shade, 4, true));
    laid.computeBoundingBox();
    const { min, max } = laid.boundingBox!;
    const block = [min.x + max.x, min.z + max.z].map((v) => Math.floor(v / 2 / metres(this.block) + 0.25)).join(' ');
    const key = `${room}|${name}|${block}`;
    const lot = this.lots.get(key);
    if (lot) lot.push(laid);
    else this.lots.set(key, [laid]);
  }

  /** Throws a shadow for something that is not all there. In metres. */
  cast(shape: THREE.BufferGeometry): void {
    const own = (shape.index ? shape.toNonIndexed() : shape).scale(metres(1), metres(1), metres(1));
    this.casters.push(new THREE.BufferGeometry().setAttribute('position', own.attributes.position));
  }
  spanOf(name: MaterialName): number { return this.library.span(name); }
  /** Takes in a shape that is laid and shaded already, in grid units, with its corners listed for each triangle. */
  put(room: string, name: MaterialName, shape: THREE.BufferGeometry, castsShadow: boolean, block?: string): void {
    if (castsShadow) this.casters.push(new THREE.BufferGeometry().setAttribute('position', shape.attributes.position));
    shape.computeBoundingBox();
    const { min, max } = shape.boundingBox!;
    const key = `${room}|${name}|${block ?? [min.x + max.x, min.z + max.z].map((v) => Math.floor(v / 2 / metres(this.block) + 0.25)).join(' ')}`;
    const lot = this.lots.get(key);
    if (lot) lot.push(shape);
    else this.lots.set(key, [shape]);
  }

  /** One simple shape that throws the shadows of everything, `others` too. */
  shadows(others: readonly THREE.BufferGeometry[]): THREE.BufferGeometry {
    return weld(mergeGeometries([...this.casters, ...others]));
  }

  /** The shapes, by `room|material|block`. Where a room has little of a material, no more than `least` corners, its blocks are one. */
  shapes(least = 0): [key: string, shape: THREE.BufferGeometry][] {
    const [many, lots] = [new Map<string, number>(), new Map<string, THREE.BufferGeometry[]>()];
    const plainOf = (key: string) => key.slice(0, key.lastIndexOf('|'));
    for (const [key, lot] of this.lots) many.set(plainOf(key), (many.get(plainOf(key)) ?? 0) + lot.reduce((sum, { attributes }) => sum + attributes.position.count, 0));
    for (const [key, lot] of this.lots) {
      const name = many.get(plainOf(key))! <= least ? `${plainOf(key)}|` : key;
      lots.set(name, [...(lots.get(name) ?? []), ...lot]);
    }
    return [...lots].map(([key, lot]) => [key, weld(mergeGeometries(lot))]);
  }

  build(library: MaterialLibrary): THREE.Mesh[] {
    return this.shapes().map(([key, shape]) => {
      const mesh = new THREE.Mesh(shape, stoneMaterial(library, key.split('|')[1] as MaterialName));
      mesh.name = key;
      mesh.receiveShadow = true;
      mesh.matrixAutoUpdate = false;
      return mesh;
    });
  }
}
