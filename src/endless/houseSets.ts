// The stone of the bridge's castles: every house builds in its own (`houseStone.ts`). The lands take turns with three sets of
// pictures, and whichever is out of sight is painted over, on another thread. With two, a castle had to wait for the land before the last to go,
// and where lands are short it was still missing as one came to it.
import type * as THREE from 'three';
import type { HouseName } from '../houses';
import { createMaterialLibrary, pictureOf, type MaterialLibrary, type MaterialName, type SurfacePicture } from '../materials/library';
import { uniformsOf, varietyOf } from '../materials/variedMaterial';

/** Those materials that a house has of its own. */
export const HOUSE_STONED: readonly MaterialName[] = ['Ashlar wall', 'Carved stone', 'Flagstone floor', 'Chequered tile floor', 'Roof slates'];
export type HousePictures = [MaterialName, SurfacePicture][];

/** How many sets there are. */
export const SETS = 3;

/** `send` has a texture go to the graphics chip at once, and not when it is first seen. */
export function createHouseSets(library: MaterialLibrary, send: (texture: THREE.Texture) => void) {
  const sets = Array.from({ length: SETS }, () => ({
    library: createMaterialLibrary(library.seed, new Map(HOUSE_STONED.map((name) => [name, pictureOf(library, name)]))),
    house: undefined as HouseName | undefined,
    asked: undefined as HouseName | undefined,
    toPaint: [] as HousePictures,
  }));
  let painter: Worker | undefined;
  /** The set and house that the painter is at work on. */
  let job: { set: number; house: HouseName } | undefined;
  return {
    libraryOf: (set: number) => sets[set % SETS].library,
    /** Whether a set shows a house's stone. If not, and nothing that shows it stands, it is seen to. */
    dress(set: number, house: HouseName, isInUse: boolean): boolean {
      const own = sets[set % SETS];
      if (own.house === house) return true;
      if (isInUse) return false;
      if (own.asked !== house && !job) {
        own.asked = house;
        own.toPaint = [];
        job = { set: set % SETS, house };
        if (!painter) {
          painter = new Worker(new URL('./worker.ts', import.meta.url), { type: 'module' });
          painter.onmessage = ({ data }: MessageEvent<{ house: HouseName; pictures: HousePictures }>) => {
            const at = job && sets[job.set];
            job = undefined;
            // Unless another was wanted by then.
            if (at?.asked === data.house) at.toPaint = data.pictures;
          };
        }
        painter.postMessage({ house, seed: library.seed });
      }
      return false;
    },
    /** Puts up one picture at most, for each picture that is drawn. */
    pass() {
      for (const own of sets) {
        const next = own.toPaint.shift();
        if (!next) continue;
        const [name, picture] = next;
        own.house = undefined;
        own.library.repaint(name, picture);
        const material = own.library.get(name);
        send(material.map!);
        send(material.normalMap!);
        send(uniformsOf(varietyOf(material).tones!).texture);
        if (!own.toPaint.length) own.house = own.asked;
        return;
      }
    },
  };
}
