import { defineConfig } from 'vite';

const three = new URL('../../node_modules/three', import.meta.url).pathname;
/** Nightfactor's tracks stand still. Here each wheel is a part of its own, and so are the treads along each side and round each end: `tread` keeps count of them. */
const rolling = (code: string) => ([
  ['    for (let i = 0; i <= lugs; i++) {\n      const t = i / lugs;', '    globalThis.tread(k, { at: [bx, a[1], a[0]], slide: [(b[0] - a[0]) / lugs, (b[1] - a[1]) / lugs] }, () => { for (let i = 0; i < lugs; i++) {\n      const t = i / lugs;'],
  ['(b[1] - a[1]) * t], n);\n    }', '(b[1] - a[1]) * t], n);\n    } });'],
  ['      if (i > 0) lugBlock(b, [Math.cos(u), Math.sin(u)]);\n    }', '    }\n    globalThis.tread(k, { at: [bx, b[1], b[0]], turn: (a1 - a0) / pieces }, () => { for (let i = 0; i < pieces; i++) { const u = a0 + ((a1 - a0) * i) / pieces; lugBlock(b, [Math.cos(u), Math.sin(u)]); } });'],
  ["    if (roll) k.moving('track', [x, y, z], [1, 0, 0], build);\n    else build();", '    globalThis.tread(k, { at: [x, y, z], round: R }, build);'],
  // The treads wear no camouflage.
  ["k.beam('paint', C.graphite", "k.beam('metal', C.graphite"], ["k.beam('paint', C.rubber", "k.beam('metal', C.rubber"],
  ["'x', 18)", "'x', 10)"], ["'x', 12)", "'x', 8)"], ["0.06, 'y', 10)", "0.06, 'y', 6)"],
] as const).reduce(([before, all], [from, to]) => { if (!all.includes(from)) throw new Error(`Its tracks are not as they were: ${from}`); return [before, all.replaceAll(from, to)]; }, [code.slice(0, code.indexOf('export function triTrack')), code.slice(code.indexOf('export function triTrack'))]).join('');
export default defineConfig({
  // Nightfactor's fonts are not needed here.
  plugins: [{ name: 'rolling-tracks', enforce: 'pre', transform: (code, id) => (id.endsWith('/render/mechLegs.ts') ? rolling(code) : null) }, { name: 'no-fonts', enforce: 'pre', resolveId: (id) => (id.startsWith('@fontsource') ? '\0font' : null), load: (id) => (id === '\0font' ? 'export default ""' : null) }],
  resolve: {
    alias: [
      { find: /^nightfactor/, replacement: `${process.env.NIGHTFACTOR}/src` },
      { find: /^three\/(examples\/jsm|addons)/, replacement: `${three}/examples/jsm` },
      { find: /^three$/, replacement: `${three}/build/three.module.js` },
    ],
  },
  ssr: { noExternal: true },
  build: { ssr: 'tools/mechs/bake.ts', outDir: 'node_modules/.mechs' },
});
