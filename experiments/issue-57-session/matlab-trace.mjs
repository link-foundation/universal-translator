// Compare isolated productions and whole statements using one imported grammar.
import { readFileSync } from 'node:fs';
import { createGrammarWorkspace } from '../../js/src/index.js';

const [path, ...roots] = process.argv.slice(2);
const program = readFileSync(path, 'utf8');
const cases = readFileSync(0, 'utf8').trimEnd().split('\n');
for (const start of roots) {
  const workspace = createGrammarWorkspace();
  workspace.import({
    id: 'matlab',
    language: 'matlab',
    format: 'links',
    source: program.replace('start source_file', `start ${start}`),
  });
  for (const text of cases) {
    const { ok, tree, rejection } = workspace.parse(text, {
      sourceId: 'matlab',
      limits: {
        maxDepth: 128,
        stepLimit: 800000,
        memoLimit: 35000,
        memoryLimit: 60000,
      },
    });
    console.log(
      start,
      text,
      ok ? 'ok' : rejection.offset,
      process.env.ROSETTA_VERBOSE && ok ? JSON.stringify(tree) : ''
    );
  }
}
