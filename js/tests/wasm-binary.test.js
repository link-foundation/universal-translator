import { translationOnly, itNative } from './translation-only.js';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'test-anywhere';
import wabt from 'wabt';

import { referencePrograms } from '../../examples/programs/native-programs.mjs';
import { runWasm } from '../../examples/programs/run-wasm.mjs';
import { observeProgram } from '../../examples/programs/verify-native.mjs';
import { assertBehavior } from '../../scripts/check-rosetta.mjs';
import {
  checkEquivalence,
  createTranslator,
  readWasmBinary,
} from '../src/index.js';
import fizzBuzz from '../../examples/rosetta/563.json' with { type: 'json' };
import loopsForeach from '../../examples/rosetta/1173.json' with { type: 'json' };
import sumOfSquares from '../../examples/rosetta/780.json' with { type: 'json' };
import { readWat } from '../src/formal/machine-reader-wasm.js';

const fixture = readFileSync(
  new URL('../../examples/programs/binary/wasm-stack.wasm', import.meta.url)
);
const hello = readFileSync(
  new URL('../../examples/rosetta/hello-world/hello.wasm', import.meta.url)
);
const hostIo = readFileSync(
  new URL('../../examples/programs/binary/wasm-host-io.wasm', import.meta.url)
);
const fileBytes = readFileSync(
  new URL(
    '../../examples/programs/binary/wasm-file-bytes.wasm',
    import.meta.url
  )
);
const integerWidths = readFileSync(
  new URL(
    '../../examples/programs/binary/wasm-integer-widths.wasm',
    import.meta.url
  )
);
const structuredControl = readFileSync(
  new URL(
    '../../examples/programs/binary/wasm-structured-control.wasm',
    import.meta.url
  )
);
const i32Add = readFileSync(
  new URL('../../examples/programs/binary/wasm-i32-add.wasm', import.meta.url)
);
const i32Arithmetic = readFileSync(
  new URL(
    '../../examples/programs/binary/wasm-i32-arithmetic.wasm',
    import.meta.url
  )
);
const i32Comparisons = readFileSync(
  new URL(
    '../../examples/programs/binary/wasm-i32-comparisons.wasm',
    import.meta.url
  )
);
const i64Conditions = readFileSync(
  new URL(
    '../../examples/programs/binary/wasm-i64-conditions.wasm',
    import.meta.url
  )
);
const numericSignatures = readFileSync(
  new URL(
    '../../examples/programs/binary/wasm-numeric-signatures.wasm',
    import.meta.url
  )
);
const globals = readFileSync(
  new URL('../../examples/programs/binary/wasm-globals.wasm', import.meta.url)
);
const memoryCopy = readFileSync(
  new URL(
    '../../examples/programs/binary/wasm-memory-copy.wasm',
    import.meta.url
  )
);
const sharedMemory = readFileSync(
  new URL(
    '../../examples/programs/binary/wasm-shared-memory.wasm',
    import.meta.url
  )
);
const memoryText = readFileSync(
  new URL(
    '../../examples/programs/binary/wasm-memory-text.wasm',
    import.meta.url
  )
);
const realArithmetic = readFileSync(
  new URL(
    '../../examples/programs/binary/wasm-real-arithmetic.wasm',
    import.meta.url
  )
);

it('lifts native f64 calls, locals and arithmetic from WebAssembly bytes', async () => {
  const expected = '21.0625\n-2.625\n';
  if (!translationOnly) {
    assert.equal(await runWasm(realArithmetic), expected);
  }
  const translator = createTranslator();
  for (const target of ['javascript', 'python']) {
    const generated = translator.translateWasm(realArithmetic, target);
    if (!translationOnly) {
      assert.equal(observeProgram(generated, target, {}).stdout, expected);
    }
  }
});

const realMemory = readFileSync(
  new URL(
    '../../examples/rosetta/sum-of-squares/sum-of-squares.wasm',
    import.meta.url
  )
);

it('loads unaligned binary64 values from the same memory that i32.store writes', async () => {
  assert.equal(realMemory.toString('base64'), sumOfSquares.binaries.wasm[0]);
  const expected = sumOfSquares.runs[0].stdout;
  if (!translationOnly) {
    assert.equal(await runWasm(realMemory), expected);
  }
  const translator = createTranslator();
  for (const to of ['javascript', 'python', 'typescript']) {
    const translation = translator.translateWasm(realMemory, to);
    assert.deepEqual(
      checkEquivalence(translator, {
        source: realMemory,
        from: 'wasm',
        to,
        translation,
      }).differences,
      []
    );
    if (!translationOnly) {
      assertBehavior(observeProgram, translation, to, sumOfSquares.runs);
    }
  }
});

it('traps a binary64 load based at the unsigned end of memory', async () => {
  const bytes = Buffer.from(realMemory);
  const call = bytes.indexOf(Buffer.from([0x41, 0, 0x41, 1, 0x10, 3]));
  assert.ok(call > 0);
  bytes[call + 1] = 0x7f; // i32.const -1 represents the unsigned address 4294967295.
  assert.equal(globalThis.WebAssembly.validate(bytes), true);
  const input = createTranslator().translateWasm(bytes, 'javascript');
  if (!translationOnly) {
    await assert.rejects(runWasm(bytes), globalThis.WebAssembly.RuntimeError);
    const result = spawnSync(process.execPath, ['-'], {
      input,
      encoding: 'utf8',
    });
    assert.equal(result.stdout, '0\n');
    assert.equal(result.status, 1);
  }

  const load = bytes.indexOf(Buffer.from([0x2b, 0, 1]));
  assert.ok(load > 0);
  bytes[load + 1] = 4;
  assert.throws(
    () => readWasmBinary(bytes),
    /invalid alignment for an f64 memory access/
  );
});

const realStore = readFileSync(
  new URL(
    '../../examples/programs/binary/wasm-f64-memory.wasm',
    import.meta.url
  )
);

