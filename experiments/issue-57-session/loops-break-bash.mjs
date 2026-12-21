import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import task from '../../examples/rosetta/2206.json' with { type: 'json' };
import { observeProgram } from '../../examples/programs/verify-native.mjs';
import {
  javascriptEngine,
  rustEngine,
  verifyContract,
} from '../../scripts/check-rosetta.mjs';

const target = 'bash';
const rust = process.argv[2];
const engines = [javascriptEngine(), ...(rust ? [rustEngine(rust)] : [])];
const source = readFileSync(
  new URL(
    '../../examples/rosetta/loops-break/draw-until-ten.sh',
    import.meta.url
  ),
  'utf8'
);
assert.equal(source, task.sources[target]);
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
console.log('PASS Bash native execution and recursive read-back');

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
const tape = { randomDraws: { bound: 20, values: [10] } };
assert.throws(
  () => observeProgram('exit 0\n', target, tape),
  /unused random draws/u
);
const helper = source.slice(0, source.indexOf('\nwhile (( 1 ));'));
assert.throws(
  () =>
    observeProgram(
      `${helper}\necho "$(ut_random_below2 19; echo $REPLY)"\n`,
      target,
      tape
    ),
  /bound differs/u
);
const sample = `${helper}\nut_random_below2 1\necho "$REPLY"\nfor ((i = 0; i < 16; i++)); do\n    echo "$(ut_random_below2 2147483647; echo $REPLY)"\ndone\n`;
const draws = observeProgram(sample, target, {})
  .stdout.trim()
  .split('\n')
  .map(Number);
assert.equal(draws.length, 17);
assert.equal(draws[0], 0);
assert.ok(
  draws.every(
    (draw) => Number.isInteger(draw) && draw >= 0 && draw < 2_147_483_647
  )
);
assert.equal(
  observeProgram(`${helper}\nut_random_below2 20\necho "$1"\n`, target, {
    ...tape,
    args: ['original argument'],
  }).stdout,
  'original argument\n'
);
console.log(
  'PASS Bash checks bounds, arguments and exact native tape consumption'
);

const skipped = `echo "$((0 && $(ut_random_below2 20; echo $REPLY) == 10))"\n`;
assert.equal(
  observeProgram(`${helper}\n${skipped}`, target, tape).stdout,
  '0\n'
);
for (const engine of engines) {
  const expected = engine.translate(source, target, 'javascript');
  const forged = source.replace('draw % limit', 'draw / limit');
  assert.notEqual(forged, source);
  assert.throws(() => engine.assertMeaning(forged, expected, target));

  const print = (ending) =>
    `${helper}\necho "$(ut_random_below2 20${ending})"\n`;
  const output = engine.translate(print('; echo $REPLY'), target, 'javascript');
  assert.throws(
    () => engine.assertMeaning(print(''), output, target),
    /return REPLY/u
  );
  assert.throws(
    () => engine.assertMeaning(print('; echo 10'), output, target),
    /return REPLY/u
  );
  assert.throws(
    () => engine.translate(`${helper}\n${skipped}`, target, 'javascript'),
    /short-circuit operand/u
  );
  assert.throws(
    () =>
      engine.translate(
        'let enabled = false; if (enabled && Math.floor(Math.random() * 20) === 10) { console.log(0); }',
        'javascript',
        target
      ),
    /short-circuit operand/u
  );
  console.log(
    `PASS ${engine.name} rejects modified Bash helpers, output and eager right operands`
  );
}
