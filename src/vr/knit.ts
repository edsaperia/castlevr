// A chunky knit, of yarn as thick as a thumb: how high its loops stand, the pictures of that, and shapes that are made of it.
import * as THREE from 'three';
import { createRng, type Rng } from '../rng';

/** The pictures show so many stitches each way, each of them so many dots wide. */
const [STITCHES, DOTS] = [4, 64];

/** How high the yarn stands at a place, from 0 in the gaps to 1. Each whole number across is a column of stitches, and each one along it a row. */
export function yarnAt(u: number, v: number): number {
  let best = 0;
  // Each column is a rope: two strands that lean to each other, by turns, each loop tucked into the one under it.
  const x = u - Math.floor(u) - 0.5;
  const side = x < 0 ? -1 : 1;
  const along = v + (side > 0 ? 0.5 : 0);
  for (let row = Math.floor(along) - 1; row <= Math.floor(along) + 1; row++) {
    const y = along - row - 0.5;
    const [ax, ay, bx, by] = [0.34 * side, 0.55, 0.08 * side, -0.6];
    const part = Math.min(1, Math.max(0, ((x - ax) * (bx - ax) + (y - ay) * (by - ay)) / ((bx - ax) ** 2 + (by - ay) ** 2)));
    const far = Math.hypot(x - ax - part * (bx - ax), (y - ay - part * (by - ay)) * 0.8);
    // Fat in its middle, and thin where it goes under the next.
    const thick = 0.24 + 0.1 * Math.sin(Math.PI * part);
    best = Math.max(best, Math.sqrt(Math.max(0, 1 - (far / thick) ** 2)) * (0.72 + 0.28 * Math.sin(Math.PI * part)));
  }
  return best;
}

/** What it looks like, in one plain colour. */
export function knitPictures(colour: THREE.Color): { map: THREE.Texture; normalMap: THREE.Texture } {
  const size = STITCHES * DOTS;
  const rng = createRng(77);
  const wrap = (k: number) => ((k % size) + size) % size;
  // Its nap: short fluff that lies every way.
  const noise = Float32Array.from({ length: size * size }, () => rng());
  const fluff = (i: number, j: number) => (noise[wrap(j) * size + wrap(i)] + noise[wrap(j + 1) * size + wrap(i)] + noise[wrap(j) * size + wrap(i + 1)] + noise[wrap(j + 1) * size + wrap(i + 1)]) / 4;
  const heights = new Float32Array(size * size);
  for (let j = 0; j < size; j++) for (let i = 0; i < size; i++) heights[j * size + i] = yarnAt((i + 0.5) / DOTS, (j + 0.5) / DOTS) + 0.16 * (fluff(i, j) - 0.5);
  const at = (i: number, j: number) => heights[wrap(j) * size + wrap(i)];
  const [paint, facing] = [new Uint8Array(size * size * 4), new Uint8Array(size * size * 4)];
  const [own, n] = [new THREE.Color(), new THREE.Vector3()];
  for (let j = 0; j < size; j++) for (let i = 0; i < size; i++) {
    const k = (j * size + i) * 4;
    const high = Math.max(0, at(i, j));
    own.copy(colour).multiplyScalar((0.05 + 1.25 * high ** 1.5) * (0.8 + 0.4 * fluff(i * 3, j * 3))).convertLinearToSRGB();
    paint.set([own.r, own.g, own.b].map((c) => Math.round(255 * Math.min(1, c))), k);
    n.set((at(i - 1, j) - at(i + 1, j)) * 7, (at(i, j - 1) - at(i, j + 1)) * 7, 1).normalize();
    facing.set([n.x, n.y, n.z].map((c) => Math.round(127.5 + 127.5 * c)), k);
    paint[k + 3] = facing[k + 3] = 255;
  }
  const picture = (data: Uint8Array, space: THREE.ColorSpace) => {
    const made = new THREE.DataTexture(data as Uint8Array<ArrayBuffer>, size, size);
    made.wrapS = made.wrapT = THREE.RepeatWrapping;
    made.magFilter = THREE.LinearFilter;
    made.minFilter = THREE.LinearMipmapLinearFilter;
    made.generateMipmaps = true;
    made.anisotropy = 4;
    made.colorSpace = space;
    made.needsUpdate = true;
    return made;
  };
  return { map: picture(paint, THREE.SRGBColorSpace), normalMap: picture(facing, THREE.NoColorSpace) };
}

/** Corners for each stitch, across and along: enough for its loops to stand out against the sky. */
const [ACROSS, ALONG] = [6, 3];

export interface Knitted { columns: number; rows: number; /** How far the loops stand out, in metres. */ thick: number; /** How many stitches longer or shorter each column may end. */ ragged: number }

