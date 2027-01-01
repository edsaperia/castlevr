// The pause: a board that hangs before the player, with buttons to point at.
import * as THREE from 'three';
import { metres } from '../scale';
import { aimOf } from './desk';

const [WIDE, HIGH] = [1.5, 1.56];
const PIXELS = 640;
/** How far off it hangs, in metres. */
const FAR = 1.7;
/** Where its buttons are: their middles from the top, and their size, as shares of its width. */
const BUTTONS = [0.27, 0.43, 0.59, 0.75];
const [BUTTON_WIDE, BUTTON_HIGH] = [0.76, 0.135];
/** Those of a gamepad that pause: A or X, and B or Y. */
const PAUSES = [4, 5];
const STICK = 3;

/** Whether any button that pauses is held down. A controller that has none of them pauses with a press of its stick. */
export const wantsPause = (gamepads: readonly (Pick<Gamepad, 'buttons'> | undefined)[]): boolean => gamepads.some((gamepad) => {
  const { buttons = [] } = gamepad ?? {};
  return buttons.length > PAUSES[0] ? PAUSES.some((k) => buttons[k]?.pressed) : !!buttons[STICK]?.pressed;
});
/** The button at a place on the board, from its middle, as shares of its width: -1 for none. */
export const buttonAt = (x: number, y: number): number => (Math.abs(x) > BUTTON_WIDE / 2 ? -1
  : BUTTONS.findIndex((middle) => Math.abs(HIGH / WIDE / 2 - y - middle) < BUTTON_HIGH / 2));

export interface MenuChoice { says(): string; choose(): void }

