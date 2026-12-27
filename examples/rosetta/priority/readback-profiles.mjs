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

// Runtime operations unavailable in both fixture dialects.
const missing = [
  252, 326, 475, 476, 477, 478, 479, 7456, 7796, 7993, 8068, 8307, 10192, 10265,
  11404,
];
// Filesystem and character input operations in the proof profiles.
const proofMissing = [
  ...missing,
  955,
  2023,
  2190,
  4426,
  6102,
  6114,
  6833,
  8013,
  9350,
  12142,
];
export const readbackProfiles = {
  lean: { render: leanSource, excluded: new Set(proofMissing) },
  rocq: { render: rocqSource, excluded: new Set(proofMissing) },
  agda: {
    render: agdaSource,
    excluded: new Set(proofMissing),
  },
  ada: { render: adaSource, excluded: new Set() },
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
    excluded: new Set(),
  },
  zig: { render: zigSource, excluded: new Set() },
};
