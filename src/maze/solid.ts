// Something solid, as a box or a slope. In metres, with x east, y up and z south.

export interface Solid {
  x0: number; x1: number; y0: number; y1: number; z0: number; z1: number;
  /** A slope: its top is at `y0` at the other end and at `y1` at this one, and it is `thick`, or solid down to `y0`. */
  rises?: 'n' | 'e' | 's' | 'w';
  thick?: number;
}
export const boxAt = (x: number, z: number, wide: number, deep: number, y0: number, y1: number): Solid => ({ x0: x - wide / 2, x1: x + wide / 2, y0, y1, z0: z - deep / 2, z1: z + deep / 2 });
