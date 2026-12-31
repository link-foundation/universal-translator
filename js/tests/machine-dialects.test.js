import { describe, expect, it } from 'test-anywhere';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { performance } from 'node:perf_hooks';

import { referencePrograms } from '../../examples/programs/verify-native.mjs';
import { createGrammarTranslator } from '../src/translator.js';
import { machineTargetIds, machineTargets } from '../src/formal/machine.js';
import { readCil, readJvm, readNasm } from '../src/formal/machine-reader.js';
import { readArm64, readGas } from '../src/formal/machine-reader-assembly.js';
import { readLlvm } from '../src/formal/machine-reader-llvm.js';
import { readWat } from '../src/formal/machine-reader-wasm.js';
import { checkEquivalence } from '../src/translation/equivalence.js';
import empty from '../../examples/rosetta/96.json' with { type: 'json' };
import greeting from '../../examples/rosetta/19.json' with { type: 'json' };
import conditional from '../../examples/rosetta/272.json' with { type: 'json' };
import stepped from '../../examples/rosetta/2331.json' with { type: 'json' };
import standardError from '../../examples/rosetta/1623.json' with { type: 'json' };

const translator = createGrammarTranslator();
const programs = join(import.meta.dirname, '../../examples/programs');
const extensions = {
  nasm: '.asm',
  gas: '.s',
  arm64: '.arm64',
  cil: '.il',
  jvm: '.j',
  llvm: '.ll',
  wat: '.wat',
};
const dialects = ['gas', 'arm64', 'llvm', 'wat'];
const sources = new Map(
  referencePrograms().map((program) => [program.task, program])
);
const source = (task) => readFileSync(sources.get(task).path, 'utf8');
// The tasks the machine targets write: a task the support declarations
// decline for a machine target (a real number, a held text) is refused by
// every machine target, so it has no machine translation to compare.
const tasks = [...sources.keys()]
  .sort()
  .filter(
    (task) =>
      !translator.unsupportedConcepts(
        source(task),
        sources.get(task).language,
        'nasm'
      ).length
  );
const golden = (task, target) =>
  readFileSync(
    join(programs, 'translated', task, `${task}${extensions[target]}`),
    'utf8'
  );
it('anchors trailing conditional labels inside managed methods', () => {
  const { source } = conditional;
  for (const [target, ending] of [
    ['cil', ':\n        ldnull\n        throw'],
    ['jvm', ':\n    aconst_null\n    athrow'],
  ]) {
    const code = translator.translate(source, 'javascript', target);
    expect(code).toContain(ending);
    expect(translator.translate(code, target, 'javascript')).toBe(
      translator.translate(source, 'javascript', 'javascript')
    );
  }
});

it('escapes NASM directives at function definitions and calls', () => {
  for (const name of ['common', 'section', 'times', 'align']) {
    const source = `function ${name}(n) {
  return n + 1;
}

console.log(${name}(41));`;
    const code = translator.translate(source, 'javascript', 'nasm');
    expect(code).toContain(`\n${name}_:`);
    expect(code).toContain(`call ${name}_\n`);
    expect(translator.translate(code, 'nasm', 'javascript')).toBe(
      translator.translate(source, 'javascript', 'javascript')
    );
  }
});

it('ends the NASM prologue after all six register parameters', () => {
  const source = `function dot(a, b, c, x, y, z) {
  const first = a * x;
  return first + b * y + c * z;
}

console.log(dot(2, 3, 5, 7, 11, 13));`;
  const translation = translator.translate(source, 'javascript', 'nasm');
  const [fn] = readNasm(translation).functions;
  expect(fn.parameterCount).toBe(6);
  expect(fn.code[0]).toEqual(['load', 0]);
  expect(
    checkEquivalence(translator, {
      source,
      from: 'javascript',
      to: 'nasm',
      translation,
    }).equivalent
  ).toBe(true);
});

it('keeps a user main distinct from every generated machine entry point', () => {
  const source = 'function main() { console.log("started"); } main();';
  for (const to of machineTargetIds) {
    const report = checkEquivalence(translator, {
      source,
      from: 'javascript',
      to,
    });
    expect(report.differences).toEqual([]);
  }
});

it('loads the LLVM local %stack.addr separately from numbered spills', () => {
  const source = 'let stack = 2; stack = stack + 3; console.log(stack);';
  const report = checkEquivalence(translator, {
    source,
    from: 'javascript',
    to: 'llvm',
  });
  expect(report.translation).toContain('ptr %stack.addr');
  expect(report.equivalent).toBe(true);
});

