// The great magic circle on the floor of the rotunda: rings, stars and triangles and nothing written, with the three scrolls at the corners of
// the triangle that all the rest is drawn about.
import * as THREE from 'three';
import { metres } from '../scale';
import { createInk, createSheet, heatTo } from '../vr/ink';
import { noStrokes, write, type Line } from '../vr/signs';
import { SCROLLS_AT } from './rotunda';

/** How many teeth there are round its rim, and little circles within them. */
const [TEETH, BEADS] = [36, 18];

/** For a floor so broad, in metres, about its middle. */
export function createMagicCircle(width: number) {
  const reach = width / 2 - 9;
  const on = (angle: number, radius: number) => ({ x: radius * Math.sin(angle), y: radius * Math.cos(angle) });
  const all = noStrokes();
  const line = (slot: number, points: Line, broad: number) => write(all, slot, [points], { pen: { across: broad / 2, up: broad / 2 }, back: 0 });
  /** A ring as a band of short pieces. */
  const ring = (slot: number, middle: { x: number; y: number }, radius: number, broad: number) => {
    const many = Math.max(28, Math.round(radius * 5));
    const first = all.slot.length;
    for (let k = 0; k < many; k++) {
      const angle = (k / many) * 2 * Math.PI;
      const [x, y] = [Math.sin(angle), Math.cos(angle)];
      // Its bloom, its edges, and its bloom again.
      for (const [off, edge, way] of [[-broad, 1, -1], [-broad / 2, 0, -1], [broad / 2, 0, 1], [broad, 1, 1]]) {
        all.at.push(middle.x + (radius + off) * x, middle.y + (radius + off) * y, 0);
        all.edge.push(edge, x * way, y * way, 1);
        all.slot.push(slot);
      }
      const [a, b] = [first + k * 4, first + ((k + 1) % many) * 4];
      for (const n of [0, 1, 2]) (n === 1 ? all.faces : all.blooms).push(a + n, b + n, b + n + 1, a + n, b + n + 1, a + n + 1);
    }
  };
  const centre = { x: 0, y: 0 };
  const turns = (many: number, turn = 0) => Array.from({ length: many }, (_, k) => turn + (k / many) * 2 * Math.PI);
  /** From one place to another, but for so much at each end. */
  const join = (slot: number, from: { x: number; y: number }, to: { x: number; y: number }, broad: number, off = 0) => {
    const long = Math.hypot(to.x - from.x, to.y - from.y);
    const [dx, dy] = [((to.x - from.x) / long) * off, ((to.y - from.y) / long) * off];
    line(slot, [[from.x + dx, from.y + dy], [to.x - dx, to.y - dy]], broad);
  };
  /** A star of so many points, each joined to the one `step` further on. */
  const star = (slot: number, many: number, step: number, radius: number, broad: number, { turn = 0, off = 0 } = {}) => {
    const points = turns(many, turn).map((angle) => on(angle, radius));
    points.forEach((from, k) => join(slot, from, points[(k + step) % many], broad, off));
  };
  // The rim, with a row of teeth in it.
  ring(0, centre, reach, 0.24);
  ring(0, centre, reach - 0.7, 0.1);
  ring(0, centre, reach - 3.4, 0.14);
  for (const angle of turns(TEETH)) {
    const tip = on(angle, reach - 0.8);
    for (const side of [-1, 1]) join(1, on(angle + (side * Math.PI) / TEETH, reach - 3.3), tip, 0.1);
  }
  // A chain of little circles, and the star that it holds.
  const chain = reach - 5.6;
  for (const angle of turns(BEADS)) ring(1, on(angle, chain), 1.1, 0.1);
  for (const angle of turns(BEADS, Math.PI / BEADS)) ring(1, on(angle, chain), 0.35, 0.1);
  const inner = reach - 7.8;
  ring(0, centre, inner, 0.14);
  star(0, 9, 4, inner, 0.1);
  // Two triangles through each other: one has the scrolls at its corners, and both are in one ring.
  const far = (width / 2) * SCROLLS_AT;
  const SEAT = 3.2;
  const seats = turns(3).map((angle) => on(angle, far));
  star(3, 3, 1, far, 0.16, { off: SEAT });
  star(1, 3, 1, far, 0.1, { turn: Math.PI / 3 });
  // That ring stops at the circles of the scrolls.
  const gap = 2 * Math.asin(SEAT / 2 / far);
  for (const from of turns(3)) {
    const steps = 30;
    const arc = Array.from({ length: steps + 1 }, (_, k) => on(from + gap + (k / steps) * ((2 * Math.PI) / 3 - 2 * gap), far));
    for (let k = 0; k < steps; k++) join(1, arc[k], arc[k + 1], 0.12);
  }
  seats.forEach((at, n) => {
    ring(3, at, SEAT, 0.18);
    ring(3, at, SEAT - 0.5, 0.08);
    const corners = (many: number, radius: number, turn: number) => turns(many, turn).map((angle) => { const to = on(angle, radius); return { x: at.x + to.x, y: at.y + to.y }; });
    const turn = (n * 2 * Math.PI) / 3;
    for (const points of [corners(3, SEAT - 0.5, turn), corners(3, SEAT - 0.5, turn + Math.PI)]) points.forEach((from, k) => join(3, from, points[(k + 1) % 3], 0.1));
    // A ray out to the ring beyond, and one in to the middle.
    const [way, out] = [on(turn, 1), inner];
    join(3, { x: way.x * (far + SEAT), y: way.y * (far + SEAT) }, { x: way.x * out, y: way.y * out }, 0.12);
    join(3, { x: way.x * 4.4, y: way.y * 4.4 }, { x: way.x * (far - SEAT), y: way.y * (far - SEAT) }, 0.12);
  });
  // Where the player wakes.
  ring(0, centre, 4.4, 0.16);
  ring(0, centre, 3.7, 0.08);
  for (const turn of [0, Math.PI / 3]) star(0, 3, 1, 3.7, 0.1, { turn });
  ring(0, centre, 1.85, 0.1);

  const ink = createInk(4);
  const sheet = createSheet(ink, all.slot.length);
  sheet.lay(all);
  sheet.mesh.name = 'magic circle';
  sheet.mesh.scale.setScalar(metres(1));
  // After the stone, and before all that is in the air.
  sheet.mesh.renderOrder = 1;
  const colour = new THREE.Color();
  return {
    mesh: sheet.mesh,
    /** Its light breathes slowly, and is at its hottest as the bolt strikes it, by `struck` from 0 to 1. */
    draw(seconds: number, struck: number) {
      [0, 0.35, 0, 0.8].forEach((heat, slot) => {
        heatTo(colour, heat + (1 - heat) * struck);
        ink.uniforms.tint.value[slot].set(colour.r, colour.g, colour.b, Math.min(1, 0.78 + 0.12 * Math.sin(seconds * 0.7 + slot * 1.6) + 0.3 * struck));
      });
    },
  };
}
