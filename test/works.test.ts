import { describe, expect, it } from 'vitest';
import { boundsOf, layoutOf, startOf } from '../src/endless/layout';
import { createBridgeWorld } from '../src/endless/world';
import { stepsFrom } from '../src/maze/walking';
import { createRng } from '../src/rng';
import { createFoes, WORKS_TAKE } from '../src/vr/foes';
import { sections } from './endlessSections';

describe('a castle', () => {
  it('sends mechs for as long as its machines work, also after whoever has left it, and none once they are destroyed', () => {
    const { add, remove, world } = createBridgeWorld(1);
    const [first] = boundsOf(1, 1);
    const { parts } = layoutOf(1).stretch(1);
    for (const one of sections(1, 84, first, parts + 1)) add.call({ remove }, one);
    const works = world.works!();
    expect(works.length).toBeGreaterThan(0);
    // Whatever one makes finds its way out.
    for (const { most, mouth } of works) expect(world.spots[mouth].size).toBeGreaterThanOrEqual(most);
    expect(Math.max(...works.map(({ most }) => most))).toBeGreaterThanOrEqual(0);
    const kinds = [1, 1.25, 1.35, 1, 1.25, 1.35].map((tall) => ({ tall, across: 0.7, muzzle: [0.2, 0.6, -0.3], gun: 'shells' as const }));
    const { foes, pass, guardsOf, breakUp, hitWorks, worksOf, takeMade } = createFoes(createRng(3), kinds, world);
    const standBy = (z: number) => {
      const steps = stepsFrom(world.spots, works[0].mouth, 0);
      const spot = world.spots.filter((one, k) => Math.abs(one.z - z) < 1 && steps[k] > 0 && one.size >= 0).sort((a, b) => Math.abs(a.x) - Math.abs(b.x))[0];
      return { eye: { x: spot.x, y: spot.y + 1.6, z: spot.z }, floor: spot.y, look: { x: 0, y: 0, z: -1 } };
    };
    /** Breaks all that come, and counts those that are no guards. */
    const run = (player: ReturnType<typeof standBy>, seconds: number) => {
      let [came, behind, made] = [0, 0, 0];
      for (let k = 0; k < seconds * 20; k++) {
        pass(1 / 20, player);
        if (takeMade()) made++;
        for (const foe of foes) if (foe.state === 'walking') {
          if (foe.castle === undefined && foe.hall === undefined) { came++; if (foe.isHunting) { behind++; expect(foe.at.z).toBeGreaterThan(player.eye.z); } }
          breakUp(foe, { x: 0, y: 0, z: 1 });
        }
      }
      return { came, behind, made };
    };
    const inside = standBy(startOf(1, first) - 20);
    // Left alone they come to a number, and then no more do until some are gone.
    let most = 0;
    for (let k = 0; k < 90 * 20; k++) {
      pass(1 / 20, { ...inside, eye: { ...inside.eye, y: 500 } });
      while (takeMade());
      for (const one of works) most = Math.max(most, foes.filter(({ state, made }) => state !== 'none' && made === one.key).length);
    }
    expect(most).toBeGreaterThan(0);
    expect(most).toBeLessThanOrEqual(3);
    // Deep in there they come from behind too, and are not lost at once.
    const deep = standBy(startOf(1, first + parts) + 14);
    for (let k = 0; k < 40 * 20; k++) pass(1 / 20, deep);
    expect(foes.some(({ state, made, at }) => state === 'walking' && made !== undefined && at.z > deep.eye.z)).toBe(true);
    while (takeMade());
    for (const foe of foes) if (foe.state === 'walking') breakUp(foe, { x: 0, y: 0, z: 1 });
    run(inside, 90);
    expect(guardsOf(1)).toBe(0);
    // Its guards are gone, and still they come.
    const more = run(inside, 60);
    expect(more.came).toBeGreaterThan(12);
    expect(more.made).toBeGreaterThan(3);
    const out = standBy(startOf(1, first + parts) - 12);
    expect(run(out, 180).behind).toBeGreaterThan(4);
    works.filter(({ castle }) => castle === 1).forEach((one, k, all) => {
      for (let n = 1; n <= WORKS_TAKE; n++) expect(hitWorks(one)).toBe(n === WORKS_TAKE);
      expect(worksOf(1)).toBe(all.length - 1 - k);
    });
    expect(run(out, 40).behind).toBe(0);
    expect(run(inside, 40).made).toBe(0);
  }, 180_000);
});
