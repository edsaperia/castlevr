// What `castle.js` gives, as far as the bridge uses it. The whole of it is described in github.com/edsaperia/castle.
export type Point = readonly [x: number, y: number];
export interface Spot { floor: number; cell: string }
export type RoomKind =
  | 'gateHall' | 'topRoom' | 'destinationRoom' | 'greatHall' | 'chamber' | 'towerRoom' | 'corridor' | 'bridge' | 'wallWalk'
  | 'stairTower' | 'straightStair' | 'stairwell' | 'courtyard' | 'cloister' | 'crypt' | 'cellar' | 'storeRoom';
export interface Room { id: string; kind: RoomKind; floor: number; floorsHigh: number; openToSky: boolean; cells: string[]; place: string | null; connection: { from: string; to: string } | null; rises?: number }
export interface Opening { floor: number; kind: 'open' | 'arcade' | 'doorway'; between: [string, string]; edge: [Point, Point] }
export interface Stair { kind: 'spiral' | 'straight' | 'flight'; room: string; bottom: Spot; top: Spot; over?: string[] }
export interface Gate extends Spot { edge: [Point, Point]; inward: Point }
export interface WallSide { cell: string; edge: [Point, Point] }
export interface Walkway { id: string; kind: 'gallery' | 'balcony' | 'outsideStair'; over: string | null; floor: number; sides: WallSide[]; isRing: boolean; footFirst: boolean; doors: Opening[] }
export interface Stairwell { id: string; from: number; to: number; cells: string[]; landings: string[]; isMagic: boolean }
export interface CutMap { readonly u0: number; readonly v0: number; readonly columns: number; readonly rows: number; readonly cuts: readonly string[] }
export interface Channel { kind: 'river' | 'gorge'; lowest: 1 | 2; angle: number; halfWidth: number; cells: string[] }
export interface FloorPlan {
  recipe: Recipe; seed: number; footprint: { radius: number };
  floors: { floor: number; cuts: CutMap; solid: string[] }[];
  rooms: Room[]; openings: Opening[]; stairs: Stair[]; gate: Gate; gates: Gate[]; crown: Spot & { at: Point };
  walkways: Walkway[]; stairwells: Stairwell[]; towers: { cells: string[]; from: number; to: number }[]; arches: { cells: string[] }[];
  cloisters: { walk: string; garth: string }[]; channel?: Channel; mirrored: boolean;
}
export interface Recipe {
  size: number; floors: number; otherDestinationRooms: number; pathsToTopRoom: number;
  symmetry: 'none' | 'mirror' | 'axisMirror' | 'halfTurn' | 'quarterTurn' | 'twoMirrors' | 'fourMirrors' | 'eightfold';
  symmetryDegree: 'outline' | 'routes' | 'core' | 'nearly' | 'full';
  curtainWall: 'square' | 'octagonal' | 'irregular' | 'concentric'; roomSizes: 'usual' | 'large' | 'grand'; chapel: 'any' | 'long';
  greatTowers: number; towerRise: number; stairwells: number; descents: number; greatArches: number; scales: number; magic: number;
  walkways: 'none' | 'some' | 'many'; cloisters: number; buttresses: 'none' | 'some' | 'many'; floorsBelow: number;
  siteKind: 'valley' | 'crag' | 'coast' | 'river' | 'gorge'; entrance: 'plain' | 'gatehouse' | 'moat' | 'barbican' | 'porch' | 'any'; machine: 'none' | 'mill';
}
export class NoFloorPlan extends Error {}
export function createFloorPlan(request: Partial<Recipe>, seed: number, options?: { searches?: number }): FloorPlan;

export interface Side { readonly from: Point; readonly to: Point; readonly length: number; readonly beyond: string | undefined }
export interface PlanCell { readonly id: string; readonly cell: { shape: 'octagon' | 'diamond' | 'tiltedSquare' | 'joining'; outline: readonly Point[] }; readonly centre: Point; readonly sides: readonly Side[] }
export type WayKind = 'doorway' | 'arcade' | 'narrowArcade' | 'gate' | 'grille' | 'greatGrille' | 'railing' | 'railingOnBase' | 'cloisterArch';
export type Standing = { kind: 'clear' | 'battlements' | 'parapet' } | { kind: 'wall'; opening: WayKind | null };
export type Filling = Room | 'solid' | undefined;
export class Storeys {
  constructor(plan: FloorPlan);
  readonly plan: FloorPlan;
  readonly cells: ReadonlyMap<string, PlanCell>;
  readonly highest: number;
  readonly lowest: number;
  at(floor: number, cell: string | undefined): Filling;
  standing(floor: number, cell: string, side: Side): Standing;
  isOverChannel(cell: string | undefined): boolean;
  opening(floor: number, one: string, other: string): Opening | undefined;
}
/** Every roof, by `floor cell`, where the floor is the one that would be over it: which of its sides have battlements, and how high it is over their corners and in the middle. */
export function layOutRoofs(storeys: Storeys): ReadonlyMap<string, { floor: number; cell: string; kind: 'pitched' | 'spire' | 'broken'; edges: readonly boolean[]; rim: readonly number[]; middle: number }>;
export interface Hole { readonly width: number; readonly springing: number; readonly top: number; readonly sill: number }
export function wayThrough(kind: WayKind, length: number): Hole;
export function landingOf(plan: FloorPlan, floor: number, cell: PlanCell): number;
export function spiralSteps(octagon: readonly Point[], centre: Point, landing: number): { steps: { top: number; outline: readonly Point[] }[]; landing: { top: number; outline: readonly Point[] } };
export const WALKWAY_REACH: number;
export function stairDeck(walkway: Walkway): { pieces: { side: number; from: number; to: number; low: number; high: number }[] };
/** Where a castle over a river has its mill: the middle of the wall that its wheel is on, and the way into its room. */
export function millWallOf(storeys: Storeys): { middle: Point; inwards: Point; room: Room } | undefined;
export function withOpenWells(plan: FloorPlan): FloorPlan;

export type Place = readonly [x: number, y: number, z: number];
/** Stone: x and z in plan, z the other way round, y up, all in grid units. `normals` are four to a corner, of 127. `light` has the share of the sky last, of 255. */
export interface MeshData { material: string; positions: Float32Array; normals: Int8Array; uvs: Float32Array; light: Uint8Array; index: Uint32Array }
export interface CastleWindow { room: string; cell: string; side: number; floor: number; storeys: number; width: number; foot: number; top: number; isClear?: true }
export interface Lamp { kind: 'Chandelier' | 'Floor candelabrum' | 'Wall torch' | 'Lantern' | 'Fireplace'; room: string | null; at: Place; chain: number; facing: number; light: Place }
export interface DressedCastle {
  plan: FloorPlan; storeys: Storeys;
  rooms: ReadonlyMap<string, readonly MeshData[]>;
  outside: readonly (readonly MeshData[])[];
  windows: readonly CastleWindow[];
  /** Ways that lead nowhere, and what they are filled with. */
  blind: ReadonlyMap<string, { floor: number; cell: string; side: number; hole: { width: number; springing: number; top: number }; look?: 'door' | 'alcove' | 'stones' }>;
  /** Slits in the walls of spiral stairs, to look into the room beyond. */
  peeps: readonly { room: string; cell: string; side: number; floor: number; beyond: { room: string; cell: string; side: number } }[];
  lamps: readonly Lamp[];
  walkways: { pieces: { room: string; at: Place }[] };
  machines?: unknown;
}
export function dressCastle(plan: FloorPlan): DressedCastle;
