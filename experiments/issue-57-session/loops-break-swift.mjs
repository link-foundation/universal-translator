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
  new URL('../../examples/rosetta/loops-break/main.swift', import.meta.url),
  'utf8'
);
assert.equal(source, task.sources.swift);
const rust = process.argv[2];
const engines = [javascriptEngine(), ...(rust ? [rustEngine(rust)] : [])];
const failures = [];
verifyContract(
  task,
  { title: 'Loops/Break' },
  engines,
  (failure) => failures.push(failure),
  ['swift'],
  { formats: [] }
);
assert.deepEqual(failures, [], failures.join('\n'));
console.log('PASS Swift native execution and recursive read-back');

for (const { bound, values, error } of [
  { bound: 19, values: [10], error: /bound differs/u },
  { bound: 20, values: [0], error: /fixture exhaustion/u },
  { bound: 20, values: [10, 0], error: /unused random draws/u },
]) {
  assert.throws(
    () => observeProgram(source, 'swift', { randomDraws: { bound, values } }),
    error
  );
}
const { randomDraws } = task.runs[0];
assert.throws(
  () =>
    observeProgram('import Foundation\nexit(0)\n', 'swift', { randomDraws }),
  /unused random draws/u
);
const helper = source.slice(0, source.indexOf('while true'));
assert.equal(
  observeProgram(
    `${helper}print(CommandLine.arguments[1])\nprint(ut_random_below2(20))\n`,
    'swift',
    { args: ['--original argument'], randomDraws }
  ).stdout,
  '--original argument\n10\n'
);
const sample = `${helper}for _ in 0..<8 { print(ut_random_below2(20)) }\n`;
const draws = observeProgram(sample, 'swift', {})
  .stdout.trim()
  .split('\n')
  .map(Number);
assert.equal(draws.length, 8);
assert.ok(
  draws.every((draw) => Number.isInteger(draw) && draw >= 0 && draw < 20)
);
console.log(
  'PASS Swift validates tape consumption, arguments and default bounds'
);

const forged = source.replace('0..<limit', '1..<limit');
for (const engine of engines) {
  const expected = engine.translate(source, 'swift', 'javascript');
  assert.throws(() => engine.assertMeaning(forged, expected, 'swift'));
  const legacy = engine.translate(task.source, 'javascript', 'swift@1');
  engine.assertMeaning(task.source, legacy, 'javascript', 'swift@1');
  const changed = legacy.replace('UInt32(limit)', 'UInt32(19)');
  assert.throws(() => engine.assertMeaning(changed, task.source, 'swift@1'));
  console.log(
    `PASS ${engine.name} rejects modified Swift 1 and modern helpers`
  );
}
