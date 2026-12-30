import { translationOnly } from './translation-only.js';
import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'test-anywhere';

import {
  checkEquivalence,
  createTranslator,
  readJvmClass,
} from '../src/index.js';
import { meaningDifference } from '../src/meta/tree.js';
import fizzBuzz from '../../examples/rosetta/563.json' with { type: 'json' };

const fixture = readFileSync(
  new URL(
    '../../examples/programs/binary/StackArithmetic.class',
    import.meta.url
  )
);
const stackFrames = readFileSync(
  new URL('../../examples/programs/binary/StackFrames.class', import.meta.url)
);
const primitiveArrays = readFileSync(
  new URL(
    '../../examples/programs/binary/PrimitiveArrays.class',
    import.meta.url
  )
);
const localIncrement = readFileSync(
  new URL(
    '../../examples/programs/binary/LocalIncrement.class',
    import.meta.url
  )
);
const privateCalls = readFileSync(
  new URL('../../examples/programs/binary/PrivateCalls.class', import.meta.url)
);
const stringBuilders = readFileSync(
  new URL(
    '../../examples/programs/binary/StringBuilders.class',
    import.meta.url
  )
);
const fileBytes = readFileSync(
  new URL('../../examples/programs/binary/JvmFileBytes.class', import.meta.url)
);
const realArithmetic = readFileSync(
  new URL(
    '../../examples/programs/binary/RealArithmetic.class',
    import.meta.url
  )
);
// The final method attribute contains 35 frame bytes before the class attributes.
const frameTable = stackFrames.length - 2 - 35;

function replaceBytes(original, replacement, source = fixture) {
  const offset = source.findIndex((_, index) =>
    original.every((byte, step) => source[index + step] === byte)
  );
  expect(offset).toBeGreaterThan(0);
  const modified = new Uint8Array(source);
  modified.set(replacement, offset);
  return modified;
}

it('lifts a javac post-test loop with a backward conditional branch', () => {
  const source = readFileSync(
    new URL('../../examples/rosetta/loops-do-while/Main.class', import.meta.url)
  );
  const translator = createTranslator();
  expect(
    checkEquivalence(translator, {
      source,
      from: 'jvm-class',
      to: 'javascript',
    }).differences
  ).toEqual([]);

  const insideIncrement = replaceBytes(
    [0x70, 0x9a, 0xff, 0xf2],
    [0x70, 0x9a, 0xff, 0xf3],
    source
  );
  expect(() => readJvmClass(insideIncrement)).toThrow(
    'outside the enclosing forward region'
  );
});

it('joins nested javac branches at the same forward exit', () => {
  const source = readFileSync(
    new URL('../../examples/rosetta/fizzbuzz/Main.class', import.meta.url)
  );
  expect(source.toString('base64')).toBe(fizzBuzz.binaries['jvm-class'][0]);
  const machine = readJvmClass(source);
  expect(
    machine.main.code.filter(
      ([kind, name]) => kind === 'arithmetic' && name === 'remainder'
    ).length
  ).toBe(3);
  const translator = createTranslator();
  expect(
    checkEquivalence(translator, {
      source,
      from: 'jvm-class',
      to: 'javascript',
    }).differences
  ).toEqual([]);

  // Redirect one inner jump from the common join to the loop exit.
  const otherExit = replaceBytes([0xa7, 0, 38, 0xb2], [0xa7, 0, 45], source);
  expect(() => readJvmClass(otherExit)).toThrow(
    'outside the enclosing forward region'
  );
});

it('lifts JVM scalar indexing with signed integer conversions in a loop', () => {
  const source = readFileSync(
    new URL(
      '../../examples/rosetta/palindrome/Palindrome.class',
      import.meta.url
    )
  );
  const machine = readJvmClass(source);
  expect(machine.main.code.filter(([kind]) => kind === 'host-io')).toEqual([
    ['host-io', 'read_line'],
    ['host-io', 'text_scalar_length'],
    ['host-io', 'text_scalar_at'],
    ['host-io', 'text_scalar_at'],
    ['host-io', 'text_scalar_compare'],
  ]);
  expect(
    checkEquivalence(createTranslator(), {
      source,
      from: 'jvm-class',
      to: 'javascript',
    }).differences
  ).toEqual([]);
});

describe('JVM double arithmetic', () => {
  it('lifts double literals, arithmetic, and category 2 method slots', () => {
    const machine = readJvmClass(realArithmetic);
    const blend = machine.functions.find(({ name }) => name === 'jvm_method1');
    expect(blend.slotTypes.slice(0, 3)).toEqual(['real', 'integer', 'real']);
    expect(blend.returnType).toBe('real');
    expect(
      machine.main.code.filter(([kind]) => kind === 'print-real').length
    ).toBe(3);
    const translator = createTranslator();
    for (const to of ['javascript', 'python']) {
      expect(
        checkEquivalence(translator, {
          source: realArithmetic,
          from: 'jvm-class',
          to,
        }).differences
      ).toEqual([]);
    }
  });

  it('rejects a nonfinite double literal and a load from the second slot', () => {
    const threePointSevenFive = [6, 0x40, 0x0e, 0, 0, 0, 0, 0, 0];
    const infinite = replaceBytes(
      threePointSevenFive,
      [6, 0x7f, 0xf0],
      realArithmetic
    );
    expect(() => readJvmClass(infinite)).toThrow(
      'double literal is outside the portable subset'
    );
    const middle = replaceBytes(
      [0x26, 0x29, 0x67, 0x39, 5],
      [0x27],
      realArithmetic
    );
    expect(() => readJvmClass(middle)).toThrow('invalid or retyped local slot');
  });
});

