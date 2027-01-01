import { describe, expect, it } from 'vitest';
import type { World } from '../src/maze/walking';
import { createRng } from '../src/rng';
import { createChamber, kindOf } from '../src/vr/chamber';
import type { Foe } from '../src/vr/foes';
import { createSentries, lobTo, SENTRY_WAYS, type SentryActs } from '../src/vr/sentries';

const right = { x: 1, y: 0, z: 0 };
const at = (x: number, y: number, z: number) => ({ x, y, z });

describe('the gesture for a sentry', () => {
  it('tells the kind by the way that the hands go apart, as the player sees it', () => {
    expect([at(0.3, 0.05, 0.1), at(0.1, 0, -0.3), at(0, 0.3, 0.1)].map((apart) => kindOf(apart, right))).toEqual(['gatling', 'sniper', 'mortar']);
    // Looking along x, to the right is along z.
    expect(kindOf(at(0.3, 0, 0), at(0, 0, 1))).toBe('sniper');
    expect(kindOf(at(0, 0, 0.3), at(0, 0, 1))).toBe('gatling');
  });
  it('needs the points together and both triggers, and leaves all else to the shots', () => {
    const one = createChamber();
    expect(one.press(0, 0.5, 30)).toBeUndefined();
    expect(one.press(1, 0.5, 30)).toBeUndefined();
    expect(one.move(at(0.5, 0, 0), right)).toBeUndefined();
    expect([one.release(0, 0.5), one.release(1, 0.5)]).toEqual([undefined, undefined]);
    expect([one.press(0, 0.05, 30), one.press(1, 0.05, 30)]).toEqual(['waits', 'joined']);
    // Apart too little is nothing yet, and costs nothing.
    expect(one.move(at(0.2, 0, 0), right)).toBeUndefined();
    expect(one.move(at(0.3, 0, 0), right)).toBe('new');
    expect(one.move(at(0, 0.4, 0), right)).toBe('other');
    expect(one.kind()).toBe('mortar');
    expect(one.release(1, 0.4)).toBe('thrown');
    expect(one.release(0, 0.4)).toBeUndefined();
  });
  it('is taken back with the points together, and not begun with too few bolts', () => {
    const one = createChamber();
    one.press(0, 0.05, 5);
    one.press(1, 0.05, 5);
    one.move(at(0.3, 0, 0), right);
    expect(one.release(0, 0.05)).toBe('cancelled');
    one.release(1, 0.05);
    one.press(0, 0.05, 4);
    expect(one.press(1, 0.05, 4)).toBe('poor');
    expect([one.pick('sniper', 5), one.pick('mortar', 0), one.pick('mortar', 0)]).toEqual(['new', 'other', 'cancelled']);
    one.pick('sniper', 5);
    expect(one.drop()).toBe(true);
    expect(one.drop()).toBe(false);
  });
});

/** Flat ground, with a wall 4 m high across it at z = -10 if it is asked for. */
const ground = (hasWall = false): World => {
  const isSolid = (_x: number, y: number, z: number) => y < 0 || (hasWall && y < 4 && Math.abs(z + 10) < 0.5);
  return {
    spots: [], isSolid, isUnderSky: () => true, comesHere: () => true, walkBy: (from: object) => from,
    canSee: (a: { y: number }, b: { y: number }) => !hasWall || Math.min(a.y, b.y) > 4, strikes: () => undefined,
  } as unknown as World;
};
const foeAt = (x: number, z: number) => ({ kind: 0, state: 'walking', at: at(x, 0, z), hop: 0, height: 1.8 }) as unknown as Foe;
function stand(kind: 'gatling' | 'sniper' | 'mortar', foes: Foe[], world: World, seconds: number) {
  const did = { shots: [] as number[], lobs: 0, bursts: [] as { x: number; y: number; z: number }[], lost: 0 };
  const acts: SentryActs = {
    shoots: (_, way) => did.shots.push(Math.hypot(way.x, way.y, way.z)), lobs: () => { did.lobs++; }, bursts: (place) => did.bursts.push(place),
    rings: () => {}, lands: () => {}, lost: () => { did.lost++; },
  };
  const all = createSentries(createRng(3), acts);
  all.throwOne(kind, at(0, 1.3, 0), at(0, 1, 0), at(0, 0, 1), 0.3);
  for (let k = 0; k < seconds * 72; k++) all.pass(1 / 72, foes, world);
  return { ...did, all };
}

describe('a sentry', () => {
  it('floats as high as a head where it lands', () => {
    const { all } = stand('sniper', [], ground(), 4);
    expect(all.sentries[0].isSet).toBe(true);
    expect(all.placeOf(all.sentries[0]).y).toBeCloseTo(1.7, 1);
  });
  it('shoots as fast and as far as its kind does, and not through walls', () => {
    const [near, far] = [foeAt(3, -20), foeAt(0, -150)];
    const gatling = stand('gatling', [near], ground(), 10).shots.length;
    expect(gatling).toBeGreaterThan(38);
    expect(gatling).toBeLessThan(51);
    expect(stand('gatling', [far], ground(), 10).shots).toHaveLength(0);
    // It faces the other way at first, and turns slowly.
    const sniper = stand('sniper', [far], ground(), 20).shots.length;
    expect(sniper).toBeGreaterThanOrEqual(3);
    expect(sniper).toBeLessThanOrEqual(5);
    for (const kind of ['gatling', 'sniper'] as const) expect(stand(kind, [near], ground(true), 6).shots).toHaveLength(0);
  });
  it('lobs orbs over a wall, that come down where the mech is', () => {
    const { bursts } = stand('mortar', [foeAt(3, -60)], ground(true), 16);
    expect(bursts.length).toBeGreaterThan(3);
    for (const { x, z } of bursts) expect(Math.hypot(x - 3, z + 60)).toBeLessThan(5);
    const way = lobTo(at(0, 2, 0), at(30, 5, 40))!;
    expect(way.y / Math.hypot(way.x, way.z)).toBeCloseTo(1);
    expect(SENTRY_WAYS.mortar.range).toBeGreaterThan(100);
  });
  it('makes room for another', () => {
    const { all } = stand('sniper', [], ground(), 1);
    all.throwOne('mortar', at(0, 1, 0), at(0, 0, 0), at(0, 0, 1), 0.3);
    for (let k = 0; k < 72 * 4; k++) all.pass(1 / 72, [], ground());
    const [a, b] = all.sentries;
    expect(Math.hypot(a.at.x - b.at.x, a.at.z - b.at.z)).toBeGreaterThan(1.9);
  });
  it('is given back when it falls for ever', () => {
    const pit = { ...ground(), isSolid: () => false } as unknown as World;
    const { lost, all } = stand('gatling', [], pit, 7);
    expect([lost, all.sentries.length]).toEqual([1, 0]);
  });
});
