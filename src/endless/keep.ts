// A castle of the castle generator's own, laid across the bridge: which one stands where, its gates at both ends, and all of it that is
// solid. The generator makes free-standing castles, entered at the front and left the same way. Here one goes in at the front and
// out at the back, perhaps a storey higher or lower.
//
// In metres, in the section's own space: x = 0 along its middle, and z from 0 at its start to -`long`.
import * as Exact from '../exact';
import { deriveSeed } from '../materials/noise';
import type { Solid } from '../maze/solid';
import {
  createFloorPlan, landingOf, layOutRoofs, millWallOf, NoFloorPlan, spiralSteps, stairDeck, Storeys, WALKWAY_REACH, wayThrough,
  type DressedCastle, type FloorPlan, type Gate, type Opening, type PlanCell, type Point, type Recipe, type Room, type Side,
} from '../original/castle.js';
import { createRng, type Rng } from '../rng';
import type { Lookout } from './builder';
import { APART } from '../maze/walking';
import { CELL, RISE, type Shape } from './layout';

/** So many metres to one unit of the generator's grid upwards: a storey of its is as high as one of the bridge's. */
export const UNIT = RISE / 2;
/** Half a wall's thickness and half a tilted square's side, as the generator has them, in units. */
const HALF_WALL = 0.12;
const HALF_CELL = (Math.SQRT2 * (1 + Math.SQRT2)) / 4;
/** And so many along the ground: its cells are 6 m broad then, four steps of the walkers' net, and each of its doors is on that net. */
export const ACROSS = 6 / (2 * HALF_CELL);
/** How deep the ground goes under a castle's lowest floor. */
export const UNDER = 4;

// ---------------------------------------------------------------- what kind of castle

/** A few things take most of a castle's space, and which they are is by chance: that is what one remembers it by. */
const TRAITS = ['towers', 'arches', 'walkways', 'stairwells', 'courts', 'halls', 'height', 'rooms', 'cloisters', 'ways'] as const;
type Trait = (typeof TRAITS)[number];
function sharesOf(rng: Rng): Record<Trait, number> {
  const drawn = TRAITS.map(() => Exact.log(Math.max(1e-6, rng())) ** 2);
  const all = drawn.reduce((sum, v) => sum + v, 0);
  return Object.fromEntries(TRAITS.map((name, k) => [name, drawn[k] / all])) as Record<Trait, number>;
}
export function drawRecipe(rng: Rng, { isRound, across, along }: Shape, rise = 0): Partial<Recipe> {
  const shares = sharesOf(rng);
  const pick = <T>(list: readonly T[]) => list[Math.floor(rng() * list.length)];
  /** From 0 to the most, and seldom much without a good share. */
  const much = (trait: Trait, most: number) => Math.min(most, Math.round(shares[trait] * most * 2.6));
  // From its middle to its corners.
  const size = isRound ? across + (across < 16 ? 2 : 1) : Math.ceil((Math.hypot(across, along) * CELL) / 2 / ACROSS + 1.65);
  const curtainWall = isRound ? (size >= 18 && rng() < 0.35 ? 'concentric' : 'octagonal') : 'square';
  const site = size >= 19 && curtainWall !== 'concentric' ? rng() : 1;
  const siteKind = site < 0.28 ? 'river' : site < 0.38 ? 'gorge' : 'valley';
  const greatArches = much('arches', 6);
  const floors = Math.max(siteKind === 'river' ? 3 : 2, rise > 1 ? rise + 2 : 0, greatArches ? 4 : 0, Math.min(6, 2 + Math.round(shares.height * 9 + rng())));
  const symmetry = siteKind !== 'valley' ? pick(['none', 'mirror'] as const) : pick(['none', 'none', 'none', 'mirror', 'halfTurn', 'twoMirrors'] as const);
  const cloisters = much('cloisters', 3) || (rng() < 0.2 ? 1 : 0);
  // A mill and a cloister need quiet corners, that no way to the top goes through.
  const isQuiet = siteKind === 'river' || cloisters > 0;
  const paths = isQuiet ? 2 : 2 * Math.max(1, much('ways', 3));
  return {
    size, floors, curtainWall, siteKind, symmetry,
    symmetryDegree: pick(['outline', 'routes', 'core', 'full'] as const),
    roomSizes: shares.rooms > 0.3 ? 'usual' : shares.halls > 0.12 || rng() < 0.6 ? 'grand' : 'large',
    pathsToTopRoom: paths, otherDestinationRooms: symmetry === 'none' ? 1 + much('rooms', 6) : 2 * much('rooms', 3),
    greatTowers: Math.min(isQuiet ? 3 : 6, much('towers', 6)), towerRise: Math.min(6, 1 + Math.round(shares.height * 8 + rng())), greatArches,
    stairwells: floors >= 3 && symmetry === 'none' ? Math.min(paths, much('stairwells', 3)) : 0,
    walkways: shares.walkways > 0.12 ? 'many' : rng() < 0.6 ? 'some' : 'none', cloisters,
    scales: isRound && shares.towers > 0.15 && siteKind === 'valley' ? 2 : 1, magic: rng() < 0.12 && greatArches ? 1 : 0,
    buttresses: pick(['none', 'some', 'many'] as const), entrance: 'plain', machine: siteKind === 'river' ? 'mill' : 'none', floorsBelow: 0,
  };
}

/** What a castle is like to walk through, each from 0 to about 1. */
export function likenessOf(plan: FloorPlan): number[] {
  const area = plan.rooms.reduce((sum, { cells, floorsHigh }) => sum + cells.length * floorsHigh, 0);
  const share = (is: (room: Room) => boolean) => plan.rooms.filter(is).reduce((sum, { cells, floorsHigh }) => sum + cells.length * floorsHigh, 0) / area;
  const largest = Math.max(...plan.rooms.filter(({ kind }) => kind !== 'wallWalk').map(({ cells }) => cells.length));
  return [
    share(({ kind }) => kind === 'courtyard' || kind === 'cloister') * 4, share(({ kind, floorsHigh }) => kind === 'greatHall' || floorsHigh > 1) * 1.6,
    share(({ cells, kind }) => cells.length < 4 && kind !== 'wallWalk') * 1.5, plan.floors.length / 9, plan.towers.length / 6, plan.arches.length / 5,
    share(({ kind }) => kind === 'bridge') * 8, plan.walkways.length / 12, plan.stairwells.length / 3, largest / 50, plan.channel ? 1 : 0,
    plan.recipe.curtainWall === 'concentric' ? 1 : 0, plan.recipe.symmetry === 'none' ? 0 : 0.6, plan.cloisters.length, plan.channel?.kind === 'river' && millWallOf(new Storeys(plan)) ? 1 : 0,
  ];
}

// ---------------------------------------------------------------- halls

/** How large halls get, in cells, by how grand the castle is, how much of a box round it each has to fill, and from how many on it is one. */
const HALLS = { modest: 9, grand: [16, 30], fills: 0.62, from: 9, /** One in so many castles is left a warren. */ warrens: 0.12, tall: 0.75, /** How much rather a castle is chosen that has few small rooms, against one that is unlike those before it. */ over: 2 } as const;
const JOINED = new Set<Room['kind']>(['corridor', 'chamber', 'greatHall', 'gateHall', 'destinationRoom']);

/** How many of a castle's rooms are small, and how many lie behind one way in, from 0 to about 1. */
function lostIn(plan: FloorPlan): number {
  const inside = plan.rooms.filter((room) => !room.openToSky && !isShut(room));
  const pockets = pocketsOf(deadEndsOf(plan, netOf(plan)).beside).filter(({ size }) => size >= 4);
  return inside.filter(({ cells, kind }) => cells.length < 4 && kind !== 'towerRoom').length / inside.length + new Set(pockets.flatMap((one) => [...one])).size / plan.rooms.length;
}
/** Knocks rooms that lie side by side into halls, corridors and closets first, so that one goes through few large rooms and not many
 * small ones, and lifts the roofs of some. */
