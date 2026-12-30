import { describe, expect, it } from 'vitest';
import { createRng } from '../src/rng';
import { createFoes, FALLS_APART, halfOf, hasRoom, MOST_FOES, type FoeKind, type Player } from '../src/vr/foes';
import { canSee, isSolid } from '../src/vr/plan';

const KINDS: FoeKind[] = [1, 1.25, 1.5, 1.85, 2.35].map((tall) => ({ tall, across: 0.85, muzzle: [0.2, 0.6, -0.3] }));
const at = (x: number, z: number, look = { x: 0, y: 0, z: -1 }, floor = 0): Player => ({ eye: { x, y: floor + 1.63, z }, floor, look });
const spots = [at(0, -8), at(0, 0), at(14, 3, { x: -1, y: 0, z: 0 }), at(0, -38, { x: 0, y: 0, z: 1 }), at(5, -30, { x: -1, y: 0, z: 0 }, 5), at(-3, 10)];

describe('the mechs', () => {
  it('come out of view, three at the most, none smaller than the player, and stay where there is room', () => {
    for (const [seed, player] of spots.entries()) {
      const { foes, pass } = createFoes(createRng(seed + 1), KINDS);
      const states = foes.map(({ state }) => state);
      let came = 0;
      for (let k = 0; k < 120 * 30; k++) {
        pass(1 / 30, player);
        foes.forEach((foe, i) => {
          if (foe.state === 'walking') {
            expect(hasRoom(foe.at.x, foe.at.z, halfOf(foe, KINDS)), `${player.eye.x} ${player.eye.z}: ${JSON.stringify(foe.at)}`).toBe(true);
            if (states[i] === 'none') {
              came++;
              const way = { x: foe.at.x - player.eye.x, z: foe.at.z - player.eye.z };
              const ahead = (way.x * player.look.x + way.z * player.look.z) / Math.hypot(way.x, way.z);
              const isHidden = !canSee(player.eye, { ...foe.at, y: foe.height / 2 });
              expect(ahead < Math.cos(1.2) || isHidden).toBe(true);
              expect(foe.height).toBeGreaterThan(1.74);
            }
          }
          states[i] = foe.state;
        });
        expect(foes.filter(({ state }) => state !== 'none').length).toBeLessThanOrEqual(MOST_FOES);
      }
      expect(came).toBe(MOST_FOES);
    }
  });

  it('walk up to the player, not too near, and hit them now and then', () => {
    for (const [seed, player] of spots.entries()) {
      const { foes, pass } = createFoes(createRng(seed + 20), KINDS);
      const told = new Map<string, number>();
      for (let k = 0; k < 150 * 30; k++) for (const { kind } of pass(1 / 30, player)) told.set(kind, (told.get(kind) ?? 0) + 1);
      const nearest = Math.min(...foes.filter(({ state }) => state === 'walking').map((foe) => Math.hypot(foe.at.x - player.eye.x, foe.at.z - player.eye.z)));
      expect(nearest).toBeGreaterThan(2);
      expect(nearest, `${player.eye.x} ${player.eye.z}`).toBeLessThan(11);
      expect(told.get('shoots') ?? 0, `${player.eye.x} ${player.eye.z}`).toBeGreaterThan(3);
      expect(told.get('hurts') ?? 0, `${player.eye.x} ${player.eye.z}`).toBeGreaterThan(0);
    }
  });

  it('break up when a bolt comes near them, and make room for another', () => {
    const player = at(0, 0);
    const { foes, pass, hitBy, breakUp } = createFoes(createRng(3), KINDS);
    while (!foes.some(({ state }) => state === 'walking')) pass(1 / 30, player);
    const foe = foes.find(({ state }) => state === 'walking')!;
    const way = { x: foe.at.x - player.eye.x, y: foe.height / 2 - player.eye.y, z: foe.at.z - player.eye.z };
    const long = Math.hypot(way.x, way.y, way.z);
    const unit = { x: way.x / long, y: way.y / long, z: way.z / long };
    expect(hitBy(player.eye, { x: -unit.x, y: -unit.y, z: -unit.z })).toBeUndefined();
    expect(hitBy(player.eye, unit)?.foe).toBe(foe);
    breakUp(foe, unit);
    expect(hitBy(player.eye, unit)?.foe).not.toBe(foe);
    pass(FALLS_APART + 0.1, player);
    expect(foe.state).toBe('none');
  });
});

describe('what stops a shot', () => {
  it('is the walls, the gallery and the floor, but not the air of the nave', () => {
    expect(isSolid(0, 2, -10)).toBe(false);
    expect(isSolid(0, 4.9, -40)).toBe(true);
    expect(isSolid(0, -0.1, 0)).toBe(true);
    expect(isSolid(9, 2, -20)).toBe(true);
    expect(canSee({ x: 0, y: 1.6, z: -20 }, { x: 15, y: 1.6, z: 0 })).toBe(false);
  });
});
