import { juliaScannerSpans } from './trace-julia.mjs';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { importJuliaTreeSitterGrammar } from '../../scripts/julia-tree-sitter-grammar.mjs';
import {
  createGrammarWorkspace,
  reconstructConcrete,
} from '../../js/src/grammar/index.js';
import {
  importTreeSitterNative,
  renderTreeSitterNative,
} from '../../scripts/tree-sitter-native.mjs';
import samples from '../../data/grammars/julia/scanner-samples.json' with { type: 'json' };

const source = readFileSync(process.argv[2], 'utf8');
const workspace = createGrammarWorkspace();
const { links, report } = await importJuliaTreeSitterGrammar(source);
assert.deepEqual(report, { approximations: [], unsupported: [] });
const original = renderTreeSitterNative(importTreeSitterNative(source));
for (const [id, text] of Object.entries({ original, julia: links })) {
  workspace.import({ id, language: 'julia', format: 'links', source: text });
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
    if (process.env.ROSETTA_VERBOSE && sourceId === 'julia' && parsed.ok) {
      console.error(
        feature,
        JSON.stringify(juliaScannerSpans(parsed.tree, program))
      );
    }
    if (
      process.env.ROSETTA_VERBOSE &&
      sourceId === 'julia' &&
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
    links: check('julia'),
  };
  console.log(JSON.stringify(observation));
  if (ok !== observation.links) {
    failures.push(feature);
  }
}
assert.deepEqual(failures, []);
