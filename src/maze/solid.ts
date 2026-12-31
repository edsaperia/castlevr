// Something solid, as a box or a slope. In metres, with x east, y up and z south.

export interface Solid {
  x0: number; x1: number; y0: number; y1: number; z0: number; z1: number;
  /** A slope: its top is at `y0` at the other end and at `y1` at this one, and it is `thick`, or solid down to `y0`. */
  rises?: 'n' | 'e' | 's' | 'w';
  thick?: number;
  /** Ground that rolls: how far over `y0` it is at each corner of a net, row by row from `z0` and `x0`. */
  field?: { across: number; along: number; heights: number[] };
}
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
