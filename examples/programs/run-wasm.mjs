#!/usr/bin/env node
// Run a WebAssembly binary or assemble a text file with wat2wasm (WABT;
// WAT2WASM names the executable when it is not on PATH). The host provides
// the program's output and optional stdin, file and argument operations.
//
//   node examples/programs/run-wasm.mjs program.wat|program.wasm

import {
  wasmArray,
  wasmOutput,
  wasmValueOperations,
  drawBelow,
} from '../../js/src/formal/wasm-host.js';
import { spawnSync } from 'node:child_process';
import { Buffer } from 'node:buffer';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  appendFile,
  fileSize,
  isDirectory,
  isFile,
  isSymlink,
  listDirectory,
  makeDirectory,
  readByte,
  readCharacter,
  readFile,
  readFileBytes,
  readFileLines,
  readLine,
  realPath,
  removeDirectory,
  removeFile,
  renamePath,
  tryTruncateFile,
  writeFile,
  writeFileBytes,
} from '../../common-library/common-library.mjs';
import { wasmWorkers } from './drivers/wasm-workers.mjs';
import { isRandomDrawFixture } from './io-fixtures.mjs';

export function assembleWat(file) {
  const directory = mkdtempSync(join(tmpdir(), 'wat-'));
  try {
    const binary = join(directory, 'program.wasm');
    const assembled = spawnSync(
      process.env.WAT2WASM || 'wat2wasm',
      [file, '-o', binary],
      { encoding: 'utf8' }
    );
    if (assembled.status !== 0) {
      throw new Error(assembled.stderr || String(assembled.error));
    }
    return readFileSync(binary);
  } finally {
    rmSync(directory, { recursive: true });
  }
}

export async function runWat(file, options) {
  return await runWasm(assembleWat(file), options);
}

function hostOperations(exports, write, args, decoder) {
  const values = [];
  const handles = new Map();
  const text = (handle) => {
    const value = values[Number(handle)];
    if (typeof value !== 'string') {
      throw new Error('Invalid WebAssembly text handle');
    }
    return value;
  };
  const fileBytes = (handle) => {
    const value = values[Number(handle)];
    if (!Array.isArray(value)) {
      throw new Error('Invalid WebAssembly file bytes handle');
    }
    return value;
  };
  const store = (value) => BigInt(values.push(value) - 1);
  const intern = (value) => {
    if (!handles.has(value)) {
      handles.set(value, store(value));
    }
    return handles.get(value);
  };
  const array = (items, encode = intern) =>
    wasmArray(exports.current, items, encode);
  const textEffect =
    (operation) =>
    (...operands) => {
      operation(...operands.map(text));
      return 0n;
    };
  const fileByteArray = (offset) => {
    const { buffer } = exports.current.memory;
    const start = Number(offset);
    if (offset < 8n || start % 8 !== 0 || start > buffer.byteLength) {
      throw new RangeError('Invalid WebAssembly byte array address');
    }
    const view = new DataView(buffer, start - 8);
    const length = view.getBigUint64(0, true);
    if (length > BigInt(Math.floor((buffer.byteLength - start) / 8))) {
      throw new RangeError('Invalid WebAssembly byte array length');
    }
    return Array.from({ length: Number(length) }, (_, index) =>
      Number(view.getBigInt64((index + 1) * 8, true))
    );
  };

  return {
    print_text_value: (value) => write(text(value)),
    text_value: (address, length) =>
      intern(
        decoder.decode(
          new Uint8Array(exports.current.memory.buffer, address, length)
        )
      ),
    join_text: (left, right) => intern(text(left) + text(right)),
    show_integer: (value) => intern(String(value)),
    text_utf8_length: (value) => BigInt(Buffer.byteLength(text(value))),
    text_utf16_length: (value) => BigInt(text(value).length),
    ...wasmValueOperations(text, intern, array),
    ...(args && {
      read_byte: () => BigInt(readByte()),
      read_character: () => intern(readCharacter()),
      read_line: () => intern(readLine()),
      read_file: (path) => intern(readFile(text(path))),
      read_file_lines: (path) => array(readFileLines(text(path))),
      write_file: textEffect(writeFile),
      append_file: textEffect(appendFile),
      is_file: (path) => BigInt(isFile(text(path))),
      is_directory: (path) => BigInt(isDirectory(text(path))),
      is_symlink: (path) => BigInt(isSymlink(text(path))),
      list_directory: (path) => array(listDirectory(text(path))),
      real_path: (path) => intern(realPath(text(path))),
      file_size: (path) => BigInt(fileSize(text(path))),
      make_directory: textEffect(makeDirectory),
      remove_file: textEffect(removeFile),
      remove_directory: textEffect(removeDirectory),
      rename_path: textEffect(renamePath),
      try_truncate_file: (path, size) =>
        BigInt(tryTruncateFile(text(path), Number(size))),
      read_file_bytes: (path) => store(readFileBytes(text(path))),
      write_file_bytes: (path, value) => {
        writeFileBytes(text(path), fileBytes(value));
        return 0n;
      },
      read_file_bytes_into_array: (path) =>
        array(readFileBytes(text(path)), BigInt),
      write_file_bytes_from_array: (path, offset) => {
        writeFileBytes(text(path), fileByteArray(offset));
        return 0n;
      },
      process_arguments: (includeProgram) =>
        array(args.slice(includeProgram ? 0 : 1)),
    }),
  };
}

