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
  new URL('../../examples/rosetta/loops-break/main.jl', import.meta.url),
  'utf8'
);
assert.equal(source, task.sources.julia);
const rust = process.argv[2];
const engines = [javascriptEngine(), ...(rust ? [rustEngine(rust)] : [])];
const failures = [];
verifyContract(
  task,
  { title: 'Loops/Break' },
  engines,
  (failure) => failures.push(failure),
  ['julia'],
  { formats: [] }
);
assert.deepEqual(failures, [], failures.join('\n'));
console.log('PASS Julia native execution and recursive read-back');

for (const { bound, values, error } of [
  { bound: 19, values: [10], error: /bound differs/u },
  { bound: 20, values: [0], error: /fixture exhaustion/u },
  { bound: 20, values: [10, 0], error: /unused random draws/u },
]) {
  assert.throws(
    () => observeProgram(source, 'julia', { randomDraws: { bound, values } }),
    error
  );
}
const { randomDraws } = task.runs[0];
assert.throws(
  () => observeProgram('exit(0)\n', 'julia', { randomDraws }),
  /unused random draws/u
);
const helper = source.slice(0, source.indexOf('while true'));
assert.equal(
  observeProgram(
    `${helper}@assert PROGRAM_FILE == @__FILE__\nprintln(ARGS[1])\nprintln(ut_random_below2(20))\n`,
    'julia',
    { args: ['--original argument'], randomDraws }
  ).stdout,
  '--original argument\n10\n'
);
for (const { before, bound, after, error } of [
  {
    before: '',
    bound: 19,
    after: 'ut_random_below2(20)',
    error: /bound differs/u,
  },
  {
    before: 'ut_random_below2(20)',
    bound: 20,
    after: '',
    error: /fixture exhaustion/u,
  },
]) {
  assert.throws(
    () =>
      observeProgram(
        `${helper}${before}\ntry\n    ut_random_below2(${bound})\ncatch\nend\n${after}\n`,
        'julia',
        { randomDraws }
      ),
    error
  );
}
const sample = `${helper}for i in 1:8\n    println(ut_random_below2(20))\nend\n`;
const draws = observeProgram(sample, 'julia', {})
  .stdout.trim()
  .split('\n')
  .map(Number);
assert.equal(draws.length, 8);
assert.ok(
  draws.every((draw) => Number.isInteger(draw) && draw >= 0 && draw < 20)
);
console.log(
  'PASS Julia validates tape consumption, arguments and default bounds'
);

const forged = source.replace('0:(limit - 1)', '0:(limit - 2)');
for (const engine of engines) {
  const expected = engine.translate(source, 'julia', 'javascript');
  assert.throws(() => engine.assertMeaning(forged, expected, 'julia'));
  console.log(`PASS ${engine.name} rejects a modified Julia draw binding`);
}
