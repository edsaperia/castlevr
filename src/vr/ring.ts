// The ring of runes as the player sees it: a tube of light that they look through, with the six systems written round it. They turn it
// like a wheel, with both hands on the upright strokes between the names; scrolls dock at its bottom, which is ahead; and every hit from
// a side breaks a rune on that side.
import * as THREE from 'three';
import { METRES_PER_UNIT, metres } from '../scale';
import type { Glows } from './glows';
import { createInk, createSheet, heatTo, inkTime, type Ink, type Tube } from './ink';
import { colFrom, COLS, fitsAnywhere, footOf, landing, ROWS, SHAPES, strengths, SYSTEMS, systemOf, topOf, WIDE, type Rune } from './runes';
import { noStrokes, SIGNS, spell, write } from './signs';
import type { Sounds } from './sounds';

const STEP = (2 * Math.PI) / COLS;
/**
 * In a headset one stands in it, as in a hoop at the height of the navel: its bottom is before one and its top behind, and its rows go up. On a screen,
 * where nobody can look down at themselves, one looks through it. `lean` is how far it is tipped up from that, in radians, and `low` how far its middle
 * is under the eyes.
 */
const TUBES = {
  headset: { radius: 0.52, ahead: 0.06, cell: 0.52 * STEP, reach: 0.15, lean: 1.2, low: 0.6 },
  screen: { radius: 0.72, ahead: 1.28, cell: 0.72 * STEP, reach: 0.4, lean: 0, low: 0 },
} satisfies Record<string, Tube & { lean: number; low: number }>;
/** How large a sign is, how far off the wall it stands, and how large the letters of a name are and how far along they stand, in cells. */
const [SIGN, LIFT, LETTER, MOUTH] = [0.72, 0.13, 0.36, -0.3];
/** The upright strokes: how long they are and how far off the wall. */
const BAR = { long: 1.15, lift: 0.45 };
/** How near a hand has to point to one to take hold of it, and for it to start to light up, in metres. */
const [GRIPS, NEARS] = [0.11, 0.26];
/** The most corners that any sign has. */
const CORNERS = Math.max(...SIGNS.map((sign) => { const one = noStrokes(); write(one, 0, sign); return one.slot.length; }));
/** In a headset the ring turns after the head only once that looks so far aside, in radians, and then at this pace; until then it comes round slowly. */
const FOLLOWS = { from: 0.7, pace: 5, slowly: 0.25 };
/** From how near the player the signs of a scroll rise, and how far to a side it may be to dock, in metres and radians. */
const RISES = { from: 6.5, for: 0.9, aside: (48 * Math.PI) / 180 };
/** Seconds that a piece takes to dock, and that each of its gifts is told. */
const [DOCKS, TELLS] = [0.55, 3.6];
/** The colour of a rune whose row is not known yet. */
const COOL = 0.6;
/** Those rows that do something in the game by now, as system and row: the others are told with a note. */
export const BUILT = new Set(['2 0', '2 1', '2 2', '3 0']);

export interface Offer { shape: number; at: { x: number; y: number; z: number } }
export type Ring = ReturnType<typeof createRing>;

