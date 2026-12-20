// Fixed, local sample of source assets. Compare the output fingerprints and
// parse counts before comparing elapsed times. No candidate code executes.
import { createHash } from 'node:crypto';
import { performance } from 'node:perf_hooks';
import { readFile } from 'node:fs/promises';
import {
  checkDirections,
  javascriptEngine,
} from '../../scripts/check-rosetta.mjs';

import {
  createDirectionTranslator,
  createGrammarTranslator,
} from '../../js/src/translator.js';
import { priorityLanguages } from '../../scripts/rosetta-coverage.mjs';

const pages = [
  1173, 22873, 12767, 21136, 21902, 3967, 21357, 18844, 18312, 1188, 20173,
  7366,
];
const tasks = [];
const contracts = new Map();
for (const pageid of pages) {
  const file = new URL(
    `../../examples/rosetta/${pageid}.json`,
    import.meta.url
  );
  const fixture = JSON.parse(await readFile(file, 'utf8'));
  tasks.push({ pageid, revision: fixture.revision });
  contracts.set(pageid, fixture);
}
const rows = new Map();
const counts = {};
const traced = {
  decorate: {
    parse: (parse) => (source, syntax) => {
      counts[syntax.id] = (counts[syntax.id] ?? 0) + 1;
      return parse(source, syntax);
    },
  },
};
function instrument(engine) {
  return {
    ...engine,
    translate(source, from, to) {
      const output = engine.translate(source, from, to);
      const key = JSON.stringify([source, from, to]);
      rows.set(key, output);
      return output;
    },
  };
}
const start = performance.now();
for (const from of priorityLanguages) {
  const reader = process.argv.includes('--uncached')
    ? createGrammarTranslator(traced)
    : createDirectionTranslator(from, traced);
  const result = checkDirections(
    tasks,
    contracts,
    instrument(javascriptEngine(reader)),
    (error) => {
      throw new Error(error);
    },
    priorityLanguages,
    [from]
  );
  console.log(result.summary);
}
console.log({
  elapsedMs: Math.round(performance.now() - start),
  counts,
  distinct: rows.size,
  sha256: createHash('sha256')
    .update(JSON.stringify([...rows].sort()))
    .digest('hex'),
});
