import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'test-anywhere';

import { runWasm } from '../../examples/programs/run-wasm.mjs';
import { createTranslator, readWasmBinary } from '../src/index.js';

const fixture = readFileSync(
  new URL('../../examples/programs/binary/wasm-stack.wasm', import.meta.url)
);
const hello = readFileSync(
  new URL('../../examples/rosetta/hello-world/hello.wasm', import.meta.url)
);

const header = [0, 0x61, 0x73, 0x6d, 1, 0, 0, 0];
const main = [
  1, 4, 1, 0x60, 0, 0, 3, 2, 1, 0, 7, 8, 1, 4, 109, 97, 105, 110, 0, 0,
];
const moduleWithBody = (body, table = []) =>
  Uint8Array.from([
    ...header,
    ...main.slice(0, 10),
    ...table,
    ...main.slice(10),
    10,
    body.length + 2,
    1,
    body.length,
    ...body,
  ]);

describe('WebAssembly binary', () => {
  it('lifts static UTF-8 output after applying data segments in order', async () => {
    expect(await runWasm(hello)).toBe('Hello world!\n');
    expect(readWasmBinary(hello).main.code).toEqual([
      ['print-text', 'Hello world!'],
      ['print-newline'],
      ['return-nothing'],
    ]);
    const translator = createTranslator();
    expect(translator.translateWasm(hello, 'javascript')).toBe(
      'console.log("Hello world!");\n'
    );

    const unicode = Buffer.from(hello);
    const text = unicode.indexOf('Hello world?');
    expect(text).toBeGreaterThan(0);
    unicode.write('éllo world?', text);
    expect(await runWasm(unicode)).toBe('éllo world!\n');
    expect(readWasmBinary(unicode).main.code[0]).toEqual([
      'print-text',
      'éllo world!',
    ]);

    const outOfBounds = Buffer.from(hello);
    const address = outOfBounds.indexOf(Buffer.from([0x41, 16, 0x41, 12]));
    expect(address).toBeGreaterThan(0);
    outOfBounds[address + 1] = 0x7f; // Signed i32 constant -1.
    expect(globalThis.WebAssembly.validate(outOfBounds)).toBe(true);
    expect(() => readWasmBinary(outOfBounds)).toThrow(
      'print_text range is outside exported memory'
    );
  });

  it('accepts a private unused function table while rejecting observable tables', () => {
    const body = [0, 0x42, 42, 0x1a, 0x0b];
    const table = [4, 5, 1, 0x70, 1, 1, 1];
    const input = moduleWithBody(body, table);
    expect(globalThis.WebAssembly.validate(input)).toBe(true);
    expect(readWasmBinary(input).main.code).toEqual(
      readWasmBinary(moduleWithBody(body)).main.code
    );

    const tableSize = moduleWithBody([0, 0xfc, 16, 0, 0x1a, 0x0b], table);
    expect(globalThis.WebAssembly.validate(tableSize)).toBe(true);
    expect(() => readWasmBinary(tableSize)).toThrow('unsupported opcode 0xfc');

    const invalidLimits = moduleWithBody(body, [4, 5, 1, 0x70, 1, 2, 1]);
    expect(() => readWasmBinary(invalidLimits)).toThrow('invalid table limits');
  });

  it('lifts a private immutable i64 global as its initialized value', () => {
    const body = [0, 0x23, 1, 0x1a, 0x0b];
    const globals = [
      6, 11, 2, 0x7f, 1, 0x41, 0, 0x0b, 0x7e, 0, 0x42, 0x7f, 0x0b,
    ];
    const input = moduleWithBody(body, globals);
    expect(globalThis.WebAssembly.validate(input)).toBe(true);
    expect(readWasmBinary(input).main.code).toEqual([
      ['push', -1],
      ['pop'],
      ['return-nothing'],
    ]);

    const mutable = moduleWithBody([0, 0x23, 0, 0x1a, 0x0b], globals);
    expect(globalThis.WebAssembly.validate(mutable)).toBe(true);
    expect(() => readWasmBinary(mutable)).toThrow(
      'only immutable i64 globals can be read'
    );
    expect(() =>
      readWasmBinary(moduleWithBody([0, 0x23, 2, 0x1a, 0x0b], globals))
    ).toThrow('unknown global index');
  });

  it('decodes executable instructions and uses the ordinary machine lifting stage', () => {
    const { functions, main: entry } = readWasmBinary(fixture);
    expect(functions.map(({ parameterCount }) => parameterCount)).toEqual([
      2, 0,
    ]);
    expect(
      entry.code.some(
        ([operation, value]) => operation === 'push' && value === -130
      )
    ).toBe(true);
    expect(
      entry.code.some(
        ([operation, value]) => operation === 'arithmetic' && value === 'divide'
      )
    ).toBe(true);
    const translator = createTranslator();
    expect(translator.toMetaWasm(fixture).kind).toBe('Program');
    const javascript = translator.translateWasm(fixture, 'javascript');
    expect(
      javascript.indexOf('const wasmValue7 = wasmInternal0(')
    ).toBeLessThan(javascript.indexOf('wasmInternal1();'));
    expect(javascript).toContain('Math.trunc(-1 / 2) + 0');
  });

  it('validates binary framing, stack effects, and the supported subset', () => {
    const headerOnly = Uint8Array.from(header);
    const empty = moduleWithBody([0, 0x0b]);
    const invalid = [
      [Uint8Array.from([...header.slice(0, 4), 2, 0, 0, 0]), /version 1/],
      [fixture.subarray(0, fixture.length - 1), /truncated length/],
      [headerOnly, /must export main/],
      [Uint8Array.from([...header, 0, 2, 1, 0xff]), /invalid UTF-8 name/],
      [Uint8Array.from([...empty, 1, 1, 0]), /out-of-order section/],
      [
        Uint8Array.from([...header, 1, 0x80, 0x80, 0x80, 0x80, 0x10]),
        /unsigned LEB128/,
      ],
      [
        moduleWithBody([0, 0x42, ...Array(10).fill(0x80), 0x0b]),
        /signed LEB128/,
      ],
      [moduleWithBody([0, 0x1a, 0x0b]), /stack underflow/],
      [moduleWithBody([0, 0x42, 0, 0x0b]), /unexpected values/],
      [moduleWithBody([0, 0x20, 0, 0x1a, 0x0b]), /unknown local index/],
      [moduleWithBody([0, 0x10, 0, 0x0b]), /unsupported call target/],
      [moduleWithBody([0, 0x10, 10, 0x0b]), /unsupported call target/],
      [moduleWithBody([1, 0x81, 2, 0x7e, 0x0b]), /too many local slots/],
      [moduleWithBody([1, 1, 0x7f, 0x0b]), /only i64 locals/],
      [moduleWithBody([1, 0, 0x7e, 0x0b, 0]), /unexpected bytes/],
      [moduleWithBody([0, 0x0f, 0x01, 0x0b]), /instructions after return/],
      [moduleWithBody([0, 0x41, 0, 0x0b]), /unsupported opcode 0x41/],
    ];
    for (const [input, message] of invalid) {
      expect(() => readWasmBinary(input)).toThrow(message);
    }
  });

  it('reads an allowed padded negative LEB128 and a terminal explicit return', () => {
    const input = moduleWithBody([0, 0x42, 0xff, 0x7f, 0x1a, 0x0f, 0x0b]);
    expect(readWasmBinary(input).main.code).toEqual([
      ['push', -1],
      ['pop'],
      ['return-nothing'],
    ]);
  });
});
