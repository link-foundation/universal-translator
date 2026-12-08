import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { it } from 'test-anywhere';
import { checkEquivalence, createTranslator } from '../src/index.js';
import { termsOf } from '../src/meta/ontology.js';

const translator = createTranslator();

it('preserves literal standard error in Perl, R, and Swift', () => {
  const { source: reference, sources } = JSON.parse(
    readFileSync(new URL('../../examples/rosetta/1623.json', import.meta.url))
  );
  for (const language of ['perl', 'r', 'swift']) {
    const fragment = language === 'r' ? 'café {raw} 😃' : 'café {raw} 😃\\0';
    const mixed = `console.log("out");\nconsole.error("err");\nprocess.stderr.write("${fragment}");\n`;
    for (const result of [
      checkEquivalence(translator, {
        source: sources[language],
        from: language,
        to: 'javascript',
        translation: reference,
      }),
      checkEquivalence(translator, {
        source: mixed,
        from: 'javascript',
        to: language,
      }),
    ]) {
      assert.ok(
        result.equivalent,
        `${language}: ${JSON.stringify(result.differences)}`
      );
    }
  }
  const rFile = translator.toMeta('cat("file body", file = dest)\n', 'r');
  assert.ok(!termsOf(rFile).has('Print'));
  assert.ok(!termsOf(rFile).has('PrintError'));
  assert.throws(
    () =>
      translator.toMeta('CORE::print STDERR CORE::pack("H*", "ff");\n', 'perl'),
    /standard error requires literal UTF-8/u
  );
});