it('preserves binary64 comparisons with signed zero and unordered values', async () => {
  const bytes = readFileSync(
    new URL(
      '../../examples/programs/binary/wasm-f64-comparisons.wasm',
      import.meta.url
    )
  );
  const expected = '1\n1\n0\n1\n1\n0\n';
  if (!translationOnly) {
    assert.equal(await runWasm(bytes), expected);
  }
  const translator = createTranslator();
  for (const to of ['javascript', 'python', 'typescript']) {
    const translation = translator.translateWasm(bytes, to);
    assert.deepEqual(
      checkEquivalence(translator, {
        source: bytes,
        from: 'wasm',
        to,
        translation,
      }).differences,
      []
    );
    if (!translationOnly) {
      assert.equal(observeProgram(translation, to, {}).stdout, expected);
    }
  }

  const operands = bytes.indexOf(Buffer.from([0x20, 0, 0x20, 0, 0x62]));
  assert.ok(operands >= 0);
  bytes[operands] = 0x41;
  assert.throws(() => readWasmBinary(bytes), /expected real operands/);
});

it('stores binary64 bytes and preserves negative zero across private calls', async () => {
  const expected = '-1717986918\n1069128089\n0.1\n-2147483648\n';
  if (!translationOnly) {
    assert.equal(await runWasm(realStore), expected);
  }
  const translator = createTranslator();
  for (const to of ['javascript', 'python', 'typescript']) {
    const translation = translator.translateWasm(realStore, to);
    assert.deepEqual(
      checkEquivalence(translator, {
        source: realStore,
        from: 'wasm',
        to,
        translation,
      }).differences,
      []
    );
    if (!translationOnly) {
      assert.equal(observeProgram(translation, to, {}).stdout, expected);
    }
  }
});

it('rejects invalid binary64 store operands and traps a one-byte overrun', async () => {
  const invalid = Buffer.from(realStore);
  const store = invalid.indexOf(Buffer.from([0x20, 0, 0x20, 1, 0x39, 0, 1]));
  assert.ok(store > 0);
  invalid[store + 3] = 0;
  assert.throws(
    () => readWasmBinary(invalid),
    /expected i32 integer and real operands/
  );

  const overrun = Buffer.from(realStore);
  const base = overrun.indexOf(Buffer.from([0x41, 0xf7, 0xff, 3]));
  assert.ok(base > 0);
  overrun[base + 1] = 0xf8;
  assert.equal(globalThis.WebAssembly.validate(overrun), true);
  const input = createTranslator().translateWasm(overrun, 'javascript');
  if (!translationOnly) {
    await assert.rejects(runWasm(overrun), globalThis.WebAssembly.RuntimeError);
    const result = spawnSync(process.execPath, ['-'], {
      input,
      encoding: 'utf8',
    });
    assert.equal(result.stdout, '-1717986918\n1069128089\n0.1\n');
    assert.equal(result.status, 1);
  }
});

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

it('sign-extends i32 collection elements into i64 print operands', async () => {
  const source = readFileSync(
    new URL(
      '../../examples/rosetta/loops-foreach/loops-foreach.wasm',
      import.meta.url
    )
  );
  assert.equal(source.toString('base64'), loopsForeach.binaries.wasm[0]);
  if (!translationOnly) {
    assert.equal(await runWasm(source), loopsForeach.runs[0].stdout);
  }
  const translator = createTranslator();
  const translation = translator.translateWasm(source, 'javascript');
  if (!translationOnly) {
    assertBehavior(
      observeProgram,
      translation,
      'javascript',
      loopsForeach.runs
    );
  }
  assert.deepEqual(
    checkEquivalence(translator, { source, from: 'wasm', to: 'javascript' })
      .differences,
    []
  );

  for (const prefix of [[], [0x42, 0]]) {
    const invalid = moduleWithBody([0, ...prefix, 0xac, 0x1a, 0x0b]);
    assert.throws(
      () => readWasmBinary(invalid),
      /i64.extend_i32_s requires an i32 operand/u
    );
  }
});

it('preserves the independent FizzBuzz loop and nested conditions from WAT', async () => {
  const wat = readFileSync(
    new URL('../../examples/rosetta/fizzbuzz/fizzbuzz.wat', import.meta.url),
    'utf8'
  );
  const wasm = readFileSync(
    new URL('../../examples/rosetta/fizzbuzz/fizzbuzz.wasm', import.meta.url)
  );
  assert.equal(wat, fizzBuzz.sources.wat);
  assert.equal(wasm.toString('base64'), fizzBuzz.binaries.wasm[0]);
  if (!translationOnly) {
    assert.equal(await runWasm(wasm), fizzBuzz.runs[0].stdout);
  }
  const translator = createTranslator();
  const generated = translator.translate(wat, 'wat', 'javascript');
  if (!translationOnly) {
    const result = spawnSync(process.execPath, ['-'], {
      input: generated,
      encoding: 'utf8',
    });
    assert.equal(result.status, 0, result.stderr);
    assert.equal(result.stdout, fizzBuzz.runs[0].stdout);
  }
  assert.throws(
    () => readWat(wat.replace('br_if $next', 'br_if $outer')),
    /innermost loop/u
  );
});

it('matches native wide comparisons, optional else branches and signed remainders', async () => {
  const expected = '1\n1\n1\n1\n0\n0\n1\n0\n1\n1\n0\n1\n42\n-1\n1\n0\n0\n';
  if (!translationOnly) {
    assert.equal(await runWasm(i64Conditions), expected);
  }
  const translator = createTranslator();
  const generated = translator.translateWasm(i64Conditions, 'javascript');
  if (!translationOnly) {
    const result = spawnSync(process.execPath, ['-'], {
      input: generated,
      encoding: 'utf8',
    });
    assert.equal(result.status, 0, result.stderr);
    assert.equal(result.stdout, expected);
  }

  const exactRemainder = Buffer.from([0x41, 0x7a, 0x41, 3, 0x10, 3]);
  const aborting = Buffer.from(i64Conditions);
  const divisor = aborting.indexOf(exactRemainder) + 3;
  assert.ok(divisor > 3);
  aborting[divisor] = 0;
  const input = translator.translateWasm(aborting, 'javascript');
  if (!translationOnly) {
    let nativePrefix = '';
    await assert.rejects(
      runWasm(aborting, {
        sink: (text) => {
          nativePrefix += text;
        },
      }),
      globalThis.WebAssembly.RuntimeError
    );
    const trapped = spawnSync(process.execPath, ['-'], {
      input,
      encoding: 'utf8',
    });
    assert.equal(trapped.status, 1);
    assert.equal(trapped.stdout, nativePrefix);
    assert.match(trapped.stderr, /Machine trap/u);
  }
});

