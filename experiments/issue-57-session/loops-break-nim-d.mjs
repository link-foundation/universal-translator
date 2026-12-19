import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import task from '../../examples/rosetta/2206.json' with { type: 'json' };
import { observeProgram } from '../../examples/programs/verify-native.mjs';
import {
  javascriptEngine,
  rustEngine,
  verifyContract,
} from '../../scripts/check-rosetta.mjs';

const targets = ['nim', 'd'];
const rust = process.argv[2];
const engines = [javascriptEngine(), ...(rust ? [rustEngine(rust)] : [])];
for (const target of targets) {
  const file = new URL(
    `../../examples/rosetta/loops-break/draw_until_ten.${target}`,
    import.meta.url
  );
  assert.equal(readFileSync(file, 'utf8'), task.sources[target]);
}
const failures = [];
verifyContract(
  task,
  { title: 'Loops/Break' },
  engines,
  (failure) => failures.push(failure),
  targets,
  { formats: [] }
);
assert.deepEqual(failures, [], failures.join('\n'));
console.log('PASS Nim and D native execution and recursive read-back');

const probes = {
  nim: {
    entry: '\nwhile true:',
    sample:
      'echo ut_random_below2(1)\nfor _ in 1..8: echo ut_random_below2(2147483647)\n',
    exit: 'quit(0)\n',
    forged: ['limit - 1', 'limit'],
  },
  d: {
    entry: '\nvoid main()',
    sample:
      'void main() { writeln(ut_random_below2(1)); foreach (_; 0 .. 8) writeln(ut_random_below2(2147483647)); }\n',
    exit: 'import core.stdc.stdlib : _Exit;\nvoid main() { _Exit(0); }\n',
    forged: ['uniform(0L, limit)', 'uniform(1L, limit)'],
  },
};
for (const target of targets) {
  const source = task.sources[target];
  for (const { bound, values, error } of [
    { bound: 19, values: [10], error: /bound differs/u },
    { bound: 20, values: [0], error: /fixture exhaustion/u },
    { bound: 20, values: [10, 0], error: /unused random draws/u },
  ]) {
    assert.throws(
      () => observeProgram(source, target, { randomDraws: { bound, values } }),
      error
    );
  }
  const { entry, exit, sample, forged } = probes[target];
  assert.throws(
    () =>
      observeProgram(exit, target, { randomDraws: task.runs[0].randomDraws }),
    /unused random draws/u
  );
  const entryOffset = source.indexOf(entry);
  assert.ok(entryOffset > 0);
  const defaultSource = `${source.slice(0, entryOffset)}\n${sample}`;
  const draws = observeProgram(defaultSource, target, {})
    .stdout.trim()
    .split('\n')
    .map(Number);
  assert.equal(draws.length, 9);
  assert.equal(draws[0], 0);
  assert.ok(
    draws.every(
      (draw) => Number.isInteger(draw) && draw >= 0 && draw < 2_147_483_647
    )
  );
  console.log(`PASS ${target} validates native replay and endpoint bounds`);

  const modified = source.replace(...forged);
  assert.notEqual(modified, source);
  for (const engine of engines) {
    const expected = engine.translate(source, target, 'javascript');
    assert.throws(() => engine.assertMeaning(modified, expected, target));
    console.log(
      `PASS ${engine.name} rejects a modified ${target} random helper`
    );
  }
}
