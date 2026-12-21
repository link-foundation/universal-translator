import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import task from '../../examples/rosetta/2206.json' with { type: 'json' };
import { observeProgram } from '../../examples/programs/verify-native.mjs';
import {
  javascriptEngine,
  rustEngine,
  verifyContract,
} from '../../scripts/check-rosetta.mjs';

const target = 'matlab';
const source = readFileSync(
  new URL(
    '../../examples/rosetta/loops-break/draw_until_ten.m',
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
console.log('PASS Octave native execution and recursive read-back');

const prelude = source.slice(0, source.indexOf('while true'));
assert.ok(prelude.endsWith('end\n\n'));
const stock = `${prelude}fprintf('%d\\n', ut_random_below2(1));
for i = 1:8
    fprintf('%d\\n', ut_random_below2(2147483647));
end
`;
const samples = observeProgram(stock, target, {}).stdout.trim().split('\n');
assert.equal(samples.length, 9);
assert.equal(samples[0], '0');
for (const sample of samples) {
  assert.match(sample, /^\d+$/u);
  assert.ok(Number(sample) < 2_147_483_647);
}
for (const bound of ['0', '1.5', '2147483648']) {
  assert.throws(
    () => observeProgram(`${prelude}ut_random_below2(${bound});\n`, target, {}),
    /invalid bounded random draw/u
  );
}
console.log('PASS Octave default bounded generator and invalid bounds');

const caught = (limit) => `${prelude}try
    ut_random_below2(${limit});
catch
    fprintf('caught\\n');
end
`;
assert.throws(
  () =>
    observeProgram(caught(19), target, {
      randomDraws: { bound: 20, values: [10] },
    }),
  /bound differs/u
);
assert.throws(
  () =>
    observeProgram(
      caught(20).replace(
        '    ut_random_below2(20);',
        '    ut_random_below2(20);\n    ut_random_below2(20);'
      ),
      target,
      { randomDraws: { bound: 20, values: [10] } }
    ),
  /fixture exhaustion/u
);
assert.throws(
  () =>
    observeProgram(`${prelude}ut_random_below2(20);\nexit(0);\n`, target, {
      randomDraws: { bound: 20, values: [10, 0] },
    }),
  /unused random draws/u
);
console.log(
  'PASS Octave verifies tape consumption after caught errors and exit'
);

const conditional = `const initial = Math.floor(Math.random() * 20);
if (initial === 7 && Math.floor(Math.random() * 20) === 10) {
  console.log(1);
}
console.log(Math.floor(Math.random() * 20));
`;
const forged = source.replace('randi(limit) - 1;', 'randi(limit);');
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
    `PASS ${engine.name} verifies Octave short-circuit draws and helper identity`
  );
}
