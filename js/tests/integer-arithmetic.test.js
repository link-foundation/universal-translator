import { describe, it } from 'test-anywhere';
import assert from 'node:assert/strict';
import { createTranslator, naturalLanguageIds } from '../src/index.js';
import { lowerProgram } from '../src/formal/lowering.js';
import { meaningDifference, walk } from '../src/meta/tree.js';
import { checkEquivalence } from '../src/translation/equivalence.js';

const translator = createTranslator();

it('reports unlowered rounding operations before machine code generation', () => {
  for (const [token, operator] of [
    ['//', 'floorDivide'],
    ['%', 'modulo'],
  ]) {
    const program = translator.toMeta(`print(-7 ${token} 3)\n`, 'python');
    assert.throws(() => lowerProgram(program), {
      message: `Machine targets cannot lower the binary operator "${operator}"`,
    });
  }
});

it('restores Bash calls in array indices and assigned values in order', () => {
  for (const assignment of [
    'a[1] = Math.floor(n / 2)',
    'a[Math.floor(n / 5)] = 3',
    'a[Math.floor(n / 5)] = Math.floor(n / 2) + a[Math.floor(n / 7)]',
  ]) {
    const source = `const a = [4, 5]; const n = 6; ${assignment}; console.log(a[1]);`;
    const meta = translator.toMeta(source, 'javascript');
    const written = translator.fromMeta(meta, 'bash');
    assert.doesNotMatch(written, /ut_integer_floor_divide\$/u);
    assert.equal(
      meaningDifference(meta, translator.toMeta(written, 'bash')),
      undefined,
      written
    );
  }
});
const floor = 'print(-7 // 3)\nprint(-7 % 3)\n';
const trunc =
  'int main(void) { printf("%d\\n", -7 / 3); printf("%d\\n", -7 % 3); return 0; }';
const operators = (tree) => {
  const found = [];
  walk(tree, (n) => {
    if (n.kind === 'Binary') {
      found.push(n.operator);
    }
  });
  return found;
};
const equivalent = (meta, language) => {
  const written = translator.fromMeta(meta, language);
  assert.equal(
    meaningDifference(meta, translator.toMeta(written, language)),
    undefined,
    `${language}: ${written}`
  );
};

it('preserves exact decimal integers from English in Python fragments', () => {
  for (const [source, expected] of [
    ['1000111222333444555', '1000111222333444555'],
    ['-9007199254740993', '-9007199254740993'],
    ['000123456789012345678901234567890', '123456789012345678901234567890'],
    ['9007199254740991', '9007199254740991'],
    ['1.5e2', '150.0'],
  ]) {
    const english = `set x to ${source} plus 1`;
    const result = translator.translatePartial(english, 'english', 'python', {
      mode: 'context-dependent',
      fragment: true,
    });
    assert.equal(result.complete, true);
    assert.equal(result.text, `x = ${expected} + 1\n`);

    const meta = translator.toMeta(english, 'english');
    const python = translator.toMeta(result.text, 'python');
    assert.equal(
      meaningDifference(
        meta.main.statements[0].value,
        python.main.statements[0].value
      ),
      undefined
    );
    equivalent(meta, 'english');
  }
});

it('preserves Python integers in both directions through C fragments', () => {
  const options = { mode: 'context-dependent', fragment: true };
  for (const digits of [
    '1000111222333444544',
    '-9007199254740993',
    '9223372036854775807',
  ]) {
    const written = translator.translatePartial(
      `i=${digits}`,
      'python',
      'c',
      options
    );
    assert.equal(written.complete, true);
    assert.equal(written.text, `long long i = ${digits}LL;\n`);
    for (const language of ['c', 'cpp', 'objc']) {
      const read = translator.translatePartial(
        written.text,
        language,
        'python',
        options
      );
      assert.equal(read.complete, true);
      assert.equal(read.text, `i = ${digits}\n`);
    }
  }
});

