import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import pinned from '../../examples/rosetta/1541.json' with { type: 'json' };
import { assembleWat } from '../../examples/programs/run-wasm.mjs';
import { observeProgram } from '../../examples/programs/verify-native.mjs';
import {
  assertBehavior,
  javascriptEngine,
  rustEngine,
  verifyPair,
  verifySource,
} from '../../scripts/check-rosetta.mjs';

const rust = process.argv[2];
const engines = [javascriptEngine(), ...(rust ? [rustEngine(rust)] : [])];
const directory = new URL(
  '../../examples/rosetta/palindrome/',
  import.meta.url
);
const fixture = (name) => new URL(name, directory);
const independent = readFileSync(fixture('compare.wasm'));
assert.deepEqual(
  assembleWat(fileURLToPath(fixture('compare.wat'))),
  independent
);
assert.deepEqual(
  pinned.binaries.wasm,
  pinned.runs.map(() => independent.toString('base64'))
);
assertBehavior(observeProgram, independent, 'wasm', pinned.runs);

for (const [target, file, source] of [
  ['javascript', 'compare.js', pinned.source],
  ['python', 'compare.py', pinned.sources.python],
  ['ruby', 'compare.rb', pinned.sources.ruby],
  ['wat', 'compare.wat', pinned.sources.wat],
]) {
  assert.equal(readFileSync(fixture(file), 'utf8'), source);
  assertBehavior(observeProgram, source, target, pinned.runs);
}

for (const engine of engines) {
  for (const target of ['javascript', ...Object.keys(pinned.sources)]) {
    try {
      verifyPair(pinned, target, engine);
      if (target !== 'javascript') {
        verifySource(pinned, target, engine);
      }
      console.log(`PASS ${engine.name} palindrome → ${target}`);
    } catch (error) {
      console.error(`${engine.name} → ${target}: ${error.message}`);
      process.exitCode = 1;
    }
  }
  try {
    const output = engine.binary(independent, 'wasm');
    engine.assertMeaning(independent, output, 'wasm');
    assertBehavior(observeProgram, output, 'javascript', pinned.runs);
    console.log(`PASS ${engine.name} independent palindrome WebAssembly`);
  } catch (error) {
    console.error(`${engine.name} WebAssembly: ${error.message}`);
    process.exitCode = 1;
  }
}
