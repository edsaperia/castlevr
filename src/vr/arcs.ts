// The jagged arcs that lightning is drawn with, each a thin white thread with a bloom round it, and the afterimages they leave.
import * as THREE from 'three';
import { metres } from '../scale';

/** Straight pieces in an arc: a power of two, for its shape is made by halves. */
const STEPS = 32;
/** Seconds between one shape of an arc and the next. */
const RESHAPED = 0.06;
/** Half the thread of a plain arc, and half of the bloom round it, in metres. */
const THREAD = 0.004;
const BLOOM = 0.2;
/** A calm arc takes a new shape less often, and darts into it. */
const CALMLY = 0.16;
const GLIDES = 22;
/** Shapes that can linger at once, how many seconds one does, and half the width of one, in metres. */
const GHOSTS = 24;
const LINGERS = 1.6;
const GHOST_WIDTH = 0.035;

/** How one arc looks. `stray` is how far it wanders from a straight line; the widths are at its start and end, against a plain one of 1. */
export interface Look { stray: number; bright: number; start: number; end: number; /** Which way its middle is bowed out, and how far. */ bow?: THREE.Vector3 }

/** A band along `count` lines of so many corners, all in one draw: each corner twice, with the corners before and after it. */
function bandGeometry(count: number) {
  const each = (STEPS + 1) * 2;
  const geometry = new THREE.BufferGeometry();
  const own = (name: string, size: number) => {
    const attribute = new THREE.BufferAttribute(new Float32Array(count * each * size), size).setUsage(THREE.DynamicDrawUsage);
    geometry.setAttribute(name, attribute);
    return attribute;
  };
  const [position, before, after, look] = [own('position', 3), own('before', 3), own('after', 3), own('look', 4)];
  const index: number[] = [];
  for (let line = 0; line < count; line++) {
    for (let i = 0; i < STEPS; i++) {
      const k = line * each + i * 2;
      index.push(k, k + 1, k + 2, k + 2, k + 1, k + 3);
    }
  }
  geometry.setIndex(index);
  return {
    geometry,
    /** `more` is one number for the shader to keep with the line. */
    write(line: number, corners: readonly THREE.Vector3[], width: (part: number) => number, bright: number, more = 0) {
      for (let i = 0; i <= STEPS; i++) {
        const [here, last, next] = [corners[i], corners[Math.max(0, i - 1)], corners[Math.min(STEPS, i + 1)]];
        for (const side of [0, 1]) {
          const k = line * each + i * 2 + side;
          position.setXYZ(k, here.x, here.y, here.z);
          before.setXYZ(k, last.x, last.y, last.z);
          after.setXYZ(k, next.x, next.y, next.z);
          look.setXYZW(k, side * 2 - 1, width(i / STEPS), bright, more);
        }
      }
    },
    /** Draws only the lines from one to another, and always one, for its shader to be kept. */
    only(first: number, last: number) { geometry.setDrawRange(first * STEPS * 6, Math.max(1, last + 1 - first) * STEPS * 6); },
    dim(line: number) {
      for (let k = line * each; k < (line + 1) * each; k++) look.setZ(k, 0);
    },
    /** Sends the lines that changed to the graphics chip, and no more. */
    changed(lines: readonly boolean[]) {
      for (const one of [position, before, after, look]) {
        one.clearUpdateRanges();
        const size = each * one.itemSize;
        for (let line = 0; line < lines.length; line++) {
          if (!lines[line]) continue;
          let last = line;
          while (lines[last + 1]) last++;
          one.addUpdateRange(line * size, (last + 1 - line) * size);
          line = last;
        }
        one.needsUpdate = true;
      }
    },
  };
}

const SIDEWAYS = `
  attribute vec3 before, after;
  attribute vec4 look;
  vec3 sideways() {
    vec3 across = cross(after - before, position - cameraPosition);
    return across / max(length(across), 1e-5);
  }`;

function createGhosts() {
  const band = bandGeometry(GHOSTS);
  const material = new THREE.ShaderMaterial({
    uniforms: { now: { value: LINGERS * 2 } },
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    // The brighter of the two and not their sum, so that a band does not show where it folds.
    blending: THREE.CustomBlending,
    blendEquation: THREE.MaxEquation,
    blendSrc: THREE.OneFactor,
    blendDst: THREE.OneFactor,
    vertexShader: `${SIDEWAYS}
      uniform float now;
      varying float at, bright;
      void main() {
        float age = now - look.w;
        bright = look.z * min(1.0, age / 0.05) * exp(-age / 0.75) * min(1.0, (${LINGERS.toFixed(2)} - age) / 0.5);
        if (bright <= 0.0) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); return; }
        at = look.x * 2.0;
        gl_Position = projectionMatrix * viewMatrix * vec4(position + sideways() * at * look.y, 1.0);
      }`,
    fragmentShader: `
      varying float at, bright;
      void main() {
        vec3 side = vec3(at - 0.25, at, at + 0.25);
        gl_FragColor = vec4(exp(-side * side * 1.7) * vec3(0.95, 0.95, 1.0) * bright * (1.0 - smoothstep(1.4, 2.0, abs(at))), 1.0);
      }`,
  });
  const mesh = new THREE.Mesh(band.geometry, material);
  mesh.frustumCulled = false;
  mesh.renderOrder = 5;
  let next = 0;
  let newest = -Infinity;
  /** Those that were left since the last picture. */
  const left = Array.from({ length: GHOSTS }, () => false);
  return {
    mesh,
    pass(seconds: number) { material.uniforms.now.value += seconds; },
    finish() {
      if (left.includes(true)) band.changed(left);
      left.fill(false);
      const isGone = material.uniforms.now.value - newest > LINGERS;
      band.only(0, isGone ? 0 : GHOSTS - 1);
    },
    leave(corners: readonly THREE.Vector3[], { start, end }: Look, bright: number) {
      band.write(next, corners, (part) => metres(GHOST_WIDTH) * Math.max(0.35, THREE.MathUtils.lerp(start, end, part)), bright, material.uniforms.now.value);
      left[next] = true;
      newest = material.uniforms.now.value;
      next = (next + 1) % GHOSTS;
    },
  };
}