it('keeps wide integers in typed arguments and real arrays', () => {
  const argument = translator.translate(
    'def identity(x):\n    return x\nprint(identity(1000111222333444555))\n',
    'python',
    'fortran'
  );
  assert.match(argument, /identity\(1000111222333444555_8\)/);
  const array = translator.translate(
    'values = [1000111222333444555, 1.5]\n',
    'python',
    'javascript'
  );
  assert.match(array, /\[1000111222333444555\.0, 1\.5\]/);
});

describe('integer arithmetic rounding', () => {
  it('distinguishes source rounding and remainder signs', () => {
    for (const [language, source] of [
      ['python', floor],
      ['python@2', 'print(-7 / 3)\nprint(-7 % 3)\n'],
      ['ruby', 'puts(-7 / 3)\nputs(-7 % 3)\n'],
      ['ruby', 'a = -7\nputs(a.div(3))\nputs(-7 % 3)\n'],
      ['lua', 'print(-7 // 3)\nprint(-7 % 3)\n'],
      ['r', 'print(-7 %/% 3)\nprint(-7 %% 3)\n'],
    ]) {
      assert.deepEqual(
        operators(translator.toMeta(source, language)),
        ['floorDivide', 'modulo'],
        language
      );
    }
    assert.deepEqual(operators(translator.toMeta(trunc, 'c')), [
      'divide',
      'remainder',
    ]);
    assert.deepEqual(operators(translator.toMeta('print(-7 % 3);', 'perl')), [
      'modulo',
    ]);
  });

  it('round-trips both contracts through shared helper algorithms', () => {
    for (const [source, from] of [
      [floor, 'python'],
      [trunc, 'c'],
    ]) {
      const meta = translator.toMeta(source, from);
      for (const language of [
        'javascript',
        'javascript@es5',
        'typescript',
        'python',
        'python@2',
        'ruby',
        'lua',
        'lua@5.1',
        'r',
        'perl',
        'php',
        'php@5',
        'c',
        'cpp',
        'csharp',
        'java',
        'go',
        'rust',
        'nim',
        'fortran',
        'rocq',
        'nasm',
        'gas',
        'arm64',
        'cil',
        'jvm',
        'llvm',
        'wat',
        ...naturalLanguageIds(),
      ]) {
        equivalent(meta, language);
      }
    }
  });

  it('keeps generated floor helpers recognizable when translating C integer zero', () => {
    const source = translator.translate(
      `${floor}print(1 // -3)\nprint(-6 % 3)\n`,
      'python',
      'c'
    );
    for (const to of ['javascript', 'typescript']) {
      const result = checkEquivalence(translator, { source, from: 'c', to });
      assert.equal(result.equivalent, true, JSON.stringify(result.differences));
    }
  });

  it('recognizes signed-integer helpers with a local named result', () => {
    const meta = translator.toMeta(floor, 'python');
    const written = translator.fromMeta(meta, 'javascript');
    assert.match(written, /\bquotient\b/);
    const legacy = written.replace(/\bquotient\b/g, 'result');
    assert.equal(
      meaningDifference(meta, translator.toMeta(legacy, 'javascript')),
      undefined
    );
  });

  it('preserves floor and modulo compound assignments', () => {
    const source = 'value = -7\nvalue //= 3\nvalue %= 2\nprint(value)\n';
    const meta = translator.toMeta(source, 'python');
    assert.deepEqual(operators(meta), ['floorDivide', 'modulo']);
    for (const language of ['javascript', 'python', 'perl', 'rust']) {
      equivalent(meta, language);
    }
  });

  it('retains true division of real Ruby/Python 2 operands', () => {
    for (const language of ['ruby', 'python@2']) {
      const source =
        language === 'ruby' ? 'puts(-7.0 / 3)\n' : 'print(-7.0 / 3)\n';
      assert.deepEqual(operators(translator.toMeta(source, language)), [
        'realDivide',
      ]);
    }
    assert.throws(
      () => translator.translate('print(7.0 // 3)\n', 'python', 'c'),
      /Real floorDivide/
    );
  });

  it('uses fresh helper names and requires the complete unshadowed algorithm', () => {
    const source =
      'def ut_integer_floor_divide(first, second):\n    return first + second\n\nprint(-7 // 3)\n';
    const meta = translator.toMeta(source, 'python');
    equivalent(meta, 'javascript');
    const written = translator.translate(floor, 'python', 'javascript');
    for (const invalid of [
      written.replace('quotient -= 1', 'quotient += 1'),
      written.replace('return quotient;', 'return\nquotient;'),
      `${written}\nconst escaped = utIntegerFloorDivide;`,
      `${written}\nfunction shadow(utIntegerFloorDivide) { return 1; }`,
      `${written}\nfunction utIntegerFloorDivide(first, second) { return 1; }`,
      written.replace(
        'utIntegerFloorDivide(-7, 3)',
        'utIntegerFloorDivide(-7, 3, 9)'
      ),
    ]) {
      assert.ok(
        translator
          .toMeta(invalid, 'javascript')
          .functions.some((f) => f.name === 'ut-integer-floor-divide'),
        invalid
      );
    }
  });
});