function withHalls(plan: FloorPlan, rng: Rng): FloorPlan {
  const isWarren = rng() < HALLS.warrens;
  const storeys = new Storeys(plan);
  const { cells } = storeys;
  const gates = new Set(plan.gates.map(({ floor, cell }) => `${floor} ${cell}`));
  const areaOf = (outline: readonly Point[]) => Math.abs(outline.reduce((sum, [x, y], k) => { const [u, v] = outline[(k + 1) % outline.length]; return sum + x * v - u * y; }, 0)) / 2;
  /** How much of the tightest box round some cells they fill, whether that lies straight or slantwise. */
  const fillOf = (ids: readonly string[]) => {
    const points = ids.flatMap((id) => cells.get(id)!.cell.outline);
    const area = ids.reduce((sum, id) => sum + areaOf(cells.get(id)!.cell.outline), 0);
    const spanOf = ([a, b]: Point) => { const along = points.map(([x, y]) => x * a + y * b); return Math.max(...along) - Math.min(...along); };
    return area / Math.min(spanOf([1, 0]) * spanOf([0, 1]), spanOf([1, 1]) * spanOf([1, -1]) / 2);
  };
  const became = new Map<string, string>();
  const rooms: Room[] = [];
  for (const { floor } of plan.floors) {
    let here = plan.rooms.filter((room) => room.floor === floor).map((room) => ({ ...room }));
    const canJoin = (room: Room) => JOINED.has(room.kind) && !room.openToSky && !room.rises && room.floorsHigh === 1;
    const [least, most] = HALLS.grand;
    for (;;) {
      const at = new Map(here.flatMap((room) => room.cells.map((id) => [id, room] as const)));
      let [best, good] = [undefined as [Room, Room] | undefined, 0];
      for (const room of here) {
        if (!canJoin(room)) continue;
        const beside = new Map<Room, number>();
        for (const id of room.cells) for (const { beyond, length } of cells.get(id)!.sides) { const other = beyond ? at.get(beyond) : undefined; if (other && other !== room && canJoin(other)) beside.set(other, (beside.get(other) ?? 0) + length); }
        for (const [other, shared] of beside) {
          if (room.id > other.id) continue;
          const all = room.cells.length + other.cells.length;
          const small = Math.min(room.cells.length, other.cells.length);
          // Each place has its own size that halls grow to, so that they are not all alike.
          const limit = isWarren ? HALLS.modest : least + (most - least) * (((floor * 7 + plan.seed) % 5) / 4);
          const isBay = small < 3 && !isWarren;
          if (all > limit + (isBay ? 3 : 0) || shared < (isBay ? 1.2 : 2)) continue;
          const fill = fillOf([...room.cells, ...other.cells]);
          if (fill < (isBay ? HALLS.fills * 0.65 : HALLS.fills)) continue;
          const score = fill + shared / 12 + ([room, other].some(({ kind }) => kind === 'corridor') ? 0.5 : 0) + 1 / small + 0.2 * rng();
          if (score > good) [best, good] = [[room, other], score];
        }
      }
      if (!best) break;
      // Its name and kind come from whichever of them is more than a plain room.
      const rank = ({ kind, cells: own }: Room) => (kind === 'gateHall' ? 300 : kind === 'destinationRoom' ? 200 : kind === 'greatHall' ? 100 : kind === 'chamber' ? 50 : 0) + own.length;
      const [main, gone] = rank(best[0]) >= rank(best[1]) ? best : [best[1], best[0]];
      main.cells = [...main.cells, ...gone.cells];
      if (main.kind === 'corridor' || (main.kind === 'chamber' && main.cells.length >= HALLS.from)) Object.assign(main, { kind: main.cells.length >= HALLS.from ? 'greatHall' : main.cells.length > 3 ? 'chamber' : main.kind, connection: null });
      became.set(gone.id, main.id);
      here = here.filter((room) => room !== gone);
    }
    rooms.push(...here);
  }
  // Up through the storey over it, where there is nothing but air.
  const floors = new Set(plan.floors.map(({ floor }) => floor));
  const kept = new Set(plan.walkways.flatMap(({ sides }) => sides.map(({ cell }) => cell)));
  const arched = new Set(plan.arches.flatMap(({ cells: own }) => own));
  for (const room of rooms) {
    if (!canRise(room) || rng() > HALLS.tall) continue;
    room.floorsHigh = 2;
  }
  function canRise({ kind, cells: own, floor, floorsHigh, openToSky }: Room) {
    return floorsHigh === 1 && !openToSky && JOINED.has(kind) && own.length >= 7 && floors.has(floor + 1) && own.every((id) => !storeys.at(floor + 1, id) && !kept.has(id) && !arched.has(id) && !gates.has(`${floor + 1} ${id}`));
  }
  const nameOf = (id: string): string => (became.has(id) ? nameOf(became.get(id)!) : id);
  /** With the names of rooms that are no more changed for those that they are in now. */
  const renamed = (value: unknown): unknown => {
    if (typeof value === 'string') return nameOf(value);
    if (Array.isArray(value)) return [...new Set(value.map(renamed))].length < value.length && value.every((one) => typeof one === 'string') ? [...new Set(value.map(renamed))] : value.map(renamed);
    if (value && typeof value === 'object' && !(value instanceof Map) && !(value instanceof Set)) return Object.fromEntries(Object.entries(value).map(([key, one]) => [key, renamed(one)]));
    return value;
  };
  const { rooms: _, openings, floors: levels, recipe, ...rest } = plan;
  const owner = new Map(rooms.flatMap((room) => room.cells.map((id) => [`${room.floor} ${id}`, room.id] as const)));
  return {
    ...(renamed(rest) as typeof rest), recipe, floors: levels, rooms: rooms.map((room) => ({ ...room, connection: room.connection && { from: nameOf(room.connection.from), to: nameOf(room.connection.to) } })),
    openings: openings.filter(({ floor, between: [a, b] }) => owner.get(`${floor} ${a}`) === undefined || owner.get(`${floor} ${a}`) !== owner.get(`${floor} ${b}`)),
  };
}

// ---------------------------------------------------------------- ways in and out

const direction = ([px, py]: Point, [qx, qy]: Point): Point => { const long = Math.hypot(qx - px, qy - py); return [(qx - px) / long, (qy - py) / long]; };
const middleOf = ([[px, py], [qx, qy]]: readonly [Point, Point]): Point => [(px + qx) / 2, (py + qy) / 2];
const NO_DOORS = new Set<Room['kind']>(['stairTower', 'straightStair', 'stairwell', 'wallWalk', 'bridge']);