/** `choices` are its buttons, from the top, `name` is what the spot is called, and `note` a line under that. */
export function createMenu(choices: readonly MenuChoice[], note: () => string, name: () => string = () => '') {
  const canvas = document.createElement('canvas');
  [canvas.width, canvas.height] = [PIXELS, Math.round((PIXELS * HIGH) / WIDE)];
  const picture = new THREE.CanvasTexture(canvas);
  picture.colorSpace = THREE.SRGBColorSpace;
  const flat = (material: THREE.MeshBasicMaterialParameters) => new THREE.MeshBasicMaterial({ transparent: true, depthTest: false, depthWrite: false, toneMapped: false, ...material });
  const board = new THREE.Mesh(new THREE.PlaneGeometry(metres(WIDE), metres(HIGH)), flat({ map: picture }));
  board.renderOrder = 30;
  const object = new THREE.Group();
  object.add(board);
  const pointers: { hand: THREE.Object3D; line: THREE.Mesh; dot: THREE.Mesh; on: number }[] = [];
  let isOpen = false;
  let drawn = '';

  function paint() {
    const lit = new Set(pointers.map(({ on }) => on));
    const now = JSON.stringify([choices.map((choice) => choice.says()), [...lit], note(), name()]);
    if (now === drawn) return;
    drawn = now;
    const pen = canvas.getContext('2d')!;
    const { width, height } = canvas;
    pen.clearRect(0, 0, width, height);
    pen.beginPath();
    pen.roundRect(4, 4, width - 8, height - 8, 28);
    pen.fillStyle = 'rgba(16, 18, 28, 0.92)';
    pen.fill();
    pen.lineWidth = 4;
    pen.strokeStyle = '#c9a760';
    pen.stroke();
    pen.textAlign = 'center';
    pen.textBaseline = 'middle';
    pen.fillStyle = '#ffd98a';
    pen.font = '600 52px Georgia, serif';
    pen.fillText('Paused', width / 2, 66);
    choices.forEach((choice, k) => {
      const [wide, high, middle] = [BUTTON_WIDE * PIXELS, BUTTON_HIGH * PIXELS, BUTTONS[k] * PIXELS];
      pen.beginPath();
      pen.roundRect((width - wide) / 2, middle - high / 2, wide, high, 16);
      pen.fillStyle = lit.has(k) ? '#cfe4ff' : '#2d3448';
      pen.fill();
      pen.fillStyle = lit.has(k) ? '#10131c' : '#ffffff';
      pen.font = '38px Georgia, serif';
      pen.fillText(choice.says(), width / 2, middle + 2);
    });
    pen.fillStyle = '#ffd98a';
    pen.font = '600 42px Georgia, serif';
    pen.fillText(name(), width / 2, height - 98, width - 48);
    pen.fillStyle = '#9aa6bd';
    pen.font = '24px Georgia, serif';
    pen.fillText(note(), width / 2, height - 40, width - 48);
    picture.needsUpdate = true;
  }

  const [from, way, at, turn, local] = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3(), new THREE.Quaternion(), new THREE.Matrix4()];
  /** Where a hand points at the board, in its own space, or nothing. */
  function aimed(hand: THREE.Object3D): THREE.Vector3 | undefined {
    aimOf(hand).getWorldPosition(from).applyMatrix4(local.copy(board.matrixWorld).invert());
    way.set(0, 0, -1).applyQuaternion(aimOf(hand).getWorldQuaternion(turn)).transformDirection(local);
    if (from.z <= 0 || way.z >= -1e-3) return undefined;
    at.copy(from).addScaledVector(way, -from.z / way.z);
    return Math.abs(at.x) < metres(WIDE) / 2 && Math.abs(at.y) < metres(HIGH) / 2 ? at : undefined;
  }
  const TINY = 1e-4;
  const put = (mesh: THREE.Mesh, isShown: boolean) => { if (!isShown) mesh.scale.setScalar(TINY); };
  object.traverse((part) => { part.frustumCulled = false; });
  board.scale.setScalar(TINY);

  return {
    object,
    isOpen: () => isOpen,
    arm(hand: THREE.Object3D) {
      const line = new THREE.Mesh(new THREE.BoxGeometry(metres(0.005), metres(0.005), 1).translate(0, 0, 0.5), flat({ color: 0xcfe4ff, opacity: 0.6 }));
      const dot = new THREE.Mesh(new THREE.CircleGeometry(metres(0.014), 20), flat({ color: 0xffffff }));
      line.renderOrder = dot.renderOrder = 31;
      line.frustumCulled = dot.frustumCulled = false;
      put(line, false);
      put(dot, false);
      object.add(line, dot);
      const pointer = { hand, line, dot, on: -1 };
      pointers.push(pointer);
      (hand as unknown as THREE.EventDispatcher<{ selectstart: object }>).addEventListener('selectstart', () => {
        if (!isOpen) return;
        const spot = aimed(hand);
        const k = spot ? buttonAt(spot.x / metres(WIDE), spot.y / metres(WIDE)) : -1;
        if (k >= 0) choices[k].choose();
      });
    },
    /** Hangs it before `head`, upright. */
    open(head: THREE.Object3D) {
      isOpen = true;
      head.getWorldPosition(from);
      head.getWorldDirection(way).setY(0).normalize();
      board.position.copy(from).addScaledVector(way, metres(FAR));
      board.position.y -= metres(0.12);
      board.rotation.y = Math.atan2(-way.x, -way.z);
      board.scale.setScalar(1);
      board.updateMatrixWorld(true);
    },
    close() {
      isOpen = false;
      put(board, false);
    },
    draw() {
      for (const pointer of pointers) {
        const spot = isOpen && pointer.hand.visible ? aimed(pointer.hand) : undefined;
        pointer.on = spot ? buttonAt(spot.x / metres(WIDE), spot.y / metres(WIDE)) : -1;
        put(pointer.line, !!spot);
        put(pointer.dot, !!spot);
        if (!spot) continue;
        spot.applyMatrix4(board.matrixWorld);
        pointer.dot.position.copy(spot);
        pointer.dot.quaternion.copy(board.quaternion);
        pointer.dot.scale.setScalar(1);
        pointer.hand.getWorldPosition(pointer.line.position);
        pointer.line.lookAt(spot);
        pointer.line.scale.set(1, 1, pointer.line.position.distanceTo(spot));
      }
      paint();
    },
  };
}