it('preserves wide C scalar arguments, intermediate products and formatted results', () => {
  const source =
    'function combine(first, second) { let total = first * second; return Math.floor(total / 3); } console.log(combine(176214841, 13)); console.log(combine(9007199254740991, 1));';
  const output = translator.translate(source, 'javascript', 'c');
  assert.throws(
    () =>
      translator.toMeta(
        'int main(void) { double a = 0.1; printf("%lld\\n", (long long) (a)); return 0; }',
        'c'
      ),
    /needs an integer operand/u
  );
  assert.match(
    output,
    /long long combine\(long long first, long long second\)/u
  );
  assert.match(output, /long long total = first \* second/u);
  assert.match(output, /long long ut_integer_floor_divide/u);
  assert.match(output, /%lld/u);
  assert.ok(
    checkEquivalence(translator, {
      source,
      from: 'javascript',
      to: 'c',
      translation: output,
    }).equivalent
  );
});

it('normalizes integer zero and preserves real negative zero from the C family', () => {
  const source = `int main(void) {
    printf("%d\\n", -1 / 3);
    printf("%d\\n", -6 % 3);
    printf("%f\\n", -0.0 / 3.0);
    return 0;
  }`;
  for (const from of ['c', 'cpp', 'objc']) {
    for (const to of ['javascript', 'javascript@es5', 'typescript']) {
      const written = translator.translate(source, from, to);
      assert.match(written, /-0\.0 \/ 3/);
      assert.deepEqual(
        operators(translator.toMeta(written, to)),
        ['divide', 'add', 'remainder', 'add', 'realDivide'],
        written
      );
      const verified = checkEquivalence(translator, { source, from, to });
      assert.equal(
        verified.equivalent,
        true,
        JSON.stringify(verified.differences)
      );
      const withoutCorrection = written.replace(' % 3 + 0', ' % 3');
      assert.notEqual(withoutCorrection, written);
      assert.equal(
        checkEquivalence(translator, {
          source,
          from,
          to,
          translation: withoutCorrection,
        }).equivalent,
        false
      );
    }
  }
  const javascript = 'console.log(Math.trunc(-1 / 3));\nconsole.log(-6 % 3);\n';
  const typescript = translator.translate(
    javascript,
    'javascript',
    'typescript'
  );
  assert.deepEqual(operators(translator.toMeta(typescript, 'typescript')), [
    'divide',
    'remainder',
  ]);
});

it('reads integer truth tests as explicit boolean predicates after inference', () => {
  for (const [language, source, count] of [
    [
      'python',
      'def odd(n: int):\n    if n % 2:\n        return 1\n    return 0\nprint(odd(-3))\n',
      1,
    ],
    ['python@2', 'n = 2\nwhile n:\n    n -= 1\n', 1],
    ['python', 'x = 2\nif x and not (x % 2):\n    print(x)\n', 2],
    ['javascript', 'let n = 2; while (n) { n -= 1; }', 1],
    ['python', 'x = True\nif x:\n    print(1)\n', 0],
    ['ruby', 'if 0\n  puts(1)\nend\n', 0],
  ]) {
    const meta = translator.toMeta(source, language);
    assert.equal(
      operators(meta).filter((op) => op === 'notEqual').length,
      count,
      source
    );
    if (count) {
      for (const target of ['go', 'rust']) {
        equivalent(meta, target);
      }
    }
  }
});

