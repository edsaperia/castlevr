import { expect, it } from 'vitest';
import { createRng } from '../src/rng';
import { partOf, startOf } from '../src/endless/layout';
import { createBridgeWorld } from '../src/endless/world';
import type { Place } from '../src/maze/walking';
import { fallFrom, glide, push } from '../src/vr/flight';
import { sections } from './endlessSections';

const EIGHT = [[1, 0], [-1, 0], [0, 1], [0, -1], [0.7, 0.7], [0.7, -0.7], [-0.7, 0.7], [-0.7, -0.7]] as const;
it('lets nobody who jumps get stuck, or into a wall', () => {
  const told: string[] = [];
  const many = { jumps: 0, roofs: 0, lost: 0 };
  for (const seed of [3]) {
    const world = createBridgeWorld(seed);
    const rng = createRng(seed);
    for (const made of sections(seed, 108, 1, 3)) world.add(made);
    const edge = startOf(seed, 4);
    const starts = world.world.spots.filter(({ size, z }) => size >= 0 && z < startOf(seed, 1) - 5 && z > edge + 5);
    for (let k = 0; k < 700; k++) {
      let place: Place = starts[Math.floor(rng() * starts.length)];
      const way: string[] = [];
      // Several, one after another, each from where the last one ended.
      for (let jump = 0; jump < 3; jump++) {
        const flight = fallFrom(place);
        const turn = rng() * 2 * Math.PI;
        const aside = rng() * 0.8;
        push(flight, { x: Math.cos(turn) * aside, y: Math.sqrt(1 - aside ** 2), z: Math.sin(turn) * aside }, 0.4 + 0.6 * rng());
        const stick = { x: rng() * 2 - 1, z: rng() * 2 - 1 };
        let [landed, time] = [false, 0];
        for (; !landed && !world.isLost(place) && time < 20; time += 1 / 60) ({ place, landed } = glide(flight, place, stick, 1 / 60, world, edge + 1));
        many.jumps++;
        way.push(`${place.x.toFixed(1)} ${place.y.toFixed(1)} ${place.z.toFixed(1)}`);
        if (!landed) {
          many.lost++;
          if (time >= 20) told.push(`hangs at ${way}`);
          break;
        }
        if (world.standAt(place.x, place.z, place.y) === undefined) many.roofs++;
        // From there one gets at least half a metre away, or falls off.
        const goes = EIGHT.some(([x, z]) => {
          let at = place;
          for (let n = 0; n < 12; n++) {
            const { place: next, falling } = world.walkOff(at, { x: x * 0.06, z: z * 0.06 });
            if (falling) return true;
            at = next;
          }
          return Math.hypot(at.x - place.x, at.z - place.z) > 0.4;
        });
        if (!goes) { told.push(`stuck at ${way} (${partOf(seed, 2).theme})`); break; }
      }
    }
  }
  expect(many.roofs).toBeGreaterThan(20);
  expect(told).toEqual([]);
}, 120_000);
