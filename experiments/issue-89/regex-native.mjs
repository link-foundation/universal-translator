// Exercise a complete TypeScript validator as an executable target program.
// Pin stdout so that truth formatting in a particular runtime is irrelevant.
import { createTranslator } from '../../js/src/index.js';
import { assertBehavior } from '../../scripts/check-rosetta.mjs';
import { observeProgram } from '../../examples/programs/verify-native.mjs';

const inputs = ['abc_X-7', '', 'abc!', 'abc\n', 'é'];
const source = `function valid(value: string): boolean {
  const pattern = /^[A-Za-z0-9_-]+$/u;
  return pattern.test(value);
}
${inputs
  .map(
    (value) => `if (valid(${JSON.stringify(value)})) {
  console.log(1);
} else {
  console.log(0);
}`
  )
  .join('\n')}`;
const targets = process.argv.slice(2);
if (!targets.length) {
  throw new Error('Expected one or more native target names');
}
const translator = createTranslator();
for (const target of targets) {
  try {
    const program = translator.translate(source, 'typescript', target, {
      allOrNothing: true,
    });
    assertBehavior(observeProgram, program, target, [
      { input: '', stdout: '1\n0\n0\n0\n0\n' },
    ]);
    console.log('ok', target);
  } catch (error) {
    console.error(target, error.message);
    process.exitCode = 1;
  }
}
