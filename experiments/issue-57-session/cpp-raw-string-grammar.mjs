import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import {
  createGrammarWorkspace,
  reconstructConcrete,
} from '../../js/src/index.js';
import samples from '../../data/grammars/cpp/raw-string-samples.json' with { type: 'json' };
import {
  importTreeSitterNative,
  renderTreeSitterNative,
} from '../../vendor/meta-language-grammar/src/grammar-importers/tree-sitter-native.js';

const [treeSitterJson, stockOracle, proposedOracle, compiler = 'clang++'] =
  process.argv.slice(2);
assert(
  treeSitterJson && stockOracle && proposedOracle,
  'Usage: node cpp-raw-string-grammar.mjs <grammar.json> <stock-oracle> <patched-oracle> [clang++]'
);

function accepts(command, args, source) {
  const result = spawnSync(command, args, { input: source, encoding: 'utf8' });
  assert.ifError(result.error);
  assert([0, 1].includes(result.status), result.stderr);
  return result.status === 0;
}

function contents(tree) {
  if (tree?.kind === 'raw_string_literal') {
    return tree.children
      .filter(({ kind }) => kind === 'raw_string_content')
      .map(({ text }) => text);
  }
  return (tree?.children ?? []).flatMap(contents);
}

const workspace = createGrammarWorkspace();
const original = importTreeSitterNative(readFileSync(treeSitterJson, 'utf8'));
assert(
  original.report.unsupported.some((reason) =>
    reason.includes('raw_string_delimiter')
  )
);
assert(
  original.report.unsupported.some((reason) =>
    reason.includes('raw_string_content')
  )
);
workspace.import({
  id: 'original',
  language: 'cpp',
  format: 'links',
  source: renderTreeSitterNative(original),
});
workspace.import({
  id: 'corrected',
  language: 'cpp',
  format: 'links',
  source: readFileSync(
    new URL('../../data/grammars/cpp/grammar.lino', import.meta.url),
    'utf8'
  ),
});

const compilerFlags = [
  '-std=c++2c',
  '-pedantic-errors',
  '-x',
  'c++',
  '-fsyntax-only',
  '-',
];
const limits = {
  maxDepth: 128,
  stepLimit: 800_000,
  memoLimit: 35_000,
  memoryLimit: 60_000,
};
const versions = spawnSync(compiler, ['--version'], { encoding: 'utf8' });
assert.ifError(versions.error);
assert.equal(versions.status, 0, versions.stderr);
console.log(versions.stdout.split('\n')[0]);
console.log(JSON.stringify({ originalLowering: original.report.unsupported }));
for (const sample of samples) {
  const { feature, source } = sample;
  const expected = sample.contents !== null;
  const clang = accepts(compiler, compilerFlags, source);
  const stock = accepts(stockOracle, [], source);
  const proposed = accepts(proposedOracle, [], source);
  const baseline = workspace.parse(source, { sourceId: 'original', limits });
  const corrected = workspace.parse(source, { sourceId: 'corrected', limits });
  const originalContents = contents(baseline.tree);
  const correctedContents = contents(corrected.tree);
  const reconstructs = reconstructConcrete(corrected.syntax) === source;
  console.log(
    JSON.stringify({
      feature,
      clang,
      stock,
      proposed,
      originalLinks: baseline.ok,
      originalContents,
      correctedLinks: corrected.ok,
      correctedContents,
      reconstructs,
    })
  );
  assert.equal(clang, expected, feature);
  assert.equal(stock, sample.stock ?? expected, feature);
  assert.equal(proposed, expected, feature);
  assert.equal(corrected.ok, expected, feature);
  assert.equal(reconstructs, true, feature);
  if (expected) {
    assert.deepEqual(correctedContents, sample.contents, feature);
    if (sample.contents.length > 0) {
      assert.notDeepEqual(originalContents, sample.contents, feature);
    }
  }
}