/** Those from `calm` on are quiet ones, that dart from shape to shape. */
export function createArcs(most: number, calm = most) {
  const band = bandGeometry(most);
  const material = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    blending: THREE.CustomBlending,
    blendSrc: THREE.OneFactor,
    blendDst: THREE.OneFactor,
    vertexShader: `${SIDEWAYS}
      varying float at, bright, thread;
      void main() {
        bright = look.z;
        if (bright <= 0.0) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); return; }
        // Far off the thread stays as wide as a dot of the picture, or it would come and go.
        float far = distance(position, cameraPosition);
        float bloom = ${metres(BLOOM).toFixed(4)} * look.y + far * 0.018;
        thread = max(${metres(THREAD).toFixed(5)} * look.y, far * 0.0012) / bloom;
        at = look.x;
        gl_Position = projectionMatrix * viewMatrix * vec4(position + sideways() * at * bloom, 1.0);
      }`,
    fragmentShader: `
      varying float at, bright, thread;
      void main() {
        float d = abs(at);
        float core = 1.0 - smoothstep(thread * 0.6, thread * 1.4, d);
        float edge = 1.0 - d;
        float bloom = (0.75 * exp(-d * 11.0) + 0.3 * exp(-d * 3.5)) * edge;
        gl_FragColor = vec4((vec3(1.0) * core + vec3(0.62, 0.78, 1.0) * bloom) * bright, 1.0);
      }`,
  });
  const mesh = new THREE.Mesh(band.geometry, material);
  mesh.frustumCulled = false;
  mesh.renderOrder = 6;
  const ghosts = createGhosts();
  const object = new THREE.Group();
  object.add(mesh, ghosts.mesh);

  const corner = () => new THREE.Vector3((Math.random() - 0.5) * 2, (Math.random() - 0.5) * 2, (Math.random() - 0.5) * 2);
  const shape = () => Array.from({ length: STEPS + 1 }, () => new THREE.Vector3());
  const jags = Array.from({ length: most }, (_, a) => ({ age: Math.random() * RESHAPED, by: shape(), next: a < calm ? undefined : shape() }));
  /** Each half is bent at its middle, by half as much as the whole was. */
  function reshape(by: THREE.Vector3[]) {
    by[0].set(0, 0, 0);
    by[STEPS].set(0, 0, 0);
    for (let long = STEPS, bend = 1; long > 1; long /= 2, bend *= 0.55) {
      for (let i = long / 2; i < STEPS; i += long) by[i].lerpVectors(by[i - long / 2], by[i + long / 2], 0.5).addScaledVector(corner(), bend * 0.6);
    }
  }
  const corners = Array.from({ length: STEPS + 1 }, () => new THREE.Vector3());
  let isShown = Array.from({ length: most }, () => false);
  let wasShown = [...isShown];
  return {
    object,
    /** Which arcs have taken a new shape. */
    pass(seconds: number): boolean[] {
      ghosts.pass(seconds);
      [wasShown, isShown] = [isShown, wasShown];
      isShown.fill(false);
      return jags.map((jag, a) => {
        jag.age += seconds;
        if (jag.next) {
          if (!wasShown[a]) return false;
          if (jag.age > CALMLY) {
            jag.age = Math.random() * CALMLY * 0.4;
            reshape(jag.next);
          }
          for (const [i, one] of jag.by.entries()) one.lerp(jag.next[i], Math.min(1, seconds * GLIDES));
          return false;
        }
        if (jag.age < RESHAPED) return false;
        jag.age = Math.random() * RESHAPED * 0.4;
        reshape(jag.by);
        return true;
      });
    },
    /** `ghost` is how bright an afterimage this shape of it leaves, if any. */
    draw(a: number, from: THREE.Vector3, to: THREE.Vector3, look: Look, ghost = 0) {
      isShown[a] = true;
      corners.forEach((one, i) => {
        one.lerpVectors(from, to, i / STEPS).addScaledVector(jags[a].by[i], look.stray);
        if (look.bow) one.addScaledVector(look.bow, Math.sin((i / STEPS) * Math.PI));
      });
      if (ghost) ghosts.leave(corners, look, ghost);
      band.write(a, corners, (part) => THREE.MathUtils.lerp(look.start, look.end, part), look.bright);
    },
    finish() {
      wasShown.forEach((was, a) => { if (was && !isShown[a]) band.dim(a); });
      const lines = isShown.map((is, a) => is || wasShown[a]);
      if (lines.includes(true)) band.changed(lines);
      const first = lines.indexOf(true);
      band.only(Math.max(0, first), first < 0 ? 0 : lines.lastIndexOf(true));
      ghosts.finish();
    },
  };
}