/** Knits a tube of any shape: `at` gives where a place on it is, by its turn round, from 0 to 1, and how far along it is, from 0 to 1 and a little more where it frays. */
export function knitted({ columns, rows, thick, ragged }: Knitted, rng: Rng, at: (round: number, along: number, to: THREE.Vector3) => void): THREE.BufferGeometry {
  const [wide, long] = [columns * ACROSS, rows * ALONG];
  const ends = Array.from({ length: columns }, () => (rng() ** 2 * 1.6 - 0.6) * ragged);
  const [p, a, b, n] = Array.from({ length: 4 }, () => new THREE.Vector3());
  const [position, uv]: [number[], number[]] = [[], []];
  for (let j = 0; j <= long; j++) for (let i = 0; i <= wide; i++) {
    const [u, v] = [i / ACROSS, j / ALONG];
    // Each column ends where it likes: what it is longer by is spread over its last rows.
    const end = ends[Math.floor(u) % columns] - 0.5 * (2 * (u - Math.floor(u)) - 1) ** 2;
    const along = (v + end * Math.max(0, v / rows - 0.75) * 4) / rows;
    const round = (i % wide) / wide;
    at(round, along, p);
    at(round + 0.002, along, a);
    at(round, along + 0.004, b);
    n.crossVectors(b.sub(p), a.sub(p));
    if (n.lengthSq() > 1e-16) p.addScaledVector(n.normalize(), thick * (yarnAt(u + 0.001, v) - 0.3));
    position.push(p.x, p.y, p.z);
    uv.push(u / STITCHES, v / STITCHES);
  }
  const index: number[] = [];
  for (let j = 0; j < long; j++) for (let i = 0; i < wide; i++) {
    const k = j * (wide + 1) + i;
    index.push(k, k + wide + 1, k + 1, k + 1, k + wide + 1, k + wide + 2);
  }
  const shape = new THREE.BufferGeometry();
  shape.setAttribute('position', new THREE.Float32BufferAttribute(position, 3));
  shape.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  shape.setIndex(index);
  shape.computeVertexNormals();
  // No seam where it closes.
  const normal = shape.attributes.normal as THREE.BufferAttribute;
  for (let j = 0; j <= long; j++) {
    const [first, last] = [j * (wide + 1), j * (wide + 1) + wide];
    n.fromBufferAttribute(normal, first).add(a.fromBufferAttribute(normal, last)).normalize();
    for (const k of [first, last]) normal.setXYZ(k, n.x, n.y, n.z);
  }
  return shape;
}

/** A sleeve, which is bent anew each time: from a hand, by an elbow, to a shoulder. Without any thickness it is thin cloth, in `folds`: a trouser leg. */
export function createSleeve(columns: number, rows: number, thick: number, rng: Rng, folds = 0) {
  const wide = columns * ACROSS;
  const long = rows * ALONG;
  const ends = Array.from({ length: columns }, () => rng() - 0.3);
  const shape = new THREE.BufferGeometry();
  const [position, normal] = [0, 1].map(() => new THREE.BufferAttribute(new Float32Array((wide + 1) * (long + 1) * 3), 3).setUsage(THREE.DynamicDrawUsage));
  const uv: number[] = [];
  const index: number[] = [];
  const high: number[] = [];
  for (let j = 0; j <= long; j++) for (let i = 0; i <= wide; i++) {
    uv.push(i / ACROSS / STITCHES, j / ALONG / STITCHES);
    high.push(thick * (yarnAt(i / ACROSS + 0.001, j / ALONG) - 0.3));
    const k = j * (wide + 1) + i;
    if (j < long && i < wide) index.push(k, k + 1, k + wide + 1, k + 1, k + wide + 2, k + wide + 1);
  }
  shape.setAttribute('position', position);
  shape.setAttribute('normal', normal);
  shape.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  shape.setIndex(index);
  const curve = new THREE.QuadraticBezierCurve3();
  const [middle, way, side, over, out] = Array.from({ length: 5 }, () => new THREE.Vector3());
  return {
    shape,
    /** `across` is which way the hand's own side is, for the sleeve to turn with it. `share` is how much of it there is, from the hand on, and `widths` are its radii at the hand, half way and at the end. */
    bend(hand: THREE.Vector3, elbow: THREE.Vector3, shoulder: THREE.Vector3, across: THREE.Vector3, share: number, widths: readonly [number, number, number]) {
      curve.v0.copy(hand);
      curve.v1.copy(elbow);
      curve.v2.copy(shoulder);
      side.copy(across);
      for (let j = 0; j <= long; j++) {
        const part = j / long;
        curve.getPoint(part * share, middle);
        curve.getTangent(part * share, way);
        // It is turned as little as it can be from one row to the next.
        side.addScaledVector(way, -side.dot(way)).normalize();
        over.crossVectors(way, side);
        const [a, b, c] = widths;
        const wideness = part < 0.5 ? a + (b - a) * Math.sin(part * Math.PI) : b + (c - b) * (part * 2 - 1);
        for (let i = 0; i <= wide; i++) {
          const k = j * (wide + 1) + i;
          const turn = ((i % wide) / wide) * 2 * Math.PI;
          out.copy(side).multiplyScalar(Math.cos(turn)).addScaledVector(over, Math.sin(turn));
          const r = wideness * (1 + 0.07 * Math.sin(turn * 3 + part * 5) + 0.05 * Math.sin(part * 14) + folds * Math.sin(Math.PI * part) * Math.sin(turn * 8 + 2 * Math.sin(part * 4))) + high[k];
          // Its first rows fray.
          const frays = Math.max(0, 1 - part * 7) * (thick ? ends[Math.floor(i / ACROSS) % columns] * 0.05 : 0);
          normal.setXYZ(k, out.x, out.y, out.z);
          position.setXYZ(k, middle.x + out.x * r - way.x * frays, middle.y + out.y * r - way.y * frays, middle.z + out.z * r - way.z * frays);
        }
      }
      // The loops of a knit have their own picture for how they face.
      if (folds) shape.computeVertexNormals();
      position.needsUpdate = normal.needsUpdate = true;
    },
  };
}
