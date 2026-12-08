import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { observeProgram } from '../../examples/programs/verify-native.mjs';
import { createTranslator } from '../../js/src/index.js';
import {
  assertBehavior,
  javascriptEngine,
  rustEngine,
} from '../../scripts/check-rosetta.mjs';

const source = `let sum = 0;
for (let term = 0; term < 50; term += 1) {
  sum += term * term * term;
  console.log(sum);
}
`;

// Make the row state and simultaneous updates explicit for SQL.
const stateLoop = await readFile(
  new URL(
    '../../examples/rosetta/sum-first-cubes/reference.js',
    import.meta.url
  ),
  'utf8'
);

const expected = Array.from({ length: 50 }, (_, term) => {
  const n = BigInt(term);
  const triangular = (n * (n + 1n)) / 2n;
  return String(triangular ** 2n);
});
assert.equal(expected.at(-1), '1500625');
const stdout = `${expected.join('\n')}\n`;

const translator = createTranslator();
const targets = translator
  .languages()
  .flatMap(({ id, versions = [] }) => [
    id,
    ...versions
      .filter((entry) => !entry.default)
      .map(({ version }) => `${id}@${version}`),
  ]);
const sqlOnly = process.argv.includes('--sql');
const program = process.env.UT_CUBES_STATE_LOOP || sqlOnly ? stateLoop : source;
assertBehavior(observeProgram, program, 'javascript', [{ stdout }]);

const executable = process.argv.slice(2).find((arg) => !arg.startsWith('-'));
const engines = [
  javascriptEngine(),
  ...(executable ? [rustEngine(executable)] : []),
];

for (const engine of engines) {
  for (const target of sqlOnly ? ['sql'] : targets) {
    try {
      const output = engine.translate(program, 'javascript', target);
      engine.assertMeaning(program, output, 'javascript', target);
      const roundTrip = engine.translate(output, target, 'javascript');
      engine.assertMeaning(output, roundTrip, target);
      if (sqlOnly) {
        const independent = await readFile(
          new URL(
            '../../examples/rosetta/sum-first-cubes/cubes.sql',
            import.meta.url
          ),
          'utf8'
        );
        const lifted = engine.translate(independent, 'sql', 'javascript');
        engine.assertMeaning(independent, lifted, 'sql');
        for (const [input, id] of [
          [independent, 'sql'],
          [output, 'sql'],
          [lifted, 'javascript'],
          [roundTrip, 'javascript'],
        ]) {
          assertBehavior(observeProgram, input, id, [{ stdout }]);
        }
      }
      console.log(`PASS ${engine.name} ${target}`);
    } catch (error) {
      console.log(`FAIL ${engine.name} ${target} ${error.message}`);
      process.exitCode = 1;
    }
  }
}
