import { createTranslator, checkEquivalence } from '../../js/src/index.js';
import { assertBehavior } from '../../scripts/check-rosetta.mjs';
import { observeProgram } from '../../examples/programs/verify-native.mjs';
import task from '../../examples/rosetta/10451.json' with { type: 'json' };

const result = checkEquivalence(createTranslator(), {
  source: task.source,
  from: 'javascript',
  to: 'lean',
});
if (!result.equivalent) {
  throw new Error(JSON.stringify(result.differences[0]));
}
console.log('10451 read back');
assertBehavior(observeProgram, result.translation, 'lean', task.runs);
console.log('10451 executed', task.runs.length);
