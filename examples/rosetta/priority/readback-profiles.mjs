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

// Runtime operations unavailable in the following five profiles.
const missing = [
  252, 326, 475, 476, 477, 478, 479, 7456, 7796, 7993, 8068, 8307, 10192, 10265,
  11404,
];
export const readbackProfiles = {
  lean: { render: leanSource, excluded: new Set(missing) },
  rocq: { render: rocqSource, excluded: new Set(missing) },
  agda: {
    render: agdaSource,
    excluded: new Set(missing),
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