/** Cuts gates through the curtain wall on one side of the castle, `out` in plan, as many as there is a place for up to `most`. */
function withGates(plan: FloorPlan, out: Point, floor: number, most: number, { isWalk = false, avoid = [] as readonly Gate[] } = {}): { plan: FloorPlan; gates: Gate[] } {
  const storeys = new Storeys(plan);
  const aside: Point = [out[1], -out[0]];
  const along = ([x, y]: Point) => x * aside[0] + y * aside[1];
  const farOut = ([x, y]: Point) => x * out[0] + y * out[1];
  const old = plan.gates.filter((gate) => gate.floor === floor && gate.inward[0] * out[0] + gate.inward[1] * out[1] < -0.9);
  const facing = (cell: PlanCell, way: Point) => cell.sides.find((side) => { const [dx, dy] = direction(side.from, side.to); return dy * way[0] - dx * way[1] > 0.95 && side.length > 1.5; });
  const edge = Math.max(...[...storeys.cells.values()].filter(({ id }) => storeys.at(floor, id)).map(({ centre }) => farOut(centre)));
  const could = [...storeys.cells.values()].flatMap((cell) => {
    const outer = facing(cell, out);
    if (!outer || !storeys.at(floor, cell.id) || farOut(cell.centre) < edge - 7) return [];
    // Nothing stands before it, and no roof of a lower storey either.
    const isThere = (id: string) => { for (let under = isWalk ? floor : 1; under <= floor; under++) if (storeys.at(under, id)) return true; return false; };
    for (const other of storeys.cells.values()) if (isThere(other.id) && farOut(other.centre) > farOut(cell.centre) + 0.5 && Math.abs(along(other.centre) - along(cell.centre)) < 1.6) return [];
    const cells: PlanCell[] = [];
    const edges: Side[] = [];
    let here: PlanCell | undefined = cell;
    for (let deep = 0; here && deep < 5; deep++) {
      const filling = storeys.at(floor, here.id);
      if (!filling) return [];
      // On to the walk along the top of the wall.
      if (filling !== 'solid' && filling.kind === 'wallWalk' && !cells.length) return [{ cell, outer, cells, edges, room: filling, inner: here }];
      if (isWalk) return [];
      if (filling !== 'solid') return NO_DOORS.has(filling.kind) || (filling.floor !== floor) ? [] : [{ cell, outer, cells, edges, room: filling, inner: here }];
      cells.push(here);
      const inwards = facing(here, [-out[0], -out[1]]);
      if (!inwards?.beyond) return [];
      edges.push(inwards);
      here = storeys.cells.get(inwards.beyond);
    }
    return [];
  });
  const at = [...old, ...avoid].map(({ edge: own }) => along(middleOf(own)));
  const span = could.length ? Math.max(...could.map(({ cell }) => Math.abs(along(cell.centre)))) : 0;
  const chosen: typeof could = [];
  while (at.length < most + avoid.length && could.length) {
    // Each as far as can be from the others, but not in the corners.
    const good = (one: (typeof could)[number]) => Math.min(...at.map((other) => Math.abs(other - along(one.cell.centre))), 12) - (Math.abs(along(one.cell.centre)) > span - 1 ? 3 : 0) + (one.room.cells.length > 5 ? 2 : 0) - one.cells.length * 0.5;
    const best = could.reduce((p, q) => (good(q) > good(p) ? q : p));
    if (at.some((other) => Math.abs(other - along(best.cell.centre)) < 4)) break;
    at.push(along(best.cell.centre));
    chosen.push(best);
  }
  const taken = new Set(chosen.flatMap(({ cells }) => cells.map(({ id }) => id)));
  const gates = chosen.map(({ cell, outer }): Gate => ({ floor, cell: cell.id, edge: [outer.from, outer.to], inward: [-out[0], -out[1]] }));
  const rooms = chosen.filter(({ cells }) => cells.length).map(({ cells }, k): Room => ({ id: `gate ${floor} ${Math.round(along(cells[0].centre) * 10)} ${k}`, kind: 'corridor', floor, floorsHigh: 1, openToSky: false, cells: cells.map(({ id }) => id), place: null, connection: null }));
  const openings = chosen.flatMap(({ cells, edges, inner, room }) => cells.map((one, k): Opening => {
    const beyond = cells[k + 1] ?? inner;
    return { floor, kind: cells[k + 1] ? 'open' : room.kind === 'corridor' ? 'arcade' : 'doorway', between: [one.id, beyond.id], edge: [edges[k].from, edges[k].to] };
  }));
  return {
    gates: [...old, ...gates],
    plan: {
      ...plan, gates: [...plan.gates, ...gates], rooms: [...plan.rooms, ...rooms], openings: [...plan.openings, ...openings],
      floors: plan.floors.map((one) => (one.floor === floor ? { ...one, solid: one.solid.filter((id) => !taken.has(id)) } : one)),
    },
  };
}

/** Every place in it that one can be, by `floor cell`, and those that one gets to from there in one step, on foot. */
export function netOf(plan: FloorPlan): Map<string, string[]> {
  const net = new Map<string, string[]>();
  const link = (p: string, q: string) => { for (const [a, b] of [[p, q], [q, p]]) { const own = net.get(a); if (own) own.push(b); else net.set(a, [b]); } };
  for (const { floor, between: [a, b] } of [...plan.openings, ...plan.walkways.flatMap(({ doors }) => doors)]) link(`${floor} ${a}`, `${floor} ${b}`);
  for (const { bottom, top } of plan.stairs) link(`${bottom.floor} ${bottom.cell}`, `${top.floor} ${top.cell}`);
  for (const { sides, floor, kind } of plan.walkways) {
    for (let k = 0; k + 1 < sides.length; k++) link(`${floor} ${sides[k].cell}`, `${floor} ${sides[k + 1].cell}`);
    if (kind === 'outsideStair') link(`1 ${sides[0].cell}`, `${floor} ${sides[0].cell}`);
  }
  // The cells of one room lie beside each other, with nothing between.
  const { cells } = new Storeys(plan);
  for (const room of plan.rooms) {
    if (['stairTower', 'straightStair', 'stairwell'].includes(room.kind)) continue;
    const own = new Set(room.cells);
    for (const id of room.cells) for (const { beyond, length } of cells.get(id)!.sides) if (beyond && own.has(beyond) && id < beyond && length > 0.6) link(`${room.floor} ${id}`, `${room.floor} ${beyond}`);
  }
  for (const { kind, floor, cells: [p, q] } of plan.rooms) if (kind === 'straightStair' && q) for (const f of [floor, floor + 1]) link(`${f} ${p}`, `${f} ${q}`);
  return net;
}
export function stepsIn(net: ReadonlyMap<string, readonly string[]>, starts: readonly string[]): Map<string, number> {
  const steps = new Map(starts.map((one) => [one, 0]));
  const queue = [...starts];
  for (let k = 0; k < queue.length; k++) for (const next of net.get(queue[k]) ?? []) if (!steps.has(next)) { steps.set(next, steps.get(queue[k])! + 1); queue.push(next); }
  return steps;
}

/** How many ways there are from some places to others that share none, up to `most`, and the places that can be got to beside those ways: whatever leads on from them makes one more. */
export function waysIn(net: ReadonlyMap<string, readonly string[]>, starts: readonly string[], ends: ReadonlySet<string>, most: number): { ways: number; near: Set<string> } {
  const [after, before] = [new Map<string, string>(), new Map<string, string>()];
  for (let ways = 0; ; ways++) {
    // Into a place and out of it are two steps: whoever meets a way that is taken can only go back along it, or leave it where they have done so.
    const from = new Map<string, string>();
    const queue: string[] = [];
    const go = (to: string, by: string) => { if (!from.has(to)) { from.set(to, by); queue.push(to); } };
    for (const start of starts) if (!before.has(start)) go(`>${start}`, '');
    let end = '';
    for (let k = 0; k < queue.length && !end; k++) {
      const [isOut, place] = [queue[k][0] === '<', queue[k].slice(1)];
      if (isOut) {
        if (ends.has(place) && !after.has(place)) { end = queue[k]; break; }
        for (const next of net.get(place) ?? []) if (after.get(place) !== next && before.get(next) !== 'start') go(`>${next}`, queue[k]);
        if (after.has(place)) go(`>${place}`, queue[k]);
      } else if (!after.has(place)) go(`<${place}`, queue[k]);
      else if (before.get(place) !== 'start') go(`<${before.get(place)!}`, queue[k]);
    }
    if (!end || ways === most) return { ways, near: new Set(queue.filter((one) => one[0] === '<').map((one) => one.slice(1))) };
    const trail = [end];
    while (from.get(trail[0])) trail.unshift(from.get(trail[0])!);
    const [added, dropped]: [string, string][][] = [[], []];
    for (let k = 0; k + 1 < trail.length; k++) {
      const [a, b] = [trail[k].slice(1), trail[k + 1].slice(1)];
      if (a !== b) (trail[k][0] === '<' ? added : dropped).push(trail[k][0] === '<' ? [a, b] : [b, a]);
    }
    for (const [a, b] of dropped) { after.delete(a); before.delete(b); }
    for (const [a, b] of added) { after.set(a, b); before.set(b, a); }
    before.set(trail[0].slice(1), 'start');
    after.set(end.slice(1), 'end');
  }
}

