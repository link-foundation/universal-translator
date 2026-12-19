import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import task from '../../examples/rosetta/2206.json' with { type: 'json' };
import { observeProgram } from '../../examples/programs/verify-native.mjs';
import {
  javascriptEngine,
  rustEngine,
  verifyContract,
} from '../../scripts/check-rosetta.mjs';

const sourceFile = new URL(
  '../../examples/rosetta/loops-break/draw_until_ten.rs',
  import.meta.url
);
const source = readFileSync(sourceFile, 'utf8');
assert.equal(source, task.sources.rust);
const cli = process.argv[2];
const engines = [javascriptEngine(), ...(cli ? [rustEngine(cli)] : [])];
const failures = [];
verifyContract(
  task,
  { title: 'Loops/Break' },
  engines,
  (failure) => failures.push(failure),
  ['rust'],
  { formats: [] }
);
assert.deepEqual(failures, [], failures.join('\n'));
console.log('PASS Rust native execution and recursive read-back');

for (const { bound, values, error } of [
  { bound: 19, values: [10], error: /bound differs/u },
  { bound: 20, values: [0], error: /fixture exhaustion/u },
  { bound: 20, values: [10, 0], error: /unused random draws/u },
]) {
  assert.throws(
    () => observeProgram(source, 'rust', { randomDraws: { bound, values } }),
    error
  );
}
assert.throws(
  () =>
    observeProgram('fn main() { std::process::exit(0); }', 'rust', {
      randomDraws: task.runs[0].randomDraws,
    }),
  /unused random draws/u
);
console.log('PASS Rust launcher requires exact tape consumption');

const endOfHelper = source.indexOf('\nfn main()');
assert.ok(endOfHelper > 0);
const definitions = source.slice(0, endOfHelper);
const samples = observeProgram(
  `${definitions}
fn main() {
    println!("{}", ut_random_below2(1));
    for _ in 0..8 {
        println!("{}", ut_random_below2(2147483647));
    }
}
`,
  'rust',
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
      `${definitions}\nfn main() { let _ = ut_random_below2(0); }\n`,
      'rust',
      {}
    ),
  /invalid bounded random draw/u
);
console.log('PASS Rust default generator validates bounds');

const forged = source.replace('if word >= threshold', 'if word > threshold');
assert.notEqual(forged, source);
for (const engine of engines) {
  const expected = engine.translate(source, 'rust', 'javascript');
  assert.throws(() => engine.assertMeaning(forged, expected, 'rust'));
  console.log(`PASS ${engine.name} rejects a modified Rust random helper`);
}
