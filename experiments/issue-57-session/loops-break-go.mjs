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
  new URL('../../examples/rosetta/loops-break/main.go', import.meta.url),
  'utf8'
);
assert.equal(source, task.sources.go);
const rust = process.argv[2];
const engines = [javascriptEngine(), ...(rust ? [rustEngine(rust)] : [])];
const failures = [];
verifyContract(
  task,
  { title: 'Loops/Break' },
  engines,
  (failure) => failures.push(failure),
  ['go'],
  { formats: [] }
);
assert.deepEqual(failures, [], failures.join('\n'));
console.log('PASS Go native execution and recursive read-back');

for (const { bound, values, error } of [
  { bound: 19, values: [10], error: /bound differs/u },
  { bound: 20, values: [0], error: /fixture exhaustion/u },
  { bound: 20, values: [10, 0], error: /unused random draws/u },
]) {
  assert.throws(
    () => observeProgram(source, 'go', { randomDraws: { bound, values } }),
    error
  );
}
assert.throws(
  () =>
    observeProgram(
      'package main\nimport "os"\nfunc main() { os.Exit(0) }\n',
      'go',
      { randomDraws: task.runs[0].randomDraws }
    ),
  /unused random draws/u
);
const prefix = source.slice(0, source.indexOf('func main()'));
const recovered = (argumentsInOrder) => `${prefix}func main() {
    for _, limit := range []int{${argumentsInOrder}} {
        func() {
            defer func() { recover() }()
            fmt.Println(ut_random_below2(limit))
        }()
    }
}
`;
for (const [argumentsInOrder, error] of [
  ['19, 20', /bound differs/u],
  ['20, 20', /fixture exhaustion/u],
]) {
  assert.throws(
    () =>
      observeProgram(recovered(argumentsInOrder), 'go', {
        randomDraws: task.runs[0].randomDraws,
      }),
    error
  );
}
const sample = `${prefix}func main() {
    for i := 0; i < 8; i++ { fmt.Println(ut_random_below2(20)) }
}
`;
const { stdout } = observeProgram(sample, 'go', {});
const draws = stdout.trim().split('\n').map(Number);
assert.equal(draws.length, 8);
assert.ok(
  draws.every((draw) => Number.isInteger(draw) && draw >= 0 && draw < 20)
);
console.log(
  'PASS Go validates tape consumption, recovered panics, exit and default bounds'
);

const forged = source.replace(
  '= rand.Intn',
  '= func(limit int) int { return rand.Intn(19) }'
);
for (const engine of engines) {
  const expected = engine.translate(source, 'go', 'javascript');
  assert.throws(() => engine.assertMeaning(forged, expected, 'go'));
  console.log(`PASS ${engine.name} rejects a modified Go draw binding`);
}
