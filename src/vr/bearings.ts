// What goes along at the top of the player's view: a castle where the way forwards is, as on the rim of a wheel that turns round them, and
// under it a shield for each factory of the castle they are in that still works.
import * as THREE from 'three';
import type { MechPaint } from '../mechs/models';
import { shieldMaterial, shieldOf, shieldShape } from './shields';

/** How far off it is in the view, and how far to a side the wheel's rim goes, in grid units. */
const [OFF, ROUND] = [1.3, 0.5];
/** It goes along inside the top of the ring of runes: on a screen this share of the way up, and in a headset so far up, in turns of the eye. */
const TOP = { screen: 0.47, headset: (17 * Math.PI) / 180 };
/** The castle is shown only to whoever is turned so far from the way forwards, in radians: the others see where they are going. */
const ASTRAY = [0.5, 0.85] as const;
const SHIELD = { high: 0.08, apart: 0.08, under: 0.105 };
/** Seconds in which a shield comes, or goes as its factory breaks. */
const FADES = 0.7;

/** Where the castle is on the wheel for somebody turned so far to the left of the way forwards: how far to the right, from -1 to 1, and how much of it is seen. */
export function onWheel(turn: number): { aside: number; there: number } {
  const ahead = Math.cos(turn);
  const off = Math.abs(Math.atan2(Math.sin(turn), ahead));
  const part = Math.max(0, Math.min(1, (off - ASTRAY[0]) / (ASTRAY[1] - ASTRAY[0])));
  return { aside: ahead < 0 ? Math.sign(Math.sin(turn) || 1) : Math.sin(turn), there: part };
}

function castlePicture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  [canvas.width, canvas.height] = [128, 128];
  const pen = canvas.getContext('2d')!;
  // Two towers with a gate between them, and a taller one behind.
  const walls = new Path2D();
  const battlements = (x0: number, x1: number, y: number, teeth: number) => {
    const each = (x1 - x0) / (teeth * 2 - 1);
    for (let k = 0; k < teeth; k++) walls.rect(x0 + 2 * k * each, y - 9, each, 10);
  };
  walls.rect(14, 46, 28, 66); battlements(12, 44, 46, 3);
  walls.rect(86, 46, 28, 66); battlements(84, 116, 46, 3);
  walls.rect(40, 62, 48, 50);
  walls.rect(50, 28, 28, 40); battlements(48, 80, 28, 3);
  pen.lineJoin = 'round';
  pen.strokeStyle = '#1a140c';
  pen.lineWidth = 12;
  pen.stroke(walls);
  pen.fillStyle = '#ffe2a0';
  pen.fill(walls);
  pen.fillStyle = '#1a140c';
  pen.beginPath();
  pen.moveTo(53, 112);
  pen.lineTo(53, 88);
  pen.quadraticCurveTo(53, 74, 64, 70);
  pen.quadraticCurveTo(75, 74, 75, 88);
  pen.lineTo(75, 112);
  pen.fill();
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

/** A factory, for its shield. `left` is how much of it is left, from 1 to 0. */
export interface Standing { key: string; paint: MechPaint; left: number; hits: number }

export function createBearings(head: THREE.PerspectiveCamera) {
  const show = (mesh: THREE.Mesh) => {
    mesh.renderOrder = 18;
    mesh.frustumCulled = false;
    head.add(mesh);
  };
  const castle = new THREE.Mesh(new THREE.PlaneGeometry(0.11, 0.11), Object.assign(shieldMaterial(true), { map: castlePicture() }));
  show(castle);
  const shape = shieldShape(SHIELD.high);
  const shields = Array.from({ length: 4 }, () => {
    const mesh = new THREE.Mesh(shape, shieldMaterial(true));
    mesh.material.opacity = 0;
    show(mesh);
    return mesh;
  });
  let keys = '';
  const ahead = new THREE.Vector3();
  return {
    /** `isOneWay` is whether there is a way forwards here at all. */
    draw(seconds: number, isInHeadset: boolean, isOneWay: boolean, factories: readonly Standing[]) {
      const up = OFF * (isInHeadset ? Math.tan(TOP.headset) : TOP.screen * Math.tan((head.fov * Math.PI) / 360));
      head.getWorldDirection(ahead);
      // A camera looks along its own -z, and so does whoever goes forwards.
      const { aside, there } = onWheel(Math.atan2(-ahead.x, -ahead.z));
      castle.position.set(aside * ROUND, up, -OFF);
      // As on a rim, it is narrower at the sides.
      castle.scale.set(Math.max(0.6, Math.sqrt(1 - aside * aside)), 1, 1);
      castle.material.opacity = isOneWay ? 0.9 * there : 0;
      const now = factories.map(({ key }) => key).join();
      if (factories.length && now !== keys) { keys = now; for (const one of shields) one.material.opacity = 0; }
      shields.forEach((mesh, k) => {
        const own = factories[k];
        const wanted = own && own.left > 0 ? 0.95 : 0;
        const { material } = mesh;
        if (own) {
          material.map = shieldOf(own.paint, Math.min(2, own.hits));
          // The two factions a little apart.
          mesh.position.set((k - (factories.length - 1) / 2) * SHIELD.apart + (k < factories.length / 2 ? -0.012 : 0.012), up - SHIELD.under, -OFF);
        }
        material.opacity += Math.max(-seconds / FADES, Math.min(seconds / FADES, wanted - material.opacity));
      });
    },
  };
}
