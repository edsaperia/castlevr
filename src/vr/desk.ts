// Playing without a headset, for trying things: W, A, S and D walk, the mouse looks, and each of its buttons is the trigger of one hand.
// A game controller does it too, with its sticks and triggers.
import * as THREE from 'three';
import { SENTRIES, type SentryKind } from './chamber';
import { turnOf } from './steps';

/** Where the hands are before the eyes, in metres, and how far off they both point at the middle of the picture. */
const HAND = { aside: 0.24, below: 0.2, ahead: 0.5, meet: 12 };
/** Radians for each dot that the mouse moves. */
const LOOKS = 0.0022;
const STEEPEST = Math.PI / 2 - 0.05;
const SIDES = ['left', 'right'] as const;
/** The buttons of a game controller, as browsers number them: one trigger for each hand, what chooses on the board, what pauses or goes on, what jumps, and what turns the ring. */
const PAD = { triggers: [6, 7], choose: 0, back: 1, pause: 9, jump: 0, ring: [4, 5] };
/** The keys that make a sentry, and the buttons: to the sides, down and up, much as the hands go apart in VR. */
const MAKES: Readonly<Record<string, SentryKind>> = { Digit1: SENTRIES[0], Digit2: SENTRIES[1], Digit3: SENTRIES[2] };
const PAD_MAKES: readonly (readonly [number, SentryKind])[] = [[14, 'gatling'], [15, 'gatling'], [13, 'sniper'], [12, 'mortar']];
/** How fast a stick moves what points at the board, in halves of the picture a second, and how far over it counts. */
const [POINTS, AT_REST] = [1.1, 0.15];

/** The stick that these keys stand for: as far over as a thumb pushes it, whichever way. */
export function stickOf(keys: ReadonlySet<string>): { x: number; y: number } {
  const on = (key: string) => (keys.has(key) ? 1 : 0);
  const [x, y] = [on('KeyD') - on('KeyA'), on('KeyS') - on('KeyW')];
  const long = Math.hypot(x, y) || 1;
  return { x: x / long, y: y / long };
}

