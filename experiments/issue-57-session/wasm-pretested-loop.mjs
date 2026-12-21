import assert from 'node:assert/strict';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import task from '../../examples/rosetta/8845.json' with { type: 'json' };
import { assembleWat } from '../../examples/programs/run-wasm.mjs';
import { observeProgram } from '../../examples/programs/verify-native.mjs';
import {
  assertBehavior,
  javascriptEngine,
  rustEngine,
} from '../../scripts/check-rosetta.mjs';

const rust = process.argv[2];
const engines = [javascriptEngine(), ...(rust ? [rustEngine(rust)] : [])];
const source = task.sources.wat;
const numeric = source
  .replace('block $done', 'block')
  .replace('loop $digit', 'loop')
  .replace('br_if $done', 'br_if 1')
  .replace('br $digit', 'br 0');
const throughOperation = numeric.replace(
  '      end\n    end',
  '      end\n      nop\n    end'
);
assert.notEqual(numeric, source);
assert.notEqual(throughOperation, numeric);

const directory = mkdtempSync(join(tmpdir(), 'rosetta-wasm-loop-'));
try {
  const file = join(directory, 'digits.wat');
  const compile = (text) => {
    writeFileSync(file, text);
    return assembleWat(file);
  };
  assert.equal(compile(source).toString('base64'), task.binaries.wasm[0]);
  const binary = compile(numeric);
  assertBehavior(observeProgram, binary, 'wasm', task.runs);
  const unsupported = compile(throughOperation);
  assertBehavior(observeProgram, unsupported, 'wasm', task.runs);
  for (const engine of engines) {
    const text = engine.translate(numeric, 'wat', 'javascript');
    const lifted = engine.binary(binary, 'wasm');
    engine.assertMeaning(numeric, text, 'wat');
    engine.assertMeaning(binary, lifted, 'wasm');
    assertBehavior(observeProgram, text, 'javascript', task.runs);
    assertBehavior(observeProgram, lifted, 'javascript', task.runs);
    assert.throws(
      () => engine.translate(throughOperation, 'wat', 'javascript'),
      /expected a loop backedge before both ends/u
    );
    assert.throws(
      () => engine.binary(unsupported, 'wasm'),
      /expected a loop backedge before both ends/u
    );
    console.log(
      `PASS ${engine.name} numeric pre-test exits in WebAssembly text and binary`
    );
  }
} finally {
  rmSync(directory, { recursive: true, force: true });
}
