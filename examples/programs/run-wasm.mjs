#!/usr/bin/env node
// Run a WebAssembly binary or assemble a text file with wat2wasm (WABT;
// WAT2WASM names the executable when it is not on PATH). The host provides
// the program's output and optional stdin, file and argument operations.
//
//   node examples/programs/run-wasm.mjs program.wat|program.wasm

import { spawnSync } from 'node:child_process';
import { Buffer } from 'node:buffer';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  readCharacter,
  readFile,
  readFileBytes,
  readFileLines,
  readLine,
  writeFile,
  writeFileBytes,
} from '../../common-library/common-library.mjs';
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
  const array = (items, encode = intern) => {
    const { memory, array_heap, allocate_array } = exports.current;
    const required = (array_heap.value >>> 0) + 8 * (items.length + 1);
    const extra = required - memory.buffer.byteLength;
    if (extra > 0) {
      memory.grow(Math.ceil(extra / 65536));
    }
    const offset = allocate_array(BigInt(items.length), 0n);
    const view = new DataView(memory.buffer, Number(offset), items.length * 8);
    items.forEach((value, index) => {
      view.setBigInt64(index * 8, encode(value), true);
    });
    return offset;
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
    text_scalar_length(value) {
      const input = text(value);
      let count = 0;
      for (let offset = 0; offset < input.length; ) {
        offset += input.codePointAt(offset) > 0xffff ? 2 : 1;
        count += 1;
      }
      return BigInt(count);
    },
    text_scalar_at(value, index) {
      const input = text(value);
      if (index >= 0n && index < BigInt(input.length)) {
        let remaining = Number(index);
        for (const scalar of input) {
          if (remaining === 0) {
            return intern(scalar);
          }
          remaining -= 1;
        }
      }
      return intern('');
    },
    text_scalar_slice(value, start, end) {
      const input = text(value);
      const first = Math.max(0, Number(start));
      const last = Math.min(input.length, Number(end));
      if (last <= first) {
        return intern('');
      }
      let offset = 0;
      let begin = 0;
      let position = 0;
      for (const scalar of input) {
        if (position >= last) {
          break;
        }
        offset += scalar.length;
        if (position < first) {
          begin = offset;
        }
        position++;
      }
      return intern(input.slice(begin, offset));
    },
    text_scalar_compare(left, right) {
      const a = text(left);
      const b = text(right)[Symbol.iterator]();
      for (const scalar of a) {
        const next = b.next();
        if (next.done) {
          return 1n;
        }
        const order = scalar.codePointAt(0) - next.value.codePointAt(0);
        if (order !== 0) {
          return order < 0 ? -1n : 1n;
        }
      }
      return b.next().done ? 0n : -1n;
    },
    ...(args && {
      read_character: () => intern(readCharacter()),
      read_line: () => intern(readLine()),
      read_file: (path) => intern(readFile(text(path))),
      read_file_lines: (path) => array(readFileLines(text(path))),
      write_file: (path, value) => {
        writeFile(text(path), text(value));
        return 0n;
      },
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
      if (bound < 1n || bound > 2_147_483_647n) {
        throw new RangeError('Invalid WebAssembly random draw bound');
      }
      if (!fixture) {
        return BigInt(Math.floor(Math.random() * Number(bound)));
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
    errorSink = (text) => process.stderr.write(text),
    randomDraws,
  } = {}
) {
  let output = '';
  const exports = {};
  const write =
    sink ??
    ((text) => {
      output += text;
    });
  const decoder = new globalThis.TextDecoder('utf-8', { ignoreBOM: true });
  const readText = (address, length) =>
    decoder.decode(
      new Uint8Array(exports.current.memory.buffer, address, length)
    );
  const random = randomHost(randomDraws);
  const { instance } = await globalThis.WebAssembly.instantiate(bytes, {
    env: {
      print_integer: (value) => write(String(value)),
      print_real: (value) => write(Object.is(value, -0) ? '-0' : String(value)),
      print_text: (address, length) => write(readText(address, length)),
      print_error_text: (address, length) =>
        errorSink(readText(address, length)),
      print_newline: () => write('\n'),
      random_below: random.draw,
      ...hostOperations(exports, write, args, decoder),
    },
  });
  exports.current = instance.exports;
  exports.current.main();
  random.assertConsumed();
  return output;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const args = process.argv.slice(2);
  const [file] = args;
  const options = { args, sink: (text) => process.stdout.write(text) };
  if (file?.endsWith('.wasm')) {
    await runWasm(readFileSync(file), options);
  } else {
    await runWat(file, options);
  }
}