it('resolves a forwarded boolean before lowering integer conditions', () => {
  const input =
    'function pick(ok) { if (ok) { return 7; } return 3; } function relay(flag) { return pick(flag); } console.log(relay(true));';
  const program = translator.toMeta(input, 'javascript');
  assert.equal(program.functions[0].parameters[0].type, 'boolean');
  assert.deepEqual(operators(program), []);
  for (const to of ['python', 'go', 'rust']) {
    equivalent(program, to);
  }
});

it('widens integer array folds even when every digit is small', () => {
  const source =
    'function digits(a) { let total = 0; for (let i = 0; i < a.length; i++) { total = total * 10 + a[i]; } return total; } console.log(digits([3,0,0,0,0,0,0,0,0,0]));';
  const result = checkEquivalence(translator, {
    source,
    from: 'javascript',
    to: 'c',
  });
  assert.match(result.translation, /long long total = 0LL/u);
  assert.match(result.translation, /%lld/u);
  assert.ok(result.equivalent);
});

it('keeps large products wide through C arrays and calls', () => {
  const source =
    'function store(a) { const result = new Array(1).fill(0); result[0] = a[0] * 100; return result[0]; } console.log(store([50000000]));';
  const result = checkEquivalence(translator, {
    source,
    from: 'javascript',
    to: 'c',
  });
  assert.match(result.translation, /long long result\[/u);
  assert.match(result.translation, /long long a\[\]/u);
  assert.match(result.translation, /\(long long\[\]\)\{50000000LL\}/u);
  assert.ok(result.equivalent);
});

it('widens integer place values updated by a constant factor in C', () => {
  const source =
    'function power(n) { let value = 1; for (let i=0;i<n;i++) {value*=10;} return value; } console.log(power(10));';
  const result = checkEquivalence(translator, {
    source,
    from: 'javascript',
    to: 'c',
  });
  assert.match(result.translation, /long long value = 1LL/u);
  assert.match(result.translation, /%lld/u);
  assert.ok(result.equivalent);
});

it('widens local multiply-adds that build a number from small digits', () => {
  const source =
    'let value = 0; for (let i = 0; i < 10; i++) { value = value * 10 + 3; } console.log(value);';
  for (const [to, type] of [
    ['c', 'long long'],
    ['objc', 'long long'],
    ['cpp', 'std::int64_t'],
    ['java', 'long'],
  ]) {
    const result = checkEquivalence(translator, {
      source,
      from: 'javascript',
      to,
    });
    assert.ok(result.translation.includes(`${type} value`), result.translation);
    assert.ok(result.equivalent, result.translation);
  }
});

it('recognizes Java array fills after checking wide indices', () => {
  const source =
    'function label(n) { const cells = new Array(n * n).fill(""); const marks = new Array(n).fill(3); return `${cells[0]}${marks[0]}`; } console.log(label(3)); console.log(3000000000);';
  for (const to of ['java', 'java@1.4', 'java@5']) {
    const result = checkEquivalence(translator, {
      source,
      from: 'javascript',
      to,
    });
    assert.match(result.translation, /Math\.toIntExact|Integer\.parseInt/u);
    assert.ok(result.equivalent, JSON.stringify(result.differences));
    const partial = result.translation.replace(' < n * n;', ' < n;');
    assert.ok(
      meaningDifference(
        translator.toMeta(source, 'javascript'),
        translator.toMeta(partial, to)
      ).length > 0
    );
  }
});

it('widens chained products on either side of an integer multiplication', () => {
  for (const product of ['k * k * k * k * k', 'k * ((k * k) * (k * k))']) {
    const source = `function power(k) { return ${product}; } console.log(power(249));`;
    for (const [to, type] of [
      ['c', 'long long'],
      ['objc', 'long long'],
      ['cpp', 'std::int64_t'],
      ['java', 'long'],
      ['java@1.4', 'long'],
    ]) {
      const result = checkEquivalence(translator, {
        source,
        from: 'javascript',
        to,
      });
      assert.ok(
        result.translation.includes(`${type} power`),
        result.translation
      );
      assert.ok(result.equivalent, result.translation);
    }
  }
});

it('widens self-addition across calls even when all literals fit in 32 bits', () => {
  const source =
    'function grow(value) { for (let i = 0; i < 32; i++) { value += value; } return value; } console.log(grow(1));';
  for (const [to, type] of [
    ['c', 'long long'],
    ['objc', 'long long'],
    ['cpp', 'std::int64_t'],
    ['java', 'long'],
    ['java@1.4', 'long'],
  ]) {
    const result = checkEquivalence(translator, {
      source,
      from: 'javascript',
      to,
    });
    assert.ok(result.translation.includes(`${type} value`), result.translation);
    assert.ok(result.equivalent, result.translation);
  }
});

it('widens a scaled recurrence carried through a temporary', () => {
  const source =
    'function lucas(b) { let a = 1; let c = 1; for (let i = 2; i < 15; i++) { const next = b * c + a; a = c; c = next; } return c; } console.log(lucas(9));';
  for (const [to, expected] of [
    ['r', 'lucas(9)'],
    ['c', 'long long lucas'],
    ['objc', 'long long lucas'],
    ['cpp', 'std::int64_t lucas'],
    ['java', 'long lucas'],
    ['java@1.4', 'long lucas'],
  ]) {
    const result = checkEquivalence(translator, {
      source,
      from: 'javascript',
      to,
    });
    assert.ok(result.translation.includes(expected), result.translation);
    assert.ok(result.equivalent, result.translation);
  }
});

it('widens products before taking a computed remainder', () => {
  const source =
    'function reduce(q) { const divisor = q * q; let value = divisor - 1; value = value * q % divisor; return value; } console.log(reduce(2000));';
  // R lowers remainder to a helper call. The product still needs 33 bits.
  const r = checkEquivalence(translator, {
    source,
    from: 'javascript',
    to: 'r',
  });
  assert.ok(r.translation.includes('reduce(2000)'), r.translation);
  assert.ok(r.equivalent, r.translation);
  for (const [to, type] of [
    ['c', 'long long'],
    ['objc', 'long long'],
    ['cpp', 'std::int64_t'],
    ['java', 'long'],
    ['java@1.4', 'long'],
  ]) {
    const result = checkEquivalence(translator, {
      source,
      from: 'javascript',
      to,
    });
    assert.ok(result.translation.includes(`${type} value`), result.translation);
    assert.ok(result.equivalent, result.translation);
  }
});

it('widens integer array products accumulated into a slot', () => {
  // Three terms fit separately in int, their sum is 2,700,000,000.
  const source =
    'const factors = [30000, 30000]; const sums = [0]; for (let i=0; i<3; i++) { sums[0] += factors[0] * factors[1]; } console.log(sums[0]);';
  for (const [to, storage] of [
    ['c', 'long long sums['],
    ['objc', 'long long sums['],
    ['cpp', 'std::vector<std::int64_t> sums'],
    ['java', 'long[] sums'],
  ]) {
    const result = checkEquivalence(translator, {
      source,
      from: 'javascript',
      to,
    });
    assert.ok(result.translation.includes(storage), result.translation);
    assert.ok(result.equivalent, result.translation);
  }
});

it('checks wide Java 1.4 array positions using the APIs of that edition', () => {
  const result = checkEquivalence(translator, {
    source:
      'const table = [3000000000]; let i = 0; table[i] += 1; console.log(table[i]);',
    from: 'javascript',
    to: 'java@1.4',
  });
  assert.match(result.translation, /long\[\] table/u);
  assert.match(result.translation, /Integer\.parseInt\(Long\.toString\(i\)\)/u);
  assert.doesNotMatch(result.translation, /toIntExact/u);
  assert.ok(result.equivalent, JSON.stringify(result.differences));
});

it('matches byte array widths in Java and C++ when arithmetic requires 64 bits', () => {
  const source = `import { readFileBytes, writeFileBytes } from "./common-library.mjs";
const bytes = readFileBytes("data");
console.log(bytes[0] + 4294967295);
writeFileBytes("copy", bytes);`;
  for (const [to, reader] of [
    ['java', 'CommonLibrary.readWideFileBytes'],
    ['cpp', 'read_wide_file_bytes'],
  ]) {
    const result = checkEquivalence(translator, {
      source,
      from: 'javascript',
      to,
    });
    assert.ok(result.translation.includes(reader), result.translation);
    assert.ok(result.equivalent, JSON.stringify(result.differences));
  }
});

it('checks wide Java random limits and constructs literal array returns', () => {
  const source = `function draw(seed) {
  return [seed, seed + 1];
}
const pair = draw(Math.floor(Math.random() * 2147483646));
console.log(pair[0] + 4294967295);`;
  const result = checkEquivalence(translator, {
    source,
    from: 'javascript',
    to: 'java',
  });
  assert.match(result.translation, /return new long\[\]/u);
  assert.match(result.translation, /ut_random_below\(2147483646\)/u);
  assert.ok(result.equivalent, JSON.stringify(result.differences));
});

it('reads the qualified type in a widened C++ range loop', () => {
  const source =
    'const data = [1, 2]; let n = 0; for (const byte of data) n = n * 256 + byte; console.log(n);';
  const meta = translator.toMeta(source, 'javascript');
  const written = translator.fromMeta(meta, 'cpp');
  assert.match(written, /for \(std::int64_t byte : data\)/u);
  assert.equal(
    meaningDifference(meta, translator.toMeta(written, 'cpp')),
    undefined
  );
});

it('reads adjacent index and negative value slots in controlled templates', () => {
  const python = 'x = [0, 1]\nx[0] = -1\nif x[0] == -2:\n    print(3)\n';
  for (const id of ['minimal-punjabi', 'minimal-gujarati']) {
    const words = translator.translate(python, 'python', id);
    assert.equal(translator.translate(words, id, 'python'), python);
  }
});

for (const [to, parameter, allocation, product] of [
  ['csharp', 'long seed', 'new long[2L]', '48271L'],
  ['csharp@5', 'long seed', 'new long[2L]', '48271L'],
  ['kotlin', 'seed: Long', 'LongArray(Math.toIntExact(2L))', '48271L'],
  ['crystal', 'def draw(seed)', 'Array.new(2_i64, 0_i64)', '48271_i64'],
]) {
  it(`widens the product before taking a remainder in ${to}`, () => {
    const source = `function draw(seed) {
      const table = new Array(2).fill(0);
      let state = seed;
      for (let i = 0; i < 2; i++) {
        state = state * 48271 % 2147483647;
        table[i] = state;
      }
      return table[1];
    }
    console.log(draw(100000));`;
    const result = checkEquivalence(translator, {
      source,
      from: 'javascript',
      to,
    });
    const code = result.translation;
    for (const token of [parameter, allocation, product]) {
      assert.ok(code.includes(token), code);
    }
    assert.ok(result.equivalent, JSON.stringify(result.differences));
  });
  it(`carries wide arguments through array literals and returns in ${to}`, () => {
    const result = checkEquivalence(translator, {
      source:
        'function first(a) { return a[0]; } console.log(first([4000000000000000]));',
      from: 'javascript',
      to,
    });
    assert.ok(
      result.translation.includes(
        to === 'crystal' ? '4000000000000000_i64' : '4000000000000000L'
      ),
      result.translation
    );
    if (to === 'kotlin') {
      assert.match(result.translation, /a: LongArray/u);
      assert.match(result.translation, /longArrayOf\(/u);
    }
    assert.ok(result.equivalent, JSON.stringify(result.differences));
  });
}

it('keeps Kotlin size and text comparison results comparable to wide integers', () => {
  const source = `function pick(a, word) {
    if (word !== "" && a.length === 1) { return a[0]; }
    return 0;
  }
  console.log(pick([4000000000000000], "first"));`;
  const result = checkEquivalence(translator, {
    source,
    from: 'javascript',
    to: 'kotlin',
  });
  assert.match(result.translation, /a\.size\.toLong\(\) == 1L/u);
  assert.match(
    result.translation,
    /ut_scalar_compare\(left: String, right: String\): Long/u
  );
  assert.ok(result.equivalent, JSON.stringify(result.differences));
});

it('passes large Nim integer literals to native int parameters', () => {
  const result = checkEquivalence(translator, {
    source:
      'function first(n) { return n; } console.log(first(4000000000000000)); console.log(first(-2147483649)); console.log(first(2147483647));',
    from: 'javascript',
    to: 'nim',
  });
  for (const token of [
    'first(system.int(4000000000000000))',
    'first(system.int(-2147483649))',
    'first(2147483647)',
  ]) {
    assert.ok(result.translation.includes(token), result.translation);
  }
  assert.ok(result.equivalent, JSON.stringify(result.differences));
});

it('widens Fibonacci sums stored back into an integer array', () => {
  const source = `function fib(n) {
    const terms = new Array(n + 1).fill(0);
    terms[1] = 1;
    for (let i = 2; i < n + 1; i++) {
      terms[i] = terms[i - 1] + terms[i - 2];
    }
    return terms[n];
  }
  console.log(fib(47));`;
  for (const [to, allocation] of [
    ['csharp', 'new long['],
    ['csharp@5', 'new long['],
    ['kotlin', 'LongArray('],
    ['crystal', '0_i64'],
  ]) {
    const result = checkEquivalence(translator, {
      source,
      from: 'javascript',
      to,
    });
    assert.ok(result.translation.includes(allocation), result.translation);
    assert.ok(result.equivalent, JSON.stringify(result.differences));
  }
});

it('checks the capacity before recovering appends through JVM index conversions', () => {
  const source = `function build() {
    const a = [1, 1];
    for (let i = 1; i < 47; i++) {
      a.push(a[i - 1] + a[i]);
    }
    return a[47];
  }
  console.log(build());`;
  for (const to of ['java', 'java@1.4', 'java@5', 'kotlin']) {
    const options = { source, from: 'javascript', to };
    const result = checkEquivalence(translator, options);
    assert.ok(result.equivalent, JSON.stringify(result.differences));
    const translation = result.translation.replace('48L', '49L');
    assert.notEqual(translation, result.translation);
    assert.ok(
      !checkEquivalence(translator, { ...options, translation }).equivalent,
      to
    );
  }
});

it('raises a recursive Bash bit only when every observation is a condition', () => {
  const shell = `test_bit() {
  local n=$1
  if (( n > 1 )); then
    test_bit $(( (n / 2) )); return
  fi
  REPLY=1; return
}
if (( (!$(test_bit 4; echo $REPLY)) )); then
  printf '%s\\n' 7
fi
`;
  const type = (text) =>
    translator.toMeta(text, 'bash').functions[0].returnType;
  assert.equal(type(shell), 'boolean');
  assert.equal(type(shell.split('if (( (!')[0]), 'integer');
  assert.equal(
    type(`${shell}test_bit 5\nprintf '%s\\n' "$REPLY"\n`),
    'integer'
  );
  assert.equal(type(shell.replace('REPLY=1', 'REPLY=3')), 'integer');
  assert.equal(
    type(
      shell.replace(
        'test_bit $(( (n / 2) )); return',
        'REPLY=$(( 1 + $(test_bit 1; echo $REPLY) )); return'
      )
    ),
    'integer'
  );
});
