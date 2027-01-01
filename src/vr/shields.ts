// Shields in the livery of each mech faction, for the player's view and for the factories themselves.
import * as THREE from 'three';
import { camouflages, type MechPaint } from '../mechs/models';

const [WIDE, HIGH] = [128, 160];
/** The camouflages are so many dots wide, and one of them is drawn so large here. */
const SHEET = 256;
const LARGE = 1.5;

const outline = (pen: CanvasRenderingContext2D, by: number) => {
  const [x0, x1, y0, y1] = [by, WIDE - by, by, HIGH - by];
  pen.beginPath();
  pen.moveTo(x0, y0);
  pen.quadraticCurveTo(WIDE / 2, y0 + 10, x1, y0);
  pen.bezierCurveTo(x1, HIGH * 0.62, x1 - 12, HIGH * 0.8, WIDE / 2, y1);
  pen.bezierCurveTo(x0 + 12, HIGH * 0.8, x0, HIGH * 0.62, x0, y0);
  pen.closePath();
};

/** Painted as the mechs are, with a crack for each of `hits`. */
function paint({ pattern, colours }: MechPaint, hits: number): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  [canvas.width, canvas.height] = [WIDE, HIGH];
  const pen = canvas.getContext('2d')!;
  const sheet = camouflages();
  const picture = pen.createImageData(WIDE, HIGH);
  for (let y = 0; y < HIGH; y++) for (let x = 0; x < WIDE; x++) {
    const k = pattern * SHEET * SHEET + (Math.floor(y / LARGE) % SHEET) * SHEET + (Math.floor(x / LARGE) % SHEET);
    const hue = colours[(sheet[k >> 2] >> ((k % 4) * 2)) & 3];
    picture.data.set([(hue >> 16) & 255, (hue >> 8) & 255, hue & 255, 255], (y * WIDE + x) * 4);
  }
  pen.putImageData(picture, 0, 0);
  pen.globalCompositeOperation = 'destination-in';
  outline(pen, 7);
  pen.fill();
  pen.globalCompositeOperation = 'source-over';
  pen.strokeStyle = '#1a140c';
  pen.lineWidth = 12;
  outline(pen, 7);
  pen.stroke();
  pen.strokeStyle = '#ffe2a0';
  pen.lineWidth = 5;
  pen.stroke();
  pen.strokeStyle = '#0c0806';
  pen.lineWidth = 7;
  for (const crack of [[[30, 8], [52, 44], [40, 70], [66, 104]], [[108, 30], [78, 52], [88, 84], [60, 122]]].slice(0, hits)) {
    pen.beginPath();
    for (const [x, y] of crack) pen.lineTo(x, y);
    pen.stroke();
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

const painted = new Map<MechPaint, THREE.CanvasTexture[]>();
/** The same picture each time. */
export function shieldOf(faction: MechPaint, hits = 0): THREE.CanvasTexture {
  if (!painted.has(faction)) painted.set(faction, []);
  return (painted.get(faction)![hits] ??= paint(faction, hits));
}
/** Of the same kind for all, so that there is one shader for them. */
export const shieldMaterial = (isBefore: boolean) => new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(document.createElement('canvas')), transparent: true, depthTest: !isBefore, depthWrite: false, toneMapped: false });
export const shieldShape = (high: number) => new THREE.PlaneGeometry((high * WIDE) / HIGH, high);
