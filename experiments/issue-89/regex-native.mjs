// Exercise a complete TypeScript validator as an executable target program.
// Pin stdout so that truth formatting in a particular runtime is irrelevant.
import { source, stdout, translate } from './regex-validator.mjs';
import { assertBehavior } from '../../scripts/check-rosetta.mjs';
import {
  available,
  observeProgram,
} from '../../examples/programs/verify-native.mjs';
import { regexTargets } from './regex-targets.mjs';

const args = process.argv.slice(2);
const flag = '--target-group=';
const group =
  args.length === 1 && args[0].startsWith(flag)
    ? args[0].slice(flag.length)
    : undefined;
const matrix =
  group !== undefined || (args.length === 1 && args[0] === '--all');
const profiles = regexTargets(group);
const targets = matrix
  ? profiles
  : args.map((name) => {
      const profile = profiles.find(({ target }) => target === name);
      if (!profile) {
        throw new Error(`Unknown native target: ${name}`);
      }
      return profile;
    });
if (!targets.length) {
  throw new Error('Expected one or more native target names');
}
for (const { target, runner } of targets) {
  try {
    const program = translate(source, 'typescript', target);
    if (matrix && runner === 'swift@1' && !available('swiftc-1')) {
      console.log('unverified swift@1 (requires swiftc-1)');
      continue;
    }
    assertBehavior(observeProgram, program, runner, [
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
