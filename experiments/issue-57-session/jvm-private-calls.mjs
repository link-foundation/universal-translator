import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { observeProgram } from '../../examples/programs/verify-native.mjs';
import { javascriptEngine, rustEngine } from '../../scripts/check-rosetta.mjs';

const bytes = readFileSync(
  new URL('../../examples/programs/binary/PrivateCalls.class', import.meta.url)
);
const run = { stdout: '11\ncafé\nelse\n🌍\n' };
const native = observeProgram(bytes, 'jvm-class', run);
assert.equal(native.stdout, run.stdout);
console.log('PASS native JVM private method calls');

const engines = [javascriptEngine()];
if (process.argv[2]) {
  engines.push(rustEngine(process.argv[2]));
}
for (const engine of engines) {
  for (const target of ['javascript', 'python']) {
    const output = engine.binary(bytes, 'jvm-class', target);
    engine.assertMeaning(bytes, output, 'jvm-class', target);
    assert.equal(observeProgram(output, target, run).stdout, native.stdout);
    console.log(`PASS ${engine.name} private JVM method calls to ${target}`);
  }
}
