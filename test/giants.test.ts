import { expect, it } from 'vitest';
import { castlePart, startOf } from '../src/endless/layout';
import { createBridgeWorld } from '../src/endless/world';
import { createRng } from '../src/rng';
import { createFoes, sizeOf, USUAL_WAYS, type FoeKind } from '../src/vr/foes';
import { sections } from './endlessSections';

const KINDS: FoeKind[] = [1, 1.5, 2.1, 2.9, 5].map((tall) => ({ tall, across: tall > 2 ? 0.92 : 0.7, muzzle: [0.2, 0.6, -0.3], gun: 'shells' }));

it('has a giant waiting in the halls of a castle, where there is room for it, and one only', () => {
  const waited: string[] = [];
  for (const seed of [1, 3, 5]) {
    const { world, add, remove, entryOf } = createBridgeWorld(seed);
    const gate = Array.from({ length: 9 }, (_, k) => k).find((k) => castlePart(seed, k) === 0)!;
    for (const one of sections(seed, 84, gate - 1, 3)) add.call({ remove }, one);
    const { x, y, z } = entryOf(gate);
    // Which giant it is the dice say, so they are thrown a few times.
    for (let dice = 0; dice < 6; dice++) {
      const all = createFoes(createRng(seed + 10 * dice), KINDS);
      all.enter({ ...world, tallest: () => 9 }, () => USUAL_WAYS);
      for (let k = 0; k < 20 * 10; k++) {
        all.pass(1 / 10, { eye: { x, y: y + 1.63, z }, floor: y, look: { x: 0, y: 0, z: -1 } });
        const giants = all.foes.filter((foe) => foe.state === 'walking' && foe.hall !== undefined);
        expect(giants.length).toBeLessThanOrEqual(1);
        if (!giants[0] || waited.some((one) => one.startsWith(`${seed}/${dice} `))) continue;
        const [giant] = giants;
        waited.push(`${seed}/${dice} ${giant.height.toFixed(1)}`);
        expect(world.spots[giant.to].size).toBeGreaterThanOrEqual(sizeOf(giant, KINDS));
        expect(giant.at.z).toBeLessThan(startOf(seed, gate));
      }
    }
  }
  expect(waited.length, waited.join()).toBe(18);
  expect(Math.max(...waited.map((one) => Number(one.split(' ')[1])))).toBeGreaterThan(8);
}, 180_000);
