import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import pinned from '../../examples/rosetta/469.json' with { type: 'json' };
import { assembleWat } from '../../examples/programs/run-wasm.mjs';
import { observeProgram } from '../../examples/programs/verify-native.mjs';
import {
  assertBehavior,
  javascriptEngine,
  rustEngine,
} from '../../scripts/check-rosetta.mjs';

const rust = process.argv[2];
const engines = [javascriptEngine(), ...(rust ? [rustEngine(rust)] : [])];
const fixture = new URL(
  '../../examples/rosetta/integer-comparison/compare.wasm',
  import.meta.url
);
const independent = readFileSync(fixture);
assert.equal(
  pinned.sources.wat,
  readFileSync(new URL('compare.wat', fixture), 'utf8')
);
assert.deepEqual(
  pinned.binaries.wasm,
  pinned.runs.map(() => independent.toString('base64'))
);
const directory = mkdtempSync(join(tmpdir(), 'rosetta-integer-comparison-'));
try {
  assertBehavior(observeProgram, pinned.source, 'javascript', pinned.runs);
  const file = join(directory, 'comparison.wat');
  const assemble = (wat) => {
    writeFileSync(file, wat);
    return assembleWat(file);
  };
  assert.deepEqual(assemble(pinned.sources.wat), independent);
  assertBehavior(observeProgram, independent, 'wasm', pinned.runs);
  const mixed = pinned.sources.wat.replace(
    'call $ut.text_scalar_at\n    i64.eq',
    'drop\n    drop\n    i64.const 0\n    i64.eq'
  );
  const ordered = pinned.sources.wat.replace(
    'i64.eq\n    if',
    'i64.lt_s\n    if'
  );
  assert.notEqual(mixed, pinned.sources.wat);
  assert.notEqual(ordered, pinned.sources.wat);
  const rejected = [assemble(mixed), assemble(ordered)];
  for (const reader of engines) {
    try {
      const output = reader.binary(independent, 'wasm');
      reader.assertMeaning(independent, output, 'wasm');
      assertBehavior(observeProgram, output, 'javascript', pinned.runs);
      for (const invalid of rejected) {
        assert.throws(
          () => reader.binary(invalid, 'wasm'),
          /expected integer operands/u
        );
      }
      console.log(`PASS independent WebAssembly with ${reader.name} reader`);
    } catch (error) {
      console.error(`${reader.name} reader: ${error.message}`);
      process.exitCode = 1;
    }
  }
  for (const writer of engines) {
    const wat = writer.translate(pinned.source, 'javascript', 'wat');
    const binary = assemble(wat);
    assertBehavior(observeProgram, binary, 'wasm', pinned.runs);
    // Include a branch that skips an instruction to exercise the boundary.
    const changed = wat.replace(
      /(\(func \$main \(export "main"\)[\s\S]+?\n {4}br \$L\d+)\n/u,
      '$1\n    nop\n'
    );
    assert.notEqual(changed, wat);
    const skipsInstruction = assemble(changed);
    for (const reader of engines) {
      try {
        const output = reader.binary(binary, 'wasm');
        reader.assertMeaning(binary, output, 'wasm');
        assertBehavior(observeProgram, output, 'javascript', pinned.runs);
        assert.throws(
          () => reader.binary(skipsInstruction, 'wasm'),
          /an unconditional branch must only skip block ends/u
        );
        console.log(
          `PASS ${writer.name} writer and ${reader.name} binary reader`
        );
      } catch (error) {
        console.error(
          `${writer.name} writer and ${reader.name} reader: ${error.message}`
        );
        process.exitCode = 1;
      }
    }
  }
} finally {
  rmSync(directory, { recursive: true, force: true });
}