/** The rooms that lie on no way from one place to another, so that whoever goes in has to come back out as they went, and of those the last ones, with one way in. */
export function deadEndsOf(plan: FloorPlan, net: ReadonlyMap<string, readonly string[]>): { dead: Set<string>; last: Set<string>; roomAt: Map<string, string>; beside: Map<string, Set<string>> } {
  const roomAt = new Map<string, string>();
  for (const { id, cells, floor, floorsHigh } of plan.rooms) for (const cell of cells) for (let k = 0; k < floorsHigh; k++) roomAt.set(`${floor + k} ${cell}`, id);
  const OUT = 'out';
  const beside = new Map<string, Set<string>>([[OUT, new Set()], ...plan.rooms.map(({ id }): [string, Set<string>] => [id, new Set()])]);
  const link = (a: string, b: string) => { for (const [p, q] of [[a, b], [b, a]]) { const own = beside.get(p); if (own) own.add(q); else beside.set(p, new Set([q])); } };
  for (const [place, next] of net) for (const other of next) { const [a, b] = [roomAt.get(place) ?? place, roomAt.get(other) ?? other]; if (a !== b) link(a, b); }
  for (const { floor, cell } of plan.gates) { const room = roomAt.get(`${floor} ${cell}`); if (room) link(room, OUT); }
  const left = new Map([...beside].map(([id, others]) => [id, new Set(others)]));
  const dead = new Set<string>();
  const queue = [...left.keys()].filter((id) => id !== OUT && left.get(id)!.size < 2);
  for (const id of queue) {
    if (dead.has(id)) continue;
    dead.add(id);
    for (const other of left.get(id)!) { const own = left.get(other)!; own.delete(id); if (other !== OUT && own.size < 2) queue.push(other); }
  }
  return { dead, last: new Set([...dead].filter((id) => beside.get(id)!.size === 1)), roomAt, beside };
}

/** How many ways through that share no place there are to be. */
const WAYS = 3;
const isShut = ({ kind }: Room) => NO_DOORS.has(kind) && kind !== 'wallWalk';
/** More doors, wherever two rooms beside each other are far apart on foot: nobody is to go round and round. And as many as it takes for there to be several ways through. */
function withDoors(plan: FloorPlan, starts: readonly string[], ends: ReadonlySet<string>, rng: Rng, detour: number, least: number): FloorPlan | undefined {
  const { cells } = new Storeys(plan);
  const at = new Map<string, Room>();
  for (const room of plan.rooms) for (const id of room.cells) for (let k = 0; k < room.floorsHigh; k++) at.set(`${room.floor + k} ${id}`, room);
  const byWalk = new Set(plan.walkways.flatMap(({ sides, floor, kind }) => sides.flatMap(({ edge }) => (kind === 'outsideStair' ? Array.from({ length: floor }, (_, k) => k + 1) : [floor]).map((f) => `${f} ${middleOf(edge).map((v) => v.toFixed(2)).join()}`))));
  const could = plan.rooms.flatMap((room) => (isShut(room) ? [] : room.cells.flatMap((id) => cells.get(id)!.sides.flatMap((side) => {
    const other = side.beyond && id < side.beyond ? at.get(`${room.floor} ${side.beyond}`) : undefined;
    if (!other || other === room || other.floor !== room.floor || isShut(other) || side.length < 1.5) return [];
    if (byWalk.has(`${room.floor} ${middleOf([side.from, side.to]).map((v) => v.toFixed(2)).join()}`)) return [];
    // A court open to a court is one already, and a cloister has its own way of being open.
    if ((room.openToSky && other.openToSky) || [room, other].some(({ kind }) => kind === 'cloister')) return [];
    const opening: Opening = { floor: room.floor, kind: 'doorway', between: [id, side.beyond!], edge: [side.from, side.to] };
    return [{ opening, order: rng() }];
  })))).sort((p, q) => p.order - q.order);
  const net = netOf(plan);
  const added: Opening[] = [];
  let steps = stepsIn(net, starts);
  const placesOf = ({ between, floor }: Opening) => between.map((id) => `${floor} ${id}`);
  const add = (opening: Opening) => {
    const [a, b] = placesOf(opening);
    added.push(opening);
    net.set(a, [...(net.get(a) ?? []), b]);
    net.set(b, [...(net.get(b) ?? []), a]);
  };
  for (const { opening } of could) {
    const [a, b] = placesOf(opening);
    const [p, q] = [steps.get(a), steps.get(b)];
    if (p === undefined && q === undefined) continue;
    if (p !== undefined && q !== undefined && Math.abs(p - q) < detour) continue;
    add(opening);
    steps = stepsIn(net, starts);
  }
  for (let n = 0; ; n++) {
    const { ways, near } = waysIn(net, starts, ends, WAYS);
    if (ways === WAYS) break;
    const more = could.find(({ opening }) => { const [a, b] = placesOf(opening); return near.has(a) !== near.has(b) && !added.includes(opening); });
    if (!more || n > 15) { if (ways >= least) break; return undefined; }
    add(more.opening);
  }
  // And a second way out of wherever there is but one, if there is anything behind its walls.
  for (;;) {
    const { dead, last, roomAt, beside } = deadEndsOf(plan, net);
    const more = could.find(({ opening }) => {
      if (added.includes(opening)) return false;
      const [a, b] = placesOf(opening);
      const [p, q] = [roomAt.get(a)!, roomAt.get(b)!];
      return (last.has(p) || last.has(q) || (dead.has(p) && dead.has(q))) && !beside.get(p)!.has(q) && (steps.has(a) || steps.has(b));
    });
    if (!more) break;
    add(more.opening);
  }
  return { ...plan, openings: [...plan.openings, ...added] };
}

/** The parts of a castle that hang on the rest of it by one way alone, whatever ways they have among themselves: the rooms of each, the largest first. */
export function pocketsOf(beside: ReadonlyMap<string, ReadonlySet<string>>): Set<string>[] {
  const [order, place, low] = [[] as string[], new Map<string, number>(), new Map<string, number>()];
  const pockets: Set<string>[] = [];
  const go = (room: string, from?: string) => {
    place.set(room, order.push(room) - 1);
    low.set(room, place.get(room)!);
    for (const other of beside.get(room)!) {
      if (other === from) continue;
      if (!place.has(other)) {
        go(other, room);
        if (low.get(other)! > place.get(room)!) pockets.push(new Set(order.slice(place.get(other)!)));
        low.set(room, Math.min(low.get(room)!, low.get(other)!));
      } else low.set(room, Math.min(low.get(room)!, place.get(other)!));
    }
  };
  go('out');
  return pockets.sort((p, q) => q.size - p.size);
}

