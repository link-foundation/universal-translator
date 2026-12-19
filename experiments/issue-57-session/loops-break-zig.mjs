import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import task from '../../examples/rosetta/2206.json' with { type: 'json' };
import { observeProgram } from '../../examples/programs/verify-native.mjs';
import {
  javascriptEngine,
  rustEngine,
  verifyContract,
} from '../../scripts/check-rosetta.mjs';

const target = 'zig';
const source = readFileSync(
  new URL(
    '../../examples/rosetta/loops-break/draw_until_ten.zig',
    import.meta.url
  ),
  'utf8'
);
assert.equal(source, task.sources[target]);
const cli = process.argv[2];
const engines = [javascriptEngine(), ...(cli ? [rustEngine(cli)] : [])];
const failures = [];
verifyContract(
  task,
  { title: 'Loops/Break' },
  engines,
  (failure) => failures.push(failure),
  [target],
  { formats: [] }
);
assert.deepEqual(failures, [], failures.join('\n'));
console.log('PASS Zig native execution and recursive read-back');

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
console.log('PASS Zig launcher requires exact tape consumption');

const prelude = source.slice(0, source.indexOf('    while (true) {'));
assert.ok(prelude.endsWith('    defer out.flush() catch {};\n\n'));
const stock = `${prelude}    out.print("{d}\\n", .{ut_random_below2(1)}) catch {};
    for (0..8) |_| {
        out.print("{d}\\n", .{ut_random_below2(2147483647)}) catch {};
    }
}
`;
const samples = observeProgram(stock, target, {}).stdout.trim().split('\n');
assert.equal(samples.length, 9);
assert.equal(samples[0], '0');
for (const sample of samples) {
  assert.match(sample, /^\d+$/u);
  assert.ok(Number(sample) < 2_147_483_647);
}
assert.throws(
  () =>
    observeProgram(
      stock.replace('ut_random_below2(1)', 'ut_random_below2(0)'),
      target,
      {}
    ),
  /invalid bounded random draw/u
);
console.log('PASS Zig default bounded generator and invalid bound');

const conditional = `const initial = Math.floor(Math.random() * 20);
if (initial === 7 && Math.floor(Math.random() * 20) === 10) {
  console.log(1);
}
console.log(Math.floor(Math.random() * 20));
`;
const forged = source.replace(
  'intRangeLessThan(i64, 0, limit)',
  'intRangeLessThan(i64, 1, limit)'
);
assert.notEqual(forged, source);
for (const engine of engines) {
  const generated = engine.translate(conditional, 'javascript', target);
  engine.assertMeaning(generated, conditional, target);
  for (const [values, expected] of [
    [[0, 10], '10\n'],
    [[7, 10, 19], '1\n19\n'],
  ]) {
    assert.equal(
      observeProgram(generated, target, { randomDraws: { bound: 20, values } })
        .stdout,
      expected
    );
  }
  assert.throws(() =>
    engine.assertMeaning(
      forged,
      engine.translate(source, target, 'javascript'),
      target
    )
  );
  console.log(
    `PASS ${engine.name} verifies Zig short-circuit draws and helper identity`
  );
}
