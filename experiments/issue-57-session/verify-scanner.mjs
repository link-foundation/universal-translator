import { importNasmGrammar } from '../../scripts/nasm-grammar.mjs';
import { importScalaTreeSitterGrammar } from '../../scripts/scala-tree-sitter-grammar.mjs';
import { importPerlTreeSitterGrammar } from '../../scripts/perl-tree-sitter-grammar.mjs';
import { importBashTreeSitterGrammar } from '../../scripts/bash-tree-sitter-grammar.mjs';
import { importRubyTreeSitterGrammar } from '../../scripts/ruby-tree-sitter-grammar.mjs';
import { importVbTreeSitterGrammar } from '../../scripts/vb-tree-sitter-grammar.mjs';
import { importSwiftTreeSitterGrammar } from '../../scripts/swift-tree-sitter-grammar.mjs';
import { importKotlinTreeSitterGrammar } from '../../scripts/kotlin-tree-sitter-grammar.mjs';
import { importNimTreeSitterGrammar } from '../../scripts/nim-tree-sitter-grammar.mjs';
import { importMatlabTreeSitterGrammar } from '../../scripts/matlab-tree-sitter-grammar.mjs';
import { importFortranTreeSitterGrammar } from '../../scripts/fortran-tree-sitter-grammar.mjs';
import { importPhpTreeSitterGrammar } from '../../scripts/php-tree-sitter-grammar.mjs';
import { importCSharpTreeSitterGrammar } from '../../scripts/csharp-tree-sitter-grammar.mjs';
import { importRTreeSitterGrammar } from '../../scripts/r-tree-sitter-grammar.mjs';
import { scannerSpans } from './scanner-spans.mjs';
import assert from 'node:assert/strict';
import { readFileSync, writeFileSync } from 'node:fs';
import { importJuliaTreeSitterGrammar } from '../../scripts/julia-tree-sitter-grammar.mjs';
import { importPythonTreeSitterGrammar } from '../../scripts/python-tree-sitter-grammar.mjs';
import {
  createGrammarWorkspace,
  reconstructConcrete,
} from '../../js/src/grammar/index.js';
import {
  importTreeSitterNative,
  renderTreeSitterNative,
} from '../../scripts/tree-sitter-native.mjs';
import { importDTreeSitterGrammar } from '../../scripts/d-tree-sitter-grammar.mjs';

const [, , language, path, output] = process.argv;
const importer = {
  python: importPythonTreeSitterGrammar,
  nasm: importNasmGrammar,
  scala: importScalaTreeSitterGrammar,
  perl: importPerlTreeSitterGrammar,
  bash: importBashTreeSitterGrammar,
  ruby: importRubyTreeSitterGrammar,
  vb: importVbTreeSitterGrammar,
  swift: importSwiftTreeSitterGrammar,
  kotlin: importKotlinTreeSitterGrammar,
  nim: importNimTreeSitterGrammar,
  matlab: importMatlabTreeSitterGrammar,
  fortran: importFortranTreeSitterGrammar,
  php: importPhpTreeSitterGrammar,
  csharp: importCSharpTreeSitterGrammar,
  r: importRTreeSitterGrammar,
  julia: importJuliaTreeSitterGrammar,
  d: importDTreeSitterGrammar,
}[language];
const samples = JSON.parse(
  readFileSync(
    new URL(
      `../../data/grammars/${language}/scanner-samples.json`,
      import.meta.url
    ),
    'utf8'
  )
);

const source = readFileSync(path, 'utf8');
const workspace = createGrammarWorkspace();
const { links, report } = await importer(source);
assert.deepEqual(report, { approximations: [], unsupported: [] });
const original = renderTreeSitterNative(importTreeSitterNative(source));
for (const [id, text] of Object.entries({ original, [language]: links })) {
  workspace.import({ id, language, format: 'links', source: text });
}
if (output) {
  writeFileSync(output, links);
}
const failures = [];
for (const { feature, source: program, ok } of samples) {
  function check(sourceId) {
    const parsed = workspace.parse(program, {
      sourceId,
      limits: {
        maxDepth: 128,
        stepLimit: 800_000,
        memoLimit: 35000,
        memoryLimit: 60000,
      },
    });
    assert.equal(reconstructConcrete(parsed.syntax), program);
    if (process.env.ROSETTA_VERBOSE && sourceId === language && parsed.ok) {
      console.error(
        feature,
        JSON.stringify(scannerSpans(language, parsed.tree, program))
      );
    }
    if (
      process.env.ROSETTA_VERBOSE &&
      sourceId === language &&
      parsed.ok !== ok
    ) {
      console.error(JSON.stringify(parsed).slice(0, 600));
    }
    return parsed.ok;
  }
  const observation = {
    feature,
    ok,
    original: check('original'),
    links: check(language),
  };
  console.log(JSON.stringify(observation));
  if (ok !== observation.links) {
    failures.push(feature);
  }
}
assert.deepEqual(failures, []);
