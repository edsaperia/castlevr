import { describe, expect, it } from 'vitest';
import { scrollsOf } from '../src/endless/rotunda';
import { partOf, setWidth } from '../src/endless/layout';
import { stepsFrom } from '../src/maze/walking';
import { createRng } from '../src/rng';
import { anyShape, colFrom, COLS, footOf, inPlace, landing, ROWS, SHAPES, strengths, systemOf, SYSTEMS, topOf, type Rune } from '../src/vr/runes';
import { noStrokes, SIGNS, spell, write } from '../src/vr/signs';
import { sections } from './endlessSections';

const nameOf = (col: number) => SYSTEMS[systemOf(col)].name;

describe('the ring of runes', () => {
  it('has every way round of its pieces, with a sign of its own for each of their places', () => {
    expect(SHAPES).toHaveLength(19);
    expect(new Set(SHAPES.flatMap(({ signs }) => signs)).size).toBe(SIGNS.length);
    for (const { cells, broad, deep } of SHAPES) expect(broad * deep).toBeGreaterThanOrEqual(cells.length);
  });
  it('fills up without two runes in one place, and nothing that is there ever moves', () => {
    const rng = createRng(3);
    for (let game = 0; game < 40; game++) {
      const runes: Rune[] = [];
      for (let k = 0; k < 60; k++) {
        const shape = anyShape(rng);
        const col = footOf(shape, Math.floor(rng() * COLS) - 9);
        const row = landing(runes, shape, col);
        if (row === undefined) continue;
        for (const [n, [a, b]] of SHAPES[shape].cells.entries()) {
          const at = { col: (col + a) % COLS, row: row + b };
          expect(at.row).toBeLessThan(ROWS);
          expect(inPlace(runes, at.col, at.row)).toBeUndefined();
          runes.push({ id: runes.length, sign: SHAPES[shape].signs[n], ...at });
        }
      }
      expect(strengths(runes).flat().reduce((sum, one) => sum + one, 0)).toBe(runes.length);
      expect(Math.max(...strengths(runes).flat())).toBeLessThanOrEqual(3);
    }
  });
  it('has ahead at the bottom, behind at the top, and left and right at the sides', () => {
    expect(colFrom(0, 0)).toBe(9);
    expect(colFrom(Math.PI, 0)).toBe(0);
    expect([nameOf(colFrom(0, 0)), nameOf(colFrom(Math.PI, 0))]).toEqual(['MOTION', 'STRIKE']);
    expect(['SHIELD', 'POWER']).toContain(nameOf(colFrom(Math.PI / 2, 0)));
    expect(['SENTRY', 'SENSES']).toContain(nameOf(colFrom(-Math.PI / 2, 0)));
    // What has docked ahead is hit from ahead, however far the wheel had been turned.
    for (let turned = -20; turned < 20; turned++) expect(colFrom(0, turned)).toBe(footOf(SHAPES.length - 1, turned));
  });
  it('loses the furthest rune on the side of a hit, and a gap lets it through', () => {
    const runes: Rune[] = [0, 2].map((row) => ({ id: row, col: 9, row, sign: 0 }));
    expect(topOf(runes, 9)?.row).toBe(2);
    expect(topOf(runes, 8)).toBeUndefined();
  });
  it('has three texts for each row', () => {
    for (const { rows } of SYSTEMS) for (const { says } of rows) expect(new Set(says).size).toBe(3);
  });
  it('writes only level, upright and slanting strokes of 45 degrees, all in a square', () => {
    for (const line of [...SIGNS.flat(), ...SYSTEMS.flatMap(({ name }) => spell(name))]) for (let k = 1; k < line.length; k++) {
      const [dx, dy] = [line[k][0] - line[k - 1][0], line[k][1] - line[k - 1][1]].map(Math.abs);
      expect(Math.min(dx, dy, Math.abs(dx - dy))).toBeLessThan(1e-9);
    }
    for (const sign of SIGNS) for (const [x, y] of sign.flat()) expect(Math.max(Math.abs(x), Math.abs(y))).toBeLessThanOrEqual(0.5);
    const strokes = noStrokes();
    write(strokes, 0, SIGNS[0]);
    expect(Math.max(...strokes.faces, ...strokes.blooms, ...strokes.sides)).toBeLessThan(strokes.slot.length);
    expect(strokes.at.every(Number.isFinite)).toBe(true);
  });
});

