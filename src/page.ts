import { createMaterialLibrary } from './materials/library';
import { loadMechs } from './mechs/models';
import { createVrChurch } from './vr/vrChurch';

// For trying things: `?bridge` starts on the endless bridge, `&width=48` has it so many metres wide, and `&seed=7` makes the same one again.
const asked = new URLSearchParams(location.search);
const number = (name: string) => (asked.get(name) ? Number(asked.get(name)) || undefined : undefined);
const view = createVrChurch(document.querySelector<HTMLCanvasElement>('#view')!, createMaterialLibrary(1), await loadMechs(), { width: number('width'), seed: number('seed'), onBridge: asked.has('bridge') });
document.body.append(view.button);
// For checking, from the browser's console or a script.
Object.assign(window, { vrChurch: view });
