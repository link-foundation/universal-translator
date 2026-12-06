import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import {
  createGrammarWorkspace,
  reconstructConcrete,
} from '../../js/src/grammar/index.js';
import samples from '../../data/grammars/gml/syntax-samples.json' with { type: 'json' };

const [output, previous] = process.argv.slice(2);
if (!output) {
  throw new Error(
    'Usage: verify-gml-grammar.mjs <catalog-output> [previous-links]'
  );
}
const draft = await readFile(join(output, 'gml/executable.lino'), 'utf8');
const shipped = await readFile(
  new URL('../../data/grammars/gml/grammar.lino', import.meta.url),
  'utf8'
);
assert.equal(draft, shipped);
const workspace = createGrammarWorkspace();
const current = workspace.import({
  id: 'current',
  language: 'gml',
  format: 'links',
  source: draft,
});
assert.deepEqual(current.grammar.undefinedNonterminals(), []);
if (previous) {
  workspace.import({
    id: 'previous',
    language: 'gml',
    format: 'links',
    source: await readFile(previous, 'utf8'),
  });
}

for (const [sample, accepted] of samples) {
  const parsed = workspace.parse(sample, { sourceId: 'current' });
  console.log(
    JSON.stringify({
      sample,
      expected: accepted,
      current: parsed.ok,
      previous: previous
        ? workspace.parse(sample, { sourceId: 'previous' }).ok
        : undefined,
    })
  );
  assert.equal(parsed.ok, accepted);
  assert.equal(reconstructConcrete(parsed.syntax), sample);
}
