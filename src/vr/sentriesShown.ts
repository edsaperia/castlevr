// Draws the sentries of `sentries.ts`: great wands of the player's own crystal, their lightning, and the orbs and rings of the mortars.
// No lamp goes with any of it, and what shoots fast glows evenly, for those whom flicker harms.
import * as THREE from 'three';
import type { Place, World } from '../maze/walking';
import { METRES_PER_UNIT, metres } from '../scale';
import { createArcs } from './arcs';
import type { SentryKind } from './chamber';
import type { Glows } from './glows';
import type { Hunt } from './hunt';
import { createSentries, MOST_SENTRIES, RING, SENTRY_WAYS, type Sentry } from './sentries';
import { crystalGeometry, crystalMaterial, TIP } from './shards';
import type { Sounds } from './sounds';

const BLOOM = new THREE.Color(0.55, 0.72, 1);
/** Of how many wands each is, how far these are from its middle, in metres, and how thick, against those of a hand. */
const LOOKS: Readonly<Record<SentryKind, { many: number; out: number; thick: number }>> = {
  gatling: { many: 3, out: 0.27, thick: 1 },
  sniper: { many: 1, out: 0, thick: 0.75 },
  mortar: { many: 1, out: 0, thick: 1.7 },
};
/** A crystal is so much longer than from the hand to its point, and its middle so far ahead. */
const [WHOLE, MIDDLE] = [1.28 * TIP, 0.36 * TIP];
/** Arcs for shots, and for so many rings of so many pieces. */
const SHOTS = 32;
const [RINGS, PIECES] = [6, 9];
/** Seconds that a shot is seen. */
const SEEN = { gatling: 0.24, sniper: 0.5, mortar: 0 };