describe('WebAssembly binary text handles', () => {
  const expected = '\uFEFFcafé 🌍�\0\n\uFEFFcafé 🌍�\0\nOK\n';

  it('decodes current memory and retains decoded text when the bytes change', async () => {
    if (!translationOnly) {
      assert.equal(await runWasm(memoryText), expected);
    }
    const translator = createTranslator();
    const generated = translator.translateWasm(memoryText, 'javascript');
    if (!translationOnly) {
      const result = spawnSync(process.execPath, ['-'], {
        input: generated,
        encoding: 'utf8',
      });
      assert.equal(result.status, 0, result.stderr);
      assert.equal(result.stdout, expected);
    }
  });

  it('preserves a dynamic range failure after earlier output and rejects non-i32 operands', async () => {
    const call = Buffer.from([0x41, 0xc0, 0, 0x41, 2, 0x10, 0]);
    const offset = memoryText.indexOf(call);
    assert.ok(offset > 0);

    const outOfBounds = Buffer.from(memoryText);
    outOfBounds[offset + 4] = 0x7f;
    assert.equal(globalThis.WebAssembly.validate(outOfBounds), true);
    const input = createTranslator().translateWasm(outOfBounds, 'javascript');
    if (!translationOnly) {
      await assert.rejects(runWasm(outOfBounds), RangeError);
      const result = spawnSync(process.execPath, ['-'], {
        input,
        encoding: 'utf8',
      });
      assert.equal(result.status, 1);
      assert.equal(result.stdout, expected.slice(0, -3));
      assert.match(result.stderr, /UTF-8 slice is outside the byte array/u);
    }

    const wrongType = Buffer.from(memoryText);
    wrongType[offset + 3] = 0x42;
    assert.equal(globalThis.WebAssembly.validate(wrongType), false);
    assert.throws(
      () => readWasmBinary(wrongType),
      /expected i32 integer operands/u
    );
  });

  it('lifts typed text handles and executes a file write before reading its result', () => {
    const { main } = readWasmBinary(hostIo);
    const write = main.code.findIndex(
      ([op, name]) => op === 'host-io' && name === 'write_file'
    );
    expect(write).toBeGreaterThan(0);
    expect(main.code.slice(write, write + 4)).toEqual([
      ['host-io', 'write_file'],
      ['pop'],
      ['push', 0],
      ['host-io', 'show_integer'],
    ]);
    const translator = createTranslator();
    expect(translator.toMetaWasm(hostIo).kind).toBe('Program');
    const output = translator.translateWasm(hostIo, 'javascript');
    const writePosition = output.indexOf('writeFile("output.txt",');
    expect(writePosition).toBeGreaterThan(0);
    expect(writePosition).toBeLessThan(
      output.indexOf('readFile("output.txt")')
    );
  });

  it('separates filesystem effects from their ABI zero result', () => {
    const start = hostIo.indexOf('write_file');
    const section = hostIo.indexOf(Buffer.from([2, 125, 7]));
    expect(start).toBeGreaterThan(section);
    expect(section).toBeGreaterThan(0);
    for (const name of ['append_file', 'rename_path']) {
      const bytes = Buffer.concat([
        hostIo.subarray(0, start),
        Buffer.from(name),
        hostIo.subarray(start + 'write_file'.length),
      ]);
      bytes[section + 1]++;
      bytes[start - 1]++;
      const { code } = readWasmBinary(bytes).main;
      const effects = code.filter(
        ([op, id]) => op === 'host-io' && id === name
      );
      expect(effects.length).toBe(1);
      const next = code.indexOf(effects[0]) + 1;
      expect(code.slice(next, next + 2)).toEqual([['pop'], ['push', 0]]);
    }
  });

  it('rejects integer reinterpretation of text handles and invalid text memory ranges', () => {
    const inputCall = Buffer.from([0x41, 16, 0x41, 9, 0x10, 0, 0x10, 1]);
    const offset = hostIo.indexOf(inputCall);
    expect(offset).toBeGreaterThan(0);
    for (const [position, value, message] of [
      [1, 0x7f, /text_value range is outside exported memory/u],
      [7, 5, /expected integer operands on the instruction stack/u],
      [5, 1, /expected text operands on the instruction stack/u],
    ]) {
      const source = Buffer.from(hostIo);
      source[offset + position] = value;
      if (position !== 5) {
        expect(globalThis.WebAssembly.validate(source)).toBe(true);
      }
      assert.throws(() => readWasmBinary(source), message);
    }

    const invalidHandle = Buffer.from(hostIo);
    const show = invalidHandle.indexOf(Buffer.from([0x42, 0x7d, 0x10, 5]));
    expect(show).toBeGreaterThan(0);
    invalidHandle[show + 3] = 1;
    expect(globalThis.WebAssembly.validate(invalidHandle)).toBe(true);
    assert.throws(
      () => readWasmBinary(invalidHandle),
      /expected text operands on the instruction stack/u
    );
  });
});

