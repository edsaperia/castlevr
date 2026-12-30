import { defineConfig } from 'vite';

export default defineConfig({
  // GitHub Pages serves the site at /castlevr/.
  base: '/castlevr/',
  // Three.js alone is over Vite's usual 500 kB warning.
  build: { chunkSizeWarningLimit: 1500 },
});
