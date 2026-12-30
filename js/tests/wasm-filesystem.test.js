import assert from 'node:assert/strict';
import { mkdtempSync, readdirSync, realpathSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import wabt from 'wabt';
import { runWasm } from '../../examples/programs/run-wasm.mjs';
import { itNative } from './translation-only.js';

const source = `(module
  (import "env" "process_arguments" (func $args (param i64) (result i64)))
  (import "env" "print_integer" (func $number (param i64)))
  (import "env" "print_text_value" (func $text (param i64)))
  (import "env" "read_file" (func $read (param i64) (result i64)))
  (import "env" "append_file" (func $append (param i64 i64) (result i64)))
  (import "env" "make_directory" (func $mkdir (param i64) (result i64)))
  (import "env" "is_directory" (func $directory (param i64) (result i64)))
  (import "env" "is_file" (func $file (param i64) (result i64)))
  (import "env" "is_symlink" (func $link (param i64) (result i64)))
  (import "env" "file_size" (func $size (param i64) (result i64)))
  (import "env" "list_directory" (func $list (param i64) (result i64)))
  (import "env" "try_truncate_file" (func $truncate (param i64 i64) (result i64)))
  (import "env" "rename_path" (func $rename (param i64 i64) (result i64)))
  (import "env" "real_path" (func $real (param i64) (result i64)))
  (import "env" "remove_file" (func $unlink (param i64) (result i64)))
  (import "env" "remove_directory" (func $rmdir (param i64) (result i64)))
  (memory (export "memory") 1)
  (global $heap (export "array_heap") (mut i32) (i32.const 0))
  (func (export "allocate_array") (param $length i64) (param i64) (result i64)
    global.get $heap local.get $length i64.store
    global.get $heap i32.const 8 i32.add i64.extend_i32_u
    global.get $heap local.get $length i32.wrap_i64 i32.const 1 i32.add
    i32.const 8 i32.mul i32.add global.set $heap)
  (func (export "main") (local $dir i64) (local $old i64) (local $new i64)
    i64.const 0 call $args drop
    i32.const 8 i64.load local.set $dir
    i32.const 16 i64.load local.set $old
    i32.const 24 i64.load local.set $new
    local.get $dir call $mkdir call $number
    local.get $dir call $directory call $number
    local.get $old i32.const 32 i64.load call $append call $number
    local.get $old i32.const 40 i64.load call $append call $number
    local.get $old call $file call $number
    local.get $old call $link call $number
    local.get $old call $size call $number
    local.get $dir call $list i32.wrap_i64 i64.load call $text
    local.get $old i64.const -1 call $truncate call $number
    local.get $old i64.const 2 call $truncate call $number
    local.get $old local.get $new call $rename call $number
    local.get $new call $read call $text
    local.get $new call $real call $text
    local.get $new call $unlink call $number
    local.get $dir call $rmdir call $number))`;

itNative(
  'passes filesystem values and effects through the Wasm host',
  async () => {
    const assembler = await wabt();
    const mod = assembler.parseWat('filesystem.wat', source);
    const root = mkdtempSync(join(tmpdir(), 'wasm-files-'));
    try {
      const bytes = mod.toBinary({}).buffer;
      const dir = join(root, 'dir');
      const args = [
        'program',
        dir,
        join(dir, 'old'),
        join(dir, 'new'),
        'é',
        '!',
      ];
      await assert.rejects(runWasm(bytes), globalThis.WebAssembly.LinkError);
      const output = [];
      await runWasm(bytes, { args, sink: (value) => output.push(value) });
      assert.deepEqual(output, [
        '0', // mkdir
        '1', // is_directory
        '0', // append
        '0', // append
        '1', // is_file
        '0', // is_symlink
        '3', // UTF-8 byte size
        'old',
        '0', // negative size rejected
        '1', // truncated to two bytes
        '0', // rename
        'é',
        join(realpathSync(root), 'dir', 'new'),
        '0', // unlink
        '0', // rmdir
      ]);
      assert.deepEqual(readdirSync(root), []);
    } finally {
      mod.destroy();
      rmSync(root, { recursive: true });
    }
  }
);
