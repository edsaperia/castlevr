// Draws the mechs of `foes.ts`: their walk, their shots, and how they come apart.
import * as THREE from 'three';
import { wear, type MechModel, type MechPaint } from '../mechs/models';
import { METRES_PER_UNIT, metres } from '../scale';
import { LABYRINTH } from '../maze/space';
import type { Place, Works, World } from '../maze/walking';
import { createFoes, FALLS_APART, GUNS, halfOf, muzzleOf, REELS, takesOf, strideOf, type Foe, type FoeKind, type Player, type Shot, type Ways } from './foes';
import type { Glows } from './glows';
import { createHearts } from './hearts';
import type { Sounds } from './sounds';
import { createWorksShown } from './works';
import { createTorches } from './torches';
import type { LampSite } from './lamps';

const SHOT = new THREE.Color(1, 0.32, 0.08);
const FIRE = [new THREE.Color(1, 0.75, 0.4), new THREE.Color(1, 0.3, 0.06), new THREE.Color(0.35, 0.05, 0.02)];
/** Seconds that a shot's end is seen, and that the player sees red. */
const SPARKS = 0.35;
const HURTS = 0.8;
/** And that pass at least from one "oof" to the next. */
const OOFS = 1;
const AWWS = 1.7;
/** Seconds until all of a mech is sent to the graphics card. */
const SENT_IN = 3;
/** The cosine of how far round from where the player looks one is behind them: further than any headset shows. */
const BEHIND = Math.cos((85 * Math.PI) / 180);
/** Steps are heard close by, and hardly from where a mech likes to stand. */
const STEPS_FALL = [5, 2] as const;
const PINK = new THREE.Color(1, 0.25, 0.5);
const PUFFS = 11;
/** How far a torch shines at most, in metres. */
const BEAM = 14;
/** How each kind of shot looks: how broad its glow and its heart of light are, in metres, how many glows follow it, and how far apart. */
const LOOKS: Readonly<Record<Shot['kind'], { wide: number; core: number; tail: number; apart: number; heart: number }>> = {
  shells: { wide: 0.6, core: 0.2, tail: 5, apart: 0.07, heart: 0.62 },
  bombs: { wide: 0.5, core: 0.26, tail: 2, apart: 0.09, heart: 0.5 },
  bolts: { wide: 0.32, core: 0.12, tail: 3, apart: 0.13, heart: 0.3 },
  lance: { wide: 0.3, core: 0.12, tail: 9, apart: 0.28, heart: 0.4 },
  rockets: { wide: 0.5, core: 0.16, tail: 9, apart: 0.16, heart: 0.5 },
  orbs: { wide: 1.2, core: 0.5, tail: 1, apart: 0.2, heart: 0.75 },
  bullet: { wide: 0.12, core: 0.05, tail: 2, apart: 0.18, heart: 0.2 },
};
const hues = new Map<number, THREE.Color>();
const hueOf = (hue: number | undefined): THREE.Color => {
  if (hue === undefined) return SHOT;
  if (!hues.has(hue)) hues.set(hue, new THREE.Color(hue));
  return hues.get(hue)!;
};

/** The same number for the same ones each time, from -1 to 1. */
const dice = (...of: number[]) => { const x = Math.sin(of.reduce((sum, one, k) => sum + (one + 1) * (12.9898 + 65.17 * k), 0)) * 43758.5453; return (x - Math.floor(x)) * 2 - 1; };
const inUnits = ({ x, y, z }: Place, to: THREE.Vector3) => to.set(metres(x), metres(y), metres(z));

/** Which parts come off one that can take several bolts, one lot for each: its arms and launchers, with the barrels on them, and its head. The gun that it shoots with stays to the last. */
function breaksOf({ parts, muzzle }: MechModel): number[][] {
  const off = (at: readonly number[], to: readonly number[]) => Math.hypot(at[0] - to[0], at[1] - to[1], at[2] - to[2]);
  const large = parts.flatMap(({ is }, k) => (is === 'arm' || is === 'launcher' || is === 'head' ? [k] : []));
  const lots = new Map(large.map((k) => [k, [k]]));
  parts.forEach(({ is, at }, k) => { if (is === 'spin' && large.length) lots.get(large.reduce((p, q) => (off(parts[q].at, at) < off(parts[p].at, at) ? q : p)))!.push(k); });
  const rank = (k: number) => off(parts[k].at, muzzle) - (parts[k].is === 'head' ? 0.5 : 0);
  return [...lots].sort(([p], [q]) => rank(q) - rank(p)).slice(0, -1).map(([, lot]) => lot);
}

