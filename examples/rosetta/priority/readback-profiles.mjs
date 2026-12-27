// Independent inputs with checked readback. Native runs are tracked separately.
// List gaps explicitly so a new recipe or an unexpected renderer error fails CI.
import { bloodSource, kovaSource } from './recipe-blood.mjs';
import { elixirSource } from './recipe-elixir.mjs';
import { rattleSource } from './recipe-rattle.mjs';
import { crystalSource } from './recipe-crystal.mjs';
import { matlabSource } from './recipe-matlab.mjs';
import { zigSource } from './recipe-zig.mjs';

// Callbacks and runtime operations unavailable in both fixture dialects.
const missing = [
  245, 252, 326, 475, 476, 477, 478, 479, 796, 1917, 7434, 7456, 7796, 7993,
  8068, 8307, 10163, 10192, 10265, 11404, 22236,
];
export const readbackProfiles = {
  blood: { render: bloodSource, excluded: new Set(missing) },
  kova: { render: kovaSource, excluded: new Set(missing) },
  elixir: {
    render: elixirSource,
    excluded: new Set(),
  },
  rattle: { render: rattleSource, excluded: new Set() },
  crystal: {
    render: crystalSource,
    excluded: new Set(),
  },
  matlab: {
    render: matlabSource,
    // Page 7361 uses the identifier Δ.
    excluded: new Set([7361]),
  },
  zig: { render: zigSource, excluded: new Set() },
};