describe('WebAssembly binary file handles', () => {
  const octets = Buffer.from(Array.from({ length: 256 }, (_, byte) => byte));
  const empty = Buffer.alloc(0);

  it('preserves arbitrary bytes, handle snapshots and the write result', () => {
    const translator = createTranslator();
    const generated = translator.translateWasm(fileBytes, 'javascript');
    if (translationOnly) {
      return;
    }
    for (const [input, replacement] of [
      [octets, empty],
      [empty, octets],
    ]) {
      const fixture = {
        files: {
          'input.bin': input,
          'replacement.bin': replacement,
          'output.bin': 'stale',
          'snapshot.bin': 'stale',
        },
        written: ['output.bin', 'snapshot.bin'],
      };
      const expected = {
        stdout: '0',
        files: [
          ['output.bin', replacement],
          ['snapshot.bin', input],
        ],
      };
      expect(observeProgram(fileBytes, 'wasm', fixture)).toEqual(expected);
      expect(observeProgram(generated, 'javascript', fixture)).toEqual(
        expected
      );
    }
  });

  it('rejects a file byte handle supplied in place of a path', () => {
    const original = Buffer.from([0x20, 1, 0x20, 0, 0x10, 2, 0x10, 3]);
    const offset = fileBytes.indexOf(original);
    assert.ok(offset > 0);
    const swapped = Buffer.from(fileBytes);
    swapped[offset + 1] = 0;
    swapped[offset + 3] = 1;
    assert.equal(globalThis.WebAssembly.validate(swapped), true);
    assert.throws(
      () => readWasmBinary(swapped),
      /expected text and file bytes/u
    );
    if (!translationOnly) {
      expect(() =>
        observeProgram(swapped, 'wasm', {
          files: { 'input.bin': octets },
        })
      ).toThrow('Invalid WebAssembly text handle');
    }
  });
});

describe('WebAssembly binary integer widths', () => {
  it('lifts both widths of function arguments and results', async () => {
    if (!translationOnly) {
      expect(await runWasm(numericSignatures)).toBe('42\n1099511627789\n');
    }
    const { main, functions } = readWasmBinary(numericSignatures);
    const [narrow, wide] = functions;
    expect([narrow.parameterCount, wide.parameterCount]).toEqual([3, 2]);
    expect(narrow.returns && wide.returns).toBe(true);
    expect(main.code.filter(([operation]) => operation === 'call')).toEqual([
      ['call', wide.name, 2],
      ['call', narrow.name, 3],
      ['call', wide.name, 2],
    ]);
  });

  it('rejects mismatched function argument and result widths', () => {
    for (const [encoding, position, replacement, message] of [
      [
        [0x41, 17, 0x42],
        0,
        0x42,
        'operand types do not match function parameters',
      ],
      [
        [0x60, 3, 0x7f, 0x7e, 0x7f, 1, 0x7f],
        6,
        0x7e,
        'unexpected values on the function stack',
      ],
    ]) {
      const source = Buffer.from(numericSignatures);
      const offset = source.indexOf(Buffer.from(encoding));
      expect(offset).toBeGreaterThan(0);
      source[offset + position] = replacement;
      expect(globalThis.WebAssembly.validate(source)).toBe(false);
      expect(() => readWasmBinary(source)).toThrow(message);
    }
  });

  it('uses numeric comparison results and rejects a different operand width', () => {
    const { main, functions } = readWasmBinary(i32Comparisons);
    expect(functions.map(({ parameterCount }) => parameterCount)).toEqual([
      1, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2,
    ]);
    expect(main.code.slice(0, 5)).toEqual([
      ['push', 0],
      ['call', 'wasm_i32_eqz', 1],
      ['store', 0],
      ['load', 0],
      ['print-integer'],
    ]);
    const body = [0, 0x42, 0, 0x45, 0x1a, 0x0b];
    expect(() => readWasmBinary(moduleWithBody(body))).toThrow(
      'expected i32 integer operands'
    );
  });

  it('lifts both widths of integer output alongside static text', async () => {
    if (!translationOnly) {
      expect(await runWasm(integerWidths)).toBe(
        '0\n-2147483648\n2147483647\n1099511627776\n1099511627776\n17\n-17\ntext\n'
      );
    }
    const { main } = readWasmBinary(integerWidths);
    expect(main.code.slice(0, 4)).toEqual([
      ['push', 0],
      ['store', 0],
      ['push', 0],
      ['store', 1],
    ]);
    expect(
      main.code.filter(
        ([operation, value]) =>
          operation === 'print-text' ||
          (operation === 'push' && Math.abs(value) > 42)
      )
    ).toEqual([
      ['push', -2147483648],
      ['push', 2147483647],
      ['push', 1099511627776],
      ['print-text', 'text'],
    ]);
  });

  it('checks the width of integer host operands and local writes', () => {
    const narrowLoad = integerWidths.indexOf(Buffer.from([0x20, 0, 0x10, 0]));
    expect(narrowLoad).toBeGreaterThan(0);
    const wideCall = Buffer.from(integerWidths);
    wideCall[narrowLoad + 3] = 1;
    expect(() => readWasmBinary(wideCall)).toThrow('expected integer operands');

    const wideLoad = integerWidths.indexOf(Buffer.from([0x20, 1, 0x10, 1]));
    expect(wideLoad).toBeGreaterThan(0);
    const narrowCall = Buffer.from(integerWidths);
    narrowCall[wideLoad + 3] = 0;
    expect(() => readWasmBinary(narrowCall)).toThrow('expected i32 integer');

    for (const [width, opcode] of [
      [0x7e, 0x41],
      [0x7f, 0x42],
    ]) {
      for (const [write, remaining] of [
        [0x21, []],
        [0x22, [0x1a]],
      ]) {
        const body = [1, 1, width, opcode, 0, write, 0, ...remaining, 0x0b];
        expect(() => readWasmBinary(moduleWithBody(body))).toThrow(
          'unsupported reinterpretation of a local value'
        );
      }
    }
  });

  it('uses a collision-free helper for signed i32 wrapping addition', () => {
    const { main, functions } = readWasmBinary(i32Add);
    expect(functions.map(({ name }) => name)).toEqual([
      'wasm_i32_add',
      'wasm_i32_add_private',
    ]);
    const calls = main.code.filter(([instruction]) => instruction === 'call');
    expect(calls.length).toBe(6);
    expect(calls.every(([, name]) => name === 'wasm_i32_add_private')).toBe(
      true
    );
    const invalid = moduleWithBody([0, 0x42, 0, 0x41, 0, 0x6a, 0x1a, 0x0b]);
    assert.throws(
      () => readWasmBinary(invalid),
      /expected i32 integer operands/
    );
  });

  it('uses typed helpers for i32 subtraction, multiplication and bitwise AND', () => {
    const { main, functions } = readWasmBinary(i32Arithmetic);
    expect(functions.slice(1).map(({ name }) => name)).toEqual([
      'wasm_i32_add',
      'wasm_i32_sub',
      'wasm_i32_mul',
      'wasm_i32_and',
    ]);
    expect(
      main.code.filter(
        ([opcode, name]) => opcode === 'call' && name === 'wasm_i32_mul'
      ).length
    ).toBe(7);
    for (const opcode of [0x6b, 0x6c, 0x71]) {
      const body = [0, 0x42, 0, 0x41, 0, opcode, 0x1a, 0x0b];
      expect(() => readWasmBinary(moduleWithBody(body))).toThrow(
        'expected i32 integer operands'
      );
    }
  });
});