function randomHost(fixture) {
  if (fixture !== undefined && !isRandomDrawFixture(fixture)) {
    throw new Error('malformed random draw fixture');
  }
  let used = 0;
  return {
    draw(bound) {
      if (!fixture) {
        return drawBelow(bound);
      }
      if (bound !== BigInt(fixture.bound)) {
        throw new Error('random draw bound differs from fixture');
      }
      if (used === fixture.values.length) {
        throw new Error('random draw after fixture exhaustion');
      }
      return BigInt(fixture.values[used++]);
    },
    assertConsumed() {
      if (fixture && used !== fixture.values.length) {
        throw new Error('program stopped with unused random draws');
      }
    },
  };
}

export async function runWasm(
  bytes,
  {
    args,
    sink,
    binarySink,
    onStatus,
    errorSink = (text) => process.stderr.write(text),
    randomDraws,
  } = {}
) {
  let output = '';
  const exports = {};
  const { write, writeByte, flush } = wasmOutput(
    sink ??
      ((text) => {
        output += text;
      }),
    binarySink
  );
  const decoder = new globalThis.TextDecoder('utf-8', { ignoreBOM: true });
  const readText = (address, length) =>
    decoder.decode(
      new Uint8Array(exports.current.memory.buffer, address, length)
    );
  const random = randomHost(randomDraws);
  const { instance } = await globalThis.WebAssembly.instantiate(bytes, {
    env: {
      write_byte: writeByte,
      print_integer: (value) => write(String(value)),
      print_real: (value) => write(Object.is(value, -0) ? '-0' : String(value)),
      print_text: (address, length) => write(readText(address, length)),
      print_error_text: (address, length) =>
        errorSink(readText(address, length)),
      print_newline: () => write('\n'),
      random_below: random.draw,
      ...hostOperations(exports, write, args, decoder),
      ...wasmWorkers(bytes),
    },
  });
  exports.current = instance.exports;
  const result = exports.current.main();
  flush();
  // Integer-valued entry points expose a C process status to the host.
  if (typeof result === 'bigint') {
    onStatus?.(Number(BigInt.asIntN(32, result)));
  }
  random.assertConsumed();
  return output;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const args = process.argv.slice(2);
  const [file] = args;
  const options = {
    args,
    sink: (text) => process.stdout.write(text),
    binarySink: (bytes) => process.stdout.write(bytes),
    onStatus(status) {
      process.exitCode = status;
    },
  };
  if (file?.endsWith('.wasm')) {
    await runWasm(readFileSync(file), options);
  } else {
    await runWat(file, options);
  }
}
