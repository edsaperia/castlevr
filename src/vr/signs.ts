// The letters that magic is written in, as shapes of light: each stroke has a face, a bloom right at its edge, and sides that go far back and
// fade away. All strokes are level, upright or at 45 degrees, and each sign fills a square.

type Point = readonly [number, number];
export type Line = readonly Point[];
const strokes = (text: string, put: (x: number, y: number) => Point): Line[] => text.split(';').map((line) => line.trim().split(' ').map((point) => { const [x, y] = point.split(',').map(Number); return put(x, y); }));

/** An alphabet of 22 that was made up, on a net from 0 to 4. Most of them hang from a stroke along the top, with a flag at its end (T) or without (L). In the order that the shapes of `runes` use them. */
export const SIGNS: readonly Line[][] = [
  'T; 3,4 3,2 1,0', 'T; 1,4 1,3 3,1 3,0', 'T; 2,4 2,0; 2,3 0,1',
  'T; 4,4 4,0; 1,3 2,2 1,1 1,0', 'T; 4,4 2,2 4,0 0,0', 'T; 2,4 0,2 2,0 4,2 2,4', 'T; 1,4 1,0 4,0 4,2 2,2',
  'T; 2,4 2,2 0,0; 2,2 4,0', 'L; 0,4 2,2 4,4; 2,2 2,0', 'T; 4,4 4,0; 4,1 1,1 0,2', 'T; 4,4 4,0; 1,4 4,1',
  'T; 1,4 1,0; 1,2 2,3 4,1 4,0', '0,4 1,3 0,2 1,1 0,0; 3,4 4,3 4,0', 'T; 2,4 2,2; 0,2 4,2 2,0', 'T; 0,2 2,0 4,2; 2,4 2,2',
  'T; 4,4 2,2 4,0; 2,2 0,0', 'L; 0,4 0,2; 2,4 2,0; 4,4 4,2', 'T; 4,4 4,0 0,0; 1,3 2,2', 'T; 1,4 3,2 3,0; 3,2 1,0',
  'T; 2,4 1,3 3,1 2,0', 'T; 1,4 1,0 2,1; 4,3 3,2 4,1', 'L; 0,3 4,3; 2,3 2,2 1,1 2,0 3,1 2,2',
].map((text) => strokes(text.replace('T', '0,3.5 .5,4 4,4').replace('L', '0,4 4,4'), (x, y) => [(x - 2) / 4, (y - 2) / 4]));

const LETTERS: Readonly<Record<string, string>> = {
  A: '0,0 0,2 2,4 4,2 4,0; 0,1 4,1', D: '0,0 0,4 2,4 4,2 2,0 0,0', E: '4,4 0,4 0,0 4,0; 0,2 3,2', H: '0,0 0,4; 4,0 4,4; 0,2 4,2', I: '2,0 2,4; 0,4 4,4; 0,0 4,0', K: '0,0 0,4; 4,4 3,4 1,2 3,0 4,0; 0,2 1,2',
  L: '0,4 0,0 4,0', M: '0,0 0,4 2,2 4,4 4,0', N: '0,0 0,4 4,0 4,4', O: '1,0 0,1 0,3 1,4 3,4 4,3 4,1 3,0 1,0', P: '0,0 0,4 3,4 4,3 3,2 0,2', R: '0,0 0,4 3,4 4,3 3,2 0,2; 2,2 4,0',
  S: '4,4 1,4 0,3 1,2 3,2 4,1 3,0 0,0', T: '0,4 4,4; 2,4 2,0', V: '0,4 0,2 2,0 4,2 4,4', W: '0,4 0,0 2,2 4,0 4,4', Y: '0,4 2,2 4,4; 2,2 2,0',
};
/** From one letter of a name to the next, in letters. */
const APART = 0.24;
/** A name in capitals, all as wide as each other, about its middle. Its letters are 1 high. */
export function spell(name: string): Line[] {
  const half = (name.length * (1 + APART) - APART) / 2;
  return [...name].flatMap((letter, k) => strokes(LETTERS[letter], (x, y) => [k * (1 + APART) + x / 4 - half, y / 4 - 0.5]));
}

