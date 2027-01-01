// Playing without a headset, for trying things: W, A, S and D walk, the mouse looks, and each of its buttons is the trigger of one hand.
import * as THREE from 'three';

/** Where the hands are before the eyes, in metres, and how far off they both point at the middle of the picture. */
const HAND = { aside: 0.24, below: 0.2, ahead: 0.5, meet: 12 };
/** Radians for each dot that the mouse moves. */
const LOOKS = 0.0022;
const STEEPEST = Math.PI / 2 - 0.05;
const SIDES = ['left', 'right'] as const;

/** The stick that these keys stand for: as far over as a thumb pushes it, whichever way. */
export function stickOf(keys: ReadonlySet<string>): { x: number; y: number } {
  const on = (key: string) => (keys.has(key) ? 1 : 0);
  const [x, y] = [on('KeyD') - on('KeyA'), on('KeyS') - on('KeyW')];
  const long = Math.hypot(x, y) || 1;
  return { x: x / long, y: y / long };
}

/** `hands` are those of the headset, left and right, which are moved as if they were held. `pause` is asked for as the mouse is let go. */
export function createDesk(canvas: HTMLCanvasElement, camera: THREE.PerspectiveCamera, hands: readonly THREE.Object3D[], pause: (isPaused: boolean) => void) {
  const gaze = new THREE.Object3D();
  camera.add(gaze);
  const keys = new Set<string>();
  const axes = [0, 0, 0, 0];
  const [forwards, way] = [new THREE.Vector3(0, 0, -1), new THREE.Vector3()];
  let isOn = false;
  let turned = 0;
  let pitch = 0;
  const isHeld = () => document.pointerLockElement === canvas;
  const tell = (hand: THREE.Object3D, event: object) => (hand as unknown as THREE.EventDispatcher<Record<string, object>>).dispatchEvent(event as { type: string });
  function grab() {
    // Some browsers give a promise, and all of them an event if it fails.
    (canvas.requestPointerLock?.() as Promise<void> | undefined)?.catch?.(() => {});
  }
  function point(event: MouseEvent) {
    if (isHeld()) return;
    // While it is paused the hands point where the mouse is.
    const high = Math.tan(THREE.MathUtils.degToRad(camera.fov / 2));
    way.set((event.offsetX / canvas.clientWidth * 2 - 1) * high * camera.aspect, (1 - event.offsetY / canvas.clientHeight * 2) * high, -1).normalize();
    gaze.quaternion.setFromUnitVectors(forwards, way);
  }
  document.addEventListener('pointerlockchange', () => {
    document.body.classList.toggle('is-held', isHeld());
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
    if (isHeld()) gaze.quaternion.identity();
    else if (isOn) pause(true);
  });
  // It is refused for a moment after Esc: then the pause goes on.
  document.addEventListener('pointerlockerror', () => { if (isOn) pause(true); });
  canvas.addEventListener('mousemove', (event) => {
    if (!isOn) return;
    point(event);
    if (!isHeld()) return;
    turned -= event.movementX * LOOKS;
    pitch = Math.max(-STEEPEST, Math.min(STEEPEST, pitch - event.movementY * LOOKS));
  });
  canvas.addEventListener('mousedown', (event) => {
    const hand = event.button === 0 ? hands[0] : event.button === 2 ? hands[1] : undefined;
    if (!isOn || !hand) return;
    point(event);
    tell(hand, { type: 'selectstart' });
  });
  canvas.addEventListener('contextmenu', (event) => { if (isOn) event.preventDefault(); });
  window.addEventListener('keydown', ({ code }) => { if (isHeld()) keys.add(code); });
  window.addEventListener('keyup', ({ code }) => { keys.delete(code); });

  return {
    isOn: () => isOn,
    grab,
    /** Gives the hands back to the headset. */
    leave() {
      if (!isOn) return;
      isOn = false;
      if (isHeld()) document.exitPointerLock();
      document.body.classList.remove('at-desk');
      camera.rotation.set(0, 0, 0);
      pitch = turned = 0;
      for (const hand of hands) {
        hand.visible = false;
        delete hand.userData.aim;
        tell(hand, { type: 'disconnected' });
      }
    },
    /** Moves the head and the hands on, and gives how far to turn. In a pause the head is level, for the board hangs before it. */
    look(isPaused: boolean): number {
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
      const angle = turned;
      turned = 0;
      return angle;
    },
  };
}

/** What a hand aims along: itself, or at a desk the eyes, so that it hits what the middle of the picture shows. */
export const aimOf = (hand: THREE.Object3D): THREE.Object3D => hand.userData.aim ?? hand;