export interface HuntFaction extends MechPaint { ways: Partial<Ways> }

export interface Hunt {
  object: THREE.Object3D;
  /** Breaks up what a bolt hits: where it hit, if it did. In grid units. */
  strike(from: THREE.Vector3, way: THREE.Vector3, farthest: number): THREE.Vector3 | undefined;
  /** `hurt` is called as a shot hits the player, with somewhere on the side that it came from. */
  draw(seconds: number, player: Player | undefined, hurt: (from: Place) => void): void;
  /** A burst has spread so wide round here, in metres, and breaks up what it reaches. Whom it has struck already is in `struck`. */
  ring(place: Place, wide: number, high: number, struck: Set<unknown>): void;
  foes: ReturnType<typeof createFoes>;
  /** Where the torches of the mechs shine, for the lamps to go to. */
  torches(): readonly LampSite[];
  /** Has them shoot hearts, or shells and bullets. What is in the air already changes too. */
  befriend(isFriendly: boolean): void;
  /** Takes them to another world, where they wear and fight as `paintAt` says for the place that they come to. */
  enter(world: World, paintAt?: (at: Place, which: 0 | 1) => HuntFaction | undefined): void;
  /** Whether a hand points right at one. */
  isAimedAt(from: THREE.Vector3, way: THREE.Vector3): boolean;
}

