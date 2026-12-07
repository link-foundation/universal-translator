import { throws } from 'node:assert/strict';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import task from '../../examples/rosetta/832.json' with { type: 'json' };
import { assembleWat } from '../../examples/programs/run-wasm.mjs';
import { observeProgram } from '../../examples/programs/verify-native.mjs';
import {
  assertBehavior,
  javascriptEngine,
  rustEngine,
  verifyPair,
  verifySource,
} from '../../scripts/check-rosetta.mjs';

const [binary, selection] = process.argv.slice(2);
const targets = selection?.split(',') ?? [
  'nasm',
  'gas',
  'arm64',
  'llvm',
  'cil',
  'jvm',
  'wat',
];
const engines = [javascriptEngine()];
if (binary && binary !== '-') {
  engines.push(rustEngine(binary));
}

for (const target of targets) {
  const independent = task.sources[target];
  if (independent) {
    assertBehavior(observeProgram, independent, target, task.runs);
    console.log(`PASS independent native machine lengths in ${target}`);
  }
  for (const engine of engines) {
    verifyPair(task, target, engine);
    console.log(`PASS ${engine.name} machine lengths in ${target}`);
    if (independent) {
      verifySource(task, target, engine);
      console.log(
        `PASS ${engine.name} independent machine lengths in ${target}`
      );
    }
  }
}

const boundary = {
  source: String.raw`const value = "\uFEFF\u0000😀e\u0301 ";
console.log(Array.from(value).length);
console.log(new TextEncoder().encode(value).length);
console.log(value.length);`,
  runs: [{ stdout: '6\n12\n7\n' }],
};
assertBehavior(observeProgram, boundary.source, 'javascript', boundary.runs);
for (const target of targets) {
  for (const engine of engines) {
    verifyPair(boundary, target, engine);
    console.log(`PASS ${engine.name} NUL and non-BMP text in ${target}`);
  }
}

if (targets.includes('wat')) {
  const directory = mkdtempSync(join(tmpdir(), 'rosetta-length-wasm-'));
  try {
    const wat = join(directory, 'length.wat');
    for (const engine of engines) {
      writeFileSync(
        wat,
        engine.translate(boundary.source, 'javascript', 'wat')
      );
      const wasm = assembleWat(wat);
      assertBehavior(observeProgram, wasm, 'wasm', boundary.runs);
      const javascript = engine.binary(wasm, 'wasm');
      engine.assertMeaning(wasm, javascript, 'wasm', 'javascript');
      assertBehavior(observeProgram, javascript, 'javascript', boundary.runs);
      console.log(`PASS ${engine.name} generated WebAssembly binary read-back`);
    }
    writeFileSync(
      wat,
      `(module
        (import "env" "text_scalar_length" (func $count (param i64) (result i64)))
        (func (export "main")
          i64.const 0
          call $count
          drop))`
    );
    const invalid = assembleWat(wat);
    for (const engine of engines) {
      throws(() => engine.binary(invalid, 'wasm'), /expected text operands/);
      console.log(`PASS ${engine.name} WebAssembly length requires text`);
    }
  } finally {
    rmSync(directory, { recursive: true, force: true });
  }
}
