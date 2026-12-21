import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import task from '../../examples/rosetta/2206.json' with { type: 'json' };
import { assembleWat, runWasm } from '../../examples/programs/run-wasm.mjs';
import { observeProgram } from '../../examples/programs/verify-native.mjs';
import {
  assertBehavior,
  javascriptEngine,
  rustEngine,
  verifyContract,
} from '../../scripts/check-rosetta.mjs';

const source = readFileSync(
  new URL(
    '../../examples/rosetta/loops-break/draw-until-ten.wat',
    import.meta.url
  ),
  'utf8'
);
const rust = process.argv[2];
const engines = [javascriptEngine(), ...(rust ? [rustEngine(rust)] : [])];
const directory = mkdtempSync(join(tmpdir(), 'rosetta-wasm-break-'));
try {
  const file = join(directory, 'draw.wat');
  const compile = (text) => {
    writeFileSync(file, text);
    return assembleWat(file);
  };
  assert.equal(source, task.sources.wat);
  const binary = compile(source);
  assert.deepEqual(
    task.binaries.wasm,
    task.runs.map(() => binary.toString('base64'))
  );
  const failures = [];
  verifyContract(
    task,
    { title: 'Loops/Break' },
    engines,
    (failure) => failures.push(failure),
    ['wat'],
    { formats: ['wasm'] }
  );
  assert.deepEqual(failures, [], failures.join('\n'));

  for (const { bound, values, error } of [
    { bound: 19, values: [10], error: /bound differs/u },
    { bound: 20, values: [0], error: /fixture exhaustion/u },
    { bound: 20, values: [10, 0], error: /unused random draws/u },
  ]) {
    await assert.rejects(
      runWasm(binary, { randomDraws: { bound, values } }),
      error
    );
  }
  const zeroBound = source.replaceAll('i64.const 20', 'i64.const 0');
  const zeroBoundBinary = compile(zeroBound);
  await assert.rejects(
    runWasm(zeroBoundBinary),
    /Invalid WebAssembly random draw bound/u
  );
  const wrongSignature = source
    .replace('(param i64) (result i64)', '(param i32) (result i64)')
    .replaceAll('i64.const 20', 'i32.const 20');
  const wrongSignatureBinary = compile(wrongSignature);

  for (const writer of engines) {
    const wat = writer.translate(task.source, 'javascript', 'wat');
    const wasm = compile(wat);
    assertBehavior(observeProgram, wasm, 'wasm', task.runs);
    for (const reader of engines) {
      const readBack = reader.binary(wasm, 'wasm');
      reader.assertMeaning(wasm, readBack, 'wasm');
      assertBehavior(observeProgram, readBack, 'javascript', task.runs);
      console.log(
        `PASS ${writer.name} writer and ${reader.name} binary reader`
      );
    }
    const invalidSection = wat.replace(
      /( {4}br \$L\d+\n)( {4}br \$L\d+\n)/u,
      '$1    i64.const 20\n    drop\n$2'
    );
    assert.notEqual(invalidSection, wat);
    const invalidBinary = compile(invalidSection);
    for (const reader of engines) {
      assert.throws(
        () => reader.binary(invalidBinary, 'wasm'),
        /dispatcher jump/u
      );
    }
  }
  for (const engine of engines) {
    assert.throws(
      () => engine.translate(zeroBound, 'wat', 'javascript'),
      /bound/u
    );
    assert.throws(() => engine.binary(zeroBoundBinary, 'wasm'), /bound/u);
    assert.throws(() => engine.translate(wrongSignature, 'wat', 'javascript'));
    assert.throws(() => engine.binary(wrongSignatureBinary, 'wasm'));
    assert.throws(() =>
      engine.assertMeaning(
        task.source,
        task.source.replace('while (true)', 'while (0 !== 0)')
      )
    );
    console.log(`PASS ${engine.name} random ABI and constant guard rejection`);
  }
} finally {
  rmSync(directory, { recursive: true, force: true });
}
