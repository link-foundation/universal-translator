import { createTranslator, checkEquivalence } from '../../js/src/index.js';
import { assertBehavior } from '../../scripts/check-rosetta.mjs';
import { observeProgram } from '../../examples/programs/verify-native.mjs';
import task from '../../examples/rosetta/10323.json' with { type: 'json' };
const translator = createTranslator();
for (const to of ['fortran', 'llvm']) {
  for (const [from, source] of [
    ['javascript', task.source],
    ['rust', task.sources.rust],
  ]) {
    try {
      const result = checkEquivalence(translator, { source, from, to });
      if (!result.equivalent) {
        throw new Error(JSON.stringify(result.differences[0]));
      }
      console.log('10323', from, to, 'read back');
      assertBehavior(observeProgram, result.translation, to, task.runs);
      console.log('10323', from, to, 'executed', task.runs.length);
    } catch (error) {
      console.error(from, to, error.message.slice(0, 1700));
      process.exitCode = 1;
    }
  }
}
