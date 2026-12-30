import { createMaterialLibrary } from './materials/library';
import { loadMechs } from './mechs/models';
import { createVrChurch } from './vr/vrChurch';

const view = createVrChurch(document.querySelector<HTMLCanvasElement>('#view')!, createMaterialLibrary(1), await loadMechs());
document.body.append(view.button);
// For checking, from the browser's console or a script.
Object.assign(window, { vrChurch: view });