/** Corners of shapes of light. For each: `at` is its place across, up, and how far off the wall it stands; `edge` is how far out in the bloom it is, from 0 to 1, or -1 for a side; then the way out, and how much of it there is, which for a side goes down to 0. */
export interface Strokes { at: number[]; edge: number[]; slot: number[]; /** Triangles of the sides, of the bloom, and of the faces, which are drawn in this order. */ sides: number[]; blooms: number[]; faces: number[] }
export const noStrokes = (): Strokes => ({ at: [], edge: [], slot: [], sides: [], blooms: [], faces: [] });

/** How thick a broad pen writes, across and up, for letters that are 1 high: thick across and thin down. */
const PEN = { across: 0.05, up: 0.105 };
/** How far the bloom reaches, and how far back the sides go, in the same measure. */
const [BLOOM, BACK] = [0.085, 0.75];

/** The outline of one stroke, square cut, as it goes round against the clock. */
function outline([a, b]: Point, [c, d]: Point, { across: nx, up: ny }: typeof PEN): Point[] {
  if (c < a) return outline([c, d], [a, b], { across: nx, up: ny });
  const all: Point[] = d >= b
    ? [[a - nx, b - ny], [a + nx, b - ny], [c + nx, d - ny], [c + nx, d + ny], [c - nx, d + ny], [a - nx, b + ny]]
    : [[a - nx, b - ny], [c - nx, d - ny], [c + nx, d - ny], [c + nx, d + ny], [a + nx, b + ny], [a - nx, b + ny]];
  return all.filter(([x, y], k) => { const [p, q] = all[(k + 1) % all.length]; return Math.hypot(p - x, q - y) > 1e-4; });
}

/** Writes lines into `to`, for the slot `slot` of its ink. `size` is how large they are, `x` and `y` their middle; `pen` is how thick, and `back` how far their sides go back, for letters that are 1 high. `there` is how much of it there is at each point. */
export function write(to: Strokes, slot: number, lines: readonly Line[], { size = 1, x = 0, y = 0, pen = PEN, back = BACK, turn = 0, there = (_: Point): number => 1 } = {}) {
  const [cos, sin] = [Math.cos(turn), Math.sin(turn)];
  const corner = ([p, q]: Point, h: number, edge: number, [nx, ny]: Point, fade: number) => {
    to.at.push(x + size * (p * cos - q * sin), y + size * (p * sin + q * cos), h * size);
    to.edge.push(edge, nx * cos - ny * sin, nx * sin + ny * cos, fade);
    to.slot.push(slot);
    return to.slot.length - 1;
  };
  for (const line of lines) for (let k = 1; k < line.length; k++) {
    const round = outline(line[k - 1], line[k], pen);
    const many = round.length;
    // Out from each side, and out from each corner, between those of its two sides.
    const out = round.map(([p, q], n): Point => { const [r, s] = round[(n + 1) % many]; const long = Math.hypot(r - p, s - q); return [(s - q) / long, (p - r) / long]; });
    const corners = round.map((_, n): Point => {
      const [[a, b], [c, d]] = [out[(n + many - 1) % many], out[n]];
      const long = Math.max(0.5, 1 + a * c + b * d);
      return [(a + c) / long, (b + d) / long];
    });
    const face = round.map((point, n) => corner(point, 0, 0, corners[n], there(point)));
    for (let n = 2; n < many; n++) to.faces.push(face[0], face[n - 1], face[n]);
    const bloom = round.map(([p, q], n) => corner([p + corners[n][0] * BLOOM, q + corners[n][1] * BLOOM], 0, 1, corners[n], there([p, q])));
    for (let n = 0; n < many; n++) {
      const m = (n + 1) % many;
      to.blooms.push(face[n], bloom[n], bloom[m], face[n], bloom[m], face[m]);
      if (!back) continue;
      const [a, b, c, d] = [corner(round[n], 0, -1, out[n], there(round[n])), corner(round[m], 0, -1, out[n], there(round[m])), corner(round[m], -back, -1, out[n], 0), corner(round[n], -back, -1, out[n], 0)];
      to.sides.push(a, b, c, a, c, d);
    }
  }
}