export function createHunt(models: readonly MechModel[], glows: Glows, sounds: Sounds, head: THREE.Object3D, felled: (at: Place, height: number) => void, ruined: (left: number) => void = () => {}): Hunt {
  const machines = createWorksShown(glows);
  let world: World = LABYRINTH;
  let paintAt: ((at: Place, which: 0 | 1) => HuntFaction | undefined) | undefined;
  // Those with barrels that go round have miniguns, and the rest lob shells.
  const kinds: FoeKind[] = models.map((model) => ({ tall: model.tall, across: model.across, muzzle: model.muzzle, gun: model.parts.some(({ is }) => is === 'spin') ? 'minigun' : 'shells', isTracked: model.parts.some(({ is }) => is === 'wheel') }));
  const foes = createFoes(Math.random, kinds);
  let isFriendly = false;
  const hearts = createHearts();
  /** The little ones that a heart bursts into. */
  const burst: { at: THREE.Vector3; way: THREE.Vector3; age: number; size: number; lean: number }[] = [];
  const burstAt = (place: Place, many: number) => {
    const at = inUnits(place, new THREE.Vector3());
    for (let k = 0; k < many; k++) {
      const [round, out] = [Math.random() * 2 * Math.PI, 0.3 + 0.9 * Math.random()];
      burst.push({ at: at.clone(), way: new THREE.Vector3(out * Math.cos(round), 0.6 + 1.1 * Math.random(), out * Math.sin(round)).multiplyScalar(metres(1)), age: 0, size: 0.1 + 0.14 * Math.random(), lean: Math.random() - 0.5 });
    }
    if (burst.length > 90) burst.splice(0, burst.length - 90);
    return at;
  };
  const object = new THREE.Group();
  const shade = new THREE.CircleGeometry(1, 24).rotateX(-Math.PI / 2);
  const shadeMaterial = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    vertexShader: 'varying vec2 at; void main() { at = position.xz; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: 'varying vec2 at; void main() { float d = 1.0 - min(dot(at, at), 1.0); gl_FragColor = vec4(0.0, 0.0, 0.0, 0.75 * d * d); }',
  });
  const torches = createTorches();
  const drawn = models.map((model) => {
    const { mesh, parts } = model;
    const shadow = new THREE.Mesh(shade, shadeMaterial);
    shadow.frustumCulled = false;
    object.add(mesh, shadow);
    return { mesh, shadow, parts, isAbout: false, torch: { lit: 0, long: 6, reach: 6, looksIn: 0, isDark: false, site: { at: new THREE.Vector3(), strength: 3.2, reach: metres(15) } as LampSite }, /** Seconds since each of `breaks` came off, and the way that the bolt went. */ lost: [] as { age: number; blown: Place }[], breaks: breaksOf(model), isTracked: parts.some(({ is }) => is === 'wheel'), shownFor: 0, bones: mesh.skeleton.bones, rest: mesh.skeleton.bones.map((bone) => bone.position.clone()) };
  });
  // Red round the edge of what the player sees, and always there, so that no shader is built as they are first hit.
  const red = new THREE.Mesh(new THREE.SphereGeometry(0.3, 24, 16), new THREE.ShaderMaterial({
    uniforms: { hurt: { value: 0 }, hue: { value: new THREE.Color() } },
    transparent: true, depthWrite: false, depthTest: false, side: THREE.BackSide,
    vertexShader: 'varying vec3 at; void main() { at = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: 'uniform float hurt; uniform vec3 hue; varying vec3 at; void main() { float edge = smoothstep(0.92, 0.5, -normalize(at).z); gl_FragColor = vec4(hue, hurt * (0.04 + 0.42 * edge)); }',
  }));
  red.frustumCulled = false;
  red.renderOrder = 20;
  head.add(red);
  object.add(hearts.object, machines.object, torches.object);
  let hurtFor = 0;
  let sinceOof = OOFS;
  const sparks: { at: THREE.Vector3; age: number; size: number }[] = [];
  const spark = (place: Place, size: number) => {
    const at = inUnits(place, new THREE.Vector3());
    sparks.push({ at, age: 0, size });
    return at;
  };
  const [at, way, colour, colourless] = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Color(), new THREE.Vector3()];

  /** A leg goes back with the ground while its foot is down, and is lifted forward again. */
  function pose(foe: Foe, player: Player | undefined, seconds: number) {
    const { mesh, parts, bones, rest, isTracked } = drawn[foe.kind];
    const phase = foe.walked / (strideOf(foe) * 2);
    // Its weight goes over the foot that is down.
    const sway = isTracked ? 0 : Math.sin(phase * 2 * Math.PI);
    const bob = isTracked ? 0 : Math.abs(Math.cos(phase * 2 * Math.PI));
    // How far its tracks have gone round, in heights.
    const rolled = foe.walked / foe.height;
    const pitch = parts.find(({ slide }) => slide)?.slide;
    const part = pitch ? (rolled / Math.hypot(...pitch)) % 1 : 0;
    inUnits(foe.at, mesh.position).y += metres(foe.hop);
    mesh.rotation.set(0, foe.turn, 0);
    mesh.scale.setScalar(metres(foe.height));
    let [aside, up] = [0, 0];
    if (player) {
      const angle = Math.atan2(foe.at.x - player.eye.x, foe.at.z - player.eye.z) - foe.turn;
      aside = THREE.MathUtils.clamp(Math.atan2(Math.sin(angle), Math.cos(angle)), -0.9, 0.9);
      up = foe.spun >= 0 ? foe.up : THREE.MathUtils.clamp(Math.atan2(player.eye.y - 0.35 - foe.at.y - foe.height * 0.7, Math.hypot(player.eye.x - foe.at.x, player.eye.z - foe.at.z)), -0.6, 0.7);
    }
    const ease = Math.min(1, seconds * 3);
    parts.forEach(({ is, at: from, slide, turn, round }, k) => {
      const bone = bones[k];
      bone.position.copy(rest[k]);
      bone.scale.setScalar(1);
      if (is === 'leg') {
        const step = (((phase + (from[0] > 0 ? 0.5 : 0)) % 1) + 1) % 1;
        const isDown = step < 0.5;
        const reach = isDown ? 1 - step * 4 : -Math.cos((step - 0.5) * 2 * Math.PI);
        bone.rotation.set(Math.asin(Math.min(0.9, (0.15 / from[1]) * 1)) * reach, 0, 0);
        bone.position.y += isDown ? 0 : 0.05 * Math.sin((step - 0.5) * 2 * Math.PI);
      } else if (is === 'wheel') bone.rotation.set(-rolled / round!, 0, 0);
      else if (is === 'tread') {
        bone.rotation.set(turn ? -turn * part : 0, 0, 0);
        if (slide) { bone.position.z += slide[0] * part; bone.position.y += slide[1] * part; }
      } else if (is === 'base') bone.rotation.set(0, 0, 0);
      else if (is === 'pelvis') {
        bone.position.y += 0.008 * bob;
        bone.rotation.set(0, 0.06 * sway, 0.02 * sway);
      } else if (is === 'torso') {
        bone.position.y += 0.012 * bob;
        bone.rotation.set(0, bone.rotation.y + (aside * 0.7 - bone.rotation.y) * ease, 0.035 * sway);
      } else if (is === 'head') bone.rotation.y += (aside * 0.4 - bone.rotation.y) * ease;
      else if (is === 'arm') bone.rotation.x += (up + 0.04 * sway * Math.sign(from[0]) - bone.rotation.x) * ease;
      else if (is === 'launcher') bone.rotation.x += (up * 0.6 - bone.rotation.x) * ease;
      else if (is === 'spin') bone.rotation.z += seconds * (1 + 30 * foe.heat ** 2);
    });
  }

  /** In the dark it has a torch on, that points the way it looks. */
  function shine(foe: Foe, seconds: number) {
    const { torch } = drawn[foe.kind];
    const from = { x: foe.at.x - Math.sin(foe.turn) * foe.height * 0.24, y: foe.at.y + foe.hop + foe.height * 0.72, z: foe.at.z - Math.cos(foe.turn) * foe.height * 0.24 };
    // A little down, to where it treads.
    const fall = 0.13;
    way.set(-Math.sin(foe.turn) * Math.cos(fall), -Math.sin(fall), -Math.cos(foe.turn) * Math.cos(fall));
    torch.looksIn -= seconds;
    if (torch.looksIn <= 0) {
      torch.looksIn = 0.2 + 0.1 * Math.random();
      torch.isDark = foe.below <= 0 && (world.isDark?.(foe.at) ?? false);
      if (torch.isDark) torch.reach = Math.min(BEAM, world.strikes(from, way, BEAM)?.far ?? BEAM);
    }
    torch.lit += THREE.MathUtils.clamp((torch.isDark ? 1 : 0) - torch.lit, -seconds, seconds);
    if (torch.lit <= 0) return;
    torch.long += (torch.reach - torch.long) * Math.min(1, seconds * 6);
    inUnits(from, at);
    torches.add(at, way, torch.long, torch.lit);
    glows.add(at, metres(0.16 + 0.05 * foe.height), isFriendly ? PINK : torches.hue, 1.5 * torch.lit);
    // The pool where it ends, and the lamp a little before that.
    if (torch.long < BEAM - 0.5) glows.add(colourless.copy(at).addScaledVector(way, metres(torch.long - 0.15)), metres(0.4 + torch.long * 0.34), torches.hue, 0.5 * torch.lit);
    torch.site.at.copy(at).addScaledVector(way, metres(Math.max(0.5, Math.min(3.5, torch.long - 0.8))));
    torch.site.strength = 3.4;
  }
  /** What a bolt has done to one that still walks: parts of it fly off, it burns where they were, and it rocks back. */
  function wound(foe: Foe, seconds: number) {
    const own = drawn[foe.kind];
    const { mesh, parts, bones, rest, lost, breaks } = own;
    if (!foe.struck) return;
    mesh.rotation.x = 0.16 * Math.sin(Math.PI * Math.min(1, foe.reels / REELS)) * (foe.reels / REELS);
    const [sin, cos] = [Math.sin(foe.turn), Math.cos(foe.turn)];
    lost.forEach((one, n) => {
      one.age += seconds;
      const [bx, bz] = [one.blown.x * cos - one.blown.z * sin, one.blown.x * sin + one.blown.z * cos];
      for (const k of breaks[n] ?? []) {
        const bone = bones[k];
        const pace = [1.2 * Math.sign(parts[k].at[0]) + bx + 0.4 * dice(k, n, 1), 2.6, bz + 0.5 * dice(k, n, 3)].map((v) => (v * 1.5) / foe.height);
        const fell = pace[1] * one.age - (4.9 / foe.height) * one.age * one.age;
        bone.position.set(rest[k].x + pace[0] * one.age, rest[k].y + Math.max(fell, 0.05 - parts[k].at[1]), rest[k].z + pace[2] * one.age);
        for (const [a, axis] of (['x', 'y', 'z'] as const).entries()) bone.rotation[axis] = 4 * dice(k, n, 4 + a) * Math.min(one.age, 1);
        bone.scale.setScalar(Math.max(1e-3, THREE.MathUtils.smoothstep(1.4 - one.age, 0, 0.5)));
      }
      // A small fire that breathes slowly, where the part was.
      const [x, y, z] = parts[breaks[n]?.[0] ?? 0].at.map((v) => v * foe.height);
      const from = breaks[n] ? y : foe.height * 0.6;
      for (let k = 0; k < 3; k++) {
        const part = (one.age * 0.55 + k / 3) % 1;
        at.set(foe.at.x + x * cos + z * sin, foe.at.y + foe.hop + from + part * 0.28 * foe.height, foe.at.z + z * cos - x * sin).multiplyScalar(metres(1));
        glows.add(at, metres(foe.height * (0.1 + 0.07 * part)), isFriendly ? PINK : FIRE[part < 0.4 ? 1 : 2], 0.9 * (1 - part) * Math.min(1, one.age * 3));
      }
    });
  }

  function fall(foe: Foe, seconds: number) {
    const { parts, bones, rest } = drawn[foe.kind];
    const { broken: age, blown } = foe;
    // The way that the bolt went, as the mech sees it.
    const [sin, cos] = [Math.sin(foe.turn), Math.cos(foe.turn)];
    const [bx, bz] = [blown.x * cos - blown.z * sin, blown.x * sin + blown.z * cos];
    const size = THREE.MathUtils.smoothstep(FALLS_APART - age, 0, 0.7);
    parts.forEach(({ on, at: from }, k) => {
      if (on < 0) return;
      const pace = [1.1 * dice(k, foe.kind, 1) + 1.2 * bx, 1.6 + 1.2 * Math.abs(dice(k, foe.kind, 2)), 1.1 * dice(k, foe.kind, 3) + 1.2 * bz].map((v) => (v * 1.4) / foe.height);
      const bone = bones[k];
      const fell = pace[1] * age - (4.9 / foe.height) * age * age;
      bone.position.set(rest[k].x + pace[0] * age, rest[k].y + Math.max(fell, 0.05 - from[1]), rest[k].z + pace[2] * age);
      for (const [n, axis] of (['x', 'y', 'z'] as const).entries()) bone.rotation[axis] += 5 * dice(k, foe.kind, 4 + n) * seconds * (fell > 0.05 - from[1] ? 1 : 0);
      bone.scale.setScalar(Math.max(size, 1e-3));
    });
    const middle = foe.at.y + foe.height * 0.55;
    for (let k = 0; k < PUFFS; k++) {
      const own = age - 0.05 * Math.abs(dice(k, foe.kind, 9)) * (k ? 1 : 0);
      const life = own / (0.55 + 0.45 * Math.abs(dice(k, foe.kind, 8)));
      if (own < 0 || life > 1) continue;
      const out = foe.height * 0.6 * (1 - Math.exp(-own * 5)) * (k ? 1 : 0);
      at.set(foe.at.x + out * dice(k, foe.kind, 5), middle + out * dice(k, foe.kind, 6) + own * 0.6, foe.at.z + out * dice(k, foe.kind, 7)).multiplyScalar(metres(1));
      const heat = life * 2;
      if (isFriendly) colour.copy(PINK);
      else colour.lerpColors(FIRE[Math.floor(heat)], FIRE[Math.min(2, Math.floor(heat) + 1)], heat % 1);
      glows.add(at, metres(foe.height * (0.35 + 0.5 * Math.sqrt(life)) * (k ? 1 : 1.7)), colour, (isFriendly ? 0.35 : 1.7) * (1 - life) ** 1.3);
    }
  }

  /** A bolt or a burst strikes one of the machines that make mechs. */
  function batter(works: Works, struck: THREE.Vector3) {
    const { at: foot, key, castle } = works;
    machines.jolt(key);
    if (!foes.hitWorks(works)) return sounds.play(isFriendly ? 'pop' : 'thump', 2, 0.6, struck);
    for (const by of [-1.6, 0, 1.6]) felled({ x: foot.x + by, y: foot.y + 5, z: foot.z + by / 2 }, 1);
    if (isFriendly) { sounds.play('twinkle', 1.2, 0.8, struck); burstAt({ ...foot, y: foot.y + 3 }, 60); } else sounds.play('blast', 3, 0.55, struck);
    ruined(foes.worksOf(castle));
  }
  /** A bolt or a burst strikes one: it breaks up, blown this way, if that is more than it can take. */
  function slay(foe: Foe, blown: Place, struck: THREE.Vector3) {
    if (!foes.hit(foe)) {
      const own = drawn[foe.kind];
      own.lost.push({ age: 0, blown: { x: blown.x, y: blown.y, z: blown.z } });
      (own.mesh.material as THREE.Material).userData.burnt.value = 0.25 + (0.5 * foe.struck) / takesOf(kinds[foe.kind]);
      spark({ x: struck.x * METRES_PER_UNIT, y: struck.y * METRES_PER_UNIT, z: struck.z * METRES_PER_UNIT }, 0.9 + 0.25 * foe.height);
      if (isFriendly) burstAt({ ...foe.at, y: foe.at.y + foe.height * 0.6 }, 10);
      sounds.play(isFriendly ? 'pop' : 'blast', isFriendly ? 1.2 : 1, isFriendly ? 0.8 : 1.9 - 0.1 * foe.height, struck);
      return;
    }
    foes.breakUp(foe, { x: blown.x, y: blown.y, z: blown.z });
    const { at: foot, height } = foe;
    felled(foot, height);
    if (isFriendly) {
      // It is all in fun: hearts come out, and the small ones giggle highest.
      sounds.play(`giggle ${Math.floor(Math.random() * 3) as 0 | 1 | 2}`, 1.8, 1.4 - 0.16 * height, struck);
      sounds.play('twinkle', 0.8, 1, struck);
      burstAt({ ...foot, y: foot.y + height * 0.55 }, 30);
    } else sounds.play('blast', 2.2, 1.25 - 0.12 * height, struck);
  }

  return {
    object,
    foes,
    enter(next, paint) {
      world = next;
      paintAt = paint;
      foes.enter(next, paint && ((at, which) => paint(at, which)?.ways));
    },
    torches: () => foes.foes.flatMap(({ kind, state }) => (state === 'walking' && drawn[kind].torch.lit > 0 ? [drawn[kind].torch.site] : [])),
    befriend(friendly) { isFriendly = friendly; },
    isAimedAt(from, direction) {
      const place = { x: from.x * METRES_PER_UNIT, y: from.y * METRES_PER_UNIT, z: from.z * METRES_PER_UNIT };
      if (foes.hitBy(place, direction)) return true;
      const hit = foes.worksHitBy(place, direction);
      return hit !== undefined && hit.far <= (world.strikes(place, direction)?.far ?? Infinity) + 0.2;
    },
    strike(from, direction, farthest) {
      const place = { x: from.x * METRES_PER_UNIT, y: from.y * METRES_PER_UNIT, z: from.z * METRES_PER_UNIT };
      const hit = foes.hitBy(place, direction);
      const machine = foes.worksHitBy(place, direction);
      if (machine && machine.far < (hit?.far ?? Infinity) && metres(machine.far - 0.2) <= farthest) {
        const struck = from.clone().addScaledVector(direction, metres(machine.far));
        batter(machine.works, struck);
        return struck;
      }
      if (!hit || metres(hit.far) > farthest) return undefined;
      const struck = from.clone().addScaledVector(direction, metres(hit.far));
      slay(hit.foe, direction, struck);
      return struck;
    },
    ring(place, wide, high, struck) {
      const middle = { ...place, y: place.y + 1 };
      for (const foe of foes.foes) {
        const [x, z] = [foe.at.x - place.x, foe.at.z - place.z];
        const far = Math.hypot(x, z);
        if (foe.state !== 'walking' || struck.has(foe) || far > wide + halfOf(foe, kinds) || foe.at.y > place.y + high || foe.at.y + foe.height < place.y - high) continue;
        // A wall between them keeps it off.
        if (far > 1 && !world.canSee(middle, { ...foe.at, y: foe.at.y + foe.height * 0.6 })) continue;
        struck.add(foe);
        slay(foe, { x: x / (far || 1), y: 0.3, z: z / (far || 1) }, inUnits({ ...foe.at, y: foe.at.y + foe.height / 2 }, new THREE.Vector3()));
      }
      for (const works of world.works?.() ?? []) {
        if (struck.has(works.key) || !foes.leftOf(works.key) || Math.hypot(works.at.x - place.x, works.at.z - place.z) > wide + 1.5 || Math.abs(works.at.y - place.y) > high) continue;
        struck.add(works.key);
        batter(works, inUnits({ ...works.at, y: works.at.y + 1.5 }, new THREE.Vector3()));
      }
    },
    draw(seconds, player, hurt) {
      sinceOof += seconds;
      if (player) {
        for (const told of foes.pass(seconds, player)) {
          if ('foe' in told) {
            const { foe } = told;
            inUnits(foe.at, at);
            // The bigger, the deeper and the louder.
            const deep = (1.75 / foe.height) ** 0.95;
            if (told.kind === 'steps') {
              // Friendly ones go on tiptoe.
              // Tracks rattle, and do not stamp.
              if (!isFriendly && kinds[foe.kind].isTracked) sounds.play('tread', 0.14, 3.2 * deep, at, STEPS_FALL);
              else if (!isFriendly) sounds.play('tread', 0.35 * foe.height ** 0.6, 1.45 * deep, at, STEPS_FALL);
            }
            else if (told.kind === 'shoots') {
              // What goes fast cracks, and what is heavy coughs.
              const { falls, pace } = GUNS[foe.ways.gun === 'minigun' ? 'shells' : foe.ways.gun];
              if (isFriendly) sounds.play('pop', 1, falls ? 0.75 : 1.05, at);
              else if (falls || pace < 9) sounds.play('thump', 1.1, (falls ? 1.3 : 1.7) * deep, at);
              else sounds.play('round', pace > 20 ? 1.6 : 0.9, pace > 20 ? 0.55 : 0.75, at);
            }
            else if (told.kind === 'spins') sounds.play('spinUp', 0.6, 1, at);
            else if (isFriendly) sounds.play('pop', 0.5, 1.1 + Math.random() * 0.5, at);
            else {
              sounds.play('round', 0.55, 0.9 + Math.random() * 0.2, at);
              glows.add(inUnits(muzzleOf(foe, kinds), at), metres(0.5), FIRE[0], 1.4);
            }
          } else if (isFriendly && told.kind === 'lands') sounds.play('twinkle', 0.8, 0.95 + Math.random() * 0.15, burstAt(told.at, 14));
          else if (told.kind === 'bounces') sounds.play(isFriendly ? 'pop' : 'thump', 0.35, isFriendly ? 1.3 : 2.4, inUnits(told.at, at));
          else if (isFriendly && told.kind === 'pings') burstAt(told.at, 2);
          else if (told.kind === 'lands') sounds.play('blast', 1, 1.5, spark(told.at, 2.6));
          else if (told.kind === 'pings') spark(told.at, 0.5);
          else if (told.kind === 'hurts') {
            hurtFor = HURTS;
            red.material.uniforms.hue.value.setRGB(...(isFriendly ? [1, 0.22, 0.55] as const : [0.7, 0.02, 0] as const));
            // A burst knocks the breath out of them once, and not ten times a second.
            if (sinceOof < (isFriendly ? AWWS : OOFS)) continue;
            sinceOof = 0;
            sounds.play(`${isFriendly ? 'aww' : 'oof'} ${Math.floor(Math.random() * 3) as 0 | 1 | 2}`, 1, 0.95 + Math.random() * 0.1);
            hurt(told.from);
          }
        }
      }
      torches.begin();
      for (const foe of foes.foes) {
        const own = drawn[foe.kind];
        const { mesh, shadow } = own;
        if (own.isAbout !== (foe.state !== 'none')) {
          own.isAbout = !own.isAbout;
          if (own.isAbout) {
            wear(mesh, paintAt?.(foe.at, foe.which));
            own.lost.length = own.torch.lit = 0;
            (mesh.material as THREE.Material).userData.burnt.value = 0;
          }
        }
        // One that is not about is still drawn for a while at first, too small to see, so that nothing is built or sent as it comes.
        mesh.visible = shadow.visible = foe.state !== 'none' || own.shownFor < SENT_IN;
        if (foe.state === 'none') {
          own.shownFor += seconds;
          mesh.scale.setScalar(1e-5);
          shadow.scale.setScalar(1e-5);
          continue;
        }
        // Nobody sees one that is well behind them.
        if (player && own.shownFor >= SENT_IN) {
          const [x, y, z] = [foe.at.x - player.eye.x, foe.at.y + foe.height / 2 - player.eye.y, foe.at.z - player.eye.z];
          const far = Math.hypot(x, y, z);
          if (far > 6 + foe.height && x * player.look.x + y * player.look.y + z * player.look.z < BEHIND * far) mesh.visible = shadow.visible = false;
          // Nor one in a room that they cannot see into.
          else if (!foe.sees && !foe.hop && world.isShut?.({ ...foe.at, y: foe.at.y + 0.3 }) && world.isShut({ ...foe.at, y: foe.at.y + foe.height })) mesh.visible = shadow.visible = false;
        }
        const half = metres(foe.height * models[foe.kind].across * 0.6);
        shadow.position.set(metres(foe.at.x), metres(foe.at.y + foe.below) + 0.02, metres(foe.at.z));
        shadow.scale.setScalar(foe.state === 'broken' ? half * Math.max(1e-4, 1 - foe.broken / 0.6) : half);
        if (foe.state === 'broken') fall(foe, seconds);
        else {
          pose(foe, player, seconds);
          wound(foe, seconds);
          shine(foe, seconds);
          const { sky } = (mesh.material as THREE.Material).userData as { sky: { value: number } };
          sky.value += ((world.isUnderSky({ ...foe.at, y: foe.at.y + 1 }) ? 1 : 0) - sky.value) * Math.min(1, seconds * 2);
          if (foe.heat > 0) glows.add(inUnits(muzzleOf(foe, kinds), at), metres(0.1 + 0.35 * foe.heat), isFriendly ? PINK : hueOf(foe.ways.hue), (foe.spun < 0 && kinds[foe.kind].gun === 'minigun' ? 0.5 : 2) * foe.heat);
          // A lance shows where it is about to go: a row of faint lights, that draws together as it takes aim.
          if (foe.ways.gun === 'lance' && foe.heat > 0 && kinds[foe.kind].gun !== 'minigun') {
            const from = muzzleOf(foe, kinds);
            const [flat, rise] = [Math.cos(foe.up), Math.sin(foe.up)];
            for (let k = 1; k <= 12; k++) {
              const far = k * 1.5;
              glows.add(at.set(from.x - Math.sin(foe.line) * flat * far, from.y + rise * far, from.z - Math.cos(foe.line) * flat * far).multiplyScalar(metres(1)), metres(0.05 + 0.05 * foe.heat), isFriendly ? PINK : hueOf(foe.ways.hue), 1.3 * foe.heat ** 2);
            }
          }
        }
      }
      const made = foes.takeMade();
      if (made) sounds.play(isFriendly ? 'pop' : 'thump', 0.9, 0.5, machines.open(made, world.works?.() ?? []));
      machines.draw(seconds, (world.works?.() ?? []).filter(({ at }) => world.isUpAt?.(at) ?? true), foes.leftOf, isFriendly, (at) => world.isShut?.(at) ?? false, paintAt);
      torches.end();
      hearts.begin(head);
      for (const [k, shot] of foes.shots.entries()) {
        inUnits(shot.at, at);
        inUnits(shot.way, way);
        const look = LOOKS[shot.kind];
        const isBullet = shot.kind === 'bullet';
        way.normalize();
        if (isFriendly) {
          const isBig = look.heart >= 0.5;
          // The big ones beat as they fly.
          hearts.add(at, metres(look.heart * (isBig ? 1 + 0.14 * Math.sin(shot.left * 11) : 1)), isBig ? 0.25 * Math.sin(shot.left * 3) : 0.3 * (k % 3 - 1), !isBig && k % 2 === 1);
          glows.add(at, metres(look.heart * 1.2), PINK, isBig ? 0.16 : 0.12);
          if (isBig || shot.kind === 'lance') for (let n = 1; n < 4; n++) hearts.add(at.addScaledVector(way, -metres(0.3)), metres(0.24 - 0.05 * n), 0.4 * (n % 2 ? 1 : -1), true);
          continue;
        }
        const hue = hueOf(shot.hue);
        glows.add(at, metres(look.wide), isBullet ? FIRE[0] : hue, isBullet ? 2.4 : 1.6);
        if (!isBullet) glows.add(at, metres(look.core), hue, 3.4);
        for (let n = 1; n <= look.tail; n++) glows.add(at.addScaledVector(way, -metres(look.apart)), metres(look.wide * (0.62 - (0.4 * n) / look.tail)), isBullet && shot.hue === undefined ? FIRE[1] : hue, (isBullet ? 1.7 : 1.1) * (1 - n / (look.tail + 1)));
      }
      for (let k = burst.length - 1; k >= 0; k--) {
        const one = burst[k];
        one.age += seconds;
        const left = 1 - one.age / 1.3;
        if (left <= 0) {
          burst.splice(k, 1);
          continue;
        }
        one.at.addScaledVector(one.way, seconds * left);
        hearts.add(one.at, metres(one.size * Math.min(1, one.age / 0.08) * Math.min(1, left * 2)), one.lean + 0.3 * Math.sin(one.age * 6), k % 2 === 1);
      }
      hearts.end();
      for (let k = sparks.length - 1; k >= 0; k--) {
        const one = sparks[k];
        one.age += seconds;
        const left = 1 - one.age / (SPARKS * (one.size > 1 ? 1.6 : 1));
        if (left <= 0) sparks.splice(k, 1);
        else glows.add(one.at, metres(one.size * (0.3 + 1.2 * (1 - left) ** 0.6)), SHOT, 2 * left ** 2);
      }
      hurtFor = Math.max(0, hurtFor - seconds);
      // It comes and goes softly, however often they are hit.
      const wanted = hurtFor / HURTS;
      const { hurt: shown } = red.material.uniforms;
      shown.value += (wanted - shown.value) * Math.min(1, seconds * 9);
    },
  };
}