it('requires matching AArch64 page and offset symbols for printed text', () => {
  const arm = translator.translate(
    "console.log('first'); console.log('second');",
    'javascript',
    'arm64'
  );
  expect(() => readArm64(arm)).not.toThrow();
  const mismatched = arm.replace(':lo12:text_0', ':lo12:text_1');
  expect(mismatched).not.toBe(arm);
  expect(() => readArm64(mismatched)).toThrow(/same text symbol/);
});

// A program without its comments, which name the language they are written in.
const withoutComments = (text) =>
  text
    .split('\n')
    .filter((line) => !/^\s*(?:\/\/|;;?|#)/.test(line))
    .join('\n');

it('reads the compact Jasmin long constants used by an independent palindrome', () => {
  const source = readFileSync(
    new URL('../../examples/rosetta/palindrome/compare.j', import.meta.url),
    'utf8'
  );
  const expanded = source.replace(/lconst_([01])/gu, 'ldc2_w $1');
  expect(readJvm(source).main.code).toEqual(readJvm(expanded).main.code);
});

it('requires a store on every path reaching a Jasmin local load', () => {
  const source = `.class public Search
.super java/lang/Object
.method public static main([Ljava/lang/String;)V
.limit locals 3
.limit stack 4
lconst_1
lconst_0
lcmp
ifeq skip
lconst_1
lstore 1
skip:
lload 1
pop2
return
.end method`;
  expect(() => readJvm(source)).toThrow(/uninitialized local/);
  const initialized = source.replace(
    'lconst_1',
    'lconst_0\nlstore 1\nlconst_1'
  );
  expect(() => readJvm(initialized)).not.toThrow();
  expect(() => readJvm(source.replace('skip:', 'skip:\nreturn'))).not.toThrow();
  expect(() =>
    readJvm(source.replace('skip:', 'skip:\ngoto skip'))
  ).not.toThrow();
});

it('keeps a discarded host effect inside its branch', () => {
  const source = readFileSync(
    new URL('../../experiments/issue-99/GuardedDirectory.j', import.meta.url),
    'utf8'
  );
  const expected = `import { makeDirectory } from './common-library.mjs';
if (1 > 0) { makeDirectory("folder"); }`;
  expect(translator.translate(source, 'jvm', 'javascript')).toBe(
    translator.translate(expected, 'javascript', 'javascript')
  );
});

it('lifts a machine conditional whose first arm returns directly', () => {
  const jasmin = readFileSync(
    new URL(
      '../../experiments/issue-57-session/JasminReturnGuard.j',
      import.meta.url
    ),
    'utf8'
  );
  const expected =
    'function clamp(value, maximum) { if (value > maximum) { return maximum; } return value; }\n\nconsole.log(clamp(47, 11));';
  expect(translator.translate(jasmin, 'jvm', 'javascript')).toBe(
    translator.translate(expected, 'javascript', 'javascript')
  );
  const assigned = jasmin.replace(
    '    lreturn\nwithin_limit:',
    '    lstore 0\nwithin_limit:'
  );
  expect(translator.translate(assigned, 'jvm', 'javascript')).toBe(
    translator.translate(
      expected.replace('return maximum;', 'value = maximum;'),
      'javascript',
      'javascript'
    )
  );
  expect(() =>
    translator.translate(
      jasmin.replace('    lreturn\nwithin_limit:', '    pop2\nwithin_limit:'),
      'jvm',
      'javascript'
    )
  ).toThrow('has no jump to its end');
});

it('preserves a stacked value across a store to one of its operands', () => {
  const gas = readFileSync(
    new URL(
      '../../experiments/issue-57-session/gas-stacked-value.s',
      import.meta.url
    ),
    'utf8'
  );
  const expected = `
function step(value, machineSavedValue1) {
  const machineSavedValue2 = value + machineSavedValue1;
  value = 100;
  return machineSavedValue2;
}

console.log(step(40, 2));`;
  expect(translator.translate(gas, 'gas', 'javascript')).toBe(
    translator.translate(expected, 'javascript', 'javascript')
  );
  expect(
    checkEquivalence(translator, {
      source: gas,
      from: 'gas',
      to: 'javascript',
    }).equivalent
  ).toBe(true);
});

for (const [id, read] of [
  ['cil', readCil],
  ['jvm', readJvm],
]) {
  it(`decodes line escapes exactly once in ${id} string constants`, () => {
    const source = greeting.sources[id].replace(
      'Hello world!',
      String.raw`A\nB\tC\rD\\nE\"F`
    );
    expect(read(source).main.code).toEqual([
      ['print-text', 'A\nB\tC\rD\\nE"F'],
      ['print-newline'],
      ['return-nothing'],
    ]);
  });
}

it('lifts the CIL string WriteLine overload and its newline', () => {
  const hello = readFileSync(
    new URL('../../examples/rosetta/hello-world/Greeting.il', import.meta.url),
    'utf8'
  );
  const emptyClass = readFileSync(
    new URL('../../examples/rosetta/empty/Empty.il', import.meta.url),
    'utf8'
  );
  expect(hello).toBe(greeting.sources.cil);
  expect(emptyClass).toBe(empty.sources.cil);
  expect(readCil(emptyClass).main.code).toEqual([['return-nothing']]);
  expect(translator.translate(hello, 'cil', 'javascript')).toBe(
    'console.log("Hello world!");\n'
  );
  const unicode = hello.replace(
    '"Hello world!"',
    'bytearray (63 00 61 00 66 00 e9 00 20 00 3c d8 0d df)'
  );
  expect(readCil(unicode).main.code).toEqual([
    ['print-text', 'café 🌍'],
    ['print-newline'],
    ['return-nothing'],
  ]);
  expect(() =>
    readCil(hello.replace('WriteLine(string)', 'WriteLine(object)'))
  ).toThrow('unknown instruction');
});

it('lifts Jasmin string println and wide string constants', () => {
  const hello = readFileSync(
    new URL('../../examples/rosetta/hello-world/Greeting.j', import.meta.url),
    'utf8'
  );
  const emptyClass = readFileSync(
    new URL('../../examples/rosetta/empty/Empty.j', import.meta.url),
    'utf8'
  );
  const unicode = readFileSync(
    new URL(
      '../../experiments/issue-57-session/JasminUnicode.j',
      import.meta.url
    ),
    'utf8'
  );
  expect(hello).toBe(greeting.sources.jvm);
  expect(emptyClass).toBe(empty.sources.jvm);
  expect(readJvm(emptyClass).main.code).toEqual([['return-nothing']]);
  expect(translator.translate(hello, 'jvm', 'javascript')).toBe(
    'console.log("Hello world!");\n'
  );
  expect(readJvm(unicode).main.code).toEqual([
    ['print-text', 'café 🌍'],
    ['print-newline'],
    ['return-nothing'],
  ]);
  expect(readJvm(unicode.replace('/println(', '/print(')).main.code).toEqual([
    ['print-text', 'café 🌍'],
    ['return-nothing'],
  ]);
  expect(() => readJvm(hello.replace('.end method', ''))).toThrow(
    'no .end method for the function'
  );
});

it('lifts direct Jasmin local loads for integer print and println', () => {
  const source = readFileSync(
    new URL(
      '../../examples/rosetta/loops-for-step/Progressions.j',
      import.meta.url
    ),
    'utf8'
  );
  expect(source).toBe(stepped.sources.jvm);
  for (const [method, newline] of [
    ['print', false],
    ['println', true],
  ]) {
    const instructions = readJvm(
      source.replaceAll('/println(J)', `/${method}(J)`)
    ).main.code;
    const first = instructions.findIndex(([op]) => op === 'print-integer');
    expect(instructions[first - 1]).toEqual(['load', 0]);
    expect(instructions[first + 1][0] === 'print-newline').toBe(newline);
  }
});

it('retains an ordinary loop counter copied into a mutable local', () => {
  const source = `for (let index = 1; index < 4; index++) {
  let rest = index;
  rest--;
  console.log(rest);
}`;
  for (const to of machineTargetIds) {
    const report = checkEquivalence(translator, {
      source,
      from: 'javascript',
      to,
    });
    expect(report.differences).toEqual([]);
    expect(report.equivalent).toBe(true);
  }
});

it('round trips signed literal ranges with a separate iteration variable', () => {
  const source = readFileSync(
    new URL(
      '../../experiments/issue-57-session/machine-stepped-range.py',
      import.meta.url
    ),
    'utf8'
  );
  for (const to of machineTargetIds) {
    const report = checkEquivalence(translator, { source, from: 'python', to });
    expect(report.differences).toEqual([]);
    expect(report.equivalent).toBe(true);
    for (const invalid of [
      source.replace('7, -1, -2', '7, -1, 0'),
      source.replace('7, -1, -2', '7, machineRangeCursor2, -2'),
      `${source}\nprint(term)\n`,
    ]) {
      expect(() => translator.translate(invalid, 'python', to)).toThrow(
        'stepped ranges'
      );
    }
  }
});

describe('the machine targets in the language listing', () => {
  it('lists every dialect after the grammar languages, flagged as machine', () => {
    const listing = translator.languages();
    const machine = listing.filter((language) => language.machine);
    expect(machine.map(({ id }) => id)).toEqual(machineTargetIds);
    expect(listing.slice(-machine.length)).toEqual(machine);
    expect(machineTargetIds).toEqual([
      'nasm',
      'gas',
      'arm64',
      'cil',
      'jvm',
      'llvm',
      'wat',
    ]);
    expect(
      listing.filter(
        (language) => !language.machine && !language.query && !language.scalar
      ).length
    ).toBe(33);
    for (const language of listing.filter(({ machine: flag }) => !flag)) {
      expect(language.machine).toBe(undefined);
    }
  });

  it('labels the dialects', () => {
    const labels = Object.fromEntries(
      translator.languages().map(({ id, label }) => [id, label])
    );
    expect(labels.nasm).toBe('x86-64 assembly (NASM)');
    expect(labels.gas).toBe('x86-64 assembly (GNU as, AT&T)');
    expect(labels.arm64).toBe('ARM64 assembly');
    expect(labels.llvm).toBe('LLVM IR');
    expect(labels.wat).toBe('WebAssembly text');
    for (const id of machineTargetIds) {
      expect(machineTargets[id].label).toBe(labels[id]);
    }
  });
});

describe('writing the Rosetta programs as machine code', () => {
  for (const task of tasks) {
    it(`writes ${task} in every dialect as the committed translation`, () => {
      for (const target of machineTargetIds) {
        expect(
          translator.translate(source(task), sources.get(task).language, target)
        ).toBe(golden(task, target));
      }
    });
  }

  it('spells each dialect in its own syntax', () => {
    const gcd = source('greatest-common-divisor');
    const gas = translator.translate(gcd, 'javascript', 'gas');
    expect(gas).toContain('# Greatest common divisor in x86-64 assembly');
    expect(gas).toContain('.type greatest_common_divisor, @function');
    expect(gas).toContain('call greatest_common_divisor');
    const arm64 = translator.translate(gcd, 'javascript', 'arm64');
    expect(arm64).toContain('// Greatest common divisor in ARM64 assembly');
    expect(arm64).toContain('stp x29, x30, [sp, #-16]!');
    expect(arm64).toContain('bl greatest_common_divisor');
    const llvm = translator.translate(gcd, 'javascript', 'llvm');
    expect(llvm).toContain('; Greatest common divisor in LLVM IR');
    expect(llvm).toContain('define i64 @greatest_common_divisor(');
    const wat = translator.translate(gcd, 'javascript', 'wat');
    expect(wat).toContain(';; Greatest common divisor in WebAssembly text');
    expect(wat).toContain('(func $greatest_common_divisor');
    expect(wat).toContain('(export "main")');
  });

  it('refuses statements on their own for the new dialects', () => {
    for (const target of dialects) {
      expect(() =>
        translator.translateFragment('x = x + 1;', 'javascript', target)
      ).toThrow('Machine targets hold whole programs only');
    }
  });
});

describe('reading the dialects back', () => {
  for (const task of tasks) {
    it(`lifts ${task} from every dialect to the program lifted from NASM`, () => {
      const expected = withoutComments(
        translator.translate(golden(task, 'nasm'), 'nasm', 'javascript')
      );
      for (const target of dialects) {
        const lifted = translator.translate(
          golden(task, target),
          target,
          'javascript'
        );
        expect(withoutComments(lifted)).toBe(expected);
      }
    });

    it(`writes ${task} again from its own lifted program in every dialect`, () => {
      for (const target of dialects) {
        const lifted = translator.translate(
          golden(task, target),
          target,
          'javascript'
        );
        expect(translator.translate(lifted, 'javascript', target)).toBe(
          golden(task, target)
        );
      }
    });
  }

  it('translates between every pair of dialects', () => {
    const task = 'greatest-common-divisor';
    for (const from of machineTargetIds) {
      for (const to of machineTargetIds) {
        expect(translator.translate(golden(task, from), from, to)).toBe(
          golden(task, to)
        );
      }
    }
  });

  it('reads procedures, slots and text', () => {
    const readers = {
      gas: readGas,
      arm64: readArm64,
      llvm: readLlvm,
      wat: readWat,
    };
    for (const [target, read] of Object.entries(readers)) {
      const program = read(golden('greatest-common-divisor', target));
      expect(program.comments.length).toBe(1);
      expect(program.functions[0].name).toBe('greatest_common_divisor');
      expect(program.functions[0].slotNames).toEqual([
        'first',
        'second',
        'remainder',
      ]);
      expect(program.functions[0].parameterCount).toBe(2);
      expect(
        program.main.code.some(
          ([operation, value]) =>
            operation === 'print-text' &&
            value === 'The greatest common divisor of 1071 and 462 is '
        )
      ).toBe(true);
    }
  });

  it('decodes text that is not plain ASCII', () => {
    const text = 'console.log("Привет, мир! ✓ \\"quoted\\"");\n';
    for (const target of dialects) {
      const machine = translator.translate(text, 'javascript', target);
      expect(translator.translate(machine, target, 'javascript')).toContain(
        'Привет, мир! ✓ \\"quoted\\"'
      );
    }
  });

  it('reports code it does not recognize', () => {
    for (const target of dialects) {
      expect(() => translator.translate('nonsense', target, 'c')).toThrow();
    }
    const broken = golden('factorial', 'gas').replace('imulq', 'mulqq');
    expect(() => translator.translate(broken, 'gas', 'c')).toThrow(
      'Cannot read gas line'
    );
  });

  it('reads a long LLVM text line in linear time', () => {
    const line = `@text.0 =  c"${' c"a'.repeat(50000)}`;
    const start = performance.now();
    expect(() => readLlvm(line)).toThrow();
    expect(performance.now() - start).toBeLessThan(1000);
  });
});

it('preserves both LLVM successors when the true block appears first', () => {
  const source = readFileSync(
    new URL(
      '../../experiments/issue-57-session/llvm-branch-layout.ll',
      import.meta.url
    ),
    'utf8'
  );
  const [integer, real] = readLlvm(source).functions;
  expect(integer.code.find(([op]) => op === 'compare-jump')).toEqual([
    'compare-jump',
    'greaterOrEqual',
    'take_nonnegative',
  ]);
  expect(integer.code.filter(([op]) => op === 'label')).toEqual([
    ['label', 'take_nonnegative'],
  ]);
  expect(real.code.find(([op]) => op === 'compare-real-jump')).toEqual([
    'compare-real-jump',
    'less',
    'take_other',
    false,
  ]);
  expect(translator.translate(source, 'llvm', 'javascript')).toContain(
    'if (value < 0)'
  );
  const unsupported = source.replace(
    'take_negative:',
    'unrelated:\n  unreachable\ntake_negative:'
  );
  expect(() => readLlvm(unsupported)).toThrow('neither branch target');
});

it('lifts LLVM printf formats from their private constant bytes', () => {
  const source = readFileSync(
    new URL(
      '../../experiments/issue-57-session/llvm-printf-formats.ll',
      import.meta.url
    ),
    'utf8'
  );
  expect(readLlvm(source).main.code).toEqual([
    ['push', -12],
    ['print-integer'],
    ['print-newline'],
    ['print-text', 'café'],
    ['print-text', ' '],
    ['print-text', 'café'],
    ['print-newline'],
    ['return-nothing'],
  ]);
  for (const [needle, replacement] of [
    ['%lld', '%02d'],
    ['i64 -12', 'i32 -12'],
    ['i64 -12', 'i64 -12, i64 0'],
    ['ptr @word)', 'ptr @missing)'],
    ['[9 x i8]', '[8 x i8]'],
    ['c" \\00"', 'c" x"'],
    ['declare i32 @printf(ptr, ...)', ''],
  ]) {
    expect(() => readLlvm(source.replace(needle, replacement))).toThrow(
      'unsupported printf format or arguments'
    );
  }
});

it('preserves byte-counted LLVM standard error writes', () => {
  const source = standardError.sources.llvm;
  expect(readLlvm(source).main.code).toEqual([
    ['print-error-text', 'Goodbye, World!\n'],
    ['return-nothing'],
  ]);
  const mixed = 'console.log("out");\nprocess.stderr.write("café\\0!");\n';
  const result = checkEquivalence(translator, {
    source: mixed,
    from: 'javascript',
    to: 'llvm',
  });
  expect(result.equivalent).toBe(true);
  for (const [needle, value] of [
    ['i64 16)', 'i64 17)'],
    ['i64 16)', 'i32 16)'],
    ['ptr @farewell', 'ptr @unknown'],
    ['Goodbye', '\\FFoodbye'],
    ['declare void @ut_host_print_error_text(ptr, i64)', ''],
  ]) {
    expect(() => readLlvm(source.replace(needle, value))).toThrow(
      'invalid standard error byte range or host declaration'
    );
  }
});

for (const [target, read, count, invalid] of [
  ['nasm', readNasm, 'mov rsi, 16', 'mov rsi, 18'],
  ['gas', readGas, 'movq $16', 'movq $18'],
  ['arm64', readArm64, 'mov x1, #16', 'mov x1, #18'],
]) {
  it(`preserves byte-counted ${target} standard error writes`, () => {
    const source = standardError.sources[target];
    expect(read(source).main.code).toEqual([
      ['print-error-text', 'Goodbye, World!\n'],
      ['return-nothing'],
    ]);
    const mixed = 'console.log("out");\nprocess.stderr.write("café\\0!");\n';
    expect(
      checkEquivalence(translator, {
        source: mixed,
        from: 'javascript',
        to: target,
      }).equivalent
    ).toBe(true);
    expect(() => read(source.replace(count, invalid))).toThrow(
      'invalid standard error byte range'
    );
    if (target === 'arm64') {
      expect(() =>
        read(source.replace(':lo12:farewell', ':lo12:other'))
      ).toThrow('invalid standard error byte range');
    } else {
      const emitted = translator.translate(mixed, 'javascript', target);
      expect(() =>
        read(
          emitted.replace(
            `and${target === 'gas' ? 'q $-16, %rsp' : ' rsp, -16'}`,
            'nop'
          )
        )
      ).toThrow();
    }
  });
}

describe('reading independent machine programs', () => {
  it('lifts independent LLVM entry points and UTF-8 puts calls', () => {
    const hello = readFileSync(
      new URL('../../examples/rosetta/hello-world/hello.ll', import.meta.url),
      'utf8'
    );
    expect(hello).toBe(greeting.sources.llvm);
    const puts = readFileSync(
      new URL(
        '../../experiments/issue-57-session/llvm-puts-unicode.ll',
        import.meta.url
      ),
      'utf8'
    );
    expect(translator.translate(hello, 'llvm', 'javascript')).toBe(
      'console.log("Hello world!");\n'
    );
    expect(translator.translate(puts, 'llvm', 'javascript')).toBe(
      'console.log("café");\n'
    );
    expect(readLlvm(empty.sources.llvm).main.code).toEqual([
      ['return-nothing'],
    ]);
    for (const [needle, replacement] of [
      ['private constant', 'private global'],
      ['[13 x i8]', '[12 x i8]'],
      ['\\00', ' '],
      ['\\C3', '\\FF'],
      ['declare i32 @puts(ptr)', ''],
      ['call i32 @puts', '%result = call i32 @puts'],
    ]) {
      expect(() => readLlvm(puts.replace(needle, replacement))).toThrow(
        'Cannot read llvm line'
      );
    }
  });

  it('lifts an independent GNU assembly puts call from read-only UTF-8 data', () => {
    const hello = readFileSync(
      new URL('../../examples/rosetta/hello-world/hello.s', import.meta.url),
      'utf8'
    );
    const puts = readFileSync(
      new URL(
        '../../experiments/issue-57-session/gas-puts-unicode.s',
        import.meta.url
      ),
      'utf8'
    );
    expect(hello).toBe(greeting.sources.gas);
    expect(translator.translate(hello, 'gas', 'javascript')).toBe(
      'console.log("Hello world!");\n'
    );
    expect(translator.translate(puts, 'gas', 'javascript')).toBe(
      'console.log("café");\n'
    );
    expect(readGas(empty.sources.gas).main.code).toEqual([['return-nothing']]);
    for (const [needle, replacement] of [
      ['.section .rodata', '.data'],
      ['café', 'caf\\377'],
      ['greeting(%rip)', 'missing(%rip)'],
      ['main:', 'unrelated:'],
      ['.size main, .-main', ''],
    ]) {
      expect(() => readGas(puts.replace(needle, replacement))).toThrow(
        'Cannot read gas line'
      );
    }
  });

  it('lifts an independent WAT export and overlays the initial data segments', () => {
    const hello = readFileSync(
      new URL('../../examples/rosetta/hello-world/hello.wat', import.meta.url),
      'utf8'
    );
    const text = readFileSync(
      new URL(
        '../../experiments/issue-57-session/wat-static-memory.wat',
        import.meta.url
      ),
      'utf8'
    );
    expect(hello).toBe(greeting.sources.wat);
    expect(translator.translate(hello, 'wat', 'javascript')).toBe(
      'console.log("Hello world!");\n'
    );
    expect(readWat(text).main.code).toEqual([
      ['print-text', 'café\0!🌍'],
      ['print-newline'],
    ]);
    expect(readWat(empty.sources.wat).main.code).toEqual([]);
    for (const [needle, replacement, message] of [
      ['1 1)', '65537)', 'unsupported memory declaration'],
      ['const 22)', 'const 65535)', 'data segment is outside'],
      ['const 11', 'const 65536', 'static text range is outside'],
      ['(export "memory") 1', '1', 'static text range is outside'],
      ['i32 i32', 'i64 i64', 'unknown instruction'],
      ['\\00?', '\\gg?', 'invalid or unsupported string escape'],
      ['call $finish', 'unreachable', 'unknown instruction'],
      ['  )\n)', '', 'the function or module is not closed'],
    ]) {
      expect(() => readWat(text.replace(needle, replacement))).toThrow(message);
    }
    const largeText = text
      .replace('1 1)', '100)')
      .replace('const 11', 'const 4194305');
    expect(() => readWat(largeText)).toThrow(
      'static text exceeds the supported total size'
    );
  });
});

it('returns the last value of a result-valued WebAssembly text function', () => {
  const source = `(module
  (func $increment (param $value i64) (result i64)
    local.get $value
    i64.const 1
    i64.add
  )
  (func (export "main")
  )
)`;
  expect(readWat(source).functions[0].code.at(-1)).toEqual(['return']);
  expect(translator.translate(source, 'wat', 'javascript')).toContain(
    'return value + 1;'
  );
  expect(() =>
    translator.translate(source.replace('    i64.add', ''), 'wat', 'javascript')
  ).toThrow('values are left on the stack');
});

const byteProgram = `import { readFileBytes, writeFileBytes } from "./common-library.mjs";
const contents = readFileBytes("input.bin");
contents[0] = 255;
writeFileBytes("output.bin", contents);
`;
for (const target of ['nasm', 'gas', 'arm64', 'llvm', 'cil', 'jvm']) {
  it(`round-trips unsigned byte arrays through the ${target} host`, () => {
    const written = translator.translate(byteProgram, 'javascript', target);
    expect(written).toContain('read_file_bytes');
    expect(written).toContain('write_file_bytes');
    expect(translator.translate(written, target, 'javascript')).toBe(
      translator.translate(byteProgram, 'javascript', 'javascript')
    );
  });
}
for (const [target, correct, malformed] of [
  [
    'llvm',
    'declare ptr @ut_host_read_file_bytes',
    'declare i64 @ut_host_read_file_bytes',
  ],
  [
    'llvm',
    'call i64 @ut_host_write_file_bytes(i64',
    'call i64 @ut_host_write_file_bytes(ptr',
  ],
  [
    'llvm',
    'call ptr @ut_host_read_file_bytes',
    'call i64 @ut_host_read_file_bytes',
  ],
  ['jvm', 'read_file_bytes(J)[J', 'read_file_bytes(J)J'],
  ['cil', 'write_file_bytes(int64, int64[])', 'write_file_bytes(int64, int64)'],
]) {
  it(`rejects the malformed ${target} byte operation ${malformed}`, () => {
    const written = translator.translate(byteProgram, 'javascript', target);
    expect(written).toContain(correct);
    expect(() =>
      translator.toMeta(written.replace(correct, malformed), target)
    ).toThrow();
  });
}
it('round-trips byte-array I/O through WebAssembly text', () => {
  const source = byteProgram;
  const wat = translator.translate(source, 'javascript', 'wat');
  expect(wat).toContain('(export "allocate_array" (func $new_array))');
  expect(wat).toContain('"read_file_bytes_into_array"');
  expect(wat).toContain('"write_file_bytes_from_array"');
  expect(translator.translate(wat, 'wat', 'javascript')).toBe(
    translator.translate(source, 'javascript', 'javascript')
  );
  const malformed = wat.replace(
    '(param i64) (result i64)',
    '(param i32) (result i64)'
  );
  expect(() => readWat(malformed)).toThrow('unknown instruction');
});

it('lifts native framed AArch64 puts calls and a leaf main', () => {
  const hello = readFileSync(
    new URL('../../examples/rosetta/hello-world/hello.arm64', import.meta.url),
    'utf8'
  );
  const leaf = readFileSync(
    new URL('../../examples/rosetta/empty/empty.arm64', import.meta.url),
    'utf8'
  );
  const puts = readFileSync(
    new URL(
      '../../experiments/issue-57-session/arm64-puts.arm64',
      import.meta.url
    ),
    'utf8'
  );
  expect(hello).toBe(greeting.sources.arm64);
  expect(leaf).toBe(empty.sources.arm64);
  expect(readArm64(leaf).main.code).toEqual([['return-nothing']]);
  expect(translator.translate(hello, 'arm64', 'javascript')).toBe(
    'console.log("Hello world!");\n'
  );
  expect(translator.translate(puts, 'arm64', 'javascript')).toBe(
    'console.log("café 🌍");\nconsole.log("again");\n'
  );
  for (const [needle, replacement] of [
    [':lo12:greeting', ':lo12:suffix'],
    ['.section .rodata', '.data'],
    ['\\303\\251', '\\377'],
    ['.text', '.text\n.set puts, main'],
    ['ldp x29, x30, [sp], #16', ''],
    ['mov w0, #0', 'mov w0, #1'],
    [
      '    ret\n',
      '    ret\n    mov w0, #0\n    ldp x29, x30, [sp], #16\n    ret\n',
    ],
  ]) {
    expect(() => readArm64(puts.replace(needle, replacement))).toThrow(
      'Cannot read arm64 line'
    );
  }
});

it('lifts a macro-free NASM entry point and direct puts calls', () => {
  const hello = readFileSync(
    new URL('../../examples/rosetta/hello-world/hello.asm', import.meta.url),
    'utf8'
  );
  const puts = readFileSync(
    new URL(
      '../../experiments/issue-57-session/nasm-puts-unicode.asm',
      import.meta.url
    ),
    'utf8'
  );
  expect(hello).toBe(greeting.sources.nasm);
  expect(translator.translate(hello, 'nasm', 'javascript')).toBe(
    'console.log("Hello world!");\n'
  );
  expect(translator.translate(puts, 'nasm', 'javascript')).toBe(
    'console.log("café, world");\n'
  );
  expect(readNasm(empty.sources.nasm).main.code).toEqual([['return-nothing']]);
  for (const [needle, replacement] of [
    ['section .rodata', 'section .data'],
    ["'café,'", '0xff'],
    ['0x00', '256'],
    ['0x00', '1'],
    ['rel message', 'rel missing'],
    ['extern puts', ''],
    ['    ret', ''],
  ]) {
    expect(() => readNasm(puts.replace(needle, replacement))).toThrow(
      'Cannot read nasm line'
    );
  }
  const generated = translator.translate(
    'console.log(5);',
    'javascript',
    'nasm'
  );
  expect(() => readNasm(generated.replace('%pop', ''))).toThrow(
    'no %pop for the function'
  );
});

it('lifts nested joins at the advance of a counted machine loop', () => {
  const jasmin = readFileSync(
    new URL(
      '../../experiments/issue-57-session/JasminGuardedRange.j',
      import.meta.url
    ),
    'utf8'
  );
  const expected =
    'for (let n = 0; n < 4; n++) { if (n > 0) { if (n < 3) { console.log(n); } } }';
  expect(translator.translate(jasmin, 'jvm', 'javascript')).toBe(
    translator.translate(expected, 'javascript', 'javascript')
  );
  expect(() =>
    translator.translate(
      jasmin.replace('ifle advance', 'ifle done'),
      'jvm',
      'javascript'
    )
  ).toThrow();
});

it('resolves WAT text imports by field and signature under local aliases', () => {
  const wat = readFileSync(
    new URL(
      '../../experiments/issue-57-session/wat-text-aliases.wat',
      import.meta.url
    ),
    'utf8'
  );
  expect(readWat(wat).main.code).toEqual([
    ['text-value', 'hi'],
    ['text-value', '!'],
    ['host-io', 'join_text'],
    ['print-text-value'],
    ['print-newline'],
  ]);
  for (const [before, after] of [
    ['(param i64 i64)', '(param i64 i32)'],
    ['(param i32 i32)', '(param i32 i64)'],
    ['"print_text_value"', '"unknown"'],
    ['$write', '$join'],
    ['call $join', 'call $ut.join_text'],
  ]) {
    expect(() => readWat(wat.replace(before, after))).toThrow();
  }
});

it('escapes Jasmin keywords in local variable declarations', () => {
  for (const name of [
    'offset',
    'stack',
    'locals',
    'bridge',
    'visible',
    'offsets',
  ]) {
    const source = `const ${name} = 7;\nconsole.log(${name});\n`;
    const jvm = translator.translate(source, 'javascript', 'jvm');
    const local = name === 'offsets' ? name : `${name}_`;
    expect(jvm).toContain(`.var 1 is ${local} J`);
    expect(translator.translate(jvm, 'jvm', 'javascript')).toBe(source);
  }
});

it('quotes ILAsm keywords and opcodes without changing program names', () => {
  for (const name of [
    'variant',
    'value',
    'bytearray',
    'nop',
    'brnull',
    'variants',
  ]) {
    const source = `const ${name} = 7;\nconsole.log(${name});\n`;
    const cil = translator.translate(source, 'javascript', 'cil');
    const slot = name === 'variants' ? name : `'${name}'`;
    expect(cil).toContain(`.locals init (int64 ${slot})`);
    expect(translator.translate(cil, 'cil', 'javascript')).toBe(source);
  }
  const source =
    'function add(variant) {\n    return variant + 1;\n}\n\nconsole.log(add(4));\n';
  const cil = translator.translate(source, 'javascript', 'cil');
  expect(cil).toContain("static int64 Add(int64 'variant')");
  expect(cil).toContain('call int64 Program::Add(int64)');
  const quoted = cil.replaceAll('Add(', "'add'(");
  expect(translator.translate(quoted, 'cil', 'javascript')).toBe(source);
  expect(translator.translate(cil, 'cil', 'javascript')).toBe(source);
});
