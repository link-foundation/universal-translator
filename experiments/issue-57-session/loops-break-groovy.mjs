import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import task from '../../examples/rosetta/2206.json' with { type: 'json' };
import { observeProgram } from '../../examples/programs/verify-native.mjs';
import {
  javascriptEngine,
  rustEngine,
  verifyContract,
} from '../../scripts/check-rosetta.mjs';

const source = readFileSync(
  new URL('../../examples/rosetta/loops-break/Main.groovy', import.meta.url),
  'utf8'
);
assert.equal(source, task.sources.groovy);
const rust = process.argv[2];
const engines = [javascriptEngine(), ...(rust ? [rustEngine(rust)] : [])];
const failures = [];
verifyContract(
  task,
  { title: 'Loops/Break' },
  engines,
  (failure) => failures.push(failure),
  ['groovy'],
  { formats: [] }
);
assert.deepEqual(failures, [], failures.join('\n'));
console.log('PASS Groovy native execution and recursive read-back');

for (const { bound, values, error } of [
  { bound: 19, values: [10], error: /bound differs/u },
  { bound: 20, values: [0], error: /fixture exhaustion/u },
  { bound: 20, values: [10, 0], error: /unused random draws/u },
]) {
  assert.throws(
    () => observeProgram(source, 'groovy', { randomDraws: { bound, values } }),
    error
  );
}
assert.throws(
  () =>
    observeProgram('System.exit(0)\n', 'groovy', {
      randomDraws: task.runs[0].randomDraws,
    }),
  /unused random draws/u
);
const helper = source.slice(0, source.indexOf('while (true)'));
assert.equal(
  observeProgram(
    `${helper}println(args[0]); println(ut_random_below2(20))\n`,
    'groovy',
    { args: ['--original argument'], randomDraws: task.runs[0].randomDraws }
  ).stdout,
  '--original argument\n10\n'
);
assert.throws(
  () =>
    observeProgram(
      `${helper}try { ut_random_below2(19) } catch (IllegalStateException ignored) {}\nprintln(ut_random_below2(20))\n`,
      'groovy',
      { randomDraws: task.runs[0].randomDraws }
    ),
  /bound differs/u
);
const sample = `${helper}8.times { println(ut_random_below2(20)) }\n`;
const draws = observeProgram(sample, 'groovy', {})
  .stdout.trim()
  .split('\n')
  .map(Number);
assert.equal(draws.length, 8);
assert.ok(
  draws.every((draw) => Number.isInteger(draw) && draw >= 0 && draw < 20)
);
console.log('PASS Groovy validates tape consumption, exit and default bounds');

const forged = source.replace('.nextInt((int) limit)', '.nextInt(19)');
for (const engine of engines) {
  const expected = engine.translate(source, 'groovy', 'javascript');
  assert.throws(() => engine.assertMeaning(forged, expected, 'groovy'));
  console.log(`PASS ${engine.name} rejects a modified Groovy draw binding`);
}
