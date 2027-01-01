// Something solid, as a box or a slope. In metres, with x east, y up and z south.
import * as Exact from '../exact';

export interface Solid {
  x0: number; x1: number; y0: number; y1: number; z0: number; z1: number;
  /** A slope: its top is at `y0` at the other end and at `y1` at this one, and it is `thick`, or solid down to `y0`. */
  rises?: 'n' | 'e' | 's' | 'w';
  thick?: number;
  /** Ground that rolls: how far over `y0` it is at each corner of a net, row by row from `z0` and `x0`. */
  field?: { across: number; along: number; heights: number[] };
  /** What is left of the box where it is cut: only where `nx` * x + `nz` * z is no more than `most`, from its corner at `x0` and `z0`. */
  sides?: readonly { nx: number; nz: number; most: number }[];
  /** A slope that rises some other way: from `from` to `to` along `nx` and `nz`, from that same corner. */
  slope?: { nx: number; nz: number; from: number; to: number };
  /** Nobody gets up on it. */
  isRoof?: boolean;
  /** One that rises round a place, from that same corner too: from the angle `from`, `turn` radians on. */
  winds?: { x: number; z: number; from: number; turn: number };
}
/** Whether it is over or under a place, or is so within `room` of it. */
export function covers({ x0, x1, z0, z1, sides }: Solid, x: number, z: number, room = 0): boolean {
  if (x + room < x0 || x - room > x1 || z + room < z0 || z - room > z1) return false;
  if (sides) for (const { nx, nz, most } of sides) if (nx * (x - x0) + nz * (z - z0) > most + room) return false;
  return true;
}
/** How far up a slope of whichever kind a place is, from 0 to 1. */
export function shareUp({ x0, x1, z0, z1, rises, slope, winds }: Solid, x: number, z: number): number {
  let part = 1;
  if (slope) part = (slope.nx * (x - x0) + slope.nz * (z - z0) - slope.from) / (slope.to - slope.from);
  else if (winds) {
    const on = (Exact.atan2(z - z0 - winds.z, x - x0 - winds.x) - winds.from) * Math.sign(winds.turn);
    // Half way round the back of it one goes over from its head to its foot.
    const half = Math.abs(winds.turn) / 2;
    part = ((((on - half + Math.PI) % (2 * Math.PI)) + 2 * Math.PI) % (2 * Math.PI) - Math.PI + half) / Math.abs(winds.turn);
  } else if (rises) part = rises === 'e' ? (x - x0) / (x1 - x0) : rises === 'w' ? (x1 - x) / (x1 - x0) : rises === 's' ? (z - z0) / (z1 - z0) : (z1 - z) / (z1 - z0);
  return Math.min(1, Math.max(0, part));
}
export const isSloped = ({ rises, slope, winds, field }: Solid) => !!(rises || slope || winds || field);
export const boxAt = (x: number, z: number, wide: number, deep: number, y0: number, y1: number): Solid => ({ x0: x - wide / 2, x1: x + wide / 2, y0, y1, z0: z - deep / 2, z1: z + deep / 2 });

/** How high rolling ground is, as its triangles are drawn: each square is cut from its (0, 0) to its (1, 1). */
export function fieldAt({ x0, x1, z0, z1, field }: Pick<Solid, 'x0' | 'x1' | 'z0' | 'z1' | 'field'>, x: number, z: number): number {
  const { across, along, heights } = field!;
  const a = Math.min(across - 1e-6, Math.max(0, ((x - x0) / (x1 - x0)) * across));
  const b = Math.min(along - 1e-6, Math.max(0, ((z - z0) / (z1 - z0)) * along));
  const [i, j] = [Math.floor(a), Math.floor(b)];
  const [p, q] = [a - i, b - j];
  const at = (m: number, n: number) => heights[(j + n) * (across + 1) + i + m];
  return p > q ? at(0, 0) + p * (at(1, 0) - at(0, 0)) + q * (at(1, 1) - at(1, 0)) : at(0, 0) + q * (at(0, 1) - at(0, 0)) + p * (at(1, 1) - at(0, 1));
}
