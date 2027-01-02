import { describe, expect, it } from 'vitest';
import type { Solid } from '../src/maze/solid';
import { createWalking, type Place } from '../src/maze/walking';
import { fallFrom, glide, push, recoilOf, THROWS, upAndAhead } from '../src/vr/flight';
import { createLeap } from '../src/vr/leap';

describe('the triggers of a thunder jump', () => {
  const charged = (seconds: number) => {
    const leap = createLeap();
    leap.press(0, 9);
    leap.pass(0.05);
    expect(leap.press(1, 9)).toEqual({ kind: 'starts' });
    for (let at = 0; at < seconds - 1e-6; at += 0.05) leap.pass(0.05);
    return leap;
  };
  it('shoot as ever if only one is pulled', () => {
    const leap = createLeap();
    expect(leap.press(1, 9)).toBeUndefined();
    expect(leap.pass(0.1)).toBeUndefined();
    expect(leap.pass(0.1)).toEqual({ kind: 'shot', hand: 1, isHeld: true });
    leap.press(0, 9);
    expect(leap.release(0)).toEqual({ kind: 'shot', hand: 0, isHeld: false });
    expect(leap.isBusy()).toBe(false);
  });
  it('charge together, and push as both are let go', () => {
    const leap = charged(0.5);
    expect(leap.charge()).toBeCloseTo(0.5);
    expect(leap.release(1)).toBeUndefined();
    leap.pass(0.1);
    expect(leap.release(0)).toMatchObject({ kind: 'both', strength: expect.closeTo(0.5), byKey: false });
    expect(leap.isBusy()).toBe(false);
  });
  it('misfire if one is let go without the other, which keeps its half', () => {
    const leap = charged(1.2);
    leap.release(0);
    expect(leap.pass(0.25)).toEqual({ kind: 'one', hand: 0, strength: 1, isSecond: false });
    expect(leap.held()).toEqual([1]);
    leap.pass(0.3);
    expect(leap.release(1)).toEqual({ kind: 'one', hand: 1, strength: 1, isSecond: true });
  });
  it('do nothing if they are let go at once, or with too few bolts', () => {
    expect(charged(0.1).release(0)).toEqual({ kind: 'nothing' });
    const poor = createLeap();
    poor.press(0, 1);
    expect(poor.press(1, 1)).toEqual({ kind: 'poor' });
    expect(poor.isBusy()).toBe(false);
  });
  it('are not needed with a key', () => {
    const leap = createLeap();
    expect(leap.key(true, 2)).toEqual({ kind: 'starts' });
    for (let k = 0; k < 9; k++) leap.pass(0.05);
    expect(leap.pass(0.6)).toEqual({ kind: 'full' });
    expect(leap.key(false, 0)).toEqual({ kind: 'both', strength: 1, byKey: true });
  });
  it('pay back what came to nothing, but not half a jump', () => {
    const leap = charged(0.5);
    expect(leap.drop()).toBe(true);
    const half = charged(1);
    half.release(0);
    half.pass(0.3);
    expect(half.drop()).toBe(false);
  });
});

describe('whoever jumps', () => {
  const box = (x0: number, x1: number, z0: number, z1: number, y0: number, y1: number): Solid => ({ x0, x1, y0, y1, z0, z1 });
  const ground = box(-50, 50, -50, 50, -1, 0);
  const air = (...more: Solid[]) => createWalking(() => [ground, ...more]);
  const goes = (walking: ReturnType<typeof air>, way: Place, strength = 1, stick = { x: 0, z: 0 }, from: Place = { x: 0, y: 0, z: 0 }) => {
    const flight = fallFrom(from);
    push(flight, way, strength);
    let [place, top, time, landed] = [from, from.y, 0, false];
    while (!landed && time < 12) {
      ({ place, landed } = glide(flight, place, stick, 1 / 72, walking));
      top = Math.max(top, place.y);
      time += 1 / 72;
    }
    return { place, top, time, landed };
  };
  const UP = { x: 0, y: 1, z: 0 };
  it('goes twelve metres up, or as much of it as was charged, and comes down where they were', () => {
    const { top, place, landed } = goes(air(), UP);
    expect([top, place.x, place.y, landed]).toEqual([expect.closeTo(12, 0), 0, 0, true]);
    expect(goes(air(), UP, 0.5).top).toBeCloseTo(6, 0);
  });
  it('goes the other way from where the hands point, and weaker if they do not agree', () => {
    const { x, y } = recoilOf({ x: 0.6, y: -0.8, z: 0 }, { x: 0.6, y: -0.8, z: 0 });
    expect([x, y]).toEqual([expect.closeTo(-0.6), expect.closeTo(0.8)]);
    expect(goes(air(), { x, y, z: 0 }).place.x).toBeLessThan(-8);
    expect(Math.hypot(...Object.values(recoilOf({ x: 1, y: 0, z: 0 }, { x: -1, y: 0, z: 0 })))).toBeCloseTo(0);
  });
  it('goes up and a little forwards with a key, and can bend the way', () => {
    const { place } = goes(air(), upAndAhead({ x: 0, z: -1 }));
    expect(place.z).toBeLessThan(-6);
    expect(place.z).toBeGreaterThan(-16);
    expect(goes(air(), UP, 1, { x: 1, z: 0 }).place.x).toBeGreaterThan(7);
  });
  it('is stopped by walls and ceilings, and gets on what they fly over', () => {
    const wall = box(3, 4, -50, 50, 0, 30);
    const { place } = goes(air(wall), { x: 0.5, y: 0.8, z: 0 });
    expect(place.x).toBeLessThan(2.7);
    const under = goes(air(box(-50, 50, -50, 50, 6, 6.5)), UP);
    expect([under.top < 4.3, under.landed, under.place.y]).toEqual([true, true, 0]);
    const roof = goes(air(box(2, 20, -50, 50, 0, 7)), { x: 0.3, y: 0.95, z: 0 });
    expect(roof.place.y).toBe(7);
  });
  it('does not hang on an edge that they come down past', () => {
    const { landed, place } = goes(air(box(0.1, 20, -50, 50, 0, 7)), { x: 0, y: -0.1, z: 0 }, 1, { x: 0, z: 0 }, { x: 0, y: 7.5, z: 0 });
    expect([landed, place.y]).toEqual([true, 0]);
  });
  it('is saved by one that they let go as they fall', () => {
    const flight = fallFrom({ x: 0, y: 0, z: 0 });
    flight.pace.y = -12;
    push(flight, UP, 1);
    expect(flight.pace.y).toBeCloseTo(THROWS);
  });
});