/** How many terraces a castle gets, how large a part it has to be that one is for, and how many cells one goes along. */
const TERRACES = { most: 7, least: 3, long: 12, atLeast: 4 };
/** Ways over the roofs: a door out into the open, a walk between battlements, and a door back in, for parts that have but one way in. */
function withTerraces(plan: FloorPlan, rng: Rng): FloorPlan {
  const storeys = new Storeys(plan);
  const { cells } = storeys;
  const towers = new Set(plan.towers.flatMap((one) => one.cells));
  const kept = new Set(plan.walkways.flatMap(({ sides }) => sides.map(({ cell }) => cell)));
  const taken = new Set<string>();
  /** A roof that lies open, right over a room. */
  const isRoof = (floor: number, id: string) => {
    if (taken.has(`${floor} ${id}`) || towers.has(id) || kept.has(id) || storeys.at(floor, id) || storeys.at(floor + 1, id)) return false;
    const under = storeys.at(floor - 1, id);
    return !!under && under !== 'solid' && !under.openToSky && !under.rises && !NO_DOORS.has(under.kind);
  };
  const { beside, roomAt } = deadEndsOf(plan, netOf(plan));
  const byId = new Map(plan.rooms.map((room) => [room.id, room]));
  const [rooms, openings]: [Room[], Opening[]] = [[], []];
  const doorInto = (floor: number, side: Side): string | undefined => {
    const id = side.beyond && roomAt.get(`${floor} ${side.beyond}`);
    const room = id ? byId.get(id) : undefined;
    return room && side.length > 1.5 && room.floor === floor && !isShut(room) && !(room.openToSky && room.kind !== 'wallWalk') && room.kind !== 'cloister' ? id : undefined;
  };
  const roofs = plan.floors.flatMap(({ floor }) => [...cells.keys()].filter((id) => floor > 1 && isRoof(floor, id)).map((id) => ({ floor, id })));
  const highest = Math.max(...plan.floors.map(({ floor }) => floor)) + 1;
  roofs.push(...[...cells.keys()].filter((id) => !plan.floors.some(({ floor }) => floor === highest) && isRoof(highest, id)).map((id) => ({ floor: highest, id })));
  const tried = new Set<string>();
  while (rooms.length < TERRACES.most) {
    const pocket = pocketsOf(beside).find((one) => one.size >= TERRACES.least && !tried.has([...one].sort().join()));
    if (!pocket) break;
    tried.add([...pocket].sort().join());
    // The shortest way over the roofs from a room in there to one that is not.
    let way: { ids: string[]; floor: number; first: Side; last: Side } | undefined;
    for (const { floor, id } of roofs) {
      if (taken.has(`${floor} ${id}`)) continue;
      const first = cells.get(id)!.sides.find((side) => { const room = doorInto(floor, side); return room !== undefined && pocket.has(room); });
      if (!first) continue;
      const from = new Map([[id, '']]);
      const queue = [id];
      for (let k = 0; k < queue.length; k++) {
        const ids = [queue[k]];
        while (from.get(ids[0])) ids.unshift(from.get(ids[0])!);
        if (ids.length > Math.min(TERRACES.long, (way?.ids.length ?? Infinity) - 1)) break;
        const last = cells.get(queue[k])!.sides.find((side) => { const room = doorInto(floor, side); return room !== undefined && !pocket.has(room); });
        if (last) { way = { ids, floor, first, last }; break; }
        for (const { beyond, length } of cells.get(queue[k])!.sides) if (beyond && length > 1.2 && !from.has(beyond) && isRoof(floor, beyond)) { from.set(beyond, queue[k]); queue.push(beyond); }
      }
    }
    if (!way) continue;
    put(way.floor, way.ids, [[way.ids[0], way.first], [way.ids[way.ids.length - 1], way.last]]);
  }
  // Where no roof leads out of one, a door through a wall may.
  const walls = plan.rooms.flatMap((room) => (isShut(room) || room.openToSky || room.kind === 'cloister' ? [] : room.cells.flatMap((id) => cells.get(id)!.sides.flatMap((side) => {
    const other = side.beyond && id < side.beyond ? doorInto(room.floor, side) : undefined;
    return other && other !== room.id && !storeys.opening(room.floor, id, side.beyond!) ? [{ room: room.id, other, id, side, floor: room.floor }] : [];
  }))));
  for (;;) {
    const pockets = pocketsOf(beside).filter(({ size }) => size >= TERRACES.least);
    const wall = pockets.flatMap((pocket) => walls.find(({ room, other }) => pocket.has(room) !== pocket.has(other) && !beside.get(room)!.has(other)) ?? [])[0];
    if (!wall) break;
    openings.push({ floor: wall.floor, kind: 'doorway', between: [wall.id, wall.side.beyond!], edge: [wall.side.from, wall.side.to] });
    beside.get(wall.room)!.add(wall.other);
    beside.get(wall.other)!.add(wall.room);
  }
  // And some only to step out on, and see where one is.
  for (const { floor, id } of roofs.map((roof) => ({ roof, order: rng() })).sort((p, q) => p.order - q.order).map(({ roof }) => roof)) {
    if (rooms.length >= TERRACES.atLeast) break;
    if (taken.has(`${floor} ${id}`)) continue;
    const ids = [id];
    for (let k = 0; k < ids.length && ids.length < 4; k++) for (const { beyond, length } of cells.get(ids[k])!.sides) if (ids.length < 4 && beyond && length > 1.2 && !ids.includes(beyond) && isRoof(floor, beyond)) ids.push(beyond);
    const doors = new Map<string, [string, Side]>();
    for (const one of ids) for (const side of cells.get(one)!.sides) { const room = doorInto(floor, side); if (room && !doors.has(room) && byId.get(room)!.kind !== 'wallWalk') doors.set(room, [one, side]); }
    if (ids.length > 1 && doors.size) put(floor, ids, [...doors.values()].slice(0, 2));
  }
  return { ...plan, rooms: [...plan.rooms, ...rooms], openings: [...plan.openings, ...openings] };

  function put(floor: number, ids: string[], doors: readonly (readonly [string, Side])[]) {
    const id = `terrace ${floor} ${ids[0]}`;
    for (const one of ids) taken.add(`${floor} ${one}`);
    rooms.push({ id, kind: 'wallWalk', floor, floorsHigh: 1, openToSky: true, cells: ids, place: null, connection: null });
    beside.set(id, new Set());
    for (const [cell, side] of doors) {
      const room = roomAt.get(`${floor} ${side.beyond}`)!;
      openings.push({ floor, kind: byId.get(room)!.kind === 'wallWalk' ? 'open' : 'doorway', between: [cell, side.beyond!], edge: [side.from, side.to] });
      beside.get(id)!.add(room);
      beside.get(room)!.add(id);
    }
  }
}

export interface Keep { shape: Shape;  plan: FloorPlan; /** Its gates for bridges, a storey over the others, where one comes in and where one leaves. */ wings: readonly [Gate[], Gate[]]; /** The storey that one comes in on, and the one that one leaves on. */ enter: number; leave: number; isTurned: boolean; way: Point; likeness: number[] }
/** A castle that one can go through, or nothing if this one does not lend itself to it. */
export function planKeep(seed: number, shape: Shape, step: number, ways = WAYS): Keep | undefined {
  const rng = createRng(seed);
  let plan: FloorPlan;
  try { plan = createFloorPlan(drawRecipe(rng, shape, Math.abs(step)), Math.floor(rng() * 1e6), { searches: 2500 }); } catch (error) {
    if (error instanceof NoFloorPlan || (error as Error).message.includes('needs') || (error as Error).message.includes('recipe')) return undefined;
    throw error;
  }
  const own = extentOf(plan, plan.gate.inward);
  if (cellsIn(own.across) !== shape.across || cellsIn(own.along) !== shape.along) return undefined;
  // The generator's gate is on its first storey. Where one goes down, that is the way out.
  const isTurned = step < 0;
  const [front, back]: [Point, Point] = [[-plan.gate.inward[0], -plan.gate.inward[1]], plan.gate.inward];
  const high = 1 + Math.abs(step);
  const first = withGates(plan, front, 1, 3);
  const both = withGates(first.plan, back, high, 3);
  // And over them on to the walks along the walls, for bridges from the land.
  const over = [first.gates, both.gates].map((gates) => gates.map(({ floor, ...gate }) => ({ floor: floor + 1, ...gate })));
  const [front2, back2] = [[front, 2, over[0]], [back, high + 1, over[1]]] as const;
  let whole = both.plan;
  const wings = ([front2, back2] as const).map(([out, floor, avoid]) => { const made = withGates(whole, out, floor, 2, { isWalk: true, avoid }); whole = made.plan; return made.gates; });
  const [enter, leave] = isTurned ? [high, 1] : [1, high];
  const [ins, outs] = isTurned ? [both.gates, first.gates] : [first.gates, both.gates];
  const starts = ins.map(({ floor, cell }) => `${floor} ${cell}`);
  whole = withHalls(whole, rng);
  const open = withDoors(whole, starts, new Set(outs.map(({ floor, cell }) => `${floor} ${cell}`)), rng, 9 + Math.floor(rng() * 10), ways);
  if (!open) return undefined;
  plan = withTerraces(open, rng);
  const [near, far] = isTurned ? [wings[1], wings[0]] : wings;
  return { plan, shape, wings: [near, far], enter, leave, isTurned, way: isTurned ? front : back, likeness: likenessOf(plan) };
}

