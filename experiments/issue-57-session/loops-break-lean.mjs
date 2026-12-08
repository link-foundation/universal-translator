import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import task from '../../examples/rosetta/2206.json' with { type: 'json' };
import { observeProgram } from '../../examples/programs/verify-native.mjs';
import {
  javascriptEngine,
  rustEngine,
  verifyContract,
} from '../../scripts/check-rosetta.mjs';

const target = 'lean';
const source = readFileSync(
  new URL(
    '../../examples/rosetta/loops-break/draw_until_ten.lean',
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
console.log('PASS Lean native execution and recursive read-back');

const prelude = source.slice(0, source.indexOf('def main :'));
assert.ok(prelude.endsWith('  ut_random_below2 limit\n\n'));
const withMain = (body) => `${prelude}def main : IO Unit := do\n${body}\n`;
const stock = withMain(`  IO.println (← ut_random_below2 1)
  for _ in [0:8] do
    IO.println (← ut_random_below2 2147483647)`);
const samples = observeProgram(stock, target, {}).stdout.trim().split('\n');
assert.equal(samples.length, 9);
assert.equal(samples[0], '0');
for (const sample of samples) {
  assert.match(sample, /^\d+$/u);
  assert.ok(Number(sample) < 2_147_483_647);
}
for (const bound of ['0', '2147483648']) {
  assert.throws(
    () =>
      observeProgram(
        withMain(`  IO.println (← ut_random_below2 ${bound})`),
        target,
        {}
      ),
    /invalid bounded random draw/u
  );
}
console.log('PASS Lean default bounded generator and invalid bounds');

const caught = (limit) =>
  withMain(`  try
    let _ ← ut_random_below2 20
    let _ ← ut_random_below2 ${limit}
  catch _ =>
    IO.println "caught"`);
for (const [limit, error] of [
  [19, /bound differs/u],
  [20, /fixture exhaustion/u],
]) {
  assert.throws(
    () =>
      observeProgram(caught(limit), target, {
        randomDraws: { bound: 20, values: [10] },
      }),
    error
  );
}
assert.throws(
  () =>
    observeProgram(source, target, {
      randomDraws: { bound: 20, values: [10, 0] },
    }),
  /unused random draws/u
);
console.log('PASS Lean verifies tape consumption after caught errors and exit');

const control = `function draw() { return Math.floor(Math.random() * 20); }
let copies = 0;
while (draw() === 9) {
  copies = copies + 1;
}
if (copies > 0 && draw() === 10) {
  console.log(100);
}
if (copies > 0 || draw() === 10) {
  console.log(copies);
}
console.log(draw());
`;
const forged = source.replace('draw % bound', '1 + draw % bound');
assert.notEqual(forged, source);
for (const engine of engines) {
  const generated = engine.translate(control, 'javascript', target);
  engine.assertMeaning(generated, control, target);
  for (const [values, expected] of [
    [[0, 10, 19], '0\n19\n'],
    [[9, 9, 0, 10, 19], '100\n2\n19\n'],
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
    `PASS ${engine.name} verifies Lean loop tests, short-circuit draws, and helper identity`
  );
}
