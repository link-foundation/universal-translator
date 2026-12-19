import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import task from '../../examples/rosetta/2206.json' with { type: 'json' };
import { observeProgram } from '../../examples/programs/verify-native.mjs';
import {
  javascriptEngine,
  rustEngine,
  verifyContract,
} from '../../scripts/check-rosetta.mjs';

const target = 'fortran';
const file = new URL(
  '../../examples/rosetta/loops-break/draw_until_ten.f90',
  import.meta.url
);
const source = readFileSync(file, 'utf8');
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
console.log('PASS Fortran native execution and recursive read-back');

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
assert.throws(
  () =>
    observeProgram(
      'program main\n    stop 0, quiet=.true.\nend program main\n',
      target,
      {
        randomDraws: task.runs[0].randomDraws,
      }
    ),
  /unused random draws/u
);
console.log('PASS Fortran launcher requires exact tape consumption');

const procedures = source.slice(source.indexOf('\ncontains\n'));
const harness = (declarations, statements) =>
  `program draw_until_ten\n    implicit none\n${declarations}\n${statements}${procedures}`;
const samples = observeProgram(
  harness(
    '    integer :: index',
    `    write (*, '(I0)') ut_random_below2(1_8)
    do index = 1, 8
        write (*, '(I0)') ut_random_below2(2147483647_8)
    end do`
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
assert.throws(
  () =>
    observeProgram(
      harness('', "    print '(I0)', ut_random_below2(0_8)"),
      target,
      {}
    ),
  /invalid bounded random draw/u
);
console.log('PASS Fortran default generator validates bounds');

const lazy = harness(
  '    logical :: enabled',
  `    enabled = .false.
    if (enabled .and. ut_random_below2(20_8) == 10) then
        print '(I0)', 1
    end if
    print '(I0)', 0`
);
// Fortran permits both eager evaluation and omission of this operand.
try {
  const native = observeProgram(lazy, target, {
    randomDraws: task.runs[0].randomDraws,
  });
  assert.equal(native.stdout, '0\n');
  console.log('GNU Fortran consumed the draw inside the false conjunction');
} catch (error) {
  assert.match(error.message, /unused random draws/u);
  console.log('GNU Fortran omitted the draw inside the false conjunction');
}
const forged = source.replace(
  'if (candidate < ceiling)',
  'if (candidate <= ceiling)'
);
assert.notEqual(forged, source);
for (const engine of engines) {
  const expected = engine.translate(source, target, 'javascript');
  assert.throws(() => engine.assertMeaning(forged, expected, target));
  assert.throws(
    () => engine.translate(lazy, target, 'javascript'),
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
  console.log(
    `PASS ${engine.name} rejects changed helpers and nested Fortran draws`
  );
}
