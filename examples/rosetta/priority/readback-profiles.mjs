// Independent inputs with checked readback. Native runs are tracked separately.
// List gaps explicitly so a new recipe or an unexpected renderer error fails CI.
import { crystalSource } from './recipe-crystal.mjs';
import { matlabSource } from './recipe-matlab.mjs';
import { zigSource } from './recipe-zig.mjs';

const callbacks = [245, 796, 1917, 7434, 10163, 22236];
export const readbackProfiles = {
  crystal: {
    render: crystalSource,
    excluded: new Set(callbacks),
  },
  matlab: {
    render: matlabSource,
    // Page 7361 uses the identifier Δ.
    excluded: new Set([7361]),
  },
  zig: { render: zigSource, excluded: new Set() },
};
