// The painted things of the bridge's castles, all on one sheet: the castle generator's stained glass, and the banners of the factions that hold them.
import { stainedGlassPointedWindow, stainedGlassRoseWindow, stainedGlassTraceriedWindow } from '../materials/glass';
import { hash01 } from '../materials/noise';
import { FACTIONS } from './factions';
import type { Surface } from '../materials/surface';

export const SHEET = 2048;
/** Where a picture is on the sheet, in pixels from its bottom left. */
export interface Spot2 { x: number; y: number; wide: number; high: number }
type Shape = 'short' | 'mid' | 'tall' | 'wide' | 'great' | 'rose';
/** Windows by their shape, each `tall` times as high as it is broad: two of most. */
export const TALL: Readonly<Record<Shape, number>> = { short: 2.1, mid: 4.95, tall: 8, wide: 2.2, great: 3.7, rose: 1 };
const across = (x: number, y: number, wide: number, tall: number): Spot2 => ({ x, y, wide, high: Math.round(wide * tall) });
export const WINDOWS: Readonly<Record<Shape, readonly Spot2[]>> = {
  tall: [across(0, 0, 256, 8), across(256, 0, 256, 8)],
  mid: [across(512, 0, 256, TALL.mid), across(768, 0, 256, TALL.mid)],
  short: [across(512, 1270, 256, TALL.short), across(768, 1270, 256, TALL.short)],
  great: [across(1024, 0, 384, TALL.great)],
  rose: [across(1024, 1424, 384, 1)],
  wide: [across(1408, 0, 384, TALL.wide), across(1408, 848, 384, TALL.wide)],
};
/** A banner for each of the factions, by their order: a castle's are made of the left half of one and the right half of another. */
export const BANNERS: readonly Spot2[] = FACTIONS.map((_, k) => ({ x: 1792 + (k % 2) * 128, y: Math.floor(k / 2) * 256, wide: 128, high: 256 }));
/** The mechs' camouflages are pictures of so many pixels each way, of four colours, one after another and four pixels to a byte. */
const CAMO = 256;
const GOLD = [214, 168, 72];

/** Paints them all, which takes some seconds. The alpha of what light comes through is full, and of all else none. */
export function paintSheet(camo: Uint8Array): Uint8Array<ArrayBuffer> {
  const sheet = new Uint8Array(SHEET * SHEET * 4);
  const lay = ({ width, height, colour, glow }: Surface, { x, y, wide, high }: Spot2) => {
    for (let b = 0; b < high; b++) for (let a = 0; a < wide; a++) {
      const from = (Math.min(height - 1, Math.floor((b * height) / high)) * width + Math.min(width - 1, Math.floor((a * width) / wide))) * 4;
      const isLit = !!glow && glow[from] + glow[from + 1] + glow[from + 2] > 0;
      const source = isLit ? glow : colour;
      sheet.set([source[from], source[from + 1], source[from + 2], isLit ? 255 : 0], ((y + b) * SHEET + x + a) * 4);
    }
  };
  for (const [shape, spots] of Object.entries(WINDOWS) as [Shape, readonly Spot2[]][]) {
    spots.forEach((spot, k) => {
      const seed = 5 + k * 3 + shape.length;
      const tall = spot.high / spot.wide;
      lay(shape === 'rose' ? stainedGlassRoseWindow(seed) : shape === 'wide' || shape === 'great' ? stainedGlassTraceriedWindow(seed, tall) : stainedGlassPointedWindow(seed, tall), spot);
    });
  }
  FACTIONS.forEach(({ pattern, colours }, n) => {
    const { x, y, wide, high } = BANNERS[n];
    for (let b = 0; b < high; b++) for (let a = 0; a < wide; a++) {
      const k = pattern * CAMO * CAMO + ((b * CAMO) / high | 0) * CAMO + a;
      const paint = colours[(camo[k >> 2] >> ((k % 4) * 2)) & 3];
      // A gilt border, and a seam down the middle where the two halves meet.
      const edge = Math.abs((a + 0.5) / wide - 0.5) * 2;
      const isGilt = edge > 0.93 || edge < 0.035;
      const woven = 0.84 + 0.1 * hash01(a >> 1, b) + ((a + b) % 2 ? 0.03 : -0.03);
      const own = isGilt ? GOLD : [(paint >> 16) & 255, (paint >> 8) & 255, paint & 255];
      sheet.set([own[0] * woven, own[1] * woven, own[2] * woven, 0], ((y + b) * SHEET + x + a) * 4);
    }
  });
  return sheet;
}
