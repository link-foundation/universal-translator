import { it } from 'test-anywhere';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { chunkFor } from '../../examples/universal-app/chunk-groups.js';

function chunkDependencies() {
  const root = resolve('js/src');
  const graph = new Map();
  for (const entry of readdirSync(root, { recursive: true })) {
    if (!entry.endsWith('.js')) {
      continue;
    }
    const file = resolve(root, entry);
    const group = chunkFor(file);
    const dependencies = graph.get(group) ?? new Set();
    graph.set(group, dependencies);
    const source = readFileSync(file, 'utf8');
    const imports = source.matchAll(
      /(?:\bfrom\s*|\bimport\s*\(\s*)['"](?<path>\.[^'"]+)['"]/gu
    );
    for (const imported of imports) {
      const target = chunkFor(resolve(dirname(file), imported.groups.path));
      if (target && target !== group) {
        dependencies.add(target);
      }
    }
  }
  return graph;
}

it('separates the dialect readers and writers from the shared lexer', () => {
  for (const entry of [
    'parser.js',
    'c-macros.js',
    'rattle-contracts.js',
    'rattle-blocks.js',
    'emitter.js',
    'dialects/lean.js',
    'function-forms.js',
    'function-parser.js',
    'array-parser.js',
    'c-array-lengths.js',
    'c-array-storage.js',
    'record-writer.js',
    'objpak-writer.js',
    'query-writer.js',
    'regex-sql.js',
    'regex-lowering.js',
    'regex-operations.js',
    'sqlite-lookup.js',
    'sqlite-recurrence.js',
  ]) {
    const file = resolve('js/src/formal', entry);
    assert.equal(chunkFor(file), 'translator-dialects');
    assert.equal(chunkFor(file.replaceAll('/', '\\')), 'translator-dialects');
  }
  for (const entry of [
    'lexer.js',
    'lexer/regex.js',
    'languages.js',
    'machine-targets.js',
    'versions.js',
    'numbers.js',
    'power.js',
    'rattle-macros.js',
    'dialects/objc.js',
    'rocq-runtime.js',
  ]) {
    const file = resolve('js/src/formal', entry);
    assert.equal(chunkFor(file), 'translator-lexer');
    assert.equal(chunkFor(file.replaceAll('/', '\\')), 'translator-lexer');
  }
  for (const entry of [
    // Type metadata and Rust text output share these with the dialect reader.
    'rattle-patterns.js',
    'rattle-types.js',
    'rattle-values.js',
    'loop-parser.js',
    'query-parser.js',
  ]) {
    assert.equal(
      chunkFor(resolve('js/src/formal', entry)),
      'translator-formal'
    );
  }
});

it('keeps translator production chunks free of dependency cycles', () => {
  const graph = chunkDependencies();
  function visit(group, parents) {
    assert.ok(!parents.includes(group), parents.concat(group).join(' -> '));
    for (const dependency of graph.get(group) ?? []) {
      visit(dependency, parents.concat(group));
    }
  }
  for (const group of graph.keys()) {
    visit(group, []);
  }
});

it('keeps runtime operation graphs separate from the ontology source data', () => {
  for (const separator of ['/', '\\']) {
    const group = (file) => chunkFor(resolve(file).replaceAll('/', separator));
    assert.equal(
      group('data/runtime/sqlite-native.json'),
      'translator-runtime-data'
    );
    assert.equal(
      group('data/runtime/runtime-operations.json'),
      'translator-runtime-data'
    );
    assert.equal(
      group('js/src/meta/ontology-sources.js'),
      'translator-formal-data'
    );
  }
});
