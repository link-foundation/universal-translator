import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { readFile } from 'node:fs/promises';
import cases from '../../data/grammars/go/reserved-word-samples.json' with { type: 'json' };
import {
  createGrammarWorkspace,
  reconstructConcrete,
} from '../../js/src/index.js';

const [treeSitter, originalPath, ...correctedPaths] = process.argv.slice(2);
assert(treeSitter && originalPath && correctedPaths.length);
const paths = [originalPath, ...correctedPaths];
const grammars = await Promise.all(paths.map((path) => readFile(path, 'utf8')));
const workspace = createGrammarWorkspace();
for (const [index, source] of grammars.entries()) {
  workspace.import({
    id: String(index),
    language: 'go',
    format: 'links',
    source,
  });
}
for (const { feature, source, ok } of cases) {
  for (const command of ['gofmt', treeSitter]) {
    const result = spawnSync(command, { input: source, encoding: 'utf8' });
    assert.ifError(result.error);
    assert.equal(result.status, ok ? 0 : command === 'gofmt' ? 2 : 1, feature);
  }
  const actual = paths.map((_, index) => {
    const result = workspace.parse(source, { sourceId: String(index) });
    assert.equal(reconstructConcrete(result.syntax), source);
    return result.ok;
  });
  assert.equal(actual[0], true, feature);
  assert.deepEqual(
    actual.slice(1),
    correctedPaths.map(() => ok),
    feature
  );
  console.log(
    `${feature}: Go and Tree-sitter ${ok ? 'accept' : 'reject'}, Links ${actual.join(' → ')}`
  );
}
