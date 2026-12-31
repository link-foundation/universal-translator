import { checkEquivalence, createTranslator } from '../../js/src/index.js';
import { machineTargetIds } from '../../js/src/formal/machine.js';
import task from '../../examples/rosetta/1219.json' with { type: 'json' };
import { assertBehavior } from '../../scripts/check-rosetta.mjs';
import { observeProgram } from '../../examples/programs/verify-native.mjs';

const translator = createTranslator();
for (const [from, source] of Object.entries({
  javascript: task.source,
  ...task.sources,
})) {
  for (const to of machineTargetIds) {
    try {
      const result = checkEquivalence(translator, { source, from, to });
      if (!result.equivalent) {
        throw new Error(JSON.stringify(result.differences.slice(0, 2)));
      }
      console.log('1219', from, to, 'read back');
      if (process.argv.slice(2).includes(to)) {
        assertBehavior(observeProgram, result.translation, to, task.runs);
        console.log('1219', from, to, 'executed');
      }
    } catch (error) {
      console.error('1219', from, to, error.message);
      process.exitCode = 1;
    }
  }
}