describe('the rotunda', () => {
  it('is where it starts, as long as the bridge is broad, with three scrolls that one can walk to from its middle', () => {
    for (const width of [84, 108, 120]) {
      setWidth(width);
      expect(partOf(1, 0)).toMatchObject({ theme: 'rotunda', long: width, far: 0 });
      const [{ spots, treasures, solids }] = sections(1, width, 0, 1);
      expect(treasures).toEqual(scrollsOf(width));
      const nearest = (x: number, z: number) => spots.reduce((best, one, k) => (Math.hypot(one.x - x, one.z - z) < Math.hypot(spots[best].x - x, spots[best].z - z) ? k : best), 0);
      const steps = stepsFrom(spots, nearest(0, -width / 2), 0);
      for (const { x, z } of treasures) expect(steps[nearest(x, z)]).toBeGreaterThan(5);
      // It goes on ahead from side to side, and the corners behind are not there.
      const ahead = spots.filter(({ z, size }, k) => z < -width + 2 && size >= 0 && steps[k] > 0);
      expect(Math.max(...ahead.map(({ x }) => x)) - Math.min(...ahead.map(({ x }) => x))).toBeGreaterThan(width - 8);
      expect(spots.some(({ x, z }) => Math.hypot(x, z + width / 2) > width / 2 + 0.5 && z > -width / 2)).toBe(false);
      expect(solids.length).toBeLessThan(120);
    }
  });
});

describe('the hands on the ring', () => {
  it('turn it only with both of them, each on a stroke of its own, and until one lets go', async () => {
    const THREE = await import('three');
    const { createRing } = await import('../src/vr/ring');
    const stand = new THREE.Group();
    const none = () => {};
    const ring = createRing({ stand, tell: none, buzz: none, glows: { mesh: new THREE.Mesh(), begin: none, add: none, end: none }, sounds: { play: () => none } as never });
    const head = { at: new THREE.Vector3(0, 1.6, 0), way: new THREE.Quaternion() };
    const pointers = [0, 1].map((k) => { const one = new THREE.Object3D(); one.position.set(k ? 0.2 : -0.2, 1.1, -0.15); stand.add(one); return one; });
    /** Points a hand at the strokes, so far round from the top and clockwise. */
    const point = (k: number, angle: number) => {
      const to = ring.object.localToWorld(new THREE.Vector3(Math.sin(angle) * 0.44, Math.cos(angle) * 0.44, -0.02));
      pointers[k].lookAt(to.sub(pointers[k].position).negate().add(pointers[k].position));
      pointers[k].updateMatrixWorld(true);
    };
    const pass = (seconds = 0.3) => { for (let t = 0; t < seconds; t += 1 / 72) ring.draw(1 / 72, { head, pointers, isInHeadset: true, isOn: true }); };
    const [right, left] = [Math.PI / 2, -Math.PI / 2];
    pass();
    point(0, left); point(1, left); pass();
    expect([ring.press(0), ring.press(1)]).toEqual([false, false]);
    point(1, right + 0.35); pass();
    expect([ring.press(0), ring.press(1)]).toEqual([false, false]);
    point(1, right); pass();
    expect([ring.press(0), ring.press(1)]).toEqual([true, true]);
    for (let k = 1; k <= 40; k++) { point(0, left + k * 0.0175); point(1, right + k * 0.0175); pass(1 / 72); }
    expect(ring.release(0)).toBe(true);
    expect(ring.turned()).toBe(2);
    point(1, right + 1.4); pass();
    expect(ring.turned()).toBe(2);
    expect([ring.release(1), ring.release(1)]).toEqual([true, false]);
    // One stands in it: its bottom is before one, its top behind, and it is not much under or over the navel.
    const [bottom, top] = [-1, 1].map((up) => ring.object.localToWorld(new THREE.Vector3(0, up * 0.52, 0)));
    expect(bottom.z).toBeLessThan(-0.4);
    expect(top.z).toBeGreaterThan(0.4);
    for (const { y } of [bottom, top]) expect(Math.abs(y - 1)).toBeLessThan(0.25);
  });
});

describe('waking', () => {
  it('goes from dark to light once, by one stroke that comes and goes and never flickers', async () => {
    const { sleepAt, strokeAt } = await import('../src/endless/awakening');
    const times = Array.from({ length: 300 }, (_, k) => k / 60);
    const turns = (of: (t: number) => number) => times.slice(2).filter((t) => (of(t) - of(t - 1 / 60)) * (of(t - 1 / 60) - of(t - 2 / 60)) < -1e-12).length;
    expect([sleepAt(0), sleepAt(5)]).toEqual([1, 0]);
    expect(times.slice(1).every((t, k) => sleepAt(t) <= sleepAt(times[k]))).toBe(true);
    expect(turns(strokeAt)).toBe(0);
    expect([strokeAt(0), strokeAt(0.3), strokeAt(5)]).toEqual([0, 1, 0]);
  });
});