/** `hands` are those of the headset, left and right, which are moved as if they were held. `pause` is asked for as the mouse is let go, `jump` as the key for it goes down and up, and `turnRing` with so many places clockwise. */
export function createDesk(canvas: HTMLCanvasElement, camera: THREE.PerspectiveCamera, hands: readonly THREE.Object3D[], pause: (isPaused: boolean) => void, make: (kind: SentryKind) => void, jump: (isDown: boolean) => void, turnRing: (places: number) => void) {
  const gaze = new THREE.Object3D();
  camera.add(gaze);
  const keys = new Set<string>();
  const axes = [0, 0, 0, 0];
  const [forwards, way] = [new THREE.Vector3(0, 0, -1), new THREE.Vector3()];
  let isOn = false;
  let turned = 0;
  let pitch = 0;
  let isStill = false;
  /** Whether the controller was used last, which needs no hold of the mouse. */
  let byPad = false;
  let pressed = new Set<number>();
  /** Where the board is pointed at, from -1 to 1 across the picture and up it. */
  const cursor = { x: 0, y: 0 };
  const isHeld = () => document.pointerLockElement === canvas;
  const tell = (hand: THREE.Object3D, event: object) => (hand as unknown as THREE.EventDispatcher<Record<string, object>>).dispatchEvent(event as { type: string });
  function grab() {
    if (byPad) return;
    // Some browsers give a promise, and all of them an event if it fails.
    (canvas.requestPointerLock?.() as Promise<void> | undefined)?.catch?.(() => {});
  }
  /** While it is paused the hands point where the mouse is, or where a stick has moved it. */
  function pointAt(x: number, y: number) {
    Object.assign(cursor, { x: Math.max(-1, Math.min(1, x)), y: Math.max(-1, Math.min(1, y)) });
    const high = Math.tan(THREE.MathUtils.degToRad(camera.fov / 2));
    gaze.quaternion.setFromUnitVectors(forwards, way.set(cursor.x * high * camera.aspect, cursor.y * high, -1).normalize());
  }
  const point = (event: MouseEvent) => pointAt(event.offsetX / canvas.clientWidth * 2 - 1, 1 - event.offsetY / canvas.clientHeight * 2);
  const readPad = () => {
    const pads = [...(navigator.getGamepads?.() ?? [])].filter((pad) => pad?.connected);
    return pads.find((pad) => pad!.mapping === 'standard') ?? undefined;
  };
  /** What the controller does. Its sticks walk and look as those in VR do. */
  function passPad(seconds: number) {
    const pad = readPad();
    if (!pad) return;
    const [x, y, aside, down] = pad.axes;
    const isOver = (one: number, other: number) => Math.hypot(one, other) > AT_REST;
    const now = new Set(pad.buttons.flatMap((button, k) => (button.pressed ? [k] : [])));
    const isNew = (k: number) => now.has(k) && !pressed.has(k);
    if (now.size || isOver(x, y) || isOver(aside, down)) byPad = true;
    if (!isStill) {
      if (isOver(x, y)) [axes[2], axes[3]] = [x, y];
      turned += turnOf(aside, seconds);
      pitch = Math.max(-STEEPEST, Math.min(STEEPEST, pitch + turnOf(down, seconds)));
    } else {
      const [over, up] = isOver(x, y) ? [x, y] : isOver(aside, down) ? [aside, down] : [0, 0];
      if (over || up) pointAt(cursor.x + over * POINTS * seconds / camera.aspect, cursor.y - up * POINTS * seconds);
    }
    const isPausing = isNew(PAD.pause) || (isStill && isNew(PAD.back));
    const made = isStill ? undefined : PAD_MAKES.find(([k]) => isNew(k));
    if (made) make(made[1]);
    if (!isStill) PAD.ring.forEach((k, n) => { if (isNew(k)) turnRing(n ? 1 : -1); });
    if (!isStill && isNew(PAD.jump)) jump(true);
    if (pressed.has(PAD.jump) && !now.has(PAD.jump)) jump(false);
    const hand = PAD.triggers.findIndex(isNew);
    const isChoosing = isStill && isNew(PAD.choose);
    PAD.triggers.forEach((k, n) => { if (pressed.has(k) && !now.has(k)) tell(hands[n], { type: 'selectend' }); });
    pressed = now;
    if (isPausing) {
      // The mouse is let go for the board, and that pauses.
      if (!isStill && isHeld()) document.exitPointerLock();
      else pause(!isStill);
    } else if (hand >= 0 || isChoosing) tell(hands[Math.max(hand, 0)], { type: 'selectstart' });
  }
  document.addEventListener('pointerlockchange', () => {
    keys.clear();
    if (isHeld() && !isOn) {
      isOn = true;
      hands.forEach((hand, k) => {
        hand.visible = true;
        hand.userData.aim = gaze;
        tell(hand, { type: 'connected', data: { handedness: SIDES[k], gamepad: { axes: k ? [0, 0, 0, 0] : axes, buttons: [] } } });
      });
      document.body.classList.add('at-desk');
    }
    if (!isHeld() && isOn) pause(true);
  });
  // It is refused for a moment after Esc: then the pause goes on.
  document.addEventListener('pointerlockerror', () => { if (isOn && !byPad) pause(true); });
  canvas.addEventListener('mousemove', (event) => {
    if (!isOn) return;
    if (!isHeld()) {
      if (isStill) point(event);
      return;
    }
    turned -= event.movementX * LOOKS;
    pitch = Math.max(-STEEPEST, Math.min(STEEPEST, pitch - event.movementY * LOOKS));
  });
  canvas.addEventListener('mousedown', (event) => {
    const hand = event.button === 0 ? hands[0] : event.button === 2 ? hands[1] : undefined;
    if (!isOn || !hand) return;
    byPad = false;
    if (!isHeld()) {
      // From the controller back to the mouse.
      if (!isStill) return grab();
      point(event);
    }
    tell(hand, { type: 'selectstart' });
  });
  window.addEventListener('mouseup', ({ button }) => {
    const hand = button === 0 ? hands[0] : button === 2 ? hands[1] : undefined;
    if (isOn && hand) tell(hand, { type: 'selectend' });
  });
  canvas.addEventListener('contextmenu', (event) => { if (isOn) event.preventDefault(); });
  window.addEventListener('keydown', (event) => {
    const { code, repeat } = event;
    if (!isHeld()) return;
    keys.add(code);
    if (code === 'Space') {
      event.preventDefault();
      if (!repeat) jump(true);
    }
    if (code === 'KeyQ' || code === 'KeyE') turnRing(code === 'KeyE' ? 1 : -1);
    if (MAKES[code] && !repeat) make(MAKES[code]);
  });
  window.addEventListener('keyup', ({ code }) => {
    if (code === 'Space' && keys.has(code)) jump(false);
    keys.delete(code);
  });

  return {
    isOn: () => isOn,
    /** Takes hold of the mouse, unless the controller is played with. */
    grab,
    /** Starts, as the page's button is pressed. */
    start() {
      byPad = false;
      grab();
    },
    /** Gives the hands back to the headset. */
    leave() {
      if (!isOn) return;
      isOn = false;
      if (isHeld()) document.exitPointerLock();
      document.body.classList.remove('at-desk', 'is-playing');
      camera.rotation.set(0, 0, 0);
      pitch = turned = 0;
      for (const hand of hands) {
        hand.visible = false;
        delete hand.userData.aim;
        tell(hand, { type: 'disconnected' });
      }
    },
    /** Moves the head and the hands on, and gives how far to turn. In a pause the head is level, for the board hangs before it. */
    look(isPaused: boolean, seconds: number): number {
      if (isPaused !== isStill) pointAt(0, 0);
      isStill = isPaused;
      document.body.classList.toggle('is-playing', !isPaused);
      const { x, y } = stickOf(keys);
      [axes[2], axes[3]] = [x, y];
      camera.rotation.set(isPaused ? 0 : pitch, 0, 0);
      camera.updateMatrix();
      hands.forEach((hand, k) => {
        const aside = k ? HAND.aside : -HAND.aside;
        hand.position.set(aside, -HAND.below, -HAND.ahead);
        hand.rotation.set(Math.atan2(HAND.below, HAND.meet), Math.atan2(aside, HAND.meet), 0);
        hand.updateMatrix();
        hand.matrix.premultiply(camera.matrix);
        hand.matrixWorldNeedsUpdate = true;
      });
      passPad(seconds);
      const angle = turned;
      turned = 0;
      return angle;
    },
  };
}

/** What a hand aims along: itself, or at a desk the eyes, so that it hits what the middle of the picture shows. */
export const aimOf = (hand: THREE.Object3D): THREE.Object3D => hand.userData.aim ?? hand;
