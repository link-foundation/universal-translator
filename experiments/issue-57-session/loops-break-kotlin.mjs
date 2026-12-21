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
  new URL('../../examples/rosetta/loops-break/Main.kt', import.meta.url),
  'utf8'
);
assert.equal(source, task.sources.kotlin);
const rust = process.argv[2];
const engines = [javascriptEngine(), ...(rust ? [rustEngine(rust)] : [])];
const failures = [];
verifyContract(
  task,
  { title: 'Loops/Break' },
  engines,
  (failure) => failures.push(failure),
  ['kotlin'],
  { formats: [] }
);
assert.deepEqual(failures, [], failures.join('\n'));
console.log('PASS Kotlin native execution and recursive read-back');

for (const { bound, values, error } of [
  { bound: 19, values: [10], error: /bound differs/u },
  { bound: 20, values: [0], error: /fixture exhaustion/u },
  { bound: 20, values: [10, 0], error: /unused random draws/u },
]) {
  assert.throws(
    () => observeProgram(source, 'kotlin', { randomDraws: { bound, values } }),
    error
  );
}
assert.throws(
  () =>
    observeProgram('fun main() { java.lang.System.exit(0) }', 'kotlin', {
      randomDraws: task.runs[0].randomDraws,
    }),
  /unused random draws/u
);
const sample = `${source.slice(0, source.indexOf('fun main()'))}fun main() {
    repeat(8) { println(ut_random_below2(20)) }
}
`;
const { stdout } = observeProgram(sample, 'kotlin', {});
const draws = stdout.trim().split('\n').map(Number);
assert.equal(draws.length, 8);
assert.ok(
  draws.every((draw) => Number.isInteger(draw) && draw >= 0 && draw < 20)
);
console.log('PASS Kotlin validates tape consumption, exit and default bounds');

const forged = source.replace('.nextInt(limit)', '.nextInt(19)');
for (const engine of engines) {
  const expected = engine.translate(source, 'kotlin', 'javascript');
  assert.throws(() => engine.assertMeaning(forged, expected, 'kotlin'));
  console.log(`PASS ${engine.name} rejects a modified Kotlin draw binding`);
}
