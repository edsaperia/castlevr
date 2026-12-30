#!/bin/sh
# Makes src/mechs/mechs.bin again, from a clone of nightfactor: NIGHTFACTOR=<its folder> sh tools/mechs/run.sh
set -e
npx vite build --logLevel error --config tools/mechs/vite.config.ts
node node_modules/.mechs/bake.js src/mechs/mechs.bin
