import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { assembleWat } from '../../examples/programs/run-wasm.mjs';
import { observeProgram } from '../../examples/programs/verify-native.mjs';
import {
  assertBehavior,
  javascriptEngine,
  rustEngine,
} from '../../scripts/check-rosetta.mjs';

const source = readFileSync(
  new URL('../../examples/programs/palindrome-detection.js', import.meta.url),
  'utf8'
);
const expected = [{ stdout: 'yes\nno\nyes\n' }];
const rust = process.argv[2];
const engines = [javascriptEngine(), ...(rust ? [rustEngine(rust)] : [])];
const directory = mkdtempSync(join(tmpdir(), 'rosetta-wasm-text-signatures-'));

// A branch can bypass the first assignment to the local inferred as text.
const uninitialized = `
(module
  (func $private (param i64) (result i64)
    (local $text i64)
    (local $pc i32)
    i64.const -9223372036854775808
    drop
    i32.const 2
    drop
    i32.const 0
    drop
    i32.const 1
    drop
    loop $dispatch
      block $after
        block $start
          local.get $pc
          br_table $start $after $start
        end
        i32.const 1
        br_if $after
        local.get 0
        local.set $text
      end
      local.get $text
      return
    end
    unreachable
  )
  (func (export "main"))
)`;

try {
  assertBehavior(observeProgram, source, 'javascript', expected);
  const file = join(directory, 'palindrome.wat');
  const assemble = (wat) => {
    writeFileSync(file, wat);
    return assembleWat(file);
  };
  const uninitializedBinary = assemble(uninitialized);
  for (const reader of engines) {
    assert.throws(
      () => reader.binary(uninitializedBinary, 'wasm'),
      /dispatcher path reads an uninitialized handle/u
    );
  }
  for (const writer of engines) {
    const wat = writer.translate(source, 'javascript', 'wat');
    writer.assertMeaning(source, wat, 'javascript', 'wat');
    const binary = assemble(wat);
    assertBehavior(observeProgram, binary, 'wasm', expected);

    // Replace the first runtime text argument with a numeric i64.
    const changed = wat.replace(
      /i32\.const \d+\s+i32\.const \d+\s+call \$ut\.text_value\s+(call \$palindrome)/u,
      'i64.const 0\n    $1'
    );
    assert.notEqual(changed, wat);
    const wrongArgument = assemble(changed);
    const duplicate = wat.replace(
      /(i64\.const -9223372036854775808\s+drop\s+i32\.const 2\s+drop\s+i32\.const 0\s+drop\s+i32\.const )1\b/u,
      (_, prefix) => `${prefix}0`
    );
    assert.notEqual(duplicate, wat);
    const duplicateSlot = assemble(duplicate);
    for (const reader of engines) {
      const output = reader.binary(binary, 'wasm');
      reader.assertMeaning(binary, output, 'wasm');
      assertBehavior(observeProgram, output, 'javascript', expected);
      assert.throws(
        () => reader.binary(wrongArgument, 'wasm'),
        /operand types do not match function parameters/u
      );
      assert.throws(
        () => reader.binary(duplicateSlot, 'wasm'),
        /invalid text signature slot/u
      );
      console.log(
        `PASS ${writer.name} writer and ${reader.name} binary reader`
      );
    }
  }
} finally {
  rmSync(directory, { recursive: true, force: true });
}