export function createRing({ stand, glows, sounds, tell, buzz }: {
  /** What the head moves about in, in metres. */
  stand: THREE.Object3D;
  glows: Glows;
  sounds: Sounds;
  tell(words: string, more: string): void;
  buzz(hand: number, strength: number, ms: number): void;
}) {
  const tube = { ...TUBES.headset };
  const object = new THREE.Group();
  object.name = 'ring';
  stand.add(object);
  const all = noStrokes();
  SYSTEMS.forEach(({ name }, k) => {
    write(all, k, spell(name), { size: LETTER, pen: { across: 0.085, up: 0.115 }, back: 1.1 });
    const parts = 8;
    const line = Array.from({ length: parts + 1 }, (_, n) => [0, n / parts - 0.5] as const);
    write(all, 6 + k, [line], { size: BAR.long, pen: { across: 0.024, up: 0 }, back: 0.35, there: ([, y]) => Math.max(0, Math.cos(y * Math.PI)) ** 1.2 });
  });
  const names = createSheet(createInk(12, { tube, isOver: true }), all.slot.length);
  const written = createSheet(createInk(COLS * ROWS, { tube, isOver: true }), COLS * ROWS * CORNERS);
  names.mesh.renderOrder = 17;
  written.mesh.renderOrder = 18;
  object.add(names.mesh, written.mesh);
  names.lay(all);
  /** What lies on a scroll, or rises from it, and what is on its way into the ring. */
  const pieces = [0, 1].map(() => {
    const sheet = createSheet(createInk(4, { tube }), 4 * CORNERS);
    const group = new THREE.Group();
    group.scale.setScalar(metres(1));
    group.add(sheet.mesh);
    sheet.mesh.renderOrder = 16;
    return { sheet, group };
  });
  let [lying, coming] = pieces;
  let offered: { one: Offer; rise: number } | undefined;
  let docking: { shape: number; col: number; row: number; age: number; from: THREE.Vector3; facing: THREE.Quaternion } | undefined;

  let runes: Rune[] = [];
  let ids = 0;
  /** How many places it has been turned clockwise, and how far it is seen to be. */
  let [turned, shown] = [0, 0];
  let warmth = strengths(runes);
  /** Seconds since each rune was written. */
  const ages = new Map<number, number>();
  const lit = SYSTEMS.map(() => 0);
  const hands: { near?: number; bar?: number; angle?: number }[] = [{}, {}];
  let gifts: [number, number][] = [];
  let telling: { system: number; row: number; age: number } | undefined;
  let drops: { at: THREE.Vector3; way: THREE.Vector3; colour: THREE.Color; age: number; lasts: number }[] = [];
  let isShown = false;
  let sinceRefused = Infinity;
  let fade = 0;
  const [colour, white, at, way, eye, flat] = [new THREE.Color(), new THREE.Color(1, 0.95, 0.85), new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()];
  const [yaw, looks] = [new THREE.Quaternion(), new THREE.Quaternion()];
  const [UP, ASIDE] = [new THREE.Vector3(0, 1, 0), new THREE.Vector3(1, 0, 0)];
  const facing = { yaw: 0 };
  const inverse = new THREE.Matrix4();

  const signsOf = (sheet: typeof written, signs: readonly number[]) => {
    const strokes = noStrokes();
    signs.forEach((sign, k) => write(strokes, k, SIGNS[sign], { size: SIGN }));
    sheet.lay(strokes);
  };
  const ink = (own: Ink, k: number, x: number, y: number, h: number, tint: THREE.Color, there: number) => {
    own.uniforms.place.value[k].set(x, y, h, 1);
    own.uniforms.tint.value[k].set(tint.r, tint.g, tint.b, there);
  };
  const short = (angle: number) => Math.atan2(Math.sin(angle), Math.cos(angle));
  /** A place on the wall, in the ring's own space. */
  const onWall = (col: number, along: number, off: number, to: THREE.Vector3) => {
    const far = tube.radius - off * tube.cell;
    return to.set(Math.sin(col * STEP) * far, Math.cos(col * STEP) * far, -(tube.ahead + along * tube.reach));
  };
  /** The swell of light with which something is told: twice, and slowly, for nothing here may flicker. */
  const swell = () => (telling ? Math.sin(Math.min(1, telling.age / TELLS) * 2 * Math.PI) ** 2 : 0);

  /** A rune breaks, and its colour sprays inwards. Nothing falls. */
  function burst({ col, row }: Rune, many: number) {
    heatTo(colour, Math.max(COOL, warmth[systemOf(col)][row]));
    for (let k = 0; k < many; k++) {
      onWall(col + shown + (Math.random() - 0.5) * SIGN, row + 0.5 + (Math.random() - 0.5) * SIGN, LIFT, at);
      const out = new THREE.Vector3(-at.x, -at.y, 0).multiplyScalar(0.4 + 0.6 * Math.random());
      drops.push({ at: at.clone(), way: out.add(new THREE.Vector3((Math.random() - 0.5) * 0.3, (Math.random() - 0.5) * 0.3, (Math.random() - 0.5) * 0.4)), colour: colour.clone(), age: 0, lasts: 0.6 + 0.7 * Math.random() });
    }
    if (drops.length > 260) drops.splice(0, drops.length - 260);
  }
  function rewrite() { signsOf(written, runes.map(({ sign }) => sign)); }
  /** Which of the strokes a hand points nearest to, and how near. */
  function nearest(pointer: THREE.Object3D): { bar: number; far: number } {
    inverse.copy(object.matrixWorld).invert();
    eye.setFromMatrixPosition(pointer.matrixWorld).applyMatrix4(inverse);
    way.set(0, 0, -1).transformDirection(pointer.matrixWorld).transformDirection(inverse);
    let best = { bar: 0, far: Infinity };
    for (let bar = 0; bar < SYSTEMS.length; bar++) for (let k = -2; k <= 2; k++) {
      onWall(bar * WIDE + WIDE / 2 + shown, MOUTH + (k / 5) * BAR.long, BAR.lift, at);
      const along = Math.max(0, Math.min(3, flat.subVectors(at, eye).dot(way)));
      const far = flat.copy(eye).addScaledVector(way, along).distanceTo(at);
      if (far < best.far) best = { bar, far };
    }
    return best;
  }
  /** How far round the tube a hand points, clockwise from its top. `nearest` has just found `eye` and `way`. */
  function angleOf(): number | undefined {
    const wall = tube.radius - BAR.lift * tube.cell;
    const [a, b, c] = [way.x ** 2 + way.y ** 2, eye.x * way.x + eye.y * way.y, eye.x ** 2 + eye.y ** 2 - wall ** 2];
    const along = a > 1e-4 && c < 0 ? (-b + Math.sqrt(b * b - a * c)) / a : Infinity;
    if (along < 3) at.copy(eye).addScaledVector(way, along);
    else if (Math.hypot(eye.x, eye.y) > 0.15) at.copy(eye);
    else return undefined;
    return Math.atan2(at.x, at.y);
  }
  const isHeld = () => hands.every(({ bar }) => bar !== undefined);
  function letGo() { turned = Math.round(shown); }
  /** Takes what it is offered into the ring, if there is room for it there. */
  function dock(one: Offer): boolean {
    const col = footOf(one.shape, turned);
    const row = landing(runes, one.shape, col);
    if (row === undefined) {
      if (sinceRefused > 4) {
        sinceRefused = 0;
        sounds.play('pop', 0.4, 0.6);
        if (fitsAnywhere(runes, one.shape)) tell('No room here', 'Turn the ring');
        else tell('This scroll fits nowhere', '');
      }
      return false;
    }
    if (isHeld()) letGo();
    for (const hand of hands) hand.bar = undefined;
    docking = { shape: one.shape, col, row, age: 0, from: lying.group.position.clone(), facing: lying.group.quaternion.clone() };
    [lying, coming] = [coming, lying];
    offered = undefined;
    sounds.play('found', 0.8);
    return true;
  }
  function docked() {
    if (!docking) return;
    const { shape, col, row } = docking;
    docking = undefined;
    const { cells, signs } = SHAPES[shape];
    const added = cells.map(([a, b], k): Rune => ({ id: ids++, col: (col + a) % COLS, row: row + b, sign: signs[k] }));
    runes.push(...added);
    for (const { id } of added) ages.set(id, 0);
    rewrite();
    sounds.play('thump', 0.3, 2.2);
    for (const k of [0, 1]) buzz(k, 0.6, 90);
    for (const { col: c, row: r } of added) if (!gifts.some(([s, q]) => s === systemOf(c) && q === r)) gifts.push([systemOf(c), r]);
  }

  return {
    object,
    /** What floats in the world and not before the eyes. */
    pieces: pieces.map(({ group }) => group),
    runes: () => runes as readonly Rune[],
    strengths: () => strengths(runes),
    turned: () => turned,
    /** Empties it, for a new game. */
    clear() {
      runes = [];
      turned = shown = 0;
      [docking, offered, telling, gifts, drops] = [undefined, undefined, undefined, [], []];
      for (const hand of hands) hand.bar = undefined;
      rewrite();
    },
    /** A trigger is pulled: whether that takes hold of a stroke. Each hand has to have one of its own, so both have to be near one. */
    press(k: number): boolean {
      const [own, other] = [hands[k], hands[1 - k]];
      if (!isShown || docking || own?.near === undefined) return false;
      const others = other.bar ?? other.near;
      if (others === undefined || others === own.near) return false;
      own.bar = own.near;
      own.angle = undefined;
      buzz(k, 0.5, 40);
      sounds.play('pop', 0.25, 1.6);
      return true;
    },
    /** One is let go: whether it held a stroke. */
    release(k: number): boolean {
      if (hands[k]?.bar === undefined) return false;
      if (isHeld()) letGo();
      hands[k].bar = undefined;
      return true;
    },
    /** Turns it so many places, for whoever has no hands to do it with. */
    turn(places: number) {
      if (!isShown || docking) return;
      turned += places;
      sounds.play('pop', 0.2, 1.5);
    },
    /** A hit from a place, in metres, breaks the furthest rune on that side. It gives whether there was one: a gap lets it through. */
    hit(from: { x: number; z: number }): boolean {
      object.getWorldPosition(at).multiplyScalar(METRES_PER_UNIT);
      const [x, z] = [from.x - at.x, from.z - at.z];
      way.set(0, 0, -1).applyAxisAngle(UP, facing.yaw).transformDirection(stand.matrixWorld);
      const angle = Math.atan2(z * way.x - x * way.z, x * way.x + z * way.z);
      const struck = topOf(runes, colFrom(angle, Math.round(shown)));
      if (!struck) {
        for (const one of runes) burst(one, 10);
        return false;
      }
      burst(struck, 70);
      runes = runes.filter((one) => one !== struck);
      rewrite();
      return true;
    },
    /**
     * Has the signs of a scroll near by light up and rise to the height of the ring, and dock as the player walks into them. It gives whether they have
     * docked. Places are in metres.
     */
    offer(one: Offer | undefined, head: { x: number; y: number; z: number }, seconds: number): boolean {
      sinceRefused += seconds;
      if (!one || Math.hypot(one.at.x - head.x, one.at.z - head.z) > RISES.from) one = undefined;
      if (one && offered?.one !== one && (!offered || offered.rise <= 0)) {
        offered = { one, rise: 0 };
        signsOf(lying.sheet, SHAPES[one.shape].signs);
      }
      if (!offered) { lying.group.visible = false; return false; }
      const isWanted = offered.one === one && isShown;
      offered.rise = Math.max(0, Math.min(1, offered.rise + (isWanted ? seconds : -seconds) / RISES.for));
      if (!isWanted && !offered.rise) { offered = undefined; return false; }
      const { shape, at: foot } = offered.one;
      const { deep, cells, broad } = SHAPES[shape];
      const rise = offered.rise ** 2 * (3 - 2 * offered.rise);
      const long = Math.hypot(foot.x - head.x, foot.z - head.z);
      // Where the eyes would be for it to lie at the far end of their ring.
      const off = tube.ahead + (ROWS + deep / 2) * tube.reach;
      const before = tube.radius * Math.sin(tube.lean) + off * Math.cos(tube.lean);
      const under = tube.radius * Math.cos(tube.lean) - off * Math.sin(tube.lean);
      const [dx, dz] = long > 0.05 ? [(foot.x - head.x) / long, (foot.z - head.z) / long] : [0, -1];
      const [low, high] = [foot.y + under + 0.1, head.y - tube.low];
      lying.group.visible = true;
      lying.group.position.set(metres(foot.x - dx * before), metres(low + (high - low) * rise), metres(foot.z - dz * before));
      lying.group.quaternion.setFromAxisAngle(UP, Math.atan2(-dx, -dz)).multiply(looks.setFromAxisAngle(ASIDE, tube.lean));
      heatTo(colour, COOL * rise);
      cells.forEach(([a, b], k) => ink(lying.sheet.mesh.material, k, COLS / 2 - Math.floor(broad / 2) + a, ROWS + b + 0.5, LIFT + 0.05 * Math.sin(inkTime.value * 1.1 + k), colour, rise));
      glows.add(at.set(foot.x, foot.y + 0.1 + (high - under - foot.y) * rise, foot.z).multiplyScalar(metres(1)), metres(0.9), colour, 0.16 * rise);
      if (docking || !isWanted || offered.rise < 1 || long > before + 0.12) return false;
      way.set(0, 0, -1).applyAxisAngle(UP, facing.yaw).transformDirection(stand.matrixWorld);
      if (long > 0.4 && Math.acos(Math.max(-1, Math.min(1, (way.x * dx + way.z * dz) / Math.hypot(way.x, way.z)))) > RISES.aside) return false;
      return dock(offered.one);
    },
    /** Moves it on. `head` is where the eyes are in what they move about in, and `pointers` are the hands, if they are there and nothing else has them. */
    draw(seconds: number, { head, pointers, isInHeadset, isOn }: { head: { at: THREE.Vector3; way: THREE.Quaternion }; pointers: readonly (THREE.Object3D | undefined)[]; isInHeadset: boolean; isOn: boolean }) {
      inkTime.value += seconds;
      isShown = isOn;
      fade = Math.max(0, Math.min(1, fade + (isOn ? seconds : -seconds) / 0.5));
      Object.assign(tube, isInHeadset ? TUBES.headset : TUBES.screen);
      // Where they look. In a headset it stays as it is while they look about in it.
      way.set(0, 0, -1).applyQuaternion(head.way);
      const isLevel = Math.hypot(way.x, way.z) > 0.15;
      const aside = isLevel ? short(Math.atan2(-way.x, -way.z) - facing.yaw) : 0;
      if (!isInHeadset || !fade) facing.yaw += aside;
      else if (!isHeld()) facing.yaw += Math.sign(aside) * Math.max(0, Math.abs(aside) - FOLLOWS.from) * (1 - Math.exp(-seconds * FOLLOWS.pace)) + aside * (1 - Math.exp(-seconds * FOLLOWS.slowly));
      const pitch = isInHeadset ? tube.lean : Math.asin(Math.max(-1, Math.min(1, way.y)));
      object.position.copy(head.at).y -= tube.low;
      object.quaternion.copy(yaw.setFromAxisAngle(UP, facing.yaw)).multiply(looks.setFromAxisAngle(ASIDE, pitch));
      object.updateMatrixWorld(true);

      // The hands on the wheel.
      const near = SYSTEMS.map(() => 0);
      const moved: number[] = [];
      hands.forEach((hand, k) => {
        const pointer = isOn ? pointers[k] : undefined;
        if (!pointer) { hand.near = undefined; if (hand.bar !== undefined) { if (isHeld()) letGo(); hand.bar = undefined; } return; }
        const { bar, far } = nearest(pointer);
        hand.near = far < GRIPS ? bar : undefined;
        if (hand.bar === undefined) { near[bar] = Math.max(near[bar], 0.7 * Math.max(0, Math.min(1, (NEARS - far) / (NEARS - GRIPS)))); return; }
        near[hand.bar] = 1;
        const angle = angleOf();
        if (angle !== undefined && hand.angle !== undefined) { const by = short(angle - hand.angle); if (Math.abs(by) < 0.5) moved.push(by); }
        hand.angle = angle ?? hand.angle;
      });
      if (isHeld()) {
        const was = Math.round(shown);
        shown += moved.reduce((sum, by) => sum + by, 0) / 2 / STEP;
        if (Math.round(shown) !== was) { sounds.play('pop', 0.15, 1.8); for (const k of [0, 1]) buzz(k, 0.3, 25); }
      } else shown += (turned - shown) * (1 - Math.exp(-seconds * 14));
      near.forEach((one, k) => { lit[k] += (one - lit[k]) * (1 - Math.exp(-seconds * 12)); });

      // What is told, one thing after another, as soon as it is written.
      if (telling && (telling.age += seconds) > TELLS) telling = undefined;
      while (!telling && !docking && gifts.length) {
        const [system, row] = gifts.shift()!;
        const many = strengths(runes)[system][row];
        if (!many) continue;
        telling = { system, row, age: 0 };
        tell(SYSTEMS[system].rows[row].says[many - 1], BUILT.has(`${system} ${row}`) ? '' : 'Not in the game yet');
        sounds.play('twinkle', 0.35, 0.8 + 0.15 * many);
      }

      const now = strengths(runes);
      warmth = warmth.map((rows, k) => rows.map((heat, row) => heat + (now[k][row] - heat) * (1 - Math.exp(-seconds * 4))));
      object.visible = fade > 0;
      SYSTEMS.forEach((_, k) => {
        ink(names.mesh.material, k, k * WIDE + shown, MOUTH, LIFT, heatTo(colour, 0), fade);
        heatTo(colour, 0).lerp(white, lit[k] * (hands.some(({ bar }) => bar === k) ? 0.95 : 0.7));
        ink(names.mesh.material, 6 + k, k * WIDE + WIDE / 2 + shown, MOUTH, BAR.lift, colour, fade * (0.75 + 0.25 * lit[k]));
      });
      runes.forEach(({ id, col, row }, k) => {
        const age = (ages.get(id) ?? 9) + seconds;
        ages.set(id, age);
        const isTold = telling?.system === systemOf(col) && telling.row === row;
        heatTo(colour, Math.max(COOL, warmth[systemOf(col)][row])).lerp(white, Math.max(isTold ? 0.8 * swell() : 0, 0.7 * Math.max(0, 1 - age / 0.7)));
        ink(written.mesh.material, k, col + shown, row + 0.5, LIFT + 0.03 * Math.sin(inkTime.value * 1.1 + id * 1.7) + (isTold ? 0.12 * swell() : 0), colour, fade);
      });
      for (let k = runes.length; k < COLS * ROWS; k++) written.mesh.material.uniforms.tint.value[k].w = 0;

      coming.group.visible = !!docking;
      if (docking) {
        docking.age += seconds;
        const part = Math.min(1, docking.age / DOCKS);
        const ease2 = part * part * (3 - 2 * part);
        object.getWorldPosition(at);
        object.getWorldQuaternion(looks);
        coming.group.position.lerpVectors(docking.from, at, Math.min(1, ease2 * 1.4));
        coming.group.quaternion.slerpQuaternions(docking.facing, looks, Math.min(1, ease2 * 1.4));
        const { cells, broad } = SHAPES[docking.shape];
        const [own, slides] = [docking, part ** 2];
        heatTo(colour, COOL).lerp(white, 0.6 * part);
        cells.forEach(([a, b], k) => ink(coming.sheet.mesh.material, k, COLS / 2 - Math.floor(broad / 2) + a + (shown - turned), ROWS + b + 0.5 + (own.row - ROWS) * slides, LIFT, colour, 1));
        if (part === 1) docked();
      }
      for (const drop of drops) {
        drop.age += seconds;
        const part = drop.age / drop.lasts;
        if (part >= 1) continue;
        object.localToWorld(at.copy(drop.at).addScaledVector(drop.way, 1 - (1 - part) ** 2));
        glows.add(at, metres(0.022 * (1 - 0.5 * part)), drop.colour, 2.2 * (1 - part));
      }
      drops = drops.filter(({ age, lasts }) => age < lasts);
    },
  };
}