describe('WebAssembly linear memory', () => {
  const memory = [5, 3, 1, 0, 1];
  const copy = [0xfc, 10, 0, 0];
  const invalidAccesses = [
    [0x41, 0x7f, 0x28, 2, 0, 0x1a],
    [0x41, 0xfd, 0xff, 3, 0x28, 2, 0, 0x1a],
    [0x41, 4, 0x28, 2, 0xfc, 0xff, 0xff, 0xff, 0x0f, 0x1a],
    [0x41, 0xfd, 0xff, 3, 0x41, 2, 0x36, 2, 0],
    [0x41, 0xff, 0xff, 3, 0x2d, 0, 1, 0x1a],
    [0x41, 0x7f, 0x2d, 0, 0, 0x1a],
    [0x41, 0, 0x41, 0, 0x41, 0x7f, ...copy],
    [0x41, 0, 0x41, 0, 0x41, 0x81, 0x80, 4, ...copy],
    [0x41, 0x81, 0x80, 4, 0x41, 0, 0x41, 0, ...copy],
    [0x41, 0, 0x41, 0x80, 0x80, 4, 0x41, 1, ...copy],
  ];

  it('traps on out-of-bounds memory operations, including unsigned overflow', async () => {
    const translator = createTranslator();
    for (const access of invalidAccesses) {
      const source = moduleWithBody([0, ...access, 0x0b], memory);
      assert.equal(globalThis.WebAssembly.validate(source), true);
      if (!translationOnly) {
        await assert.rejects(runWasm(source), {
          name: 'RuntimeError',
          message: /out of bounds/iu,
        });
      }
      const translated = translator.translateWasm(source, 'javascript');
      if (!translationOnly) {
        const result = spawnSync(process.execPath, ['-'], {
          input: translated,
          encoding: 'utf8',
        });
        assert.equal(result.status, 1);
        assert.match(result.stderr, /Machine trap/u);
        assert.equal(result.stdout, '');
      }
    }
  });

  it('rejects invalid alignment, address operands and memory indices', () => {
    for (const [body, message] of [
      [[0x41, 0, 0x28, 3, 0, 0x1a], 'invalid alignment'],
      [[0x42, 0, 0x28, 2, 0, 0x1a], 'expected i32 integer operands'],
      [[0x41, 0, 0x2d, 1, 0, 0x1a], 'invalid alignment'],
      [[0x42, 0, 0x2d, 0, 0, 0x1a], 'expected i32 integer operands'],
      [[0x41, 0, 0x41, 0, 0x42, 0, ...copy], 'expected i32 integer operands'],
      [[0x41, 0, 0x41, 0, 0x41, 0, 0xfc, 10, 0, 1], 'memory index 0'],
    ]) {
      expect(() =>
        readWasmBinary(moduleWithBody([0, ...body, 0x0b], memory))
      ).toThrow(message);
    }
  });

  it('loads the unsigned final byte with a nonzero immediate offset', async () => {
    const lastWord = [0x41, 0xfc, 0xff, 3]; // i32.const 65532
    const source = moduleWithBody(
      [
        0,
        ...lastWord,
        0x41,
        0x7f,
        0x36,
        2,
        0, // word store of -1
        ...lastWord,
        0x2d,
        0,
        3, // i32.load8_u offset=3
        0x41,
        0xff,
        1,
        0x47,
        0x04,
        0x40,
        0x41,
        0x7f,
        0x2d,
        0,
        0,
        0x1a,
        0x0b, // trap if the result differs from 255
        0x0b,
      ],
      memory
    );
    if (!translationOnly) {
      assert.equal(await runWasm(source), '');
    }
    const translation = createTranslator().translateWasm(source, 'javascript');
    if (!translationOnly) {
      assert.equal(observeProgram(translation, 'javascript', {}).stdout, '');
    }
  });

  it('copies overlapping ranges in both directions and accepts a zero-length copy at the end', async () => {
    const expected = '33620481\n100992003\n67305985\n100992517\n';
    if (!translationOnly) {
      assert.equal(await runWasm(memoryCopy), expected);
    }
    const translator = createTranslator();
    const input = translator.translateWasm(memoryCopy, 'javascript');
    if (!translationOnly) {
      const result = spawnSync(process.execPath, ['-'], {
        input,
        encoding: 'utf8',
      });
      assert.equal(result.status, 0, result.stderr);
      assert.equal(result.stdout, expected);
    }
  });

  it('passes one memory array to private functions alongside mutable globals', async () => {
    const expected = '17\n6\n17\n';
    if (!translationOnly) {
      assert.equal(await runWasm(sharedMemory), expected);
    }
    const { main, functions } = readWasmBinary(sharedMemory);
    expect(main.slotNames.slice(0, 2)).toEqual(['wasm_globals', 'wasm_memory']);
    assert.equal(
      main.code.filter(([operation]) => operation === 'new-array').length,
      2
    );
    const [store] = functions;
    expect(store.parameterCount).toBe(4);
    expect(store.slotNames.slice(0, 5)).toEqual([
      'wasm_local0',
      'wasm_local1',
      'wasm_globals',
      'wasm_memory',
      'wasm_local4',
    ]);
    expect(store.slotTypes.slice(2, 4)).toEqual(['array', 'array']);
    assert.ok(
      main.code.some(
        ([operation, target, count]) =>
          operation === 'call' && target === store.name && count === 4
      )
    );
    const input = createTranslator().translateWasm(sharedMemory, 'javascript');
    if (!translationOnly) {
      const result = spawnSync(process.execPath, ['-'], {
        input,
        encoding: 'utf8',
      });
      assert.equal(result.status, 0, result.stderr);
      assert.equal(result.stdout, expected);
    }
  });
});

