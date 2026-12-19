// Bounded scanner-port checks; syntax acceptance does not verify translation.
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import {
  createGrammarWorkspace,
  reconstructConcrete,
} from '../../js/src/index.js';

const root = new URL('../../', import.meta.url);
const pin = JSON.parse(
  await readFile(new URL('vendor/meta-language-grammar/SOURCE.json', root))
);
const cases = JSON.parse(
  await readFile(new URL('data/grammar-native-smoke.json', root))
);
const results = [];
for (const { language, samples } of cases) {
  const source = await readFile(
    new URL(
      `vendor/meta-language-grammar/src/data/native-grammars/${language}.lino`,
      root
    ),
    'utf8'
  );
  const workspace = createGrammarWorkspace();
  const entry = workspace.import({
    id: language,
    language,
    format: 'links',
    source,
    revision: pin.revision,
    url: pin.repository,
  });
  const result = {
    language,
    revision: pin.revision,
    sha256: createHash('sha256').update(source).digest('hex'),
    rules: entry.grammar.rules.size,
    scanners: entry.grammar.externalTokens(),
    samples: [],
  };
  for (const sample of samples) {
    const parsed = workspace.parse(sample.source, {
      sourceId: language,
      limits: {
        maxDepth: 128,
        stepLimit: 200_000,
        memoLimit: 20_000,
        memoryLimit: 40_000,
      },
    });
    const preserved = reconstructConcrete(parsed.syntax) === sample.source;
    result.samples.push({
      ...sample,
      actual: parsed.ok,
      preserved,
      rejection: parsed.rejection,
    });
  }
  results.push(result);
}
console.log(JSON.stringify(results, null, 2));
for (const result of results) {
  for (const sample of result.samples) {
    assert.equal(
      sample.actual,
      sample.ok,
      `${result.language}: ${sample.source}`
    );
    assert.equal(sample.preserved, true, `${result.language}: source bytes`);
  }
}
