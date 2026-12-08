import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import task from '../../examples/rosetta/2206.json' with { type: 'json' };
import { observeProgram } from '../../examples/programs/verify-native.mjs';
import {
  javascriptEngine,
  rustEngine,
  verifyContract,
} from '../../scripts/check-rosetta.mjs';

const targets = ['java', 'java@1.4'];
const source = readFileSync(
  new URL('../../examples/rosetta/loops-break/Main.java', import.meta.url),
  'utf8'
);
for (const target of targets) {
  assert.equal(source, task.sources[target]);
}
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
console.log(
  `PASS ${engines.map(({ name }) => name).join(' and ')} native execution and recursive read-back for Java and Java 1.4`
);

for (const target of targets) {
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
        'public class Main { public static void main(String[] args) { System.out.println(10); System.exit(0); } }',
        target,
        { randomDraws: task.runs[0].randomDraws }
      ),
    /unused random draws/u
  );
  const helper = source.slice(0, source.indexOf('    public static void main'));
  const defaultSource = `${helper}    public static void main(String[] args) {
        for (int i = 0; i < 8; i++) {
            System.out.println(ut_random_below2(20));
        }
    }
}
`;
  const { stdout } = observeProgram(defaultSource, target, {});
  const draws = stdout.trim().split('\n').map(Number);
  assert.equal(draws.length, 8);
  assert.ok(
    draws.every((draw) => Number.isInteger(draw) && draw >= 0 && draw < 20)
  );
  console.log(`PASS ${target} validates native replay and default bounds`);

  const forged = source.replace('.nextInt(limit)', '.nextInt(limit - 1)');
  for (const engine of engines) {
    const original = engine.translate(source, target, 'javascript');
    assert.throws(() => engine.assertMeaning(forged, original, target));
    console.log(
      `PASS ${engine.name} does not accept a modified ${target} draw helper as equivalent`
    );
  }
}
