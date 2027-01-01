// Check the complete page 796 source on each affected target. Pass the
// desired targets as arguments to also run them with their native tools.
import { createTranslator, checkEquivalence } from '../../js/src/index.js';
import task from '../../examples/rosetta/796.json' with { type: 'json' };
import { assertBehavior } from '../../scripts/check-rosetta.mjs';
import { observeProgram } from '../../examples/programs/verify-native.mjs';
const translator = createTranslator();
for (const to of [
  'agda',
  'blood',
  'crystal',
  'elixir',
  'kova',
  'rattle',
  'objc',
  'fortran',
  'gml',
  'nasm',
  'gas',
  'arm64',
  'cil',
  'jvm',
  'llvm',
  'wat',
]) {
  try {
    const result = checkEquivalence(translator, {
      source: task.source,
      from: 'javascript',
      to,
    });
    if (!result.equivalent) {
      process.exitCode = 1;
      console.log(
        to,
        'mismatch',
        JSON.stringify(result.differences[0]).slice(0, 200)
      );
      continue;
    }
    console.log(to, 'read back');
    if (process.argv.slice(2).includes(to)) {
      assertBehavior(observeProgram, result.translation, to, task.runs);
      console.log(to, 'executed');
    }
  } catch (error) {
    console.log(to, error.message.slice(0, 220));
    process.exitCode = 1;
  }
}
