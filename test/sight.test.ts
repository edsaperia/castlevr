import { expect, it } from 'vitest';
import { areaOf, createSight, mapNumber, type Sight } from '../src/maze/sight';
import data from '../src/maze/sight.json';
import { SPOTS, spotBy, stepsFrom } from '../src/maze/space';

const steps = stepsFrom(spotBy({ x: 0, y: 0, z: -9 }), -1);

// If this fails, the map has changed: run tools/sight/run.sh.
it('knows what can be seen from everywhere that can be walked to, in the map as it is', () => {
  expect(data.map).toBe(mapNumber());
  for (const [k, spot] of SPOTS.entries()) if (steps[k] >= 0) expect(data.areas).toHaveProperty([areaOf(spot)]);
});

it('hides what is not seen, and shows all where it does not know', () => {
  const meshes = ['near', 'far', 'next door'].map((name) => ({ name, visible: true }));
  const sight: Sight = { map: mapNumber(), meshes: meshes.map(({ name }) => name), areas: { '0 0 0': btoa('\u0001'), '1 0 0': btoa('\u0004') } };
  const { look } = createSight(meshes, sight);
  const shown = () => meshes.filter(({ visible }) => visible).map(({ name }) => name);
  look({ x: 0, y: 0, z: 0 });
  expect(shown()).toEqual(['near']);
  look({ x: 5, y: 0, z: 0 });
  expect(shown()).toEqual(['near', 'next door']);
  look({ x: 0, y: 0, z: 40 });
  expect(shown()).toEqual(['near', 'far', 'next door']);
});
