// The church to stand in with a headset, as plain numbers: its walls and windows, and where a player can stand. In metres:
// x is east, z is south and y is up. A cross: the nave from the door at the north, transepts to west and east, and the altar at the
// south, where the sun is. Twelve metres wide everywhere, so that every bay of its vault is a square.
export const HALF = 6;
export const NAVE = -42;
export const CHANCEL = 18;
export const ARM = 18;
export const HEIGHT = 20;
/** A gallery round three sides of the nave, with a stair up to each end of it by the crossing. */
export const GALLERY = { height: 6, thick: 0.35, inner: 3.5, end: -36, stairTop: -16, stairFoot: -7 };
export const PIER = { every: 4, wide: 0.7, thick: 0.5 };
export const ALTAR = { scale: 1.5, width: 3.3, depth: 1.35 };
export const CANDELABRA = [-2.6, 2.6].map((x) => ({ x, z: 15.4 }));

/** Its bays, by their middles. */
export const BAYS: readonly (readonly [x: number, z: number])[] = [[0, -36], [0, -24], [0, -12], [0, 0], [0, 12], [-12, 0], [12, 0]];

export interface WindowPlace { kind: 'pointed' | 'great' | 'rose'; /** To the right, as seen from inside. */ along: number; sill: number; width: number; height: number }
export interface DoorPlace { along: number; sill: number; width: number; height: number }
export interface Wall { doors?: readonly DoorPlace[]; x: number; z: number; /** The way it faces, as a turn from +z. */ turn: number; width: number; windows: readonly WindowPlace[] }

const [NORTH, SOUTH, WEST, EAST] = [0, Math.PI, Math.PI / 2, -Math.PI / 2];
const pointed = (along: number, sill: number, width: number, height: number): WindowPlace => ({ kind: 'pointed', along, sill, width, height });
const lancet = (along: number) => pointed(along, 1.2, 1.3, 2.9);
const door = (along = 0, height = 3.4, width = 2.4, sill = 0): DoorPlace => ({ along, sill, width, height });
/** Over the gallery, and one under it: there is a door at its north end, and a stair at its south. */
const naveWindows = [...[-12, 0, 12].map((along) => pointed(along, 7, 3, 8)), lancet(0)];
const tall = pointed(0, 4.4, 2.6, 9);

export const WALLS: readonly Wall[] = [
  { x: 0, z: NAVE, turn: NORTH, width: 12, windows: [lancet(-3.6), lancet(3.6), { kind: 'rose', along: 0, sill: 10.6, width: 6.5, height: 6.5 }], doors: [door(0, 4.6, 3), door(0, 3.6, 2.6, GALLERY.height)] },
  // Seen from inside, the right of a west wall is its north end, and the right of an east wall its south.
  { x: -HALF, z: -24, turn: WEST, width: 36, windows: naveWindows, doors: [door(12)] },
  { x: HALF, z: -24, turn: EAST, width: 36, windows: naveWindows, doors: [door(-12)] },
  { x: -12, z: -HALF, turn: NORTH, width: 12, windows: [tall], doors: [door()] },
  { x: 12, z: -HALF, turn: NORTH, width: 12, windows: [tall], doors: [door()] },
  { x: -12, z: HALF, turn: SOUTH, width: 12, windows: [tall], doors: [door()] },
  { x: 12, z: HALF, turn: SOUTH, width: 12, windows: [tall], doors: [door()] },
  { x: -ARM, z: 0, turn: WEST, width: 12, windows: [pointed(0, 5.2, 4.5, 10)], doors: [door(0, 4.2, 3)] },
  { x: ARM, z: 0, turn: EAST, width: 12, windows: [pointed(0, 5.2, 4.5, 10)], doors: [door(0, 4.2, 3)] },
  { x: -HALF, z: 12, turn: WEST, width: 12, windows: [tall], doors: [door()] },
  { x: HALF, z: 12, turn: EAST, width: 12, windows: [tall], doors: [door()] },
  { x: 0, z: CHANCEL, turn: SOUTH, width: 12, windows: [{ kind: 'great', along: 0, sill: 4.2, width: 6, height: 11.5 }] },
];

export const stairHeight = (z: number): number =>
  GALLERY.height * Math.min(1, Math.max(0, (GALLERY.stairFoot - z) / (GALLERY.stairFoot - GALLERY.stairTop)));