/** Castles come in rows of so many, each chosen from so many for being least like those before it in its row. */
const [ROW, TRIES] = [4, 4];
const chosen = new Map<string, Keep>();
/** The castle of a stretch. `orderOf` says how each is to lie. */
export function keepOf(seed: number, stretch: number, width: number, orderOf: (stretch: number) => { shape: Shape; step: number }): Keep {
  const nameOf = (k: number) => `${seed} ${k} ${width}`;
  for (let k = stretch - ((stretch - 1) % ROW); k <= stretch; k++) {
    if (chosen.has(nameOf(k))) continue;
    const before = Array.from({ length: (k - 1) % ROW }, (_, n) => chosen.get(nameOf(k - 1 - n))!);
    const { shape, step } = orderOf(k);
    let [best, most, found] = [undefined as Keep | undefined, -Infinity, 0];
    // The first of a row has none to be unlike, and those that climb far are hard to find.
    const wanted = before.length && Math.abs(step) < 2 ? TRIES : 2;
    for (let n = 0; n < 60 ? found < wanted : !found && n < 400; n++) {
      // Better one with fewer ways through it than none.
      const keep = planKeep(deriveSeed(seed, `keep ${k} ${n}`), shape, step, n < (Math.abs(step) > 1 ? 150 : 90) ? WAYS : n < 200 ? 2 : 1);
      if (!keep) continue;
      found++;
      // Large rooms in a row rather than many small ones.
      const unlike = -HALLS.over * lostIn(keep.plan) + (before.length ? Math.min(...before.map((other) => Math.hypot(...other.likeness.map((v, i) => v - keep.likeness[i])))) : Math.hypot(...keep.likeness));
      if (unlike > most) [best, most] = [keep, unlike];
    }
    if (!best) throw new Error(`No castle was found for ${nameOf(k)}.`);
    chosen.set(nameOf(k), best);
    if (chosen.size > 12) chosen.delete(chosen.keys().next().value!);
  }
  return chosen.get(nameOf(stretch))!;
}

// ---------------------------------------------------------------- where it lies, and what of it is solid

export interface Lie {
  /** From plan to the section. */
  to(at: Point): [x: number, z: number];
  way: Point;
  /** How high the floor of a storey is. */
  level(floor: number): number;
  /** The lowest floor of all, and where the castle begins and ends, along z. */
  lowest: number;
  /** How high the floor is that one leaves on. */
  leaves: number;
  start: number;
  end: number;
}
const turnedBy = ([ax, ay]: Point) => ([x, y]: Point): [number, number] => [x * ay - y * ax, -(x * ax + y * ay)];
/** How many cells there are from the middle of one of its towers to the next at the other end. */
const cellsIn = (reach: number) => Math.round((reach * ACROSS - 8.48) / CELL);
function extentOf(plan: FloorPlan, way: Point) {
  const storeys = new Storeys(plan);
  const turned = turnedBy(way);
  let [x0, x1, z0, z1] = [Infinity, -Infinity, Infinity, -Infinity];
  for (const { id, cell } of storeys.cells.values()) {
    if (!plan.floors.some(({ floor }) => storeys.at(floor, id))) continue;
    for (const corner of cell.outline) { const [x, z] = turned(corner); [x0, x1, z0, z1] = [Math.min(x0, x), Math.max(x1, x), Math.min(z0, z), Math.max(z1, z)]; }
  }
  return { across: x1 - x0, along: z1 - z0, x: (x0 + x1) / 2, z: (z0 + z1) / 2 };
}
/** How a keep lies across a bridge, in a section so long: in the middle of both, with all of its cells on the walkers' net. */
export function lieOf({ plan, enter, leave, way }: Keep, long: number): Lie {
  const turned = turnedBy(way);
  const { along, x: mx, z: mz } = extentOf(plan, way);
  const onNet = (value: number) => Math.round(value / APART) * APART;
  const [dx, dz] = [onNet(-mx * ACROSS), onNet(-mz * ACROSS - long / 2)];
  const level = (floor: number) => (floor - enter) * RISE;
  return {
    way, level, lowest: level(1), leaves: level(leave), start: (mz + along / 2) * ACROSS + dz, end: (mz - along / 2) * ACROSS + dz,
    to(at) { const [x, z] = turned(at); return [x * ACROSS + dx, z * ACROSS + dz]; },
  };
}

/** An outline that is nibbled at, as those are that octagons stand beside, in pieces that bulge everywhere. */
export function bulging(outline: readonly Point[]): (readonly Point[])[] {
  const many = outline.length;
  const cross = ([ax, ay]: Point, [bx, by]: Point, [cx, cy]: Point) => (bx - ax) * (cy - ay) - (by - ay) * (cx - ax);
  const way = Math.sign(outline.reduce((sum, [px, py], k) => { const [qx, qy] = outline[(k + 1) % many]; return sum + px * qy - qx * py; }, 0));
  const hollow = outline.findIndex((at, k) => cross(outline[(k + many - 1) % many], at, outline[(k + 1) % many]) * way < -1e-6);
  if (hollow < 0) return [outline];
  // Cut from there to whichever other corner leaves the two pieces most alike, by a line that stays inside.
  let [best, least] = [-1, Infinity];
  const from = outline[hollow];
  for (let by = 2; by < many - 1; by++) {
    const to = outline[(hollow + by) % many];
    const isClear = outline.every((p, k) => {
      const q = outline[(k + 1) % many];
      if ([p, q].some((one) => one === from || one === to)) return true;
      return cross(from, to, p) * cross(from, to, q) > 0 || cross(p, q, from) * cross(p, q, to) > 0;
    });
    const [before, after] = [outline[(hollow + many - 1) % many], outline[(hollow + 1) % many]];
    // Within the hollow corner, which is wider than a half turn.
    const isInside = !(cross(from, after, to) * way < -1e-9 && cross(before, from, to) * way < -1e-9);
    if (isClear && isInside && Math.abs(by - many / 2) < least) [best, least] = [by, Math.abs(by - many / 2)];
  }
  if (best < 0) return [outline];
  const own = Array.from({ length: many }, (_, k) => outline[(hollow + k) % many]);
  return [own.slice(0, best + 1), [...own.slice(best), own[0]]].flatMap(bulging);
}
/** Each goes so far into those beside it: nobody is to fall between two of them, on a net that has places right on their borders. */
const HAIR = 0.002;
/** A solid with upright sides over an outline that bulges everywhere. */
export function prism(outline: readonly (readonly [number, number])[], y0: number, y1: number, more: Partial<Solid> = {}): Solid {
  const [xs, zs] = [outline.map(([x]) => x), outline.map(([, z]) => z)];
  const [x0, x1, z0, z1] = [Math.min(...xs) - HAIR, Math.max(...xs) + HAIR, Math.min(...zs) - HAIR, Math.max(...zs) + HAIR];
  const [mx, mz] = [xs.reduce((a, b) => a + b, 0) / xs.length, zs.reduce((a, b) => a + b, 0) / zs.length];
  const sides = outline.flatMap(([px, pz], k) => {
    const [qx, qz] = outline[(k + 1) % outline.length];
    const [dx, dz] = [qx - px, qz - pz];
    const long = Math.hypot(dx, dz);
    if (long < 1e-6 || Math.abs(dx) < 1e-6 || Math.abs(dz) < 1e-6) return [];
    let [nx, nz] = [dz / long, -dx / long];
    if (nx * (mx - px) + nz * (mz - pz) > 0) [nx, nz] = [-nx, -nz];
    return [{ nx, nz, most: nx * (px - x0) + nz * (pz - z0) + HAIR }];
  });
  return { x0, x1, y0, y1, z0, z1, ...(sides.length ? { sides } : {}), ...more };
}
/** One that slopes from a place at `y0` to another at `y1`. */
export function ramp(outline: readonly (readonly [number, number])[], [ax, az]: readonly [number, number], [bx, bz]: readonly [number, number], y0: number, y1: number, thick?: number): Solid {
  const solid = prism(outline, y0, y1);
  const long = Math.hypot(bx - ax, bz - az);
  const [nx, nz] = [(bx - ax) / long, (bz - az) / long];
  const from = nx * (ax - solid.x0) + nz * (az - solid.z0);
  return { ...solid, slope: { nx, nz, from, to: from + long }, ...(thick ? { thick } : {}) };
}

