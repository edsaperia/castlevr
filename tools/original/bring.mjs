// Brings the castle generator from a checkout of github.com/edsaperia/castle: `node tools/original/bring.mjs <checkout>`.
// Only what makes a castle's plan and its stone comes along, in one file. How the page over there draws it, its heists and
// its games stay there.
import { readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { build } from 'vite';

const here = fileURLToPath(new URL('.', import.meta.url));
const from = resolve(process.argv[2] ?? '../castle', 'src');
/** The features of a castle that have a part here, in the order they are made. */
const FEATURES = ['stairs', 'bridgePiers', 'greatArches', 'corbelledTowers', 'overChannel', 'wideHalls', 'walkways', 'entrances', 'lamps', 'lightWells', 'buttresses', 'machines'];
const MACHINES = ['mill'];
/** What the rest reads of a feature that is not here. */
const NOTHING = { sleepers: '{ asleep: [], pieces: [] }', doors: '{ crossed: [], pieces: [] }', railings: '{ pieces: [], models: [] }' };
const NOBODY = Object.entries(NOTHING).map(([name, made]) => `{ name: '${name}', make: () => (${made}) }`).join(', ');
/** Parts of a feature that are for the page. */
const LEFT = new Set(['view', 'land', 'paint', 'picture', 'props', 'solids']);

const lists = {
  name: 'only what is needed',
  enforce: 'pre',
  load(id) {
    const [path] = id.split('?');
    if (path.endsWith('/castle/features.ts')) {
      return readFileSync(path, 'utf8')
        .replace(/^import \{ (\w+) \} from '\.\/features\/\w+';\n/gm, (line, name) => (FEATURES.includes(name) ? line : ''))
        .replace(/(export const FEATURES[^=]*= \[)[^\]]*\]/, (_, start) => `${start}${[NOBODY, ...FEATURES].join(', ')}]`);
    }
    if (path.endsWith('/castle/dressCastle.ts')) {
      const code = readFileSync(path, 'utf8');
      if (!GATES[0].test(code)) throw new Error('The light through the gates is made some other way now.');
      if (!BOARDS[0].test(code)) throw new Error('Doors that lead nowhere are made some other way now.');
      if (!code.includes(POST[0])) throw new Error('The posts of low walls are made some other way now.');
      if (!code.includes(SLABS[0])) throw new Error('Floors of slabs are laid some other way now.');
      if (!code.includes(TOLD[0])) throw new Error('What a castle tells of itself is told some other way now.');
      return code.replace(...GATES).replace(...BOARDS).replace(...TOLD).replace(...SLABS).replace(POST[0], () => POST[1]);
    }
    if (path.endsWith('/architecture/planCells.ts')) {
      const code = readFileSync(path, 'utf8');
      if (!SIDES.every(([there]) => code.includes(there))) throw new Error('The sides of cells are found some other way now.');
      return SIDES.reduce((text, [there, put]) => text.replace(there, () => put), code);
    }
    if (path.endsWith('/castle/machines/makers.ts')) {
      return readFileSync(path, 'utf8')
        .replace(/^import \{ (\w+) \} from '\.\/\w+';\n/gm, (line, name) => (MACHINES.includes(name) ? line : ''))
        .replace(/(export const MAKERS[^=]*= \[)[^\]]*\]/, (_, start) => `${start}${MACHINES.join(', ')}]`);
    }
    return undefined;
  },
};
/** Castles over there have gates on their lowest storey alone. */
const GATES = [/for \(const \{ cell \} of this\.plan\.gates\) \{([\s\S]*?)isGate\(1, side\)\)!?;([\s\S]*?)at\(1, cell\)([\s\S]*?)gateSide, 0, 1\.7/, 'for (const { cell, floor } of this.plan.gates) {$1isGate(floor, side))!;$2at(floor, cell)$3gateSide, (floor - 1) * FLOOR, (floor - 1) * FLOOR + 1.7'];
/** What fills the ways that lead nowhere: doors in the great rooms, and elsewhere an alcove, or rough stone. What stands or hangs in them is made here. */
const BOARDS = [/(private blindBack\([^)]*\)) \{([\s\S]*?)panel\(maker, 'Wrought iron', frame, near, far, 0\.004, /, `$1 {
    const { floor, cell, side, style } = arguments[2];
    const look = arguments[2].look = style.isGrand ? 'door' : this.chance(\`filled \${floor} \${cell} \${side}\`) < 0.35 ? 'stones' : 'alcove';$2panel(maker, look === 'door' ? 'Wrought iron' : look === 'stones' ? 'Rubble wall' : 'Carved stone', frame, near, far, 0.004, `];
/** Its great square slabs, all alike with iron in their joints, are for a game over there, and here they would be huge: such rooms have the paving of their house. */
const SLABS = ["if (made === 'Slab floor') laySlabs(maker, centre, cell.outline, height);", "if (made === 'Slab floor') maker.level('Flagstone floor', centre, cell.outline, height);"];
const TOLD = ['storeys, rooms, roomNumbers, outside,', 'storeys, rooms, roomNumbers, outside, blind: this.blind,'];
/**
 * A post where low walls end or turn is made over there by the cells that have the corner, each its own share. At the edge of a castle that is
 * half a post, cut off flat and hollow, with its cap like a splinter over the wall. Here it is a whole one, a little smaller, just inside.
 */
const POST = ["pier(maker, 'Carved stone', corner, base, plainPier(0.15, 0, 0.7, true));", `const isLow = (kind: string) => kind !== 'clear' && kind !== 'wall';
        const [px, py] = [[sides[before], last], [sides[i], next]].reduce(([x, y], [side, kind]: any) => {
          if (!isLow(kind)) return [x, y];
          const [dx, dy] = [side.to[0] - side.from[0], side.to[1] - side.from[1]];
          const long = Math.hypot(dx, dy);
          return [x - (dy / long) * 0.11, y + (dx / long) * 0.11];
        }, [at[0], at[1]]);
        const posts = ((this as any).posts ??= new Set<string>());
        const name = [floor, Math.round(px * 50), Math.round(py * 50)].join();
        if (!posts.has(name)) pier(maker, 'Carved stone', { at: [px, py], from: 0, to: 2 * Math.PI }, base, plainPier(0.105, 0, 0.7, true));
        posts.add(name);`];
/** Hundreds of plans are tried for a castle, and most of their cells have the very same ones round them as in the last: their sides are kept. */
const SIDES = [
  ['export function planCellsOf', `const keptSides = new Map<string, readonly Side[]>();
/** All that the sides of a cell depend on: where it is, and how the squares round it are cut. */
function keyOf(cuts: CutMap, { id, u, v }: Cell): string {
  let key = id;
  for (let a = u - 3; a < u + 3; a++) for (let b = v - 3; b < v + 3; b++) key += cutAt(cuts, a, b)?.[1] ?? '-';
  return key;
}
export function planCellsOf`],
  ['    const near = ', `    const key = keyOf(cuts, cell);
    const kept = keptSides.get(key);
    if (kept) return [cell.id, { id: cell.id, cell, centre: [cell.u * H, cell.v * H] as const, sides: kept }] as const;
    const near = `],
  ['    return [cell.id, { id: cell.id, cell, centre', `    if (keptSides.size > 40000) keptSides.clear();
    keptSides.set(key, sides);
    return [cell.id, { id: cell.id, cell, centre`],
];
const parts = {
  name: 'no views',
  transform(code, id) {
    if (!id.includes('/castle/features/')) return undefined;
    const cuts = [];
    for (const one of this.parse(code).body) {
      for (const { init } of (one.declaration?.declarations ?? one.declarations ?? [])) {
        if (init?.type !== 'CallExpression' || init.callee.name !== 'feature') continue;
        const { properties } = init.arguments[0];
        properties.forEach((own, k) => { if (LEFT.has(own.key?.name)) cuts.push([own.start, properties[k + 1]?.start ?? own.end]); });
      }
    }
    return cuts.reverse().reduce((text, [start, end]) => text.slice(0, start) + text.slice(end), code);
  },
};
const { output } = (await build({
  configFile: false, logLevel: 'warn', root: here, plugins: [lists, parts],
  resolve: { alias: { '@castle': from } },
  build: {
    write: false, minify: false, target: 'es2022',
    lib: { entry: resolve(here, 'entry.js'), formats: ['es'] },
    rollupOptions: { external: [/^three/], treeshake: { moduleSideEffects: false } },
  },
}))[0];
/** So that the same seed makes the same castle in every browser: see `src/exact.ts`. And how often a browser compares two things as it sorts is up
 * to it, so nothing may be drawn then: this draws first. */
const DRAWN = '.sort(() => this.rng() - .5)';
if (output[0].code.split(DRAWN).length !== 2) throw new Error('The corners that are cut are drawn some other way now.');
const code = output[0].code.replace(DRAWN, '.map((corner) => [this.rng(), corner]).sort(([p], [q]) => p - q).map(([, corner]) => corner)').replace(/\bMath\.(sin|cos|tan|asin|acos|atan2|atan|log2|log|exp|pow)\b/g, 'Exact.$1').replace('1.35 ** round', 'Exact.pow(1.35, round)');
if (/\bExact\b/.test(output[0].code) || !code.includes('Exact.pow(1.35')) throw new Error('The sums are written some other way now.');
const text = `// Made by \`tools/original/bring.mjs\` from github.com/edsaperia/castle: change it there, not here.\nimport * as Exact from '../exact';\n${code}`;
writeFileSync(resolve(here, '../../src/original/castle.js'), text);
console.log(`${text.split('\n').length} lines, ${Math.round(text.length / 1024)} kB`);