describe('WebAssembly structured control', () => {
  it('recovers a signed dispatcher range and preserves a default-zero local', async () => {
    const source = readFileSync(
      new URL(
        '../../examples/programs/binary/wasm-dispatched-range.wasm',
        import.meta.url
      )
    );
    const translator = createTranslator();
    const expected = '3\n1\n0\n';
    if (!translationOnly) {
      expect(await runWasm(source)).toBe(expected);
    }
    const loop = translator
      .toMetaWasm(source)
      .main.statements.find((statement) => statement.kind === 'CountingLoop');
    expect(loop.step.value).toBe(-2);
    const output = translator.translateWasm(source, 'python');
    if (!translationOnly) {
      expect(observeProgram(output, 'python', {}).stdout).toBe(expected);
    }

    const table = source.indexOf(Buffer.from([0x0e, 3, 0, 1, 2, 0]));
    assert.ok(table > 0);
    source[table + 3] = 0;
    expect(globalThis.WebAssembly.validate(source)).toBe(true);
    expect(() => readWasmBinary(source)).toThrow(
      'unsupported dispatcher table target'
    );
  });

  it('lifts nested loops, conditional block exits and single-pass loops', async () => {
    if (!translationOnly) {
      expect(await runWasm(structuredControl)).toBe('1\n2\n-1\n3\n4\n99\n');
    }
    const meta = createTranslator().toMetaWasm(structuredControl);
    const main = meta.main.statements;
    const outer = main.find((statement) => statement.kind === 'While');
    expect(outer.body.statements.some(({ kind }) => kind === 'While')).toBe(
      true
    );
    expect(outer.body.statements.some(({ kind }) => kind === 'If')).toBe(true);
  });

  it('rejects unsupported branches and rejects a non-i32 condition', () => {
    const empty = 0x40;
    const block = 0x02;
    const loop = 0x03;
    const end = 0x0b;
    const zero = [0x41, 0];
    const cases = [
      [
        [block, 0x7f, ...zero, end, 0x1a],
        /empty structured control signatures/,
      ],
      [[loop, empty, ...zero, 0x0d, 0, ...zero, 0x1a, end], /precede its end/],
      [[block, empty, block, empty, ...zero, 0x0d, 1, end, end], /innermost/],
      [[...zero, block, empty, end, 0x1a], /empty operand stack/],
    ];
    for (const [body, message] of cases) {
      const source = moduleWithBody([0, ...body, end]);
      expect(globalThis.WebAssembly.validate(source)).toBe(true);
      assert.throws(() => readWasmBinary(source), message);
    }
    const invalid = moduleWithBody([
      0,
      block,
      empty,
      0x42,
      0,
      0x0d,
      0,
      end,
      end,
    ]);
    assert.throws(
      () => readWasmBinary(invalid),
      /br_if requires an i32 operand/
    );
  });
});