/** How thick floors are, and how high what one leans on is, in metres. */
const SLAB = 0.5;
const RAIL = 1.4;
/** Where guards stand on a roof: how far over it, from where to where behind its edge, and half as broad as this. The last three in units. */
const LEDGE = { up: 1.1, half: 0.38, from: 0.16, to: 0.72 };

export function solidsOf(dressed: DressedCastle, lie: Lie, deep: number): { solids: Solid[]; lookouts: Lookout[]; ledges: Solid[] } {
  const { storeys } = dressed;
  const { plan } = storeys;
  const { to, level } = lie;
  const solids: Solid[] = [];
  const lookouts: Lookout[] = [];
  const put = (outline: readonly Point[], y0: number, y1: number, more: Partial<Solid> = {}) => { for (const part of bulging(outline)) solids.push(prism(part.map(to), y0, y1, more)); };
  /** A strip along an edge, from one share of a unit in from it to another, with what is open on the left of the way from its first end. */
  const strip = ([p, q]: readonly [Point, Point], s0: number, s1: number, in0: number, in1: number): Point[] => {
    const [dx, dy] = direction(p, q);
    return [[s0, in0], [s1, in0], [s1, in1], [s0, in1]].map(([s, t]): Point => [p[0] + dx * s - dy * t, p[1] + dy * s + dx * t]);
  };
  const lengthOf = ([p, q]: readonly [Point, Point]) => Math.hypot(q[0] - p[0], q[1] - p[1]);

  for (const { id, cell: { outline }, sides, centre } of storeys.cells.values()) {
    const isOver = storeys.isOverChannel(id);
    // Stone through and through goes on up as one.
    let from: number | undefined;
    for (let floor = 1; floor <= storeys.highest + 1; floor++) {
      const isSolid = storeys.at(floor, id) === 'solid';
      if (isSolid) from ??= floor;
      else if (from !== undefined) { put(outline, from > 1 ? level(from) : isOver ? level(1) - SLAB : deep, level(floor), storeys.at(floor, id) ? {} : { isRoof: true }); from = undefined; }
    }
    for (let floor = 1; floor <= storeys.highest; floor++) {
      const here = storeys.at(floor, id);
      if (here === 'solid') continue;
      const y = level(floor);
      if (here) {
        // A stairwell's upper landings, and the tops of stairs, come with those.
        if (here.floor === floor) put(outline, floor === 1 && !isOver ? deep : y - SLAB, y);
        if (!here.openToSky && !storeys.at(floor + 1, id)) put(outline, y + RISE - 0.3, y + RISE + 0.8, { isRoof: true });
      }
      for (const side of sides) {
        const stand = storeys.standing(floor, id, side);
        if (stand.kind === 'clear') continue;
        const edge = [side.from, side.to] as const;
        if (stand.kind !== 'wall') { put(strip(edge, 0, side.length, 0, HALF_WALL), y, y + RAIL); continue; }
        // The outer half of a wall, but not of stone that is there anyway.
        if (!here && storeys.at(floor, side.beyond) === 'solid') continue;
        if (!stand.opening) { put(strip(edge, 0, side.length, 0, HALF_WALL), y, y + RISE); continue; }
        const { width, springing, top, sill } = wayThrough(stand.opening, side.length);
        const jamb = (side.length - width) / 2;
        put(strip(edge, 0, jamb, 0, HALF_WALL), y, y + RISE);
        put(strip(edge, side.length - jamb, side.length, 0, HALF_WALL), y, y + RISE);
        put(strip(edge, jamb, side.length - jamb, 0, HALF_WALL), y + (springing + (top - springing) * 0.7) * UNIT, y + RISE);
        if (sill) put(strip(edge, jamb, side.length - jamb, 0, HALF_WALL), y, y + sill * UNIT);
      }
      // The guards' places: on the walks over either end.
      if (here && here.kind === 'wallWalk' && floor > 1) {
        const [x, z] = to(centre);
        for (const isRear of [false, true]) if (isRear ? z < lie.end + 9 : z > lie.start - 9) lookouts.push({ x0: x - 2, x1: x + 2, z0: z - 2, z1: z + 2, y, isBalcony: false, isRear });
      }
    }
  }

  for (const { kind, bottom, top, over } of plan.stairs) {
    const y = level(bottom.floor);
    const cell = storeys.cells.get(bottom.cell)!;
    if (kind === 'spiral') {
      const { steps, landing } = spiralSteps(cell.cell.outline, cell.centre, landingOf(plan, bottom.floor, cell));
      const [cx, cz] = to(cell.centre);
      const EACH = 3;
      const outer = steps.map(({ outline }) => outline[4]).concat([steps[steps.length - 1].outline[3]]);
      for (let k = 0; k < steps.length; k += EACH) {
        const [p, q] = [to(outer[k]), to(outer[k + EACH])];
        const wedge = prism([[cx, cz], p, q], y + (RISE * k) / steps.length, y + (RISE * (k + EACH)) / steps.length, { thick: 0.6 });
        const angle = Exact.atan2(p[1] - cz, p[0] - cx);
        const turn = Exact.atan2(q[1] - cz, q[0] - cx) - angle;
        solids.push({ ...wedge, winds: { x: cx - wedge.x0, z: cz - wedge.z0, from: angle, turn: Exact.atan2(Exact.sin(turn), Exact.cos(turn)) } });
      }
      const [first, last] = [landing.outline[4], landing.outline[3]];
      solids.push(prism([[cx, cz], to(first), to(last)], y + RISE - 0.35, y + RISE));
      solids.push({ x0: cx - 0.3, x1: cx + 0.3, z0: cz - 0.3, z1: cz + 0.3, y0: y, y1: y + RISE + 1.2 });
      // A low wall at the head of the last turn, over its own first steps.
      if (!plan.stairs.some((one) => one.kind === 'spiral' && one.bottom.cell === top.cell && one.bottom.floor === top.floor)) {
        const [ix, iz] = to(last);
        const [ox, oz] = [ix - cx, iz - cz];
        const long = Math.hypot(ox, oz);
        const [nx, nz] = [(-oz / long) * 0.12, (ox / long) * 0.12];
        solids.push(prism([[cx + nx, cz + nz], [ix + nx, iz + nz], [ix - nx, iz - nz], [cx - nx, cz - nz]], y + RISE - 0.5, y + RISE + RAIL));
      }
    } else if (kind === 'straight') {
      const edgeAt = (floor: number, id: string) => plan.openings.find((one) => one.floor === floor && one.between.includes(id) && one.kind !== 'open')!.edge;
      const lower = plan.rooms.find(({ id }) => id === cellRoom(plan, bottom.floor, bottom.cell))?.cells.find((id) => id !== top.cell) ?? bottom.cell;
      const [foot, head] = [edgeAt(bottom.floor, lower), edgeAt(top.floor, top.cell)];
      const [p, q] = [middleOf(foot), middleOf(head)];
      const half = lengthOf(head) / 2;
      const [dx, dy] = direction(p, q);
      const outline = [[p, half], [p, -half], [q, -half], [q, half]].map(([at, by]) => to([(at as Point)[0] - dy * (by as number), (at as Point)[1] + dx * (by as number)]));
      solids.push(ramp(outline, to(p), to(q), y, y + RISE));
    } else {
      const [first, corner, last] = over!.map((id) => storeys.cells.get(id)!.centre);
      const run = (at: Point, way: Point, low: number) => {
        const [p, q]: Point[] = [[at[0] - way[0] * HALF_CELL, at[1] - way[1] * HALF_CELL], [at[0] + way[0] * HALF_CELL, at[1] + way[1] * HALF_CELL]];
        const outline = [[p, HALF_CELL], [p, -HALF_CELL], [q, -HALF_CELL], [q, HALF_CELL]].map(([one, by]) => to([(one as Point)[0] - way[1] * (by as number), (one as Point)[1] + way[0] * (by as number)]));
        solids.push(ramp(outline, to(p), to(q), low, low + RISE / 2, SLAB));
      };
      run(first, direction(first, corner), y);
      put(storeys.cells.get(over![1])!.cell.outline, y + RISE / 2 - SLAB, y + RISE / 2);
      run(last, direction(corner, last), y + RISE / 2);
    }
  }
  for (const { landings, from } of plan.stairwells) landings.forEach((id, k) => { if (k) put(storeys.cells.get(id)!.cell.outline, level(from + k) - SLAB, level(from + k)); });

  for (const walkway of plan.walkways) {
    const { sides, floor, kind, isRing } = walkway;
    const isStair = kind === 'outsideStair';
    const pieces = isStair ? stairDeck(walkway).pieces : sides.map(({ edge }, side) => ({ side, from: 0, to: lengthOf(edge), low: (floor - 1) * 2, high: (floor - 1) * 2 }));
    const heightOf = (up: number) => level(1) + up * UNIT;
    for (const { side, from, to: until, low, high } of pieces) {
      const { edge } = sides[side];
      const outline = strip(edge, from, until, 0, WALKWAY_REACH).map(to);
      if (Math.abs(high - low) < 1e-6) solids.push(prism(outline, heightOf(low) - (isStair ? heightOf(low) - level(1) : SLAB), heightOf(low)));
      else {
        const [a, b] = [strip(edge, from, from, 0, 0)[0], strip(edge, until, until, 0, 0)[0]].map(to);
        solids.push(high > low ? ramp(outline, a, b, heightOf(low), heightOf(high)) : ramp(outline, b, a, heightOf(high), heightOf(low)));
      }
    }
    // Round the corners of what they run along.
    const y = level(floor);
    if (!isStair) sides.forEach(({ edge }, k) => {
      if (k + 1 >= sides.length && !isRing) return;
      const next = sides[(k + 1) % sides.length].edge;
      const [[ax, ay], [bx, by]] = [direction(...edge), direction(...next)];
      if (ax * by - ay * bx > -0.01) return;
      const at = edge[1];
      const [n, m]: Point[] = [[-ay, ax], [-by, bx]];
      const w = WALKWAY_REACH;
      const far = w / (1 + n[0] * m[0] + n[1] * m[1]);
      put([at, [at[0] + n[0] * w, at[1] + n[1] * w], [at[0] + (n[0] + m[0]) * far, at[1] + (n[1] + m[1]) * far], [at[0] + m[0] * w, at[1] + m[1] * w]], y - SLAB, y);
    });
    if (kind === 'balcony') for (const { edge } of sides) {
      const [x, z] = to(strip(edge, lengthOf(edge) / 2, lengthOf(edge) / 2, 0.4, 0.4)[0]);
      for (const isRear of [false, true]) if (isRear ? z < lie.end + 9 : z > lie.start - 9) lookouts.push({ x0: x - 2, x1: x + 2, z0: z - 2, z1: z + 2, y, isBalcony: false, isRear });
    }
  }

  // And up on the roofs, on a ledge behind the battlements.
  const ledges: Solid[] = [];
  for (const { floor, cell, kind, edges } of layOutRoofs(storeys).values()) {
    if (kind !== 'pitched') continue;
    storeys.cells.get(cell)!.sides.forEach((side, k) => {
      if (!edges[k] || side.length < 1.5) return;
      const edge = [side.from, side.to] as const;
      const [out, middle] = [to(strip(edge, side.length / 2, side.length / 2, 0, 0)[0]), to(strip(edge, side.length / 2, side.length / 2, 1, 1)[0])];
      const isRear = out[1] < middle[1];
      if (Math.abs(out[1] - middle[1]) < 0.9 * ACROSS || level(floor) < (isRear ? lie.leaves : 0) + 5) return;
      const y = level(floor) + LEDGE.up;
      const outline = strip(edge, side.length / 2 - LEDGE.half, side.length / 2 + LEDGE.half, LEDGE.from, LEDGE.to).map(to);
      const ledge = prism(outline, y - LEDGE.up, y);
      if (ledges.some(({ x0, z0 }) => Math.hypot(x0 - ledge.x0, z0 - ledge.z0) < 9)) return;
      ledges.push(ledge);
      solids.push(ledge);
      lookouts.push({ x0: ledge.x0, x1: ledge.x1, z0: ledge.z0, z1: ledge.z1, y, isBalcony: true, isRear });
    });
  }

  // Balustrades: a baluster every half a metre, in rows.
  const { pieces } = dressed.walkways;
  const flat = (k: number): [number, number] => to([pieces[k].at[0], pieces[k].at[1]]);
  for (let k = 0; k < pieces.length;) {
    let last = k;
    while (last + 1 < pieces.length && last - k < 5 && pieces[last + 1].room === pieces[k].room && Math.hypot(pieces[last + 1].at[0] - pieces[last].at[0], pieces[last + 1].at[1] - pieces[last].at[1]) < 0.21
      && (last === k || isInLine(pieces[k].at, pieces[last].at, pieces[last + 1].at))) last++;
    const [[ax, az], [bx, bz]] = [flat(k), flat(last)];
    const long = Math.hypot(bx - ax, bz - az);
    const [dx, dz] = long > 0.01 ? [(bx - ax) / long, (bz - az) / long] : [1, 0];
    const [e, t] = [0.25, 0.14];
    const [low, high] = [Math.min(pieces[k].at[2], pieces[last].at[2]), Math.max(pieces[k].at[2], pieces[last].at[2])].map((up) => level(1) + up * UNIT);
    solids.push(prism([[ax - dx * e - dz * t, az - dz * e + dx * t], [bx + dx * e - dz * t, bz + dz * e + dx * t], [bx + dx * e + dz * t, bz + dz * e - dx * t], [ax - dx * e + dz * t, az - dz * e - dx * t]], low - 0.15, high + RAIL));
    k = last + 1;
  }
  return { solids, lookouts, ledges };
}
const cellRoom = (plan: FloorPlan, floor: number, cell: string) => plan.rooms.find((room) => room.cells.includes(cell) && room.floor <= floor && floor <= room.floor + room.floorsHigh - 1)?.id;
const isInLine = ([ax, ay]: readonly number[], [bx, by]: readonly number[], [cx, cy]: readonly number[]) => Math.abs((bx - ax) * (cy - ay) - (by - ay) * (cx - ax)) < 1e-3;
