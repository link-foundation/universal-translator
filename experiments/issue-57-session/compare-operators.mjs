// Compare the executable Links before and after the page 13476 repairs.
// Parse only. No compiler or evaluation of source programs is required.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import {
  createGrammarWorkspace,
  reconstructConcrete,
} from '../../js/src/grammar/index.js';
import cpp from '../../data/grammars/cpp/raw-string-samples.json' with { type: 'json' };
import csharp from '../../data/grammars/csharp/scanner-samples.json' with { type: 'json' };
import julia from '../../data/grammars/julia/scanner-samples.json' with { type: 'json' };

const folders = process.argv.slice(2);
assert.equal(
  folders.length,
  2,
  'Expected previous and current catalog directories'
);
const limits = {
  stepLimit: 800_000,
  maxDepth: 128,
  memoLimit: 35_000,
  memoryLimit: 60_000,
};

function operatorExamples() {
  const { rules } = JSON.parse(
    readFileSync(join(folders[1], 'julia/grammar.json'), 'utf8')
  );
  const spellings = new Set();
  for (const kind of ['comparison', 'arrow', 'times', 'plus', 'power']) {
    const { members } = rules[`_${kind}_operator`].content.members[1];
    for (const { value } of members) {
      spellings.add(value);
    }
  }
  return [...spellings].map((operator) => ({
    feature: `operator ${operator}`,
    source: `x ${operator} y\nx .${operator} y`,
    ok: true,
  }));
}

for (const [id, samples] of Object.entries({
  cpp,
  csharp,
  julia: [...julia, ...operatorExamples()],
})) {
  const versions = folders.map((directory) => {
    const workspace = createGrammarWorkspace();
    const source = readFileSync(join(directory, id, 'executable.lino'), 'utf8');
    workspace.import({ id, language: id, format: 'links', source });
    return (text) => workspace.parse(text, { sourceId: id, limits });
  });
  const corrected = [];
  let identical = 0;
  for (const { feature, source, contents, ok = contents !== null } of samples) {
    const [before, after] = versions.map((parse) => parse(source));
    assert.equal(after.ok, ok, feature);
    assert.equal(reconstructConcrete(after.syntax), source, feature);
    if (!before.ok && after.ok && id === 'csharp') {
      corrected.push(feature);
    } else {
      assert.equal(after.ok, before.ok, feature);
      assert.deepEqual(after.tree, before.tree, feature);
      identical++;
    }
  }
  console.log(JSON.stringify({ id, identical, corrected }));
}
