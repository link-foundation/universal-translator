import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
  createGrammarWorkspace,
  reconstructConcrete,
} from '../../js/src/index.js';
import fixtures from '../../data/grammars/sql/dollar-quote-samples.json' with { type: 'json' };
import { importSqlTreeSitterGrammar } from '../../scripts/sql-tree-sitter-grammar.mjs';
import {
  importTreeSitterNative,
  renderTreeSitterNative,
} from '../../vendor/meta-language-grammar/src/grammar-importers/tree-sitter-native.js';

const [treeSitterJson, baselineLinks, baselineFeature = 'bare-return'] =
  process.argv.slice(2);
assert(
  treeSitterJson,
  'Usage: node sql-dollar-quotes.mjs <grammar.json> [baseline.lino [bare-return|implicit-result]]'
);
assert(['bare-return', 'implicit-result'].includes(baselineFeature));
const source = readFileSync(treeSitterJson, 'utf8');
const workspace = createGrammarWorkspace();
const original = importTreeSitterNative(source);
assert(
  original.report.unsupported.every((reason) =>
    reason.includes('dollar_quoted')
  )
);
assert.equal(original.report.unsupported.length, 6);
const corrected = importSqlTreeSitterGrammar(source);
assert.deepEqual(corrected.report, { approximations: [], unsupported: [] });
assert.equal(
  corrected.links,
  readFileSync(
    new URL('../../data/grammars/sql/grammar.lino', import.meta.url),
    'utf8'
  )
);
workspace.import({
  id: 'original',
  language: 'sql',
  format: 'links',
  source: renderTreeSitterNative(original),
});
workspace.import({
  id: 'corrected',
  language: 'sql',
  format: 'links',
  source: corrected.links,
});
if (baselineLinks) {
  workspace.import({
    id: 'baseline',
    language: 'sql',
    format: 'links',
    source: readFileSync(baselineLinks, 'utf8'),
  });
}
console.log(JSON.stringify({ originalLowering: original.report.unsupported }));

const limits = {
  maxDepth: 128,
  stepLimit: 800_000,
  memoLimit: 35_000,
  memoryLimit: 60_000,
};
for (const fixture of fixtures) {
  const { feature, contents, source: sample } = fixture;
  const before = workspace.parse(sample, { sourceId: 'original', limits });
  const after = workspace.parse(sample, { sourceId: 'corrected', limits });
  const baseline = baselineLinks
    ? workspace.parse(sample, { sourceId: 'baseline', limits }).ok
    : undefined;
  const reconstructs = reconstructConcrete(after.syntax) === sample;
  console.log(
    JSON.stringify({
      feature,
      original: before.ok,
      baseline,
      corrected: after.ok,
      reconstructs,
    })
  );
  assert.equal(after.ok, contents !== null, feature);
  assert.equal(reconstructs, true, feature);
  if (contents?.length > 0) {
    assert.equal(before.ok, false, feature);
  }
  const baselineGap =
    baselineFeature === 'implicit-result'
      ? fixture.implicitResult
      : fixture.proceduralReturn === 'bare';
  if (baselineLinks && baselineGap && contents) {
    assert.equal(baseline, false, feature);
  }
}
