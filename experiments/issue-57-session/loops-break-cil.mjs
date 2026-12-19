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
  new URL(
    '../../examples/rosetta/loops-break/DrawUntilTen.il',
    import.meta.url
  ),
  'utf8'
);
assert.equal(source, task.sources.cil);
const rust = process.argv[2];
const engines = [javascriptEngine(), ...(rust ? [rustEngine(rust)] : [])];
const failures = [];
verifyContract(
  task,
  { title: 'Loops/Break' },
  engines,
  (failure) => failures.push(failure),
  ['cil'],
  { formats: [] }
);
assert.deepEqual(failures, [], failures.join('\n'));

for (const { bound, values, error } of [
  { bound: 19, values: [10], error: /bound differs/u },
  { bound: 20, values: [0], error: /fixture exhaustion/u },
  { bound: 20, values: [10, 0], error: /unused random draws/u },
]) {
  assert.throws(
    () => observeProgram(source, 'cil', { randomDraws: { bound, values } }),
    error
  );
}
const unused = source
  .replace('.assembly extern MachineHostIO {}\n', '')
  .replace(/^ {6}DrawAgain:[\s\S]*?^ {6}Finished:\n/mu, '');
assert.throws(
  () =>
    observeProgram(unused, 'cil', { randomDraws: { bound: 20, values: [10] } }),
  /unused random draws/u
);
console.log('PASS CIL validates native random draw replay');

const zeroBound = source.replaceAll('ldc.i8 20', 'ldc.i8 0');
assert.throws(
  () => observeProgram(zeroBound, 'cil', {}),
  /Invalid CIL random draw bound/u
);
for (const engine of engines) {
  assert.throws(
    () => engine.translate(zeroBound, 'cil', 'javascript'),
    /bound/u
  );
  console.log(`PASS ${engine.name} rejects an invalid CIL random bound`);
}
