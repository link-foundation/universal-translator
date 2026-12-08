import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import task from '../../examples/rosetta/2206.json' with { type: 'json' };
import { observeProgram } from '../../examples/programs/verify-native.mjs';
import {
  javascriptEngine,
  rustEngine,
  verifyContract,
} from '../../scripts/check-rosetta.mjs';

const target = 'ada';
const source = readFileSync(
  new URL('../../examples/rosetta/loops-break/main.adb', import.meta.url),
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
console.log('PASS Ada native execution and recursive read-back');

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
console.log('PASS Ada launcher requires exact tape consumption');

const head = source.slice(0, source.indexOf('    Chosen, Other :'));
const harness = (declarations, statements) =>
  `${head}${declarations}\nbegin\n${statements}\nend Main;\n`;
const samples = observeProgram(
  harness(
    '',
    `    Put (ut_random_below2 (1), 0); New_Line;
    for I in 1 .. 8 loop
        Put (ut_random_below2 (2147483647), 0); New_Line;
    end loop;`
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
        harness('', `    Put (ut_random_below2 (${bound}), 0); New_Line;`),
        target,
        {}
      ),
    /invalid bounded random draw/u
  );
}
console.log('PASS Ada default generator validates bounds');

const booleanSource = (operator) =>
  harness(
    '    Chosen : Long_Long_Integer;',
    `    Chosen := ut_random_below2 (20);
    if Chosen = 90 ${operator} (UT_RANDOM_BELOW2 (20) = 10) then
        Put (1, 0); New_Line;
    end if;
    Put (ut_random_below2 (20), 0); New_Line;`
  );
const eager = booleanSource('and');
const shortCircuit = booleanSource('and then');
assert.equal(
  observeProgram(eager, target, {
    randomDraws: { bound: 20, values: [0, 10, 19] },
  }).stdout,
  '19\n'
);
assert.equal(
  observeProgram(shortCircuit, target, {
    randomDraws: { bound: 20, values: [0, 10] },
  }).stdout,
  '10\n'
);

const width = harness(
  '',
  '    Put (7, Field (ut_random_below2 (20))); New_Line;'
);
assert.equal(
  observeProgram(width, target, { randomDraws: task.runs[0].randomDraws })
    .stdout,
  '         7\n'
);
console.log('PASS Ada distinguishes eager, short-circuit, and width draws');
const uppercaseCalls = source.replaceAll(
  ' := ut_random_below2 (',
  ' := UT_RANDOM_BELOW2 ('
);
const forged = source.replace('Limit - 1);', 'Limit);');
assert.notEqual(forged, source);
for (const engine of engines) {
  const expected = engine.translate(source, target, 'javascript');
  engine.assertMeaning(uppercaseCalls, expected, target);
  assert.throws(() => engine.assertMeaning(forged, expected, target));
  for (const nested of [eager, shortCircuit, width]) {
    assert.throws(
      () => engine.translate(nested, target, 'javascript'),
      /Ada requires a bounded draw to be a complete value/u
    );
  }
  assert.throws(
    () =>
      engine.translate(
        'const enabled = false; if (enabled && Math.floor(Math.random() * 20) === 10) { console.log(0); }',
        'javascript',
        target
      ),
    /Ada requires a bounded draw to be a complete value/u
  );
  const combined = engine.translate(
    "const ut_random_below_rng = 'draw'; console.log(ut_random_below_rng); const value = Math.floor(Math.random() * 20); console.log(value);",
    'javascript',
    target
  );
  assert.equal(
    observeProgram(combined, target, { randomDraws: task.runs[0].randomDraws })
      .stdout,
    'draw\n10\n'
  );
  console.log(
    `PASS ${engine.name} verifies binding, case, and Ada draw position`
  );
}