it('lifts Jasmin long output with a version 46 header', () => {
  const source = readFileSync(
    new URL(
      '../../examples/programs/binary/JasminLongOutput.class',
      import.meta.url
    )
  );
  expect(source.readUInt16BE(6)).toBe(46);
  const translator = createTranslator();
  const javascript = translator.translateJvmClass(source, 'javascript');
  expect(
    meaningDifference(
      translator.toMetaJvmClass(source),
      translator.toMeta(javascript, 'javascript')
    )
  ).toBe(undefined);
  if (!translationOnly) {
    expect(
      execFileSync(process.execPath, ['-'], {
        input: javascript,
        encoding: 'utf8',
      })
    ).toBe('-17\n');
  }

  const smallStack = replaceBytes([0, 4, 0, 1, 0, 0, 0, 12], [0, 3], source);
  expect(() => readJvmClass(smallStack)).toThrow(
    'instruction stack exceeds max_stack'
  );
  const intInstead = replaceBytes(
    [0, 0, 0, 12, 0x14],
    [0, 0, 0, 12, 0x11, 0xff, 0xef],
    source
  );
  expect(() => readJvmClass(intInstead)).toThrow(
    'expected long on the instruction stack'
  );
});

it('preserves known JVM long arithmetic within the portable integer range', () => {
  const source = readFileSync(
    new URL(
      '../../examples/programs/binary/JasminSafeLongOperations.class',
      import.meta.url
    )
  );
  const translator = createTranslator();
  const javascript = translator.translateJvmClass(source, 'javascript');
  expect(
    meaningDifference(
      translator.toMetaJvmClass(source),
      translator.toMeta(javascript, 'javascript')
    )
  ).toBe(undefined);
  if (!translationOnly) {
    expect(
      execFileSync(process.execPath, ['-'], {
        input: javascript,
        encoding: 'utf8',
      })
    ).toBe(
      '9007199254740991\n-9007199254740991\n9000000000000000\n-3002399751580330\n-1\n'
    );
  }

  const longConstant = (value) => {
    const bytes = Buffer.alloc(9);
    bytes[0] = 5;
    bytes.writeBigInt64BE(value, 1);
    return bytes;
  };
  for (const value of [9007199254740990n, 3000000n]) {
    const tooLarge = replaceBytes(
      longConstant(value),
      longConstant(9007199254740991n),
      source
    );
    expect(() => readJvmClass(tooLarge)).toThrow(
      'integer result exceeds the portable signed range'
    );
  }
});

it('preserves long comparisons used directly by JVM branches', () => {
  const source = readFileSync(
    new URL(
      '../../examples/programs/binary/LongBranches.class',
      import.meta.url
    )
  );
  const translator = createTranslator();
  const javascript = translator.translateJvmClass(source, 'javascript');
  expect(
    meaningDifference(
      translator.toMetaJvmClass(source),
      translator.toMeta(javascript, 'javascript')
    )
  ).toBe(undefined);
  if (!translationOnly) {
    expect(
      execFileSync(process.execPath, ['-'], {
        input: javascript,
        encoding: 'utf8',
      })
    ).toBe('-17\n4\n2\n');
  }

  const branch = [0x1f, 0x21, 0x94, 0x9c];
  const rawResult = replaceBytes(branch, [0x1f, 0x21, 0x94, 0x57], source);
  expect(() => readJvmClass(rawResult)).toThrow(
    'lcmp requires an immediate comparison with zero'
  );
  const wrongOperand = replaceBytes(branch, [0x1f, 0x03], source);
  expect(() => readJvmClass(wrongOperand)).toThrow(
    'expected long on the instruction stack'
  );
});

it('infers matching local types for pre-tested loops in version 46 classes', () => {
  const source = readFileSync(
    new URL(
      '../../examples/programs/binary/JasminIntegerLoops.class',
      import.meta.url
    )
  );
  const translator = createTranslator();
  const javascript = translator.translateJvmClass(source, 'javascript');
  expect(
    meaningDifference(
      translator.toMetaJvmClass(source),
      translator.toMeta(javascript, 'javascript')
    )
  ).toBe(undefined);
  if (!translationOnly) {
    expect(
      execFileSync(process.execPath, ['-'], {
        input: javascript,
        encoding: 'utf8',
      })
    ).toBe('3\n4\n1\n2\n');
  }

  const modern = Uint8Array.from(source);
  modern[7] = 52;
  expect(() => readJvmClass(modern)).toThrow(
    'loop must stay in its region and have a stack map'
  );
  const uninitialized = replaceBytes([0x1b, 0x03, 0xa1], [0x1d], source);
  expect(() => readJvmClass(uninitialized)).toThrow(
    'load before local initialization'
  );
});

