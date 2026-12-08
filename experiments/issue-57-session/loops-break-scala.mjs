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
  new URL('../../examples/rosetta/loops-break/Main.scala', import.meta.url),
  'utf8'
);
const targets = ['scala', 'scala@2.9'];
const rust = process.argv[2];
const engines = [javascriptEngine(), ...(rust ? [rustEngine(rust)] : [])];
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
console.log('PASS both Scala editions execute natively and read back');

const prefix = source.slice(0, source.indexOf('        _root_.scala.Predef'));
const program = (body) => `${prefix}${body}\n    }\n}\n`;
const randomDraws = task.runs[0].randomDraws;
for (const target of targets) {
  assert.equal(source, task.sources[target]);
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
    () => observeProgram(program('System.exit(0)'), target, { randomDraws }),
    /unused random draws/u
  );
  assert.throws(
    () =>
      observeProgram(
        program(`try { ut_random_below2(19L) } catch { case _: IllegalStateException => () }
          println(ut_random_below2(20L))`),
        target,
        { randomDraws }
      ),
    /bound differs/u
  );
  assert.equal(
    observeProgram(
      program('println(args(0)); println(ut_random_below2(20L))'),
      target,
      { args: ['--original argument'], randomDraws }
    ).stdout,
    '--original argument\n10\n'
  );
  const draws = observeProgram(
    program('for (_ <- 0 until 8) { println(ut_random_below2(20L)) }'),
    target,
    {}
  )
    .stdout.trim()
    .split('\n')
    .map(Number);
  assert.equal(draws.length, 8);
  assert.ok(
    draws.every((draw) => Number.isInteger(draw) && draw >= 0 && draw < 20)
  );
  console.log(
    `PASS ${target} validates native draws, tape, exit and arguments`
  );

  const forged = source.replace('.nextInt(limit.toInt)', '.nextInt(19)');
  for (const engine of engines) {
    const expected = engine.translate(source, target, 'javascript');
    assert.throws(() => engine.assertMeaning(forged, expected, target));
    console.log(
      `PASS ${engine.name} rejects a modified ${target} draw binding`
    );
  }
}
