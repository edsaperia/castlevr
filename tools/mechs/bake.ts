// Takes mechs out of nightfactor (https://github.com/edsaperia/nightfactor) as plain shapes, for `src/mechs/mechs.bin`: see
// `run.sh`. Each is one list of triangles, and every corner says which of its parts it moves with.
import { writeFileSync } from 'node:fs';
import * as THREE from 'three';
import { CAMO_SETS, camoPatternData, unpackCamo } from 'nightfactor/render/camo';
import { heavyMech, scoutMech, type Faction, type MechDesign } from 'nightfactor/render/mechs';
import { Kit } from 'nightfactor/render/obstacleModels';
import { walkerMech } from 'nightfactor/render/walkers';
import { makeRng } from 'nightfactor/sim/rng';

const heavy = (design: MechDesign) => (kit: Kit, faction: Faction, rng: ReturnType<typeof makeRng>) => heavyMech(kit, rng, { H: 8, b: 0, design, wide: 1.2, faction });
const walker = (design: 'brawler' | 'lancer') => (kit: Kit, faction: Faction, rng: ReturnType<typeof makeRng>) => walkerMech(kit, rng, { lanes: 2, design, col: 2.4, b: 0, walk: true, faction });
/** Each mech, its paint, and its height against the player's: none is smaller than they are. */
const MECHS = [
  { name: 'scout', tall: 1, faction: 'spire', make: (kit: Kit, faction: Faction, rng: ReturnType<typeof makeRng>) => scoutMech(kit, rng, { H: 6, b: 0, faction }) },
  { name: 'warden', tall: 1.25, faction: 'neon', make: heavy('warden') },
  { name: 'bulwark', tall: 1.35, faction: 'garrison', make: heavy('bulwark') },
  { name: 'brute', tall: 1.5, faction: 'works', make: heavy('brute') },
  { name: 'longbow', tall: 1.7, faction: 'flamingo', make: heavy('longbow') },
  { name: 'hailstorm', tall: 1.85, faction: 'toxic', make: heavy('hailstorm') },
  { name: 'brawler', tall: 2.2, faction: 'tiger', make: walker('brawler') },
  { name: 'lancer', tall: 2.35, faction: 'electric', make: walker('lancer') },
] as const;

interface Part { is: 'root' | 'leg' | 'pelvis' | 'torso' | 'head' | 'arm' | 'launcher' | 'spin'; at: number[]; on: number }
const LAUNCHER = 28, SPIN = 29, HEAD = 31;

const chunks: Uint8Array[] = [];
let length = 0;
const keep = (data: ArrayBufferView) => {
  const from = length;
  const bytes = new Uint8Array(data.buffer, data.byteOffset, data.byteLength);
  const padded = new Uint8Array(Math.ceil(bytes.length / 4) * 4);
  padded.set(bytes);
  chunks.push(padded);
  length += padded.length;
  return from;
};

