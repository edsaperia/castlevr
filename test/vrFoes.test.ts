import { describe, expect, it } from 'vitest';
import { canSee, SPOTS, standAt } from '../src/maze/space';
import { FACTIONS } from '../src/endless/factions';
import { LABYRINTH } from '../src/maze/space';
import { createRng } from '../src/rng';
import { createFoes, FALLS_APART, SPINS, USUAL_WAYS, type FoeKind, type Player } from '../src/vr/foes';
import { createLoot, PIECES } from '../src/vr/loot';

const KINDS: FoeKind[] = [1, 1.25, 1.5, 1.85, 2.35].map((tall, k) => ({ tall, across: 0.7, muzzle: [0.2, 0.6, -0.3], gun: k % 2 ? 'minigun' : 'shells' }));
const at = (x: number, z: number, floor = 0, look = { x: 0, y: 0, z: -1 }): Player => ({ eye: { x, y: floor + 1.63, z }, floor, look });
/** In the church, the fountain court, the red forest, the great hall, on the west cloister's roof, on a high bridge, and in the ruin. */
const spots = [at(0, -8), at(-12, -66), at(-48, -66), at(0, 42), at(-36, -24, 6), at(-24, -24, 12), at(48, 42)];
const TIME = 1 / 30;

const { most: MOST_FOES } = USUAL_WAYS;

