// Three.js works out every lamp at every dot of the picture, though most reach only a few. This leaves out what comes to nothing.
import * as THREE from 'three';

const CHANGES: readonly (readonly [string, string])[] = [
  // A lamp that does not reach this far.
  ['RE_Direct( directLight,', 'if ( directLight.visible ) RE_Direct( directLight,'],
  // The shadow on a side that is turned away from the light, and so is dark anyway.
  ['( directLight.visible && receiveShadow ) ? getShadow(', '( directLight.visible && receiveShadow && dot( geometryNormal, directLight.direction ) > 0.0 ) ? getShadow('],
  // The sun by night.
  ['getDirectionalLightInfo( directionalLight, directLight );', 'getDirectionalLightInfo( directionalLight, directLight );\n\t\tdirectLight.visible = directLight.color != vec3( 0.0 );'],
];

/** Call this before any material is drawn. Returns whether all of it is in place. */
export function lightThriftily(): boolean {
  const chunks = THREE.ShaderChunk as Record<string, string>;
  let code = chunks.lights_fragment_begin;
  const isWhole = CHANGES.every(([from, to]) => code.includes(to) || code.includes(from));
  for (const [from, to] of CHANGES) if (!code.includes(to)) code = code.replaceAll(from, to);
  chunks.lights_fragment_begin = code;
  return isWhole;
}
