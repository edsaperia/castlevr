#!/bin/sh
# Works out anew what can be seen from where in the labyrinth, after its map or anything that stands in it has changed.
# It needs Playwright with its Chromium, and takes a few minutes.
set -e
cd "$(dirname "$0")/../.."
work=$(mktemp -d)
npx vite build --outDir "$work/page" --logLevel error
node_modules/.bin/vite preview --outDir "$work/page" --port 4197 --strictPort >/dev/null 2>&1 &
server=$!
trap 'kill $server; rm -rf "$work"' EXIT
sleep 2
parts=${PARTS:-4}
waits=
for part in $(seq 0 $((parts - 1))); do
  node tools/sight/bake.cjs http://localhost:4197/castlevr/ "$part" "$parts" "$work/$part.json" & waits="$waits $!"
done
wait $waits
node -e '
const fs = require("fs"); const [out, ...files] = process.argv.slice(1);
const all = files.map((file) => JSON.parse(fs.readFileSync(file, "utf8")));
const areas = Object.fromEntries(all.flatMap((one) => Object.entries(one.areas)).sort());
fs.writeFileSync(out, JSON.stringify({ ...all[0], areas }) + "\n");
console.log(Object.keys(areas).length + " areas, " + all[0].meshes.length + " meshes");
' src/maze/sight.json $(seq -f "$work/%g.json" 0 $((parts - 1)))