describe('the mechs', () => {
  it('come out of view, three at the most, none smaller than the player, and stay where they can stand', () => {
    for (const [seed, player] of spots.entries()) {
      const { foes, pass } = createFoes(createRng(seed + 1), KINDS);
      let states = foes.map(({ state }) => state);
      let came = 0;
      for (let k = 0; k < 60 / TIME; k++) {
        pass(TIME, player);
        foes.forEach((foe, i) => {
          if (foe.state !== 'walking') return;
          if (k % 15 === 0) expect(standAt(foe.at.x, foe.at.z, foe.at.y, 0.3), `${seed} ${JSON.stringify(foe.at)}`).toBeDefined();
          if (states[i] !== 'none') return;
          came++;
          const way = { x: foe.at.x - player.eye.x, z: foe.at.z - player.eye.z };
          const ahead = (way.x * player.look.x + way.z * player.look.z) / Math.hypot(way.x, way.z);
          expect(ahead < Math.cos(1.2) || !canSee(player.eye, { ...foe.at, y: foe.at.y + foe.height / 2 })).toBe(true);
          expect(foe.height).toBeGreaterThan(1.74);
        });
        states = foes.map(({ state }) => state);
        expect(foes.filter(({ state }) => state !== 'none').length).toBeLessThanOrEqual(MOST_FOES);
      }
      expect(came, `${seed}`).toBeGreaterThanOrEqual(MOST_FOES);
    }
  });

  it('find the player, shoot at them, and hit one who stands still', () => {
    for (const [seed, player] of spots.entries()) {
      // Now and then one that lobs shells has no luck for minutes, and so there are several goes.
      const told = new Map<string, number>();
      for (const go of [0, 1, 2]) {
        const { pass } = createFoes(createRng(seed + 20 + 50 * go), KINDS);
        for (let k = 0; k < 60 / TIME; k++) for (const { kind } of pass(TIME, player)) told.set(kind, (told.get(kind) ?? 0) + 1);
      }
      expect((told.get('shoots') ?? 0) + (told.get('spins') ?? 0), `${seed}`).toBeGreaterThan(3);
      expect(told.get('hurts') ?? 0, `${seed}`).toBeGreaterThan(0);
    }
  });

  it.each(FACTIONS)('fight in the way of the $name: they find the player, shoot, hit one who stands still, and keep to their numbers', ({ ways }) => {
    const [told, guns] = [new Map<string, number>(), new Set<string>()];
    let most = 0;
    const isDone = () => most === (ways.most ?? MOST_FOES) && told.has('hurts') && (!ways.gun || guns.has(ways.gun));
    for (let seed = 1; seed <= 3 && !isDone(); seed++) {
      const all = createFoes(createRng(seed), [...KINDS, ...KINDS.slice(0, 3)]);
      all.enter(LABYRINTH, () => ways);
      for (let k = 0; k < 90 / TIME; k++) {
        for (const { kind } of all.pass(TIME, spots[1])) told.set(kind, (told.get(kind) ?? 0) + 1);
        for (const { kind } of all.shots) guns.add(kind);
        most = Math.max(most, all.foes.filter(({ state }) => state !== 'none').length);
        expect(all.shots.length).toBeLessThan(120);
      }
    }
    expect(most).toBe(ways.most ?? MOST_FOES);
    expect(told.get('hurts') ?? 0).toBeGreaterThan(0);
    if (ways.gun) expect(guns).toContain(ways.gun);
  });

  it('miss one who keeps on the move, with a lance', () => {
    const player = at(0, -8);
    const all = createFoes(createRng(5), KINDS);
    const { foes, pass } = all;
    all.enter(LABYRINTH, () => ({ gun: 'lance' }));
    pass(TIME, player);
    const spot = SPOTS.findIndex(({ x, y, z }) => x === 0 && y === 0 && z === -19.5);
    Object.assign(foes[0], { ways: { ...USUAL_WAYS, gun: 'lance' }, state: 'walking', at: { ...SPOTS[spot] }, from: spot, to: spot, height: 1.75, reload: 1.8, turn: Math.atan2(0, -11.5) });
    const told: string[] = [];
    for (let k = 1; k < 2.6 / TIME; k++) told.push(...pass(TIME, { ...player, eye: { ...player.eye, x: Math.min(5, k * TIME * 2.4) } }).map(({ kind }) => kind));
    expect(told).toContain('shoots');
    expect(told).not.toContain('hurts');
  });

  it('back away from whoever comes near them', () => {
    const player = at(0, -8);
    const { foes, pass } = createFoes(createRng(5), KINDS);
    pass(TIME, player);
    const foe = foes[0];
    const spot = SPOTS.findIndex(({ x, y, z }) => x === 0 && y === 0 && z === -13.5);
    Object.assign(foe, { state: 'walking', at: { ...SPOTS[spot] }, from: spot, to: spot, height: 1.75, reload: 99 });
    let walkedBack = 0;
    for (let k = 0; k < 8 / TIME; k++) {
      const before = foe.walked;
      pass(TIME, player);
      if (foe.walked < before) walkedBack++;
    }
    expect(Math.hypot(foe.at.x, foe.at.z + 8)).toBeGreaterThan(8);
    expect(walkedBack).toBeGreaterThan(100);
  });

  it('spin a minigun up before it fires, and one who runs round it is not hit', () => {
    const player = at(0, -8);
    const { foes, shots, pass } = createFoes(createRng(5), KINDS);
    pass(TIME, player);
    const spot = SPOTS.findIndex(({ x, y, z }) => x === 0 && y === 0 && z === -19.5);
    const turn = Math.atan2(0, -11.5);
    Object.assign(foes[1], { state: 'walking', at: { ...SPOTS[spot] }, from: spot, to: spot, height: 2.2, reload: 0, turn });
    let first = 0;
    let hurts = 0;
    for (let k = 1; k < 4.5 / TIME; k++) {
      // They set off as they hear it spin, at the pace of the stick.
      const run = Math.max(0, k * TIME - 1) * 3.5;
      const told = pass(TIME, { ...player, eye: { ...player.eye, x: Math.min(run, 14), z: -8 + Math.min(run, 9) } });
      if (!first && shots.some(({ kind }) => kind === 'bullet')) first = k * TIME;
      hurts += told.filter(({ kind }) => kind === 'hurts').length;
    }
    expect(first).toBeGreaterThan(SPINS - 0.1);
    expect(hurts).toBe(0);
  });

  it('are gone, with their shots, when they are switched off', () => {
    const player = at(0, -8);
    const { foes, shots, pass, clear } = createFoes(createRng(9), KINDS);
    for (let k = 0; k < 6000 && !shots.length; k++) pass(TIME, player);
    expect(shots.length).toBeGreaterThan(0);
    clear();
    expect(shots).toHaveLength(0);
    expect(foes.every(({ state }) => state === 'none')).toBe(true);
  });

  it('break up when a bolt comes near them, and make room for another', () => {
    const player = at(0, 0);
    const { foes, pass, hitBy, breakUp } = createFoes(createRng(3), KINDS);
    while (!foes.some(({ state }) => state === 'walking')) pass(TIME, player);
    const foe = foes.find(({ state }) => state === 'walking')!;
    const way = { x: foe.at.x - player.eye.x, y: foe.at.y + foe.height / 2 - player.eye.y, z: foe.at.z - player.eye.z };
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

describe('the loot', () => {
  it('is always so many pieces, and another comes for each that is found', () => {
    const start = { x: 0, y: 0, z: -9 };
    const loot = createLoot(createRng(4), 30, start);
    expect(loot.pass(0.1, start)).toBeUndefined();
    for (let k = 1; k < 40; k++) {
      expect(loot.pieces).toHaveLength(PIECES);
      expect(new Set(loot.pieces.map(({ kind }) => kind)).size).toBe(PIECES);
      const piece = loot.pieces[k % PIECES];
      expect(loot.pass(0.1, { ...piece.at, x: piece.at.x + 1 })).toBe(piece);
      expect(loot.found()).toBe(k);
      loot.pass(0.1, piece.at);
    }
  });
});
