// What becomes of a thunder jump when one trigger is let go and not the other: the golem spins, and the player sees it from behind, as their own
// view must never be turned for them. Letting the other go in time saves it. In metres and seconds.
import * as THREE from 'three';
import type { Place } from '../maze/walking';
import { MIDDLE } from './golem';

/** Turns a second, for the weakest throw and what the strongest has on top. */
const SPINS = [0.75, 0.45] as const;
/** How far behind the golem the view comes to be, and over it; the seconds that it stays where it was, and how fast it comes after then. */
const VIEW = { behind: 3.4, over: 1.1, waits: 0.12, follows: 4, /** It never gets further than this from where it would be, once it goes. */ most: 2.2 };
/** Seconds that the golem may be out of sight before the view cuts to it. */
const HIDDEN = 0.3;
/** How high its middle is as it lies, the longest that it stays down, and how long it takes to get up. */
const [LYING, DOWN, RISES] = [0.4, 2.6, 0.5];
/** What is left of the pace after a bounce, up and along. */
const [BOUNCES, SLIDES] = [0.36, 0.62];
/** Under this pace it has come to rest. */
const RESTS = 1;

export type StuntMode = 'off' | 'spins' | 'saved' | 'limp' | 'rises';

/** What a save is called, by the whole turns that came before it and whether it threw the golem back where it came from. Nothing for none at all. */
export function trickOf(turns: number, isBack: boolean): string | undefined {
  const whole = Math.floor(turns + 0.3);
  const name = whole < 1 ? undefined : whole < 2 ? 'Corkscrew' : whole < 3 ? 'Double corkscrew' : 'Triple corkscrew';
  return isBack ? (name ? `${name} switchback!` : 'Switchback!') : name && `${name}!`;
}