export function createSentriesShown(hunt: Pick<Hunt, 'strike' | 'ring' | 'foes'>, glows: Glows, sounds: Sounds, worldNow: () => World, lost: () => void) {
  const object = new THREE.Group();
  const most = (MOST_SENTRIES + 1) * 3;
  const mesh = new THREE.InstancedMesh(crystalGeometry(), crystalMaterial(), most);
  mesh.frustumCulled = false;
  const hue = new THREE.Color();
  // There from the start, for the shader to be built with it.
  for (let k = 0; k < most; k++) mesh.setColorAt(k, hue.setRGB(0, 0, 0));
  mesh.count = 0;
  const arcs = createArcs(SHOTS + RINGS * PIECES);
  object.add(mesh, arcs.object);

  const inUnits = ({ x, y, z }: Place, to: THREE.Vector3) => to.set(x, y, z).multiplyScalar(metres(1));
  const [at, from, to, ahead, aside, bow] = Array.from({ length: 6 }, () => new THREE.Vector3());
  const [turn, size, matrix, forwards] = [new THREE.Quaternion(), new THREE.Vector3(), new THREE.Matrix4(), new THREE.Vector3(0, 0, -1)];
  const shots = Array.from({ length: SHOTS }, () => ({ age: Infinity, kind: 'gatling' as SentryKind, from: new THREE.Vector3(), to: new THREE.Vector3(), isNew: false }));
  let nextShot = 0;
  /** How each glows and spins now, eased. */
  const moods = new WeakMap<Sentry, { spin: number; fast: number; charge: number }>();
  const [rolled, along] = [new THREE.Quaternion(), new THREE.Vector3(0, 0, 1)];
  const moodOf = (one: Sentry) => { const known = moods.get(one) ?? { spin: Math.random() * 6, fast: 0.6, charge: 0.2 }; moods.set(one, known); return known; };
  let time = 0;
  /** Where the last shot left from: the top one of three wands, or the only one. */
  const tipOf = (one: Sentry, into: THREE.Vector3) => {
    const { long } = SENTRY_WAYS[one.kind];
    inUnits(sim.placeOf(one), into).addScaledVector(ahead.set(one.aim.x, one.aim.y, one.aim.z), metres(long / 2));
    into.y += metres(LOOKS[one.kind].out);
    return into;
  };
  const sim = createSentries(Math.random, {
    shoots(one, way, farthest) {
      const place = sim.placeOf(one);
      const world = worldNow();
      const wall = world.strikes(place, way)?.far ?? Infinity;
      const far = Math.min(wall, farthest);
      const struck = hunt.strike(inUnits(place, from), ahead.set(way.x, way.y, way.z), metres(far));
      const shot = shots[nextShot];
      nextShot = (nextShot + 1) % SHOTS;
      shot.to.copy(struck ?? to.copy(from).addScaledVector(ahead, metres(far)));
      tipOf(one, shot.from);
      Object.assign(shot, { age: 0, kind: one.kind, isNew: true });
      if (one.kind === 'sniper') sounds.play('crack', 1.5, 0.65, shot.from, [14, 1.2]);
      else sounds.play('crack', 0.3, 1.5 + 0.3 * Math.random(), shot.from);
    },
    lobs(one) { sounds.play('thump', 1, 0.75, tipOf(one, from)); },
    bursts(place) { sounds.play('blast', 1.1, 1.35, inUnits(place, from)); sounds.play('crack', 0.5, 0.8, from); },
    rings(ring, wide) { hunt.ring(ring.at, wide, RING.high, ring.struck); },
    lands(one) { sounds.play('twinkle', 0.7, one.kind === 'gatling' ? 1.1 : one.kind === 'sniper' ? 0.9 : 0.7, inUnits(one.at, from)); },
    lost,
  });

  let count = 0;
  /** One crystal, rolled so far about its own length. */
  function wand(middle: THREE.Vector3, long: number, thick: number, charge: number, roll: number) {
    turn.multiply(rolled.setFromAxisAngle(along, roll));
    const by = (metres(1) * long) / WHOLE;
    size.set(by * thick, by * thick, by);
    matrix.compose(at.copy(middle).addScaledVector(ahead, -MIDDLE * by), turn, size);
    mesh.setMatrixAt(count, matrix);
    mesh.setColorAt(count, hue.setRGB(charge, 0, 0));
    count++;
  }
  /** One of a kind, with its middle at `to`, that points along `ahead`. */
  function show(kind: SentryKind, scale: number, spin: number, charge: number) {
    const { many, out, thick } = LOOKS[kind];
    const long = SENTRY_WAYS[kind].long * scale;
    for (let k = 0; k < many; k++) {
      const angle = spin + (k / many) * 2 * Math.PI;
      // All of them turn about the axis between them as one, each with the same side towards it.
      turn.setFromUnitVectors(forwards, ahead);
      wand(from.copy(to).add(aside.set(Math.cos(angle), Math.sin(angle), 0).applyQuaternion(turn).multiplyScalar(metres(out * scale))), long, thick, charge, angle);
    }
    glows.add(to, metres((0.25 + 0.3 * long) * (0.6 + 0.4 * charge)), BLOOM, 0.1 + 0.16 * charge);
  }

  let held: { kind: SentryKind; at: THREE.Vector3; long: number; ahead: Place } | undefined;
  return {
    object,
    all: sim.sentries,
    orbs: sim.orbs,
    /** One between the player's hands, so many metres long, for this picture. */
    hold(kind: SentryKind, middle: THREE.Vector3, long: number, way: Place) { held = { kind, at: middle.clone(), long, ahead: way }; },
    /** Lets one go, from a place in grid units and at a pace in metres. */
    throwOne(kind: SentryKind, middle: THREE.Vector3, pace: Place, long: number, way: Place) {
      const place = { x: middle.x * METRES_PER_UNIT, y: middle.y * METRES_PER_UNIT, z: middle.z * METRES_PER_UNIT };
      sim.throwOne(kind, place, pace, way, long / SENTRY_WAYS[kind].long);
    },
    clear: sim.clear,
    forget: () => sim.forget(worldNow()),
    draw(seconds: number, daylight: number) {
      time += seconds;
      sim.pass(seconds, hunt.foes.foes, worldNow());
      arcs.pass(seconds);
      count = 0;
      (mesh.material as THREE.ShaderMaterial).uniforms.daylight.value = daylight;
      for (const [k, one] of sim.sentries.entries()) {
        const mood = moodOf(one);
        const isBusy = one.target !== undefined;
        const ease = Math.min(1, seconds * 3);
        mood.fast += ((isBusy ? 9 : 0.6) - mood.fast) * ease;
        mood.spin += mood.fast * seconds;
        // What shoots slowly gathers light until it does.
        const gathers = one.kind === 'gatling' ? 0.8 : 1 - one.reload / SENTRY_WAYS[one.kind].every;
        mood.charge += ((isBusy ? 0.25 + 0.75 * gathers : 0.2) - mood.charge) * ease;
        inUnits(sim.placeOf(one), to);
        if (one.isSet) to.y += metres(0.05) * Math.sin(time * 1.3 + k * 2);
        ahead.set(one.aim.x, one.aim.y, one.aim.z);
        show(one.kind, sim.sizeOf(one), one.kind === 'gatling' ? mood.spin : 0, mood.charge);
        if (one.kind !== 'sniper' && isBusy) glows.add(tipOf(one, from), metres(0.3), BLOOM, 0.5 * mood.charge);
      }
      if (held) {
        to.copy(held.at);
        if (held.kind === 'mortar') ahead.set(0, 1, 0);
        else ahead.set(held.ahead.x, 0, held.ahead.z).normalize();
        show(held.kind, held.long / SENTRY_WAYS[held.kind].long, time * 2, 0.7);
        held = undefined;
      }
      mesh.count = count;
      mesh.instanceMatrix.needsUpdate = mesh.instanceColor!.needsUpdate = true;

      shots.forEach((shot, a) => {
        const lasts = SEEN[shot.kind];
        if (shot.age >= lasts) return;
        const bright = (1 - shot.age / lasts) ** 1.3;
        const far = shot.from.distanceTo(shot.to);
        const isBig = shot.kind === 'sniper';
        arcs.draw(a, shot.from, shot.to, { stray: Math.min(metres(isBig ? 0.3 : 0.2), far * 0.03), bright: bright * (isBig ? 1 : 0.55), start: isBig ? 0.8 : 0.25, end: isBig ? 1.4 : 0.35 }, isBig && shot.isNew ? 0.8 : 0);
        glows.add(shot.to, metres(isBig ? 1 : 0.3), BLOOM, bright * (isBig ? 1 : 0.4));
        shot.isNew = false;
        shot.age += seconds;
      });
      for (const orb of sim.orbs) {
        inUnits(orb.at, to);
        glows.add(to, metres(0.75), BLOOM, 0.9);
        glows.add(to, metres(0.28), BLOOM, 3);
        ahead.set(orb.way.x, orb.way.y, orb.way.z).normalize();
        for (let n = 1; n < 5; n++) glows.add(to.addScaledVector(ahead, -metres(0.3)), metres(0.45 - 0.07 * n), BLOOM, 0.8 - 0.15 * n);
      }
      sim.rings.slice(-RINGS).forEach((ring, r) => {
        const part = ring.age / RING.lasts;
        const wide = RING.wide * part;
        const bright = Math.min(1, 1.6 * (1 - part));
        const corner = (k: number, into: THREE.Vector3) => into.set(ring.at.x + wide * Math.cos((k / PIECES) * 2 * Math.PI), ring.at.y + 0.9, ring.at.z + wide * Math.sin((k / PIECES) * 2 * Math.PI)).multiplyScalar(metres(1));
        for (let k = 0; k < PIECES; k++) {
          corner(k, from);
          corner(k + 1, to);
          // Bowed out as far as the round goes beyond the straight line.
          inUnits({ ...ring.at, y: ring.at.y + 0.9 }, at);
          bow.copy(from).add(to).multiplyScalar(0.5).sub(at).multiplyScalar(1 / Math.cos(Math.PI / PIECES) - 1);
          arcs.draw(SHOTS + r * PIECES + k, from, to, { stray: metres(0.12 + 0.05 * wide), bright, start: 0.9, end: 0.9, bow });
        }
        glows.add(at, metres(1.2 + 0.4 * wide), BLOOM, 0.7 * (1 - part));
      });
      arcs.finish();
    },
  };
}
export type SentriesShown = ReturnType<typeof createSentriesShown>;
