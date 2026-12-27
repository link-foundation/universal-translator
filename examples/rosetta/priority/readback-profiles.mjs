// Independent inputs with checked readback. Native runs are tracked separately.
// List gaps explicitly so a new recipe or an unexpected renderer error fails CI.
import { bloodSource, kovaSource } from './recipe-blood.mjs';
import { elixirSource } from './recipe-elixir.mjs';
import { leanSource } from './recipe-lean.mjs';
import { rocqSource } from './recipe-rocq.mjs';
import { agdaSource } from './recipe-agda.mjs';
import { adaSource } from './recipe-ada.mjs';
import { rattleSource } from './recipe-rattle.mjs';
import { crystalSource } from './recipe-crystal.mjs';
import { matlabSource } from './recipe-matlab.mjs';
import { zigSource } from './recipe-zig.mjs';

// Callbacks and runtime operations unavailable in both fixture dialects.
const missing = [
  245, 252, 326, 475, 476, 477, 478, 479, 796, 1917, 7434, 7456, 7796, 7993,
  8068, 8307, 10163, 10192, 10265, 11404, 22236,
];
// Filesystem, character input, and radix operations in the proof profiles.
const proofMissing = [
  252, 326, 475, 476, 477, 478, 479, 955, 1658, 2023, 2190, 2221, 4426, 6102,
  6114, 6833, 7456, 7796, 7993, 8013, 8068, 8307, 9350, 10192, 10265, 11404,
  12142,
];
export const readbackProfiles = {
  lean: { render: leanSource, excluded: new Set(proofMissing) },
  rocq: { render: rocqSource, excluded: new Set(proofMissing) },
  agda: {
    render: agdaSource,
    excluded: new Set([...proofMissing, 796, 10163, 22236]),
  },
  ada: { render: adaSource, excluded: new Set([6667]) },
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
