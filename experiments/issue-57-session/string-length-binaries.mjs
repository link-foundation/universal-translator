import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import task from '../../examples/rosetta/832.json' with { type: 'json' };
import { observeProgram } from '../../examples/programs/verify-native.mjs';
import {
  assertBehavior,
  javascriptEngine,
  rustEngine,
} from '../../scripts/check-rosetta.mjs';

const source = new URL(
  '../../examples/rosetta/string-length/length.wat',
  import.meta.url
);
const binary = readFileSync(new URL('length.wasm', source));
assert.deepEqual(task.binaries.wasm, [binary.toString('base64')]);
const assembled = execFileSync(process.env.WAT2WASM || 'wat2wasm', [
  fileURLToPath(source),
  '-o',
  '-',
]);
assert.deepEqual(assembled, binary);
assertBehavior(observeProgram, binary, 'wasm', task.runs);
console.log('PASS native WebAssembly String length and reproducible assembly');

const engines = [javascriptEngine()];
if (process.argv[2]) {
  engines.push(rustEngine(process.argv[2]));
}
for (const engine of engines) {
  for (const target of ['javascript', 'python', 'typescript']) {
    const output = engine.binary(binary, 'wasm', target);
    engine.assertMeaning(binary, output, 'wasm', target);
    assertBehavior(observeProgram, output, target, task.runs);
    console.log(`PASS ${engine.name} WebAssembly String length to ${target}`);
  }
}
