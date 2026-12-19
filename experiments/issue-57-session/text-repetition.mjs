// Finite native behavior checks, including operands with observable effects.
import assert from 'node:assert/strict';
import cases from '../../data/text-repetition-cases.json' with { type: 'json' };
import { createTranslator } from '../../js/src/index.js';
import { observeProgram } from '../../examples/programs/verify-native.mjs';

const translator = createTranslator();
for (const { name, source, stdout } of cases) {
  for (const target of ['python', 'javascript', 'c', 'cpp']) {
    const written =
      target === 'python'
        ? source
        : translator.translate(source, 'python', target);
    const result = observeProgram(written, target, {});
    assert.equal(result.stdout, stdout, `${name}: ${target}`);
    assert.deepEqual(result.files, []);
    console.log(`PASS ${name}: ${target}`);
  }
}
