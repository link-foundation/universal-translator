import { translationOnly, itNative } from './translation-only.js';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { it } from 'test-anywhere';
import wabt from 'wabt';
import { createTranslator, readWasmBinary } from '../src/index.js';
import { observeProgram } from '../../examples/programs/verify-native.mjs';

const translator = createTranslator();
const wat = translator.translate(
  `import { readFileBytes, writeFileBytes } from "./common-library.mjs";
const contents = readFileBytes("input.bin");
contents[0] = 255;
writeFileBytes("output.bin", contents);
`,
  'javascript',
  'wat'
);

const ready = translationOnly ? undefined : wabt();
async function assemble(source) {
  const module = (await ready).parseWat('byte-array.wat', source);
  try {
    module.validate();
    return Buffer.from(module.toBinary({}).buffer);
  } finally {
    module.destroy();
  }
}

it('reads and mutates a Wasm byte array before writing it', async () => {
  const bytes = readFileSync(
    new URL('../../rust/tests/fixtures/wasm-byte-arrays.wasm', import.meta.url)
  );
  const js = translator.translateWasm(bytes, 'javascript');
  if (translationOnly) {
    return;
  }
  assert.deepEqual(await assemble(wat), bytes);
  const fixture = {
    files: { 'input.bin': Buffer.from([1, 0, 128, 254]) },
    written: ['output.bin'],
  };
  const expected = {
    stdout: '',
    files: [['output.bin', Buffer.from([255, 0, 128, 254])]],
  };
  assert.deepEqual(observeProgram(bytes, 'wasm', fixture), expected);
  assert.deepEqual(observeProgram(js, 'javascript', fixture), expected);
});

itNative(
  'rejects invalid byte array memory, heap, allocator and operand contracts',
  async () => {
    for (const [changed, reason] of [
      [wat.replace('(export "memory")', ''), /invalid WebAssembly array heap/u],
      [
        wat.replace('(i32.const 24)', '(i32.const 16)'),
        /invalid WebAssembly array heap/u,
      ],
      [
        wat
          .replace('(export "array_heap" (global $heap))', '')
          .replace('(export "allocate_array" (func $new_array))', ''),
        /invalid WebAssembly array allocator/u,
      ],
      [
        wat.replace('i32.const -1', 'i32.const -2'),
        /expected the WebAssembly array allocator/u,
      ],
      [
        wat.replace('write_file_bytes_from_array', 'write_file_bytes'),
        /expected text and file bytes/u,
      ],
      [
        wat.replace(
          'local.get $contents\n    call $ut.write_file_bytes',
          'i64.const 8\n    call $ut.write_file_bytes'
        ),
        /expected text and integer array/u,
      ],
    ]) {
      const bytes = await assemble(changed);
      assert.throws(() => readWasmBinary(bytes), reason);
    }
  }
);

it('checks signatures and requires host allocation for array results only', async () => {
  if (!translationOnly) {
    for (const [field, signature] of [
      ['read_file_bytes_into_array', '(param i32) (result i64)'],
      ['write_file_bytes_from_array', '(param i64) (result i64)'],
    ]) {
      const malformed = await assemble(
        `(module (import "env" "${field}" (func ${signature})) (func (export "main")))`
      );
      assert.throws(
        () => readWasmBinary(malformed),
        /unsupported function import/u
      );
    }
  }
  const local = translator.translate(
    `import { writeFileBytes } from "./common-library.mjs";
const data = [128,255];
writeFileBytes("output.bin",data);
`,
    'javascript',
    'wat'
  );
  assert.ok(!local.includes('(export "allocate_array"'));
  if (translationOnly) {
    return;
  }
  const bytes = await assemble(local);
  assert.ok(
    readWasmBinary(bytes).main.code.some(
      ([op, name]) => op === 'host-io' && name === 'write_file_bytes'
    )
  );
});
