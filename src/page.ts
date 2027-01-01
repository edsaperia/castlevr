import { createMaterialLibrary } from './materials/library';
import { loadMechs } from './mechs/models';
import { createVrChurch } from './vr/vrChurch';

// For trying things: it starts on the endless bridge, or with `?castle` in the labyrinth under the church. `?width=48` has the bridge so many metres wide, `&from=7` starts at that section, and `&seed=7` makes the same one again. `?spot=battery-horse-staple` starts at the spot that the pause called so.
const asked = new URLSearchParams(location.search);
const number = (name: string) => (asked.get(name) ? Number(asked.get(name)) || undefined : undefined);
const view = createVrChurch(document.querySelector<HTMLCanvasElement>('#view')!, createMaterialLibrary(1), await loadMechs(), { width: number('width'), seed: number('seed'), from: number('from'), onBridge: !asked.has('castle'), spot: asked.get('spot') ?? undefined });
document.body.append(view.button);
document.querySelector<HTMLButtonElement>('#here')!.addEventListener('click', view.playHere);
// For checking, from the browser's console or a script.
Object.assign(window, { vrChurch: view });
