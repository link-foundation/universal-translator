import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import task from '../../examples/rosetta/2206.json' with { type: 'json' };
import { observeProgram } from '../../examples/programs/verify-native.mjs';
import {
  javascriptEngine,
  rustEngine,
  verifyContract,
} from '../../scripts/check-rosetta.mjs';

const target = 'pascal';
const source = readFileSync(
  new URL(
    '../../examples/rosetta/loops-break/draw_until_ten.pas',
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
console.log('PASS Pascal native execution and recursive read-back');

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
const head = source.slice(0, source.indexOf('\nvar\n    chosen'));
const harness = (declarations, statements) =>
  `${head}\n${declarations}\nbegin\n${statements}\nend.\n`;
assert.throws(
  () =>
    observeProgram(harness('', '    System.Halt(0);'), target, {
      randomDraws: task.runs[0].randomDraws,
    }),
  /unused random draws/u
);
console.log('PASS Pascal launcher requires exact tape consumption');

const samples = observeProgram(
  harness(
    'var\n    index: Int64;',
    `    WriteLn(ut_random_below2(1));
    for index := 1 to 8 do WriteLn(ut_random_below2(2147483647));`
  ),
  target,
  {}
)
  .stdout.trim()
  .split('\n')
  .map(Number);
assert.equal(samples.length, 9);
assert.equal(samples[0], 0);
assert.ok(
  samples.every(
    (draw) => Number.isInteger(draw) && draw >= 0 && draw < 2_147_483_647
  )
);
for (const bound of [0, 2_147_483_648]) {
  assert.throws(
    () =>
      observeProgram(
        harness('', `    WriteLn(ut_random_below2(${bound}));`),
        target,
        {}
      ),
    /invalid bounded random draw/u
  );
}
console.log('PASS Pascal default generator validates bounds');

const eager = harness(
  '{$B+}\nvar\n    enabled: Boolean;',
  `    enabled := False;
    if enabled and (UT_RANDOM_BELOW2(20) = 10) then WriteLn(1);
    WriteLn(0);`
);
assert.equal(
  observeProgram(eager, target, { randomDraws: task.runs[0].randomDraws })
    .stdout,
  '0\n'
);
const uppercaseCalls = source.replaceAll(
  ' := ut_random_below2(',
  ' := UT_RANDOM_BELOW2('
);
const forged = source.replace(
  'until candidate < ceiling;',
  'until candidate <= ceiling;'
);
assert.notEqual(forged, source);
for (const engine of engines) {
  const expected = engine.translate(source, target, 'javascript');
  engine.assertMeaning(uppercaseCalls, expected, target);
  assert.throws(() => engine.assertMeaning(forged, expected, target));
  assert.throws(
    () => engine.translate(eager, target, 'javascript'),
    /requires a bounded draw to be a complete value/u
  );
  assert.throws(
    () =>
      engine.translate(
        'const enabled = false; if (enabled && Math.floor(Math.random() * 20) === 10) { console.log(0); }',
        'javascript',
        target
      ),
    /requires a bounded draw to be a complete value/u
  );
  const renamed = engine.translate(
    'function ut_random_below_replay() { return 7; } const draw = Math.floor(Math.random() * 20); console.log(draw); console.log(ut_random_below_replay());',
    'javascript',
    target
  );
  assert.equal(
    observeProgram(renamed, target, { randomDraws: task.runs[0].randomDraws })
      .stdout,
    '10\n7\n'
  );
  console.log(
    `PASS ${engine.name} verifies binding, case, and Pascal draw position`
  );
}
