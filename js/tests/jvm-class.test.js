import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'test-anywhere';

import { createTranslator, readJvmClass } from '../src/index.js';

const fixture = readFileSync(
  new URL(
    '../../examples/programs/binary/StackArithmetic.class',
    import.meta.url
  )
);
const stackFrames = readFileSync(
  new URL('../../examples/programs/binary/StackFrames.class', import.meta.url)
);
// The final method attribute contains 35 frame bytes before the class attributes.
const frameTable = stackFrames.length - 2 - 35;

function replaceBytes(original, replacement) {
  const offset = fixture.findIndex((_, index) =>
    original.every((byte, step) => fixture[index + step] === byte)
  );
  expect(offset).toBeGreaterThan(0);
  const modified = new Uint8Array(fixture);
  modified.set(replacement, offset);
  return modified;
}

describe('JVM class files', () => {
  it('lifts bytecode after verifying compressed and full stack map frames', () => {
    expect(
      readJvmClass(stackFrames).main.code.some(
        ([kind]) => kind === 'print-integer'
      )
    ).toBe(true);
    expect(createTranslator().toMetaJvmClass(stackFrames).kind).toBe('Program');

    const sameFrameExtended = Uint8Array.from(stackFrames);
    sameFrameExtended[frameTable + 32] = 251;
    expect(readJvmClass(sameFrameExtended)).toEqual(readJvmClass(stackFrames));
  });

  it('rejects malformed or inconsistent stack map frames', () => {
    for (const [offset, byte, message] of [
      [1, 0xff, 'too many stack map frames'],
      [2, 128, 'reserved stack map frame tag'],
      [4, 4, 'stack map operand stack does not match the incoming frame'],
      [4, 9, 'invalid verification type tag'],
      [8, 2, 'stack map locals do not match the incoming frame'],
      [19, 1, 'stack map frame is not at an instruction boundary'],
      [19, 0x40, 'stack map frame offset is outside the code'],
      [24, 21, 'invalid constant pool reference'],
      [25, 0, 'load before local initialization'],
      [25, 4, 'stack map frame exceeds max_locals or max_stack'],
    ]) {
      const source = Uint8Array.from(stackFrames);
      source[frameTable + offset] = byte;
      assert.throws(() => readJvmClass(source), {
        message: new RegExp(message, 'u'),
      });
    }
  });

  it('lifts methods with checked exception declarations and validates the class reference', () => {
    const source = readFileSync(
      new URL(
        '../../examples/programs/binary/DeclaredExceptions.class',
        import.meta.url
      )
    );
    const translator = createTranslator();
    expect(translator.translateJvmClass(source, 'javascript')).toContain(
      'Ready.'
    );

    // The last method attribute ends with the sole exception class index.
    // Two bytes for the empty class attribute table follow it.
    const invalid = Uint8Array.from(source);
    invalid[invalid.length - 4] = 0xff;
    expect(() => readJvmClass(invalid)).toThrow(
      'invalid constant pool reference'
    );
  });

  it('checks instructions and lifts their arithmetic and output through the ordinary pipeline', () => {
    const { main } = readJvmClass(fixture);
    for (const [operation, value] of [
      ['push', -130],
      ['arithmetic', 'divide'],
      ['arithmetic', 'remainder'],
      ['print-text', 'Café 😀 '],
    ]) {
      expect(
        main.code.some(
          ([kind, argument]) => kind === operation && argument === value
        )
      ).toBe(true);
    }
    const translator = createTranslator();
    expect(translator.toMetaJvmClass(fixture).kind).toBe('Program');
    const javascript = translator.translateJvmClass(fixture, 'javascript');
    expect(javascript).toContain('Math.trunc(');
    expect(javascript).toContain('Café 😀 ');
  });

  it('rejects unsupported versions, invalid stack types, overflow and truncated bytes', () => {
    const invalidVersion = new Uint8Array(fixture);
    invalidVersion[7] = 66;
    const invalid = [
      [invalidVersion, /unsupported class file version 66.0/u],
      [fixture.subarray(0, -1), /truncated field/u],
      [
        replaceBytes([0x11, 0xff, 0x7e, 0x3c], [0xff]),
        /unsupported opcode 0xff/u,
      ],
      [
        replaceBytes([0x11, 0xff, 0x7e, 0x3c], [0x75]),
        /expected long on the instruction stack/u,
      ],
      [
        replaceBytes([3, 0, 0, 0x9c, 0x40], [3, 0x80, 0, 0, 1]),
        /exceeds the portable signed range/u,
      ],
      [
        replaceBytes([0xc3, 0xa9, 0x20, 0xed], [0xc0, 0x80]),
        /printed string contains an unsupported control character/u,
      ],
    ];
    for (const [source, message] of invalid) {
      expect(() => readJvmClass(source)).toThrow(message);
    }
  });
});
