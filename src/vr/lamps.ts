// The light of the fires. There are many in the labyrinth, and a headset can only do with a few lamps, always the same number: so
// they go to whichever fires are nearest, each fading out where it was and in where it goes.
import * as THREE from 'three';
import { hash01 } from '../materials/noise';
import { metres } from '../scale';
import type { Glows } from './glows';

/** A place that a lamp can be at, in grid units. */
export interface LampSite { at: THREE.Vector3; strength: number; /** In grid units. */ reach: number }
export interface FireSpot { at: THREE.Vector3; size: number }

const LAMPS = 5;
const FADES = 0.5;
const DECAY = 1.6;
/** Flames further off than this are too small to matter, in grid units. */
const SEEN = metres(60);
const [CORE, HALO] = [new THREE.Color(1, 0.78, 0.4), new THREE.Color(1, 0.42, 0.12)];

export function createLamps(firstSites: readonly LampSite[], firstFires: readonly FireSpot[], glows: Glows) {
  let [sites, fires] = [firstSites, firstFires];
  const object = new THREE.Group();
  const lamps = Array.from({ length: LAMPS }, () => {
    const light = new THREE.PointLight(0xffa860, 0, 1, DECAY);
    object.add(light);
    return { light, site: undefined as LampSite | undefined, part: 0 };
  });
  let sinceChosen = Infinity;
  let wanted: LampSite[] = [];
  const waver = (seconds: number, k: number) => {
    const phase = hash01(k, 7) * 100;
    return 0.5 + 0.22 * Math.sin(seconds * 7.3 + phase) + 0.17 * Math.sin(seconds * 12.7 + phase * 2) + 0.11 * Math.sin(seconds * 23.9 + phase * 3);
  };
  const up = new THREE.Vector3();
  return {
    object,
    /** Goes about among others from now on. */
    enter(others: readonly LampSite[], flames: readonly FireSpot[]) { [sites, fires] = [others, flames]; },
    /** `unit` is how long Three.js takes a grid unit to be. */
    draw(passed: number, seconds: number, eye: THREE.Vector3, unit: number) {
      sinceChosen += passed;
      if (sinceChosen > 0.25) {
        sinceChosen = 0;
        // Those on another level count as further off, and a strong one as nearer.
        const far = ({ at, strength }: LampSite) => Math.hypot(at.x - eye.x, at.z - eye.z, (at.y - eye.y) * 1.3) / Math.sqrt(strength);
        wanted = sites.map((site) => ({ site, far: far(site) - (lamps.some((lamp) => lamp.site === site) ? 0.4 : 0) })).sort((a, b) => a.far - b.far).slice(0, LAMPS).map(({ site }) => site);
      }
      lamps.forEach((lamp, k) => {
        const isWanted = lamp.site !== undefined && wanted.includes(lamp.site);
        lamp.part = Math.min(1, Math.max(0, lamp.part + (isWanted ? passed : -passed) / FADES));
        if (!isWanted && lamp.part === 0) lamp.site = wanted.find((site) => !lamps.some((other) => other.site === site));
        if (!lamp.site) return;
        lamp.light.position.copy(lamp.site.at);
        lamp.light.distance = lamp.site.reach * unit;
        lamp.light.intensity = lamp.site.strength * unit ** DECAY * lamp.part * (0.82 + 0.3 * waver(seconds, k + 500));
      });
      fires.forEach(({ at, size }, k) => {
        const far = at.distanceTo(eye);
        if (far > SEEN) return;
        const w = waver(seconds, k);
        const s = metres(size);
        glows.add(at, s * (3.2 + 0.5 * w), HALO, 0.55 + 0.2 * w);
        glows.add(at, s * 1.15, CORE, 2.2);
        glows.add(up.copy(at).setY(at.y + s * (0.6 + 0.35 * w)), s * 0.7, CORE, 1.3);
      });
    },
  };
}