const mechs = MECHS.map(({ name, tall, faction, make }) => {
  const kit = new Kit(11);
  make(kit, faction, makeRng(11));
  const inside = kit as unknown as { parts: Record<string, THREE.BufferGeometry[]>; fighter: { muzzle?: number[] } | null };
  const shapes = (['paint', 'metal', 'glow'] as const).flatMap((slot) => inside.parts[slot].map((shape) => ({ slot, shape })));
  const box = new THREE.Box3();
  for (const { shape } of shapes) box.union(new THREE.Box3().setFromBufferAttribute(shape.attributes.position as THREE.BufferAttribute));
  const middle = name === 'brawler' || name === 'lancer' ? 1.2 : 0;
  // All in heights of the mech, its feet on the ground at 0.
  const high = box.max.y;
  const place = ([x, y, z]: ArrayLike<number>) => [(x - middle) / high, y / high, z / high];

  const parts: Part[] = [{ is: 'root', at: [0, 0, 0], on: -1 }];
  const known = new Map<string, number>();
  const partOf = (shape: THREE.BufferGeometry) => {
    const [a, b] = ['aMoveA', 'aMoveB'].map((key) => Array.from((shape.attributes[key]?.array as Float32Array | undefined)?.slice(0, 4) ?? [0, 0, 0, 0]));
    const outer = Math.floor(a[3]);
    if (!outer) return 0;
    const is = outer === 24 || outer >= 44 && outer <= 46 ? 'leg' : outer === 22 || outer === 56 ? 'pelvis' : 'torso';
    const add = (key: string, part: Part) => {
      if (!known.has(key)) known.set(key, parts.push(part) - 1);
      return known.get(key)!;
    };
    const at = place(a);
    const body = add(is === 'leg' ? `leg ${at}` : is, { is, at, on: 0 });
    const inner = Math.floor(b[3]);
    if (is !== 'torso' || !inner) return body;
    const own = place(b);
    return add(`${inner} ${own}`, { is: inner === HEAD ? 'head' : inner === SPIN ? 'spin' : inner === LAUNCHER ? 'launcher' : 'arm', at: own, on: body });
  };

  const corners = new Map<string, number>();
  const [places, normals, colours, own, uvs, index]: number[][] = [[], [], [], [], [], []];
  let camo = { pattern: 'digital', set: 0 };
  for (const { slot, shape } of shapes) {
    const { position, normal, color, aTint } = shape.attributes;
    const part = partOf(shape);
    for (let i = 0; i < position.count; i++) {
      const at = [position.getX(i), position.getY(i), position.getZ(i)];
      const facing = [normal.getX(i), normal.getY(i), normal.getZ(i)];
      const code = Math.floor(aTint.getX(i));
      let uv = [0, 0];
      if (code && slot === 'paint') {
        const one = unpackCamo(code);
        camo = one;
        // As nightfactor's own shader lays it, on the face's main axis; its tile is 15 at a scale of 1.
        const [x, y, z] = at.map((v) => v / (15 * one.s));
        const [nx, ny, nz] = facing.map(Math.abs);
        uv = nx >= ny && nx >= nz ? [z, y] : ny >= nz ? [x, z] : [x, y];
      }
      const rgb = [color.getX(i), color.getY(i), color.getZ(i)];
      const row = [
        ...place(at).map((v) => Math.round(v * 16000)),
        ...facing.map((v) => Math.round(v * 127)),
        // Lights are brighter than 1, by up to 4; the square root keeps the dark ones apart.
        ...rgb.map((v) => Math.round(Math.sqrt(Math.min(1, slot === 'glow' ? v / 4 : v)) * 255)),
        part, slot === 'glow' ? 1 : code && slot === 'paint' ? 2 : 0,
        ...uv.map((v) => Math.round(v * 8192)),
      ];
      const key = row.join();
      let at0 = corners.get(key);
      if (at0 === undefined) {
        corners.set(key, (at0 = corners.size));
        places.push(...row.slice(0, 3), 0);
        normals.push(...row.slice(3, 6), 0);
        colours.push(...row.slice(6, 9), 0);
        own.push(row[9], row[10]);
        uvs.push(...row.slice(11));
      }
      index.push(at0);
    }
  }
  const muzzle = inside.fighter?.muzzle;
  console.log(name, 'corners', corners.size, 'triangles', index.length / 3, 'parts', parts.map(({ is }) => is).join(' '), JSON.stringify(camo), 'across', ((box.max.x - box.min.x) / high).toFixed(2));
  return {
    name, tall, parts, across: (box.max.x - box.min.x) / high,
    muzzle: muzzle ? place(muzzle) : [0, 0.7, -0.25],
    pattern: ['digital', 'fleck', 'splinter', 'woodland', 'hazard'].indexOf(camo.pattern),
    paints: CAMO_SETS[camo.set].colours,
    corners: corners.size, triangles: index.length / 3,
    places: keep(new Int16Array(places)), normals: keep(new Int8Array(normals)), colours: keep(new Uint8Array(colours)),
    own: keep(new Uint8Array(own)), uvs: keep(new Int16Array(uvs)), index: keep(new Uint16Array(index)),
  };
});

// The patterns, 256 square, a number from 0 to 3 for each texel, one after another.
const SIZE = 256;
const drawn = camoPatternData();
const patterns = new Uint8Array(SIZE * SIZE * 5 / 4);
for (let i = 0; i < SIZE * SIZE * 5; i++) {
  const [which, texel] = [Math.floor(i / (SIZE * SIZE)), i % (SIZE * SIZE)];
  const stripe = Math.floor((((texel % SIZE) + Math.floor(texel / SIZE)) / SIZE) * 8) % 2;
  patterns[i >> 2] |= (which === 4 ? stripe : drawn[texel * 4 + which] / 85) << ((i % 4) * 2);
}
const head = new TextEncoder().encode(JSON.stringify({ patterns: keep(patterns), mechs }));
const start = Math.ceil((4 + head.length) / 4) * 4;
const file = new Uint8Array(start + length).fill(32, 4, start);
new DataView(file.buffer).setUint32(0, start, true);
file.set(head, 4);
let at = start;
for (const chunk of chunks) {
  file.set(chunk, at);
  at += chunk.length;
}
writeFileSync(process.argv[2], file);
console.log(file.length, 'bytes');