it('retains the value of an unwritten JVM long local across loop iterations', () => {
  const source = readFileSync(
    new URL(
      '../../examples/programs/binary/JasminLoopInvariant.class',
      import.meta.url
    )
  );
  const translator = createTranslator();
  const javascript = translator.translateJvmClass(source, 'javascript');
  expect(
    meaningDifference(
      translator.toMetaJvmClass(source),
      translator.toMeta(javascript, 'javascript')
    )
  ).toBe(undefined);
  if (!translationOnly) {
    expect(
      execFileSync(process.execPath, ['-'], {
        input: javascript,
        encoding: 'utf8',
      })
    ).toBe('4000000001\n4000000001\n');
  }

  const changed = replaceBytes([0x84, 1, 0], [0x09, 0x37, 2], source);
  expect(() => readJvmClass(changed)).toThrow(
    'arithmetic with variable integers is unsupported'
  );
});

it('lifts private signed long ranges from legacy JVM classes', () => {
  const source = readFileSync(
    new URL(
      '../../examples/programs/binary/JasminLongRanges.class',
      import.meta.url
    )
  );
  const translator = createTranslator();
  const meta = translator.toMetaJvmClass(source);
  const python = translator.translateJvmClass(source, 'python');
  expect([...python.matchAll(/ in range\(/gu)].length).toBe(3);
  expect(meaningDifference(meta, translator.toMeta(python, 'python'))).toBe(
    undefined
  );
  const javascript = translator.translateJvmClass(source, 'javascript');
  expect(
    meaningDifference(meta, translator.toMeta(javascript, 'javascript'))
  ).toBe(undefined);
  if (!translationOnly) {
    expect(
      execFileSync(process.execPath, ['-'], {
        input: javascript,
        encoding: 'utf8',
      })
    ).toBe('7\n5\n3\n1\n-3\n0\n9007199254740990\n');
  }

  const reversedGuard = replaceBytes([0x94, 0x9e, 0, 21], [0x94, 0x9c], source);
  const cursorRead = replaceBytes([0x21, 0xb6, 0, 26], [0x1f], source);
  for (const invalid of [reversedGuard, cursorRead]) {
    expect(() => readJvmClass(invalid)).toThrow(
      'arithmetic with variable integers is unsupported'
    );
  }
  const overflow = replaceBytes(
    [0x16, 11, 0x14, 0, 21, 0x61],
    [0x16, 11, 0x14, 0, 14],
    source
  );
  expect(() => readJvmClass(overflow)).toThrow(
    'integer result exceeds the portable signed range'
  );
});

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

  it('lifts primitive arrays with zero fill, aliasing and ordered mutation', () => {
    const { main } = readJvmClass(primitiveArrays);
    expect(main.code.filter(([kind]) => kind === 'new-array').length).toBe(3);
    expect(main.code.some(([kind]) => kind === 'store-element')).toBe(true);
    expect(main.code.some(([kind]) => kind === 'load-element')).toBe(true);
    expect(main.code.some(([kind]) => kind === 'array-length')).toBe(true);
    const translator = createTranslator();
    const meta = translator.toMetaJvmClass(primitiveArrays);
    const text = translator.translateJvmClass(primitiveArrays, 'javascript');
    expect(meaningDifference(meta, translator.toMeta(text, 'javascript'))).toBe(
      undefined
    );
  });

  it('diagnoses unsupported array types, negative lengths and invalid element accesses', () => {
    const allocation = [0x07, 0xbc, 0x0a, 0x4c];
    for (const [original, replacement, message] of [
      [allocation, [0x07, 0xbc, 8], 'unsupported primitive array type 8'],
      [allocation, [0x02], 'negative array length'],
      [allocation, [0x04], 'array index is outside the supported bounds'],
      [
        [0x2b, 0x03, 0x2e],
        [0x2b, 0x03, 0x33],
        'array element opcode does not match',
      ],
    ]) {
      const source = replaceBytes(original, replacement, primitiveArrays);
      expect(() => readJvmClass(source)).toThrow(message);
    }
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

  it('rejects unsupported versions, invalid types, long constants and truncated bytes', () => {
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
        replaceBytes(
          [5, 0, 0, 0, 0, 0, 0, 0, 17],
          [5, 0, 0x20, 0, 0, 0, 0, 0, 0]
        ),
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

describe('JVM byte file operations', () => {
  it('lifts default NIO calls in order and lets the write return its path', () => {
    const calls = readJvmClass(fileBytes)
      .main.code.filter(([kind]) => kind === 'host-io')
      .map(([, name]) => name);
    expect(calls).toEqual([
      'read_file_bytes',
      'write_file_bytes',
      'read_file_bytes',
      'write_file_bytes',
      'write_file_bytes',
      'read_file_bytes',
      'write_file_bytes',
    ]);
    const translator = createTranslator();
    const meta = translator.toMetaJvmClass(fileBytes);
    for (const language of ['javascript', 'typescript', 'python', 'rust']) {
      const source = translator.translateJvmClass(fileBytes, language);
      expect(meaningDifference(meta, translator.toMeta(source, language))).toBe(
        undefined
      );
    }
  });

  it('rejects unsupported file call names, varargs and normalized paths', () => {
    for (const [original, replacement, message] of [
      [[0x03, 0xbd], [0x04], 'expected an empty JVM file varargs array'],
      [
        Buffer.from('readAllBytes'),
        Buffer.from('readAllBytez'),
        'unsupported static method',
      ],
      [
        Buffer.from('input.bin'),
        Buffer.from('input//in'),
        'expected a portable literal JVM file path',
      ],
    ]) {
      const source = replaceBytes(original, replacement, fileBytes);
      expect(() => readJvmClass(source)).toThrow(message);
    }
  });
});

describe('JVM static methods', () => {
  it('resolves same-class static calls independently of method visibility', () => {
    const flags = (access) =>
      replaceBytes(
        [0, 10, 0, 0x13, 0, 0x14],
        [0, access, 0, 0x13, 0, 0x14],
        privateCalls
      );
    const expected = readJvmClass(privateCalls);
    for (const access of [8, 9, 12]) {
      assert.deepEqual(readJvmClass(flags(access)), expected);
    }
    for (const access of [1, 11, 0x29]) {
      assert.throws(
        () => readJvmClass(flags(access)),
        /unsupported or duplicate method/u
      );
    }
  });

  it('lifts typed calls, including overloads and two-slot parameters', () => {
    const { main, functions } = readJvmClass(privateCalls);
    expect(main.code.filter(([kind]) => kind === 'call').slice(0, 3)).toEqual([
      ['call', 'jvm_method2', 3],
      ['call', 'jvm_method3', 1],
      ['call', 'jvm_method5', 1],
    ]);
    expect(
      functions.find(({ name }) => name === 'jvm_method4').returnType
    ).toBe('text');
    const translator = createTranslator();
    const meta = translator.toMetaJvmClass(privateCalls);
    for (const language of ['javascript', 'python']) {
      const source = translator.translateJvmClass(privateCalls, language);
      expect(meaningDifference(meta, translator.toMeta(source, language))).toBe(
        undefined
      );
    }
  });

  it('rejects a return opcode and invocation operands inconsistent with their descriptors', () => {
    const wrongReturn = replaceBytes([0x2c, 0xb0], [0x2c, 0xac], privateCalls);
    const wrongArgument = replaceBytes(
      [0xb8, 0, 0x1d, 0xb8, 0, 0x21],
      [0xb8, 0, 0x1d, 0xb8, 0, 0x0f],
      privateCalls
    );
    expect(() => readJvmClass(wrongReturn)).toThrow('return does not match');
    expect(() => readJvmClass(wrongArgument)).toThrow(
      'expected int on the instruction stack'
    );
  });
});

describe('JVM early method returns', () => {
  const source = readFileSync(
    new URL(
      '../../examples/programs/binary/EarlyReturns.class',
      import.meta.url
    )
  );

  it('lifts conditional void, int, long and text returns', () => {
    const counts = readJvmClass(source)
      .functions.map(
        ({ code }) =>
          code.filter(
            ([kind]) => kind === 'return' || kind === 'return-nothing'
          ).length
      )
      .sort();
    expect(counts).toEqual([2, 2, 2, 3]);
    const translator = createTranslator();
    const meta = translator.toMetaJvmClass(source);
    for (const language of ['javascript', 'python']) {
      const written = translator.translateJvmClass(source, language);
      expect(
        meaningDifference(meta, translator.toMeta(written, language))
      ).toBeUndefined();
    }
  });

  it('validates early returns against the descriptor and operand stack', () => {
    const negative = [0x9c, 0, 5, 0x02, 0xac];
    for (const [original, replacement, message] of [
      [negative, [0x9c, 0, 5, 0x02, 0xb1], 'return does not match'],
      [
        negative,
        [0x9c, 0, 5, 0xac, 0xac],
        'return must end the current region',
      ],
      [
        [0x14, 0, 23, 0xad],
        [0x11, 0xff, 0xc0, 0xad],
        'expected long on the instruction stack',
      ],
    ]) {
      assert.throws(
        () => readJvmClass(replaceBytes(original, replacement, source)),
        (error) => error.message.includes(message)
      );
    }
  });
});

describe('JVM text builders', () => {
  it('lifts independent objects, aliases, nested appends and text snapshots', () => {
    const { main } = readJvmClass(stringBuilders);
    expect(main.code.filter(([kind]) => kind === 'host-io')).toEqual(
      Array.from({ length: 5 }, () => ['host-io', 'join_text'])
    );
    expect(
      main.slotNames.filter((name) => name.startsWith('jvm_builder')).length
    ).toBe(2);
  });

  it('rejects invalid object classes, incomplete construction and mismatched calls', () => {
    const allocation = [0xbb, 0, 7, 0x59, 0xb7, 0, 9];
    for (const [original, replacement, message] of [
      [allocation, [0xbb, 0, 2], 'unsupported object allocation'],
      [allocation, [0xbb, 0, 7, 0x57], 'requires immediate construction'],
      [
        [0x2b, 0xb6, 0, 16],
        [0x2b, 0xb6, 0, 28],
        'expected text on the instruction stack',
      ],
    ]) {
      const source = replaceBytes(original, replacement, stringBuilders);
      expect(() => readJvmClass(source)).toThrow(message);
    }
  });
});

describe('JVM local increments', () => {
  it('lifts narrow and wide increments with signed 32-bit wraparound', () => {
    const { main, functions } = readJvmClass(localIncrement);
    expect(functions.map(({ name }) => name)).toEqual(['jvm_i32_add']);
    expect(main.code.filter(([kind]) => kind === 'call').length).toBe(6);
    const translator = createTranslator();
    const meta = translator.toMetaJvmClass(localIncrement);
    for (const language of ['javascript', 'python']) {
      const source = translator.translateJvmClass(localIncrement, language);
      expect(meaningDifference(meta, translator.toMeta(source, language))).toBe(
        undefined
      );
    }
  });

  it('rejects invalid local operands and unsupported wide instructions', () => {
    const invalid = [
      [[0x84, 0x01, 0x01], [0x84, 0x00], 'initialized int local'],
      [[0x84, 0x01, 0x01], [0x84, 0xff], 'initialized int local'],
      [[0xc4, 0x84, 0, 1, 0x7f, 0xff], [0xc4, 0x15], 'wide prefix'],
      [
        [0xc4, 0x84, 0, 1, 0x7f, 0xff],
        [0xc4, 0x84, 1, 1],
        'initialized int local',
      ],
    ];
    for (const [original, replacement, message] of invalid) {
      const source = replaceBytes(original, replacement, localIncrement);
      expect(() => readJvmClass(source)).toThrow(message);
    }
  });
});

describe('JVM integer branches', () => {
  const branches = readFileSync(
    new URL(
      '../../examples/programs/binary/IntegerBranches.class',
      import.meta.url
    )
  );

  it('lifts forward branches and joins initialized locals after either arm', () => {
    const { main } = readJvmClass(branches);
    expect(main.code.filter(([kind]) => kind === 'compare-jump').length).toBe(
      4
    );
    expect(main.code.slice(0, 2)).toEqual([
      ['push', 0],
      ['store', 2],
    ]);
    const translator = createTranslator();
    const meta = translator.toMetaJvmClass(branches);
    for (const language of ['javascript', 'python']) {
      const source = translator.translateJvmClass(branches, language);
      expect(meaningDifference(meta, translator.toMeta(source, language))).toBe(
        undefined
      );
    }
  });

  it('rejects branches outside their region or without matching stack maps', () => {
    const firstBranch = [0x9b, 0, 8];
    for (const [replacement, message] of [
      [[0x9b, 0, 9], 'branch target has no stack map frame'],
      [[0x9b, 0xff, 0xff], 'branch outside the enclosing forward region'],
      [[0x9b, 0x7f, 0xff], 'branch outside the enclosing forward region'],
    ]) {
      const source = replaceBytes(firstBranch, replacement, branches);
      expect(() => readJvmClass(source)).toThrow(message);
    }
  });
});

describe('JVM pre-tested loops', () => {
  it('lifts nested backedges, loop-carried locals and an untaken body', () => {
    const bytes = readFileSync(
      new URL(
        '../../examples/programs/binary/IntegerLoops.class',
        import.meta.url
      )
    );
    const { main } = readJvmClass(bytes);
    expect(
      main.code.filter(
        ([kind, label]) => kind === 'label' && label.startsWith('jvm_loop_top')
      ).length
    ).toBe(3);
    const translator = createTranslator();
    const meta = translator.toMetaJvmClass(bytes);
    for (const language of ['javascript', 'python']) {
      const source = translator.translateJvmClass(bytes, language);
      expect(meaningDifference(meta, translator.toMeta(source, language))).toBe(
        undefined
      );
    }
  });
});

describe('JVM signed integer arithmetic', () => {
  it('writes a signed division with a safe constant divisor to C', () => {
    const translator = createTranslator();
    assert.doesNotThrow(() => translator.translateJvmClass(fixture, 'c'));
  });

  for (const [fixtureName, expected, status] of [
    [
      'IntegerQuotients',
      '4\n-4\n-4\n4\n0\n-2147483648\n-2147483648\n-2147483647\n',
      0,
    ],
    ['IntegerDivideByZero', 'before division\n', 1],
  ]) {
    it(`preserves ${fixtureName} across binary read-back and execution`, () => {
      const bytes = readFileSync(
        new URL(
          `../../examples/programs/binary/${fixtureName}.class`,
          import.meta.url
        )
      );
      const translator = createTranslator();
      const source = translator.translateJvmClass(bytes, 'javascript');
      const equivalence = checkEquivalence(translator, {
        source: bytes,
        from: 'jvm-class',
        to: 'javascript',
        translation: source,
      });
      expect(equivalence.differences).toEqual([]);
      if (translationOnly) {
        return;
      }
      const result = spawnSync(process.execPath, ['-'], {
        input: source,
        encoding: 'utf8',
      });
      expect(result.status).toBe(status);
      expect(result.stdout).toBe(expected);
    });
  }

  it('lifts variable products with exactly the JVM low 32 bits', () => {
    const bytes = readFileSync(
      new URL(
        '../../examples/programs/binary/IntegerProducts.class',
        import.meta.url
      )
    );
    const machine = readJvmClass(bytes);
    const product = machine.functions.find(
      ({ name }) => name === 'jvm_method1'
    );
    expect(
      product.code.some(
        ([op, name, arity]) =>
          op === 'call' && name === 'jvm_i32_multiply' && arity === 2
      )
    ).toBe(true);
    const translator = createTranslator();
    const source = translator.translateJvmClass(bytes, 'javascript');
    expect(
      checkEquivalence(translator, {
        source: bytes,
        from: 'jvm-class',
        to: 'javascript',
        translation: source,
      }).differences
    ).toEqual([]);
    if (translationOnly) {
      return;
    }
    const actual = execFileSync(process.execPath, ['-'], {
      input: source,
      encoding: 'utf8',
    });
    expect(actual).toBe('-2147483648\n1\n0\n-2\n-63\n-51\n');
  });

  it('lifts wrapping addition and subtraction even for loop-carried operands', () => {
    const bytes = readFileSync(
      new URL(
        '../../examples/programs/binary/IntegerWrap.class',
        import.meta.url
      )
    );
    const { main, functions } = readJvmClass(bytes);
    expect(functions.map(({ name }) => name)).toEqual([
      'jvm_i32_add',
      'jvm_i32_subtract',
    ]);
    expect(
      main.code.filter(
        ([kind, name]) => kind === 'call' && name === 'jvm_i32_subtract'
      ).length
    ).toBe(3);
    const translator = createTranslator();
    const meta = translator.toMetaJvmClass(bytes);
    for (const language of ['javascript', 'python']) {
      const source = translator.translateJvmClass(bytes, language);
      expect(meaningDifference(meta, translator.toMeta(source, language))).toBe(
        undefined
      );
    }
  });

  it('negates a variable JVM integer with signed 32-bit wraparound', () => {
    const bytes = readFileSync(
      new URL(
        '../../examples/programs/binary/IntegerNegate.class',
        import.meta.url
      )
    );
    const translator = createTranslator();
    const source = translator.translateJvmClass(bytes, 'javascript');
    expect(
      checkEquivalence(translator, {
        source: bytes,
        from: 'jvm-class',
        to: 'javascript',
        translation: source,
      }).differences
    ).toEqual([]);
    if (translationOnly) {
      return;
    }
    expect(
      execFileSync(process.execPath, ['-'], { input: source, encoding: 'utf8' })
    ).toBe('-2147483648\n-2147483647\n17\n0\n');
  });
});

describe('JVM array bounds', () => {
  it('uses the passed double array and traps an index outside its runtime length', () => {
    const bytes = readFileSync(
      new URL(
        '../../examples/rosetta/sum-of-squares/Main.class',
        import.meta.url
      )
    );
    const { main, functions } = readJvmClass(bytes);
    const norm = functions.find(({ name }) => name === 'jvm_method1');
    expect(norm.slotTypes[0]).toBe('array<real>');
    expect(norm.code.some(([op]) => op === 'load-real-element')).toBe(true);
    expect(
      norm.code.some(
        ([op, name, arity]) =>
          op === 'call' && name === 'jvm_array_index' && arity === 2
      )
    ).toBe(true);
    expect(main.code.some(([op]) => op === 'store-real-element')).toBe(true);

    // Replace the loop index on daload with bipush 99, preserving the frame.
    const beyond = replaceBytes(
      [0x2d, 0x15, 5, 0x31],
      [0x2d, 0x10, 99, 0x31],
      bytes
    );
    const translator = createTranslator();
    const input = translator.translateJvmClass(beyond, 'javascript');
    if (translationOnly) {
      return;
    }
    const result = spawnSync(process.execPath, ['-'], {
      input,
      encoding: 'utf8',
    });
    expect(result.stdout).toBe('0\n');
    expect(result.status).toBe(1);
  });

  it('checks loop-carried array indices before loading or storing', () => {
    const bytes = readFileSync(
      new URL(
        '../../examples/programs/binary/ArrayBounds.class',
        import.meta.url
      )
    );
    const { main, functions } = readJvmClass(bytes);
    expect(
      main.code.filter(
        ([op, name, arity]) =>
          op === 'call' && name === 'jvm_array_index' && arity === 2
      ).length
    ).toBe(2);
    const bounds = functions.find(({ name }) => name === 'jvm_array_index');
    expect(bounds.code.filter(([kind]) => kind === 'trap').length).toBe(2);
    const translator = createTranslator();
    const meta = translator.toMetaJvmClass(bytes);
    for (const language of ['javascript', 'python']) {
      const source = translator.translateJvmClass(bytes, language);
      expect(meaningDifference(meta, translator.toMeta(source, language))).toBe(
        undefined
      );
    }
  });
});

describe('JVM conditional stack values', () => {
  const bytes = readFileSync(
    new URL(
      '../../examples/programs/binary/BranchValues.class',
      import.meta.url
    )
  );

  it('keeps array addresses and output receivers under a selected integer', () => {
    const { main } = readJvmClass(bytes);
    expect(
      main.slotNames.filter((name) => name.startsWith('jvm_branch_value'))
        .length
    ).toBe(5);
    const translator = createTranslator();
    for (const language of ['javascript', 'python']) {
      expect(
        checkEquivalence(translator, {
          source: bytes,
          from: 'jvm-class',
          to: language,
        }).differences
      ).toEqual([]);
    }
  });

  it('verifies the type of the conditional result at the join', () => {
    const frame = [0xff, 0, 0, 0, 2, 7, 0, 25, 7, 0, 27, 0, 3, 7, 0, 27, 1, 1];
    const invalid = replaceBytes(frame, [...frame.slice(0, -1), 2], bytes);
    expect(() => readJvmClass(invalid)).toThrow(
      'stack map operand stack does not match the incoming frame'
    );
  });
});

it('joins the last conditional of a javac loop at its backward goto', () => {
  const task = JSON.parse(
    readFileSync(new URL('../../examples/rosetta/13490.json', import.meta.url))
  );
  const source = readFileSync(
    new URL('../../examples/rosetta/integer-search/Main.class', import.meta.url)
  );
  expect(source.toString('base64')).toBe(task.binaries['jvm-class'][0]);
  const translator = createTranslator();
  const js = translator.translateJvmClass(source, 'javascript');
  if (!translationOnly) {
    expect(
      execFileSync(process.execPath, ['-'], { input: js, encoding: 'utf8' })
    ).toBe(task.runs[0].stdout);
  }
  const inside = replaceBytes([0xa0, 0xff, 0xd7], [0xa0, 0xff, 0xd8], source);
  expect(() => readJvmClass(inside)).toThrow(
    'outside the enclosing forward region'
  );
});

it('merges nested branches threaded through the same javac loop header', () => {
  const source = readFileSync(
    new URL(
      '../../examples/rosetta/integer-search/Harshad.class',
      import.meta.url
    )
  );
  const js = createTranslator().translateJvmClass(source, 'javascript');
  if (!translationOnly) {
    expect(
      execFileSync(process.execPath, ['-'], { input: js, encoding: 'utf8' })
    ).toBe(
      [
        1,
        2,
        3,
        4,
        5,
        6,
        7,
        8,
        9,
        10,
        12,
        18,
        20,
        21,
        24,
        27,
        30,
        36,
        40,
        42,
        1002,
        '',
      ].join('\n')
    );
  }
  const wrongHeader = replaceBytes(
    [0xa0, 0xff, 0xc2],
    [0xa0, 0xff, 0xcf],
    source
  );
  expect(() => readJvmClass(wrongHeader)).toThrow(
    'outside the enclosing forward region'
  );
});

it('lifts a tail loop whose exit jumps straight to its outer header', () => {
  const task = JSON.parse(
    readFileSync(new URL('../../examples/rosetta/14189.json', import.meta.url))
  );
  const source = readFileSync(
    new URL(
      '../../examples/rosetta/integer-search/EqualSums.class',
      import.meta.url
    )
  );
  expect(source.toString('base64')).toBe(task.binaries['jvm-class'][0]);
  const js = createTranslator().translateJvmClass(source, 'javascript');
  if (!translationOnly) {
    expect(
      execFileSync(process.execPath, ['-'], { input: js, encoding: 'utf8' })
    ).toBe(task.runs[0].stdout);
  }
  const inside = replaceBytes([0xa3, 0xff, 0xca], [0xa3, 0xff, 0xcb], source);
  expect(() => readJvmClass(inside)).toThrow();
});

it('keeps the guard on a conditional tail loop threaded by javac', () => {
  const source = readFileSync(
    new URL(
      '../../examples/rosetta/integer-search/Cocktail.class',
      import.meta.url
    )
  );
  const js = createTranslator().translateJvmClass(source, 'javascript');
  if (!translationOnly) {
    expect(
      execFileSync(process.execPath, ['-'], { input: js, encoding: 'utf8' })
    ).toBe('1\n1\n2\n3\n4\n6\n7\n');
  }
  for (const [opcode, offset] of [
    [0x9e, 0x9b],
    [0xa4, 0x8e],
  ]) {
    const broken = replaceBytes(
      [opcode, 0xff, offset],
      [opcode, 0xff, offset + 1],
      source
    );
    expect(() => readJvmClass(broken)).toThrow();
  }
});

it('lifts a chain of three javac loops sharing a single final goto', () => {
  const task = JSON.parse(
    readFileSync(new URL('../../examples/rosetta/21902.json', import.meta.url))
  );
  const source = Buffer.from(task.binaries['jvm-class'][0], 'base64');
  const js = createTranslator().translateJvmClass(source, 'javascript');
  if (!translationOnly) {
    expect(
      execFileSync(process.execPath, ['-'], {
        input: js,
        encoding: 'utf8',
        timeout: 5000,
      })
    ).toBe(task.runs[0].stdout);
  }
  // Move each loop exit and the final goto one byte past its target.
  for (const branch of [
    [0x9e, 0, 0x87],
    [0x9e, 0xff, 0xcb],
    [0x9e, 0xff, 0xd5],
    [0xa7, 0xff, 0xd8],
  ]) {
    const broken = replaceBytes(
      branch,
      [branch[0], branch[1], branch[2] + 1],
      source
    );
    expect(() => readJvmClass(broken)).toThrow(
      'outside the enclosing forward region'
    );
  }
});

it('separates the enclosing if from a javac loop guard sharing its exit', () => {
  const task = JSON.parse(
    readFileSync(new URL('../../examples/rosetta/18741.json', import.meta.url))
  );
  const source = Buffer.from(task.binaries['jvm-class'][0], 'base64');
  const js = createTranslator().translateJvmClass(source, 'javascript');
  if (!translationOnly) {
    expect(
      execFileSync(process.execPath, ['-'], {
        input: js,
        encoding: 'utf8',
        timeout: 5000,
      })
    ).toBe(task.runs[0].stdout);
  }
  // Both guards target 236. The inner branches return to 140 and 173.
  for (const [opcode, high, low] of [
    [0xa4, 0, 0x69],
    [0xa0, 0, 0x5d],
    [0x99, 0xff, 0xec],
    [0xa3, 0xff, 0xdb],
    [0xa7, 0xff, 0xc4],
  ]) {
    const broken = replaceBytes(
      [opcode, high, low],
      [opcode, high, low + 1],
      source
    );
    expect(() => readJvmClass(broken)).toThrow();
  }
});

it('checks dynamic primitive array lengths before allocating', () => {
  const bytes = readFileSync(
    new URL('../../examples/programs/binary/ArraySizes.class', import.meta.url)
  );
  const translator = createTranslator();
  const execute = (input) =>
    spawnSync(process.execPath, ['-'], {
      input,
      encoding: 'utf8',
    });
  const validCode = translator.translateJvmClass(bytes, 'javascript');

  // Change the argument of the second invokestatic from three to minus one.
  const invalid = replaceBytes([0x06, 0xb8], [0x02], bytes);
  const invalidCode = translator.translateJvmClass(invalid, 'javascript');
  if (translationOnly) {
    return;
  }
  const result = execute(validCode);
  assert.equal(result.status, 0, result.stderr);
  assert.equal(result.stdout, '0\n9\n');
  const failure = execute(invalidCode);
  assert.equal(failure.stdout, '0\n');
  assert.equal(failure.status, 1);
});

it('resets temporary StringBuilders per iteration and formats signed ints', () => {
  const bytes = readFileSync(
    new URL(
      '../../examples/programs/binary/AppendNumbers.class',
      import.meta.url
    )
  );
  const input = createTranslator().translateJvmClass(bytes, 'javascript');
  if (translationOnly) {
    return;
  }
  const result = spawnSync(process.execPath, ['-'], {
    input,
    encoding: 'utf8',
  });
  assert.equal(result.status, 0, result.stderr);
  assert.equal(result.stdout, '-1, 0, 1, 2\nmin=-1, max=2147483647\n');
});

it('lifts ordinary MachineHostIO file calls, numeric results and directory entries', () => {
  const source = readFileSync(
    new URL(
      '../../examples/programs/binary/JvmHostFiles.class',
      import.meta.url
    )
  );
  const { code, slotTypes } = readJvmClass(source).main;
  expect(
    code.filter(([kind]) => kind === 'host-io').map(([, name]) => name)
  ).toEqual([
    'make_directory',
    'write_file',
    'append_file',
    'read_file',
    'is_file',
    'is_symlink',
    'file_size',
    'is_directory',
    'real_path',
    'try_truncate_file',
    'list_directory',
    'rename_path',
    'remove_file',
    'remove_directory',
    'write_byte',
  ]);
  for (const name of ['write_file', 'append_file', 'write_byte']) {
    const next =
      code.findIndex(([op, call]) => op === 'host-io' && call === name) + 1;
    expect(code.slice(next, next + 2)).toEqual([['pop'], ['push', 0]]);
  }
  expect(slotTypes.includes('array<text>')).toBe(true);
  const { differences, translation } = checkEquivalence(createTranslator(), {
    source,
    from: 'jvm-class',
    to: 'javascript',
  });
  expect(differences).toEqual([]);
  assert.match(translation, /if \(tryTruncateFile\(.+, 1\)\) \{\s+\w+ = 1;/);

  // iaload cannot read a long text handle from the directory array.
  const invalid = replaceBytes([0x2b, 0x03, 0x2f], [0x2b, 0x03, 0x2e], source);
  expect(() => readJvmClass(invalid)).toThrow('array element opcode');
});
