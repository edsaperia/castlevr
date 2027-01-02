import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { createStunt, trickOf } from '../src/vr/stunt';

const STEP = 1 / 60;
const open = { isSolid: (_x: number, y: number) => y < 0, canSee: () => true };

describe('a lopsided jump', () => {
  it('has names for what was done', () => {
    expect(trickOf(0.3, false)).toBeUndefined();
    expect(trickOf(0.9, false)).toBe('Corkscrew!');
    expect(trickOf(2.1, false)).toBe('Double corkscrew!');
    expect(trickOf(0.2, true)).toBe('Switchback!');
    expect(trickOf(1.2, true)).toBe('Corkscrew switchback!');
  });

  it('spins for as long as it is not saved, and then comes upright', () => {
    for (const side of [-1, 1]) {
      const stunt = createStunt(() => open);
      stunt.start(side, { x: 0, y: 0.8, z: -0.6 }, 1, 0.4, { x: 0, y: 1.6, z: 0 });
      let least = 1;
      for (let t = 0; t < 1.2; t += STEP) {
        stunt.pass({ x: 0, y: 5, z: 0 }, { x: 0, y: 1, z: -2 }, 0.4, false, STEP);
        least = Math.min(least, stunt.uprightness());
      }
      expect(stunt.turns()).toBeGreaterThan(1);
      expect(least).toBeLessThan(0);
      stunt.save();
      for (let t = 0; t < 1.5; t += STEP) stunt.pass({ x: 0, y: 5, z: 0 }, { x: 0, y: 1, z: -2 }, 0.4, false, STEP);
      expect(stunt.uprightness()).toBeGreaterThan(0.98);
    }
  });

  it('comes to rest after a fall and always gets up again', () => {
    for (const isStill of [true, false]) {
      const stunt = createStunt(() => open);
      stunt.start(1, { x: 0.3, y: 0.8, z: -0.6 }, 0.5, 0, { x: 0, y: 1.6, z: 0 });
      stunt.pass({ x: 0, y: 1, z: 0 }, { x: 0, y: 1, z: -2 }, 0, false, STEP);
      stunt.drop();
      let t = 0;
      while (!stunt.pass({ x: 0, y: 0, z: 0 }, isStill ? undefined : { x: 4, y: 0, z: 0 }, 0, true, STEP).isOver && t < 10) t += STEP;
      expect(t).toBeLessThan(4);
      expect(stunt.uprightness()).toBeGreaterThan(0.95);
    }
  });

  it('bounces lower each time, until it lies', () => {
    const stunt = createStunt(() => open);
    stunt.start(1, { x: 0, y: 1, z: 0 }, 1, 0, { x: 0, y: 1.6, z: 0 });
    const pace = { x: 6, y: -12, z: 0 };
    expect(stunt.bounce(pace)).toBe(true);
    expect(pace.y).toBeGreaterThan(0);
    expect(pace.y).toBeLessThan(6);
    pace.y = -1;
    expect(stunt.bounce(pace)).toBe(false);
    expect(pace.y).toBe(0);
  });

  it('is never watched from within a wall', () => {
    // A wall 1.5 m behind them, and a low ceiling.
    const shut = { isSolid: (_x: number, y: number, z: number, room = 0) => y < room || y > 2.6 - room || z > 1.5 - room, canSee: () => true };
    const stunt = createStunt(() => shut);
    stunt.start(-1, { x: 0, y: 0.5, z: -0.8 }, 1, 0, { x: 0, y: 1.6, z: 0 });
    for (let t = 0; t < 3; t += STEP) {
      stunt.pass({ x: 0, y: 0.2, z: -t }, { x: 0, y: 0, z: -1 }, 0, false, STEP);
      const { x, y, z } = stunt.view();
      expect(shut.isSolid(x, y, z, 0.1)).toBe(false);
    }
    expect(stunt.view().distanceTo(new THREE.Vector3(0, 1, -3))).toBeGreaterThan(1.2);
  });
});
