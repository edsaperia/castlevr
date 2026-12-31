import { defineConfig } from 'vitest/config';

export default defineConfig({
  // GitHub Pages serves the site at /castlevr/.
  base: '/castlevr/',
  // Three.js alone is over Vite's usual 500 kB warning.
  build: { chunkSizeWarningLimit: 1500 },
  // Making a few sections takes seconds, and more where all tests share a slow computer.
  test: { testTimeout: 90000 },
});
