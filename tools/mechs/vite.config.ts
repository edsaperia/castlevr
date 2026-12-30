import { defineConfig } from 'vite';

const three = new URL('../../node_modules/three', import.meta.url).pathname;
export default defineConfig({
  // Nightfactor's fonts are not needed here.
  plugins: [{ name: 'no-fonts', enforce: 'pre', resolveId: (id) => (id.startsWith('@fontsource') ? '\0font' : null), load: (id) => (id === '\0font' ? 'export default ""' : null) }],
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