describe('WebAssembly binary', () => {
  it('lifts static UTF-8 output after applying data segments in order', async () => {
    if (!translationOnly) {
      expect(await runWasm(hello)).toBe('Hello world!\n');
    }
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
    if (!translationOnly) {
      expect(await runWasm(unicode)).toBe('éllo world!\n');
    }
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
});

describe('WebAssembly binary globals', () => {
  it('omits storage for an unused mutable global', () => {
    const body = [0, 0x0b];
    const input = moduleWithBody(body, [6, 6, 1, 0x7f, 1, 0x41, 0, 0x0b]);
    expect(globalThis.WebAssembly.validate(input)).toBe(true);
    expect(readWasmBinary(input).main).toEqual(
      readWasmBinary(moduleWithBody(body)).main
    );
  });

  it('lifts private immutable integer globals as their initialized values', () => {
    const body = [0, 0x23, 0, 0x1a, 0x23, 1, 0x1a, 0x0b];
    const section = [
      6, 11, 2, 0x7f, 0, 0x41, 0, 0x0b, 0x7e, 0, 0x42, 0x7f, 0x0b,
    ];
    const input = moduleWithBody(body, section);
    expect(globalThis.WebAssembly.validate(input)).toBe(true);
    expect(readWasmBinary(input).main.code).toEqual([
      ['push', 0],
      ['pop'],
      ['push', -1],
      ['pop'],
      ['return-nothing'],
    ]);
    expect(() =>
      readWasmBinary(moduleWithBody([0, 0x23, 2, 0x1a, 0x0b], section))
    ).toThrow('unknown global index');
  });

  it('shares mutable integer globals across calls without shifting Wasm locals', async () => {
    if (!translationOnly) {
      expect(await runWasm(globals)).toBe('1\n6\n-19\n11\n11\n1099511627776\n');
    }
    const { main, functions } = readWasmBinary(globals);
    expect(main.slotNames[0]).toBe('wasm_globals');
    expect(main.slotTypes[0]).toBe('array');
    const [update, bump] = functions;
    expect(update.slotNames.slice(0, 4)).toEqual([
      'wasm_local0',
      'wasm_local1',
      'wasm_globals',
      'wasm_local3',
    ]);
    expect(bump.slotTypes[0]).toBe('array');
    expect(
      bump.code.some(
        ([opcode, name, count]) =>
          opcode === 'call' && name === update.name && count === 3
      )
    ).toBe(true);
  });

  it('rejects global writes with the wrong width or to immutable globals', () => {
    for (const [encoding, position, replacement, message] of [
      [[0x20, 1, 0x24, 2], 1, 0, 'expected integer operands'],
      [[0x22, 2, 0x24, 0], 3, 1, 'cannot write an immutable global'],
    ]) {
      const source = Buffer.from(globals);
      const offset = source.indexOf(Buffer.from(encoding));
      expect(offset).toBeGreaterThan(0);
      source[offset + position] = replacement;
      expect(globalThis.WebAssembly.validate(source)).toBe(false);
      expect(() => readWasmBinary(source)).toThrow(message);
    }
  });
});

describe('WebAssembly binary program lifting', () => {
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
      [moduleWithBody([1, 1, 0x7d, 0x0b]), /only i32, i64 and f64 locals/],
      [moduleWithBody([0, 0x44, 0, 0x0b]), /truncated f64 constant/],
      [
        moduleWithBody([0, 0x44, 0, 0, 0, 0, 0, 0, 0xf0, 0x7f, 0x1a, 0x0b]),
        /non-finite f64 constant/,
      ],
      [
        moduleWithBody([1, 1, 0x7e, 0x44, ...Array(8).fill(0), 0x21, 0, 0x0b]),
        /unsupported reinterpretation of a local value/,
      ],
      [
        moduleWithBody([0, 0x42, 0, 0x9a, 0x1a, 0x0b]),
        /expected real operands/,
      ],
      [moduleWithBody([1, 0, 0x7e, 0x0b, 0]), /unexpected bytes/],
      [moduleWithBody([0, 0x0f, 0x01, 0x0b]), /instructions after return/],
      [moduleWithBody([0, 0x41, 0, 0x0b]), /unexpected values/],
      [moduleWithBody([0, 0x41, ...Array(5).fill(0x80)]), /signed LEB128/],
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

it('wraps portable i64 operands to signed low words in WebAssembly binaries', async () => {
  const source = readFileSync(
    new URL('../../examples/programs/binary/wasm-wrap.wasm', import.meta.url)
  );
  const stdout =
    '0\n2147483647\n-2147483648\n-1\n0\n-2147483648\n2147483647\n-1\n-1\n1\n';
  if (!translationOnly) {
    assert.equal(await runWasm(source), stdout);
  }
  const report = checkEquivalence(createTranslator(), {
    source,
    from: 'wasm',
    to: 'javascript',
  });
  assert.deepEqual(report.differences, []);
  if (!translationOnly) {
    assertBehavior(observeProgram, report.translation, 'javascript', [
      { stdout },
    ]);
  }
  for (const prefix of [[], [0x41, 0]]) {
    const invalid = moduleWithBody([0, ...prefix, 0xa7, 0x1a, 0x0b]);
    assert.throws(
      () => readWasmBinary(invalid),
      /stack underflow|expected .* operands/u
    );
  }
});

it('lifts integer collection imports and validates map key types', async () => {
  const bytes = readFileSync(
    new URL(
      '../../examples/programs/binary/wasm-collections.wasm',
      import.meta.url
    )
  );
  const stdout = '4294967296\n';
  if (!translationOnly) {
    assert.equal(await runWasm(bytes), stdout);
  }
  const js = createTranslator().translateWasm(bytes, 'javascript');
  if (!translationOnly) {
    assertBehavior(observeProgram, js, 'javascript', [{ stdout }]);
  }

  // A padded LEB encodes 7 in four bytes, leaving an integer key on the stack.
  const invalid = Buffer.from(bytes);
  const start = invalid.indexOf(Uint8Array.of(0x42, 7, 0x10, 9));
  assert.ok(start >= 0);
  invalid.set([0x87, 0x80, 0], start + 1);
  assert.throws(
    () => readWasmBinary(invalid),
    /expected integer and text and integer/
  );
});

it('lifts a guarded early return and checks its result type', async () => {
  const bytes = readFileSync(
    new URL(
      '../../examples/programs/binary/wasm-early-return.wasm',
      import.meta.url
    )
  );
  const stdout = '120\n';
  if (!translationOnly) {
    assert.equal(await runWasm(bytes), stdout);
  }
  const js = createTranslator().translateWasm(bytes, 'javascript');
  if (!translationOnly) {
    assertBehavior(observeProgram, js, 'javascript', [{ stdout }]);
  }

  const invalid = Buffer.from(bytes);
  const start = invalid.indexOf(Uint8Array.of(0x42, 1, 0x0f, 0x0c));
  assert.ok(start >= 0);
  invalid[start] = 0x41; // Return i32 to a function expecting i64.
  assert.throws(() => readWasmBinary(invalid), /unexpected values/);
  invalid[start] = 0x42;
  invalid[start + 3] = 0x01;
  assert.throws(() => readWasmBinary(invalid), /instructions after return/);
});

it('preserves the accumulator during dispatcher division and remainder', async () => {
  const bytes = readFileSync(
    new URL(
      '../../examples/programs/binary/wasm-dispatched-arithmetic.wasm',
      import.meta.url
    )
  );
  const stdout = '18\n';
  if (!translationOnly) {
    assert.equal(await runWasm(bytes), stdout);
  }
  const js = createTranslator().translateWasm(bytes, 'javascript');
  if (!translationOnly) {
    assertBehavior(observeProgram, js, 'javascript', [{ stdout }]);
  }

  // Replace division and addition with a write to the live accumulator.
  const invalid = Buffer.from(bytes);
  const start = invalid.indexOf(Uint8Array.of(0x42, 10, 0x7f, 0x7c));
  assert.ok(start >= 0);
  invalid.set([0x21, 0, 1, 1], start);
  assert.ok(globalThis.WebAssembly.validate(invalid));
  assert.throws(
    () => readWasmBinary(invalid),
    /live operands across dispatcher effects/
  );
});

it('reads forward branches crossing nested blocks without a dispatcher loop', async () => {
  // Assembled with wat2wasm from translated/leap-year/leap-year.wat.
  const bytes = readFileSync(
    new URL(
      '../../examples/programs/binary/wasm-forward-branches.wasm',
      import.meta.url
    )
  );
  const stdout = Array.from({ length: 17 }, (_, i) => {
    const year = 1896 + i;
    return `${year} is ${[1896, 1904, 1908, 1912].includes(year) ? '' : 'not '}a leap year\n`;
  }).join('');
  if (!translationOnly) {
    assert.equal(await runWasm(bytes), stdout);
  }
  const js = createTranslator().translateWasm(bytes, 'javascript');
  if (!translationOnly) {
    assertBehavior(observeProgram, js, 'javascript', [{ stdout }]);
  }
  const invalid = Buffer.from(bytes);
  const at = invalid.indexOf(Uint8Array.of(0x52, 0x0d, 1, 0x0b));
  assert.ok(at >= 0);
  invalid[at + 2] = 5;
  assert.throws(
    () => readWasmBinary(invalid),
    /invalid forward dispatcher branch/
  );
});

const arrayFixtures = {
  'loops-foreach': 'array-literal',
  'reverse-a-string': 'text-array',
  'real-array': 'real-array',
  'temperature-conversion': 'tagged-reals',
};
const arrayRuns = {
  'command-line-arguments': { args: ['one two', '', 'café', '-flag'] },
  'read-a-file-line-by-line': {
    files: { 'input.txt': 'first\n\ncafé\nlast line' },
  },
};
const assemblerReady = translationOnly ? undefined : wabt();
const nativeTasks = new Set([
  ...Object.keys(arrayFixtures),
  ...Object.keys(arrayRuns),
  'associative-array-iteration',
  'bubble-sort',
  'greatest-element-of-a-list',
  'library-member-resolution',
  'linear-search',
  'sieve-of-eratosthenes',
  'sum-and-product-of-an-array',
  'apply-a-callback-to-an-array',
]);
const binaryTranslator = createTranslator();

itNative('requires an i64 for a main result', async () => {
  const mod = (await assemblerReady).parseWat(
    'invalid-status.wat',
    '(module (func (export "main") (result i32) i32.const 7))'
  );
  try {
    assert.throws(
      () => readWasmBinary(mod.toBinary({}).buffer),
      /optional i64 status/u
    );
  } finally {
    mod.destroy();
  }
});

it('reports the C main status and uses guarded command-line arguments', async () => {
  const source = readFileSync(
    new URL(
      '../../examples/programs/library/c-command-line.c',
      import.meta.url
    ),
    'utf8'
  );
  const wat = binaryTranslator.translate(source, 'c', 'wat');
  if (translationOnly) {
    return;
  }
  const mod = (await assemblerReady).parseWat('cli.wat', wat);
  try {
    mod.validate();
    const bytes = mod.toBinary({}).buffer;
    const { main } = readWasmBinary(bytes);
    assert.equal(main.returns, true);
    assert.deepEqual(main.code.slice(-2), [['push', 0], ['return']]);
    for (const [args, status, output] of [
      [[], 7, 'Supply exactly two arguments.\n'],
      [['', 'café'], 0, 'café\n\n'],
      [['left', 'right', 'extra'], 7, 'Supply exactly two arguments.\n'],
    ]) {
      const statuses = [];
      assert.equal(
        await runWasm(bytes, {
          args: ['program', ...args],
          onStatus: (value) => statuses.push(value),
        }),
        output
      );
      assert.deepEqual(statuses, [status]);
    }
  } finally {
    mod.destroy();
  }
});

for (const { task, path, language } of referencePrograms()) {
  it(`reads the assembled ${task} reference back from binary`, async () => {
    const wat = binaryTranslator.translate(
      readFileSync(path, 'utf8'),
      language,
      'wat'
    );
    if (translationOnly) {
      assert.ok(wat);
      return;
    }
    const assembler = await assemblerReady;
    const mod = assembler.parseWat(`${task}.wat`, wat);
    try {
      mod.validate();
      const bytes = Buffer.from(mod.toBinary({}).buffer);
      if (arrayFixtures[task]) {
        assert.deepEqual(bytes, binaryFixture(arrayFixtures[task]));
      }
      const report = checkEquivalence(binaryTranslator, {
        source: bytes,
        from: 'wasm',
        to: 'javascript',
      });
      assert.equal(report.equivalent, true, task);
      if (nativeTasks.has(task)) {
        const run = arrayRuns[task] ?? {};
        assert.deepEqual(
          observeProgram(report.translation, 'javascript', run),
          observeProgram(bytes, 'wasm', run)
        );
      }
    } finally {
      mod.destroy();
    }
  });
}

function binaryFixture(name) {
  return readFileSync(
    new URL(`../../examples/programs/binary/wasm-${name}.wasm`, import.meta.url)
  );
}

it('rejects changed array allocation, indexing and real conversions', () => {
  const allocator = binaryFixture('text-array');
  const increment = allocator.indexOf(Uint8Array.of(0x41, 8, 0x6a, 0xad, 0x0b));
  assert.ok(increment >= 0);
  allocator[increment + 1] = 9;
  assert.throws(
    () => readWasmBinary(allocator),
    /expected the WebAssembly array allocator/
  );
  const index = binaryFixture('array-literal');
  const shift = index.indexOf(Uint8Array.of(0x42, 3, 0x86));
  assert.ok(shift >= 0);
  index[shift + 1] = 2;
  assert.throws(() => readWasmBinary(index), /unsupported opcode 0x86/);
  const real = binaryFixture('packed-reals');
  assert.doesNotThrow(() => readWasmBinary(real));
  const at = real.indexOf(0xbd);
  assert.ok(at >= 0);
  real[at] = 0xbf;
  assert.throws(
    () => readWasmBinary(real),
    /matching WebAssembly real reinterpretation/
  );
});

itNative(
  'keeps integer constants whose final bytes look like a real return',
  async () => {
    // The signed LEB128 for 1981 ends in bd 0f, also reinterpret and return.
    const assembler = await assemblerReady;
    const mod = assembler.parseWat(
      'integer.wat',
      `(module
    (import "env" "print_integer" (func $print (param i64)))
    (func $integer (param i64) (result i64)
      local.get 0 drop i64.const 1981)
    (func (export "main") i64.const 3 call $integer call $print))`
    );
    try {
      mod.validate();
      const bytes = Buffer.from(mod.toBinary({}).buffer);
      const js = binaryTranslator.translateWasm(bytes, 'javascript');
      assert.equal(observeProgram(js, 'javascript', {}).stdout, '1981');
    } finally {
      mod.destroy();
    }
  }
);
