// Exercise a complete TypeScript validator as an executable target program.
// Pin stdout so that truth formatting in a particular runtime is irrelevant.
import { inputs, expected, validator, translate } from './regex-validator.mjs';
import { assertBehavior } from '../../scripts/check-rosetta.mjs';
import { observeProgram } from '../../examples/programs/verify-native.mjs';
import { selectTargets } from '../../examples/programs/native-programs.mjs';

const source = `${validator}
${inputs
  .map(
    (value) => `if (valid(${JSON.stringify(value)})) {
  console.log(1);
} else {
  console.log(0);
}`
  )
  .join('\n')}`;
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
        stdout: expected.map((value) => `${Number(value)}\n`).join(''),
      },
    ]);
    console.log('ok', target);
  } catch (error) {
    console.error(target, error.message);
    process.exitCode = 1;
  }
}
