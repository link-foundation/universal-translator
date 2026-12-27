// Exercise a complete TypeScript validator as an executable target program.
// Pin stdout so that truth formatting in a particular runtime is irrelevant.
import { source, stdout, translate } from './regex-validator.mjs';
import { assertBehavior } from '../../scripts/check-rosetta.mjs';
import { observeProgram } from '../../examples/programs/verify-native.mjs';
import { selectTargets } from '../../examples/programs/native-programs.mjs';

const args = process.argv.slice(2);
const flag = '--target-group=';
const targets =
  args.length === 1 && args[0].startsWith(flag)
    ? selectTargets({ group: args[0].slice(flag.length) })
    : selectTargets({ targets: args });
if (!targets.length) {
  throw new Error('Expected one or more native target names');
}
for (const target of targets) {
  try {
    const program = translate(source, 'typescript', target);
    assertBehavior(observeProgram, program, target, [
      {
        input: '',
        stdout,
      },
    ]);
    console.log('ok', target);
  } catch (error) {
    console.error(target, error.message);
    process.exitCode = 1;
  }
}