export function createStunt(world: () => { isSolid(x: number, y: number, z: number, room?: number): boolean; canSee(from: Place, to: Place): boolean }) {
  let mode: StuntMode = 'off';
  const turned = new THREE.Quaternion();
  const axis = new THREE.Vector3();
  let rate = 0;
  let turns = 0;
  let since = 0;
  let still = 0;
  let lift = MIDDLE;
  let hidden = 0;
  const [view, wanted, up, lying, middle] = Array.from({ length: 5 }, () => new THREE.Vector3());
  const [by, upright] = [new THREE.Quaternion(), new THREE.Quaternion()];
  const UP = new THREE.Vector3(0, 1, 0);
  const spin = (angle: number) => turned.premultiply(by.setFromAxisAngle(axis, angle)).normalize();
  /** Where the view would be: behind it, as far as there is nothing in between. */
  function behind(heading: number) {
    let far = 0;
    const { isSolid } = world();
    // From over its middle, as it may lie on the ground, or under the ceiling if that is low.
    let high = 0;
    while (high < VIEW.over && !isSolid(middle.x, middle.y + high + 0.2, middle.z, 0.3)) high += 0.2;
    const at = (d: number) => wanted.set(middle.x + Math.sin(heading) * d, middle.y + high, middle.z + Math.cos(heading) * d);
    while (far < VIEW.behind && (at(far + 0.2), !isSolid(wanted.x, wanted.y, wanted.z, 0.3))) far += 0.2;
    return at(far);
  }
  return {
    mode: () => mode,
    /** Where its body is turned to, and its middle. */
    turned, middle,
    turns: () => turns,
    /** How much it stands upright, from -1 to 1. */
    uprightness: () => up.copy(UP).applyQuaternion(turned).y,
    /** One hand has thrown them. `side` is -1 for the left one, `way` where to, `heading` the way that they look, and `eye` where from. */
    start(side: number, way: Place, strength: number, heading: number, eye: Place) {
      if (mode === 'off') {
        turned.setFromAxisAngle(UP, heading);
        view.copy(eye as THREE.Vector3);
        lift = MIDDLE;
      }
      mode = 'spins';
      turns = since = hidden = 0;
      // The push comes at one side of them, and so it turns them over; and a little round the way they go.
      const arm = new THREE.Vector3(Math.cos(heading) * side * 0.35, 0.12, -Math.sin(heading) * side * 0.35);
      const push = new THREE.Vector3(way.x, way.y, way.z);
      axis.crossVectors(arm, push).normalize().addScaledVector(push.normalize(), -0.35 * side);
      // Over, and not only round like a top.
      axis.y *= 0.4;
      if (axis.lengthSq() < 0.1) axis.set(Math.cos(heading), 0, -Math.sin(heading));
      axis.normalize();
      rate = (SPINS[0] + SPINS[1] * strength) * 2 * Math.PI;
    },
    save() { if (mode === 'spins') mode = 'saved'; },
    /** It has hit something, and goes limp. */
    drop() {
      if (mode !== 'spins') return;
      mode = 'limp';
      since = still = 0;
      rate *= 0.8;
    },
    /** What a bounce leaves of its pace. It gives whether it came down hard enough to be heard. */
    bounce(pace: Place): boolean {
      const isHard = pace.y < -3;
      pace.y = isHard ? -pace.y * BOUNCES : 0;
      pace.x *= isHard ? SLIDES : 0.9;
      pace.z *= isHard ? SLIDES : 0.9;
      // It rolls the way that it goes.
      const fast = Math.hypot(pace.x, pace.z);
      if (fast > 0.3) axis.set(pace.z / fast, 0, -pace.x / fast);
      rate = Math.min(rate, 2 + fast * 1.2);
      return isHard;
    },
    /** `isOver` as it is back on its feet: then the view goes back to its eyes. */
    pass(place: Place, pace: Place | undefined, heading: number, isOnGround: boolean, seconds: number): { isOver: boolean; isCut: boolean } {
      since += seconds;
      let isOver = false;
      upright.setFromAxisAngle(UP, heading);
      if (mode === 'spins') {
        spin(rate * seconds);
        turns += (rate * seconds) / (2 * Math.PI);
      } else if (mode === 'saved') {
        // It goes on a little round the same way, and comes out of it on its feet.
        rate *= 0.02 ** seconds;
        spin(rate * seconds);
        turned.slerp(upright, 1 - Math.exp(-5 * seconds));
      } else if (mode === 'limp') {
        spin(rate * seconds);
        if (isOnGround) {
          rate *= 0.04 ** seconds;
          // Down on its side, whichever is nearest.
          up.copy(UP).applyQuaternion(turned);
          lying.set(up.x, 0, up.z);
          if (lying.lengthSq() < 1e-3) lying.set(Math.cos(heading), 0, -Math.sin(heading));
          lying.normalize();
          turned.premultiply(by.setFromUnitVectors(up, lying).slerp(new THREE.Quaternion(), Math.exp(-5 * seconds)));
        }
        const fast = pace ? Math.hypot(pace.x, pace.y, pace.z) : 0;
        still = isOnGround && fast < RESTS ? still + seconds : 0;
        if (still > 0.5 || since > DOWN + 4 || (since > DOWN && isOnGround)) {
          mode = 'rises';
          since = 0;
        }
      } else if (mode === 'rises') {
        turned.slerp(upright, 1 - Math.exp(-9 * seconds));
        isOver = since > RISES;
      }
      const height = mode === 'limp' ? LYING + (MIDDLE - LYING) * Math.max(0, up.copy(UP).applyQuaternion(turned).y) : MIDDLE;
      lift += (height - lift) * Math.min(1, seconds * 9);
      middle.set(place.x, place.y + lift, place.z);
      behind(heading);
      const ease = VIEW.follows * Math.min(1, Math.max(0, (since - VIEW.waits) * 2 + (mode === 'spins' ? 0 : 1)));
      view.lerp(wanted, 1 - Math.exp(-ease * seconds));
      const off = view.distanceTo(wanted);
      const most = VIEW.most + Math.max(0, 1.2 - since) * (mode === 'spins' ? 6 : 0);
      if (off > most && off < 12) view.lerp(wanted, 1 - most / off);
      const { isSolid, canSee } = world();
      hidden = isSolid(view.x, view.y, view.z, 0.12) || !canSee(view, middle) ? hidden + seconds : 0;
      const isCut = hidden > HIDDEN;
      if (isCut) hidden = -1;
      return { isOver, isCut };
    },
    /** Where the view is, and a cut to where it should be. */
    view: () => view,
    cut() { view.copy(wanted); hidden = 0; },
    end() { mode = 'off'; },
  };
}
