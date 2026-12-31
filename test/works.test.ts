import { describe, expect, it } from 'vitest';
import { planCastle, reachOf } from '../src/endless/castle';
import { boundsOf, layoutOf, startOf } from '../src/endless/layout';
import { createBridgeWorld } from '../src/endless/world';
import { stepsFrom } from '../src/maze/walking';
import { createRng } from '../src/rng';
import { createFoes, WORKS_TAKE } from '../src/vr/foes';
import { sections } from './endlessSections';

describe('a castle', () => {
  it('can seldom be crossed on the ground alone, though all of it can be got to, and has no room as wide as itself', () => {
    let [straight, many] = [0, 0];
    const width = 108;
    for (const parts of [1, 2, 3, 4]) for (const step of [-1, 0, 1]) for (let seed = 0; seed < 15; seed++) {
      const { rooms, edges, across, rows } = planCastle(createRng(seed * 77 + 3), width, step, parts);
      const all = reachOf(rooms, edges);
      const ground = reachOf(rooms, edges, (room, level) => level === room.base || !!room.stairs?.isMany);
      rooms.forEach((room, k) => {
        for (const level of [room.floor, ...room.galleries, ...room.floors]) expect(all.has(`${k} ${level}`)).toBe(true);
        expect(room.i1 - room.i0).toBeLessThan(across);
      });
      many++;
      if (rooms.some((room, k) => room.j1 === rows && ground.has(`${k} ${step}`))) straight++;
    }
    expect(straight / many).toBeLessThan(0.25);
  });
  it('sends mechs for as long as its machines work, also after whoever has left it, and none once they are destroyed', () => {
    const { add, remove, world } = createBridgeWorld(1);
    const [first] = boundsOf(1, 1);
    const { parts } = layoutOf(1).stretch(1);
    for (const one of sections(1, 60, first, parts + 1)) add.call({ remove }, one);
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
    run(inside, 60);
    expect(guardsOf(1)).toBe(0);
    // Its guards are gone, and still they come.
    const more = run(inside, 60);
    expect(more.came).toBeGreaterThan(12);
    expect(more.made).toBeGreaterThan(3);
    const out = standBy(startOf(1, first + parts) - 12);
    expect(run(out, 60).behind).toBeGreaterThan(2);
    works.filter(({ castle }) => castle === 1).forEach((one, k, all) => {
      for (let n = 1; n <= WORKS_TAKE; n++) expect(hitWorks(one)).toBe(n === WORKS_TAKE);
      expect(worksOf(1)).toBe(all.length - 1 - k);
    });
    expect(run(out, 40).behind).toBe(0);
    expect(run(inside, 40).made).toBe(0);
  }, 60000);
});
