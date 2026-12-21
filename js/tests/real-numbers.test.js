import { describe, expect, it } from 'test-anywhere';
import { readFileSync } from 'node:fs';
import assert from 'node:assert/strict';
import { sameMeaning } from '../src/meta/tree.js';

import {
  checkEquivalence,
  createTranslator,
  formatMeta,
  translate,
} from '../src/index.js';
import { grammarLanguageIds } from '../src/formal/languages.js';
import { machineTargetIds } from '../src/formal/machine.js';

const translator = createTranslator();
const halves = 'let x = 7 / 2;\nlet y = 1.5 * 2;\nconsole.log(x + y);\n';
const python = 'x = 7 / 2\nprint(x)\n';

describe('real numbers', () => {
  it('keeps real counters and bounds out of integer ranges', () => {
    for (const source of [
      'let i = 1.0; while (i < 3.0) { console.log(i); i += 1.0; }',
      'for (let i = 1; i < 3; i += 1.0) { console.log(i); }',
      'const first = 0.5; for (let i = first; i < 3; i++) { console.log(i); }',
      'const limit = 2.5; let i = 0; while (i < limit) { console.log(i); i++; }',
      'const limit = 2.5; for (let i = 0; i <= limit; i++) { if (i === 1) continue; console.log(i); }',
    ]) {
      const original = translator.toMeta(source, 'javascript');
      assert.equal(original.main.statements.at(-1).kind, 'While', source);
      if (source.includes('<=')) {
        assert.match(
          translate(source, 'javascript', 'python'),
          /while i <= limit:/u
        );
      }
      for (const target of [
        'python',
        'rust',
        'go',
        'javascript',
        'javascript@es5',
        'typescript',
      ]) {
        const output = translate(source, 'javascript', target);
        assert.ok(
          sameMeaning(original, translator.toMeta(output, target)),
          output
        );
      }
    }
    const integers = 'let i = 1; while (i < 3) { console.log(i); i++; }';
    assert.match(translate(integers, 'javascript', 'python'), /range\(1, 3\)/u);
  });

  it('propagates real arguments and results through deep forwarding calls', () => {
    for (const depth of [4, 9]) {
      const wrappers = Array.from(
        { length: depth - 1 },
        (_, i) => `def step${i}(x):\n    return step${i + 1}(x)\n`
      );
      const leaf = `def step${depth - 1}(x):\n    return 1.0 - x\n`;
      for (const stages of [
        [leaf, ...wrappers],
        [...wrappers, leaf],
      ]) {
        const source = `${stages.join('\n')}\nprint(step0(0.25))\n`;
        const original = translator.toMeta(source, 'python');
        for (const target of ['go', 'rust']) {
          const output = translate(source, 'python', target);
          assert.match(output, /return 1\.0 - x[;\n]/u);
          assert.ok(
            sameMeaning(original, translator.toMeta(output, target)),
            output
          );
        }
      }
    }
  });

  it('reads literals with a point or an exponent as reals', () => {
    const meta = formatMeta(
      translator.toMeta(
        'let a = 1.5;\nlet b = 1e3;\nlet c = 2;\n',
        'javascript'
      )
    );
    expect(meta).toContain('number 1.5 (type real)');
    expect(meta).toContain('number 1000 (type real)');
    expect(meta).toContain('number 2 (type integer)');
  });

  it('reads `/` of JavaScript and Python 3 as true division', () => {
    const meta = formatMeta(translator.toMeta(python, 'python'));
    expect(meta).toContain('binary realDivide (type real)');
    expect(translate(python, 'python', 'javascript')).toBe(
      'const x = 7 / 2;\nconsole.log(x);\n'
    );
  });

  it('writes a true division with real operands where `/` divides integers', () => {
    expect(translate(halves, 'javascript', 'python')).toBe(
      'x = 7 / 2\ny = 1.5 * 2\nprint(x + y)\n'
    );
    expect(translate(halves, 'javascript', 'rust')).toBe(
      'fn main() {\n    let x: f64 = 7.0 / 2.0;\n    let y: f64 = 1.5 * 2.0;\n    println!("{}", x + y);\n}\n'
    );
    expect(translate(halves, 'javascript', 'c')).toContain(
      'int main(void) {\n    double x = 7.0 / 2;\n    double y = 1.5 * 2;\n    printf("%s\\n", ut_real_text(x + y).text);\n}\n'
    );
    expect(translate(halves, 'javascript', 'java')).toContain(
      '        double x = 7.0 / 2;\n        double y = 1.5 * 2;\n'
    );
    expect(translate(halves, 'javascript', 'go')).toContain('x := 7.0 / 2.0');
  });

  it('converts integer variables that meet a real', () => {
    const source =
      'function average(total, count) {\n  return total / count;\n}\nconsole.log(average(7, 2));\n';
    expect(translate(source, 'javascript', 'c')).toContain(
      'double average(int total, int count) {\n    return (double) total / count;'
    );
    expect(translate(source, 'javascript', 'rust')).toContain(
      'total as f64 / count as f64'
    );
    expect(translate(source, 'javascript', 'go')).toContain(
      'float64(total) / float64(count)'
    );
  });

  it('keeps integer division apart from true division', () => {
    const source = 'a = 17\nb = 5\nprint(a // b)\nprint(a / b)\n';
    const javascript = translate(source, 'python', 'javascript');
    expect(javascript).toContain('console.log(utIntegerFloorDivide(a, b));');
    expect(javascript).toContain('console.log(a / b);');
    const c = 'int main(void) {\n    int a = 7 / 2;\n    return 0;\n}\n';
    expect(translate(c, 'c', 'javascript')).toContain(
      'const a = Math.trunc(7 / 2);'
    );
    expect(translate(c, 'c', 'python')).toContain(
      'a = ut_integer_divide(7, 2)'
    );
  });

  it('reads real declarations and %g placeholders of C', () => {
    const source =
      '#include <stdio.h>\n\nint main(void) {\n    double y = 3;\n    printf("%g\\n", y / 2);\n    return 0;\n}\n';
    expect(translate(source, 'c', 'rust')).toContain(
      'let y: f64 = 3.0;\n    println!("{}", y / 2.0);'
    );
    expect(translate(source, 'c', 'python')).toContain('y = 3.0\nprint(y / 2)');
  });

  it('turns `/=` into the division of the source language', () => {
    const source = 'y = 10\ny /= 4\nprint(y)\n';
    expect(translate(source, 'python', 'rust')).toContain(
      'let mut y: f64 = 10.0;\n    y /= 4.0;'
    );
  });
});

describe('integer division and remainder', () => {
  it('reads Visual Basic slash assignment as true division', () => {
    const source = 'let x = 7.0; x = x / 2.0; console.log(x);';
    expect(translate(source, 'javascript', 'vb')).toContain('x /= 2.0');
    expect(readBack(source, 'vb')).toContain('binary realDivide (type real)');
  });

  it('respects the remainder spelling in compound assignments', () => {
    const source = 'let n = 988; n = n % 200; n += 1; console.log(n);';
    for (const [target, line] of [
      ['vb', 'n = n Mod 200'],
      ['nim', 'n = n mod 200'],
      ['c', 'n %= 200'],
    ]) {
      const written = translate(source, 'javascript', target);
      expect(written).toContain(line);
      expect(written).toContain('n += 1');
      expect(
        sameMeaning(
          translator.toMeta(source, 'javascript'),
          translator.toMeta(written, target)
        )
      ).toBe(true);
    }
  });

  it('preserves grouped numerator and denominator operations in every wrapper grammar', () => {
    const source = readFileSync(
      new URL('../../examples/arithmetic/division.c', import.meta.url),
      'utf8'
    );
    const meta = translator.toMeta(source, 'c');
    for (const language of [
      'javascript',
      'javascript@es5',
      'typescript',
      'perl',
      'php@5',
      'lua@5.1',
      'matlab',
    ]) {
      const written = translator.fromMeta(meta, language);
      assert.ok(
        sameMeaning(meta, translator.toMeta(written, language)),
        `${language}: ${written}`
      );
    }
  });
});

function readBack(source, target) {
  const meta = translator.toMeta(source, 'javascript');
  const written = translator.fromMeta(meta, target);
  const result = translator.toMeta(written, target);
  assert.ok(sameMeaning(meta, result), `${target}: ${formatMeta(result)}`);
  return formatMeta(result);
}

it('rounds Go real products before subtraction even across assignments', () => {
  const source = `const a = 3.0;
const b = 1.0 / a;
let product = a;
product *= b;
console.log(1.0 - a * b);
console.log(1.0 - product);
console.log(3 * 7);`;
  const written = translate(source, 'javascript', 'go');
  expect(written).toContain('1.0 - float64(a * b)');
  expect(written).toContain('product = float64(product * b)');
  expect(written).not.toContain('float64(3 * 7)');
  readBack(source, 'go');
});

it('preserves nested Go array fills and evaluates a fill once even at length zero', () => {
  for (const source of [
    'function first(a) { return a[0]; } console.log(first(new Array(2).fill(0.5)));',
    'function first(a) { return a[0]; } console.log(first(new Array(2).fill(7)));',
    'function first(a) { return a[0]; } console.log(first(new Array(2).fill("yes")));',
    'function get() { console.log(7); return 5; } const a = new Array(0).fill(get()); console.log(a.length);',
  ]) {
    const written = translate(source, 'javascript', 'go');
    assert.match(written, /utA\[utI\] = utV/u);
    readBack(source, 'go');
    const changed = written.replace('utA[utI] = utV', 'utA[utI] = utA[utI]');
    assert.throws(() => translator.toMeta(changed, 'go'));
  }
});

describe('Octave real output', () => {
  it('keeps printed Octave reals round-trippable and isolates the formatter', () => {
    const source = `function utRealText(value) { return value * 2.0; }
const total = 17.828125;
console.log(\`total \${total}\`);
console.log(utRealText(total));
`;
    const written = translate(source, 'javascript', 'matlab');
    assert.match(written, /function output = ut_real_text2\(value\)/u);
    assert.ok(
      written.includes("fprintf('total %s\\n', ut_real_text2(total));")
    );
    readBack(source, 'matlab');
    assert.doesNotMatch(
      translate('console.log(4);', 'javascript', 'matlab'),
      /ut_real_text/u
    );
  });
});

it('round-trips Perl references with real array arguments and element updates', () => {
  const source = `function total(values) {
let sum = 0.0;
for (const value of values) sum += value;
return sum;
}
const sample = new Array(1 + 1).fill(2.5);
sample[0] += 1.0;
console.log(sample.length);
console.log(total(sample));
console.log(total([1.5]));
`;
  const written = translate(source, 'javascript', 'perl');
  assert.match(written, /for my \$value \(@\{\$values\}\)/u);
  assert.match(written, /\$sample->\[0\] = \$sample->\[0\] \+ 1\.0;/u);
  assert.match(written, /total\(\[1\.5\]\)/u);
  assert.match(readBack(source, 'perl'), /for-each value/u);

  const legacy = written.replace(
    'print(total([1.5])',
    'my @singleton = (1.5);\nprint(total(\\@singleton)'
  );
  assert.match(
    translate(legacy, 'perl', 'javascript'),
    /singleton = \[1\.5\]/u
  );
});

it('reads C-family array declarators with a separate count', () => {
  const source = readFileSync(
    new URL(
      '../../experiments/issue-57-session/c-array-parameter.c',
      import.meta.url
    ),
    'utf8'
  );
  for (const language of ['c', 'objc']) {
    const original = translator.toMeta(source, language);
    assert.match(
      formatMeta(original),
      /parameter values \(type array<real>\)/u
    );
    const written = translate(source, language, 'javascript');
    assert.match(written, /function squares\(values, count\)/u);
    assert.ok(sameMeaning(original, translator.toMeta(written, 'javascript')));
    assert.throws(
      () =>
        translator.toMeta(
          source.replace(
            'index < count',
            'index < sizeof values / sizeof values[0]'
          ),
          language
        ),
      /sizeof on a C array parameter measures a pointer/u
    );
  }
});

it('preserves computed real elements in C compound arrays', () => {
  const source =
    'function first(xs) { return xs[0]; } function twice(x) { return x * 2.0; } console.log(first([twice(1.25) + 0.5]));';
  const original = translator.toMeta(source, 'javascript');
  for (const language of ['c', 'objc']) {
    const written = translate(source, 'javascript', language);
    assert.match(written, /first\(\(double\[\]\)\{twice\(1\.25\) \+ 0\.5\}/u);
    assert.ok(sameMeaning(original, translator.toMeta(written, language)));
    assert.throws(
      () =>
        translator.toMeta(written.replace('(double[])', '(int[])'), language),
      /C compound arrays/u
    );
    assert.throws(
      () =>
        translator.toMeta(
          written.replace('{twice', '{twice(2.0), twice'),
          language
        ),
      /independent real elements/u
    );
  }
});

it('sequences real array elements before C calls and checks their positions', () => {
  const source =
    'function get(xs, i) { return xs[i]; } function twice(x) { console.log(x); return x * 2.0; } console.log(get([twice(1.25), 7, twice(3.0)], 2));';
  const original = translator.toMeta(source, 'javascript');
  for (const language of ['c', 'objc']) {
    const written = translate(source, 'javascript', language);
    const prefix = language === 'c' ? 'ut_evaluation' : 'utEvaluation';
    assert.match(
      written.replaceAll(prefix, 'tmp'),
      /tmp1 = twice\(1\.25\).*tmp2 = twice\(3\.0\).*get\(\(double\[\]\)\{tmp1, 7.0, tmp2\}, 2\)/u
    );
    assert.ok(sameMeaning(original, translator.toMeta(written, language)));
    const swapped = written.replace(
      `{${prefix}1, 7.0, ${prefix}2}`,
      `{${prefix}2, 7.0, ${prefix}1}`
    );
    assert.ok(!sameMeaning(original, translator.toMeta(swapped, language)));
  }
});

it('round-trips numeric array parameters with explicit counts in C and Objective-C', () => {
  const source = readFileSync(
    new URL(
      '../../examples/programs/collections/numeric-array-counts.js',
      import.meta.url
    ),
    'utf8'
  );
  const original = translator.toMeta(source, 'javascript');
  for (const language of ['c', 'objc']) {
    const written = translate(source, 'javascript', language);
    assert.match(written, /double squares\(double values\[\], int count\)/u);
    assert.match(
      written,
      /squares\(\(double\[\]\)\{1\.5, -2\.25, 4\.0\}, 2\)/u
    );
    assert.match(written, /first\(\(int\[\]\)\{8, -9\}\)/u);
    assert.ok(sameMeaning(original, translator.toMeta(written, language)));
    assert.ok(
      sameMeaning(
        original,
        translator.toMeta(written.replace('{8, -9}', '{8.75, -9.75}'), language)
      )
    );
  }
});

it('carries numeric array lengths through C and Objective-C calls', () => {
  const source = readFileSync(
    new URL(
      '../../examples/programs/collections/numeric-array-lengths.js',
      import.meta.url
    ),
    'utf8'
  ).replace(
    'return values[values.length - 1];',
    'values[0] += 1.0; return values[values.length - 1];'
  );
  const original = translator.toMeta(source, 'javascript');
  for (const language of ['c', 'objc']) {
    const written = translate(source, 'javascript', language);
    assert.match(written, /typedef int ut_array_length;/u);
    assert.match(written, /update\(values, ut_count[0-9]*\)/u);
    assert.match(written, /sizeof samples \/ sizeof samples\[0\]/u);
    assert.match(written, /forward\(\(double\[\]\)\{0\.0\}, 0\)/u);
    assert.ok(sameMeaning(original, translator.toMeta(written, language)));
    assert.match(written, /double empty\[ut_empty_array\];/u);
    assert.match(written, /sizeof empty\[0\]\) - 1/u);
    assert.throws(
      () =>
        translator.toMeta(
          written.replace('sizeof empty[0]) - 1', 'sizeof empty[0])'),
          language
        ),
      /must exclude its storage element/u
    );
    for (const invalid of [
      written.replace('sizeof samples[0]', 'sizeof samples'),
      written.replace(
        'update((double[]){4.0}, 1)',
        'update((double[]){4.0}, 2)'
      ),
    ]) {
      assert.notEqual(invalid, written);
      assert.throws(
        () => translator.toMeta(invalid, language),
        /does not pass the length of its array argument/u
      );
    }
  }
  const collision = source.replace(
    'console.log(samples[0]);',
    'function ut_array_length(value) { return value; } console.log(ut_array_length(samples[0]));'
  );
  assert.match(
    translate(collision, 'javascript', 'c'),
    /typedef int ut_array_length2;/u
  );
});

it('retains the logical length of a possibly empty variable length array', () => {
  const source =
    'function measure(n) { const items = new Array(n).fill(2); return items.length; } console.log(measure(0)); console.log(measure(2));';
  for (const language of ['c', 'objc']) {
    const written = translate(source, 'javascript', language);
    assert.ok(
      written.includes('ut_heap_i32(items, n, ut_empty_array)'),
      written
    );
    assert.ok(
      sameMeaning(
        translator.toMeta(source, 'javascript'),
        translator.toMeta(written, language)
      )
    );
    assert.throws(
      () =>
        translator.toMeta(
          written.replace('ut_heap_size(items) - 1', 'ut_heap_size(items)'),
          language
        ),
      /must exclude its storage element/u
    );
  }
});

it('checks C array allocation, ownership and widths before restoring bounds', () => {
  for (const language of ['c', 'objc']) {
    for (const [source, expected] of [
      [
        'import {writeFileBytes} from "./common-library.mjs";\nconst a = new Array(0).fill(65); writeFileBytes("out", a);',
        'ut_heap_write("out", a)',
      ],
      [
        'import {writeFileBytes} from "./common-library.mjs";\nconst a = [65, 66]; console.log(4294967297); writeFileBytes("out", a);',
        '#define UT_WIDE_FILE_BYTES 1',
      ],
      [
        'const a = new Array(1048577).fill(1); console.log(a.length);',
        'ut_heap_i32(a, 1048577, 0)',
      ],
      [
        'function f(n) { const a = new Array(n).fill(0.5); return a[0]; } console.log(f(2));',
        'ut_heap_real(a, n, ut_empty_array)',
      ],
      [
        'function f(n) { const a = new Array(n).fill("a"); return a[0]; } console.log(f(2));',
        'ut_heap_text(a, n, ut_empty_array)',
      ],
      [
        'function ut_heap_size(n) { const a = new Array(n).fill(2); return a.length; } console.log(ut_heap_size(0));',
        language === 'c' ? 'ut_heap2_size(a)' : 'ut_heap_size(a)',
      ],
      [
        'function count(values) {return values.length;} function f(n) { const a = new Array(n).fill(2); return count(a); } console.log(f(0));',
        'count(a, ut_heap_size(a) - 1)',
      ],
    ]) {
      const written = translate(source, 'javascript', language);
      assert.ok(written.includes(expected), written);
      assert.ok(
        sameMeaning(
          translator.toMeta(source, 'javascript'),
          translator.toMeta(written, language)
        ),
        source
      );
    }
    const source =
      'function f(n) { const a = new Array(n).fill(2); return a.length; } console.log(f(2));';
    const written = translate(source, 'javascript', language);
    for (const altered of [
      written.replace('ut_heap_size(a) - 1', 'ut_heap_size(n) - 1'),
      written.replace(
        'ut_heap_size(a) - 1',
        '(int) (sizeof a / sizeof a[0]) - 1'
      ),
      written.replace(
        'ut_heap_i32(a, n, ut_empty_array)',
        'ut_heap_i32(a, n, 0)'
      ),
      written.replace('malloc(count * width)', 'malloc(width)'),
    ]) {
      assert.notEqual(written, altered);
      assert.throws(
        () => translator.toMeta(altered, language),
        /Invalid C array storage/u
      );
    }
  }
});

it('preserves a named empty array when no function requires a companion count', () => {
  const source = 'const empty = Array(0).fill(3.0); console.log(empty.length);';
  const original = translator.toMeta(source, 'javascript');
  for (const language of ['c', 'objc']) {
    const written = translate(source, 'javascript', language);
    assert.ok(sameMeaning(original, translator.toMeta(written, language)));
  }
});

it('round-trips numeric array arguments in machine code', () => {
  const source = readFileSync(
    new URL(
      '../../examples/programs/collections/numeric-array-arguments.js',
      import.meta.url
    ),
    'utf8'
  );
  const original = translator.toMeta(source, 'javascript');
  for (const language of [
    'arm64',
    'cil',
    'gas',
    'jvm',
    'llvm',
    'nasm',
    'wat',
  ]) {
    const written = translate(source, 'javascript', language);
    const reread = translator.toMeta(written, language);
    assert.ok(sameMeaning(original, reread), language);
    const formatted = formatMeta(reread);
    assert.match(formatted, /parameter values \(type array<real>\)/u);
    assert.match(formatted, /parameter values \(type array\)/u);
    if (language === 'jvm') {
      assert.match(written, /\.var 0 is values \[J\n\s+\.var 1 is index J/u);
    }
  }
});

it('round-trips Fortran assumed-shape numeric array parameters', () => {
  const source = readFileSync(
    new URL(
      '../../examples/programs/collections/numeric-array-assumed-shape.js',
      import.meta.url
    ),
    'utf8'
  );
  const written = translate(source, 'javascript', 'fortran');
  assert.match(written, /real\(8\), dimension\(:\) :: values/u);
  assert.match(written, /integer\(8\), dimension\(:\) :: items/u);
  assert.match(written, /real\(8\), allocatable, dimension\(:\) :: empty/u);

  const independent = written
    .replace('dimension(:) :: values', 'dimension(:), intent(in) :: values')
    .replace(', dimension(:) :: items', ', intent(in) :: items(:)');
  assert.notEqual(independent, written);
  const reread = translator.toMeta(independent, 'fortran');
  assert.ok(sameMeaning(translator.toMeta(source, 'javascript'), reread));
  const formatted = formatMeta(reread);
  assert.match(formatted, /parameter values \(type array<real>\)/u);
  assert.match(formatted, /parameter items \(type array\)/u);
});

it('reads Octave numeric array parameters indexed with parentheses', () => {
  const source = `function lookup(table, first, second) {
  return table[first + second] - table[first];
}
const quarters = [0, 0, 1, 2, 4];
console.log(lookup(quarters, 1, 3));
`;
  assert.match(readBack(source, 'matlab'), /parameter table \(type array\)/u);
});

describe('numeric array parameters', () => {
  it('round-trips an Octave loop over scalar elements of a numeric vector', () => {
    const source = `function total(values) {
  let sum = 0.0;
  for (const value of values) sum += value;
  return sum;
}
const sample = [1.5, 2.25];
console.log(total(sample));
`;
    const written = translate(source, 'javascript', 'matlab');
    assert.match(written, /for value = builtin\('reshape', values, 1, \[\]\)/u);
    assert.match(readBack(source, 'matlab'), /for-each value/u);
    assert.throws(
      () =>
        translator.toMeta(
          written.replace('values, 1, []', 'values, 2, []'),
          'matlab'
        ),
      /MATLAB iteration expects a scalar range or a row vector/u
    );
  });

  it('round-trips Visual Basic real array parameters and zero-length arrays', () => {
    const { source } = JSON.parse(
      readFileSync(
        new URL('../../examples/rosetta/780.json', import.meta.url),
        'utf8'
      )
    );
    const meta = readBack(source, 'vb');
    assert.match(meta, /parameter .+ \(type array<real>\)/u);
    const writer = translator.fromMeta(
      translator.toMeta(source, 'javascript'),
      'vb'
    );
    const alternate = writer.replace(
      'values As Double()',
      'values() As Double'
    );
    assert.notEqual(alternate, writer);
    assert.ok(
      sameMeaning(
        translator.toMeta(writer, 'vb'),
        translator.toMeta(alternate, 'vb')
      )
    );
  });
});

describe('Ada array parameters and results', () => {
  it('round-trips Ada unconstrained array parameters and their lengths', () => {
    const source = `function total(values) {
  let result = 0.0;
  for (const value of values) {
    result = result + value;
  }
  return result;
}
const sample = [1.5, 2.5];
console.log(total(sample));
`;
    assert.match(
      translate(source, 'javascript', 'ada'),
      /function Total \(Values : Real_Array\) return Long_Float/iu
    );
    assert.match(readBack(source, 'ada'), /for-each value/u);
    const integers =
      'function first(items) { return items[0]; }\nconst sample = [8, 9];\nconsole.log(first(sample));\n';
    assert.match(
      translate(integers, 'javascript', 'ada'),
      /function First \(Items : Integer_Array\)/iu
    );
    assert.match(readBack(integers, 'ada'), /index/u);
  });

  it('owns dynamically sized Ada arrays until their block finishes', () => {
    const source =
      'function check(utHeapPool, n) { const sample = new Array(n).fill(utHeapPool); sample[0] = 9; return sample[0]; } console.log(check(4, 1048577));';
    const output = translate(source, 'javascript', 'ada');
    assert.match(output, /System\.Pool_Local\.Unbounded_Reclaim_Pool/u);
    assert.match(
      output,
      /renames .*'\(new Integer_Array'\[0 \.\. N - 1 => Ut_Heap_Pool\]\)\.all/iu
    );
    assert.match(readBack(source, 'ada'), /index/u);
    for (const changed of [
      output.replace('0 .. N', '1 .. N'),
      output.replace("'Storage_Pool use ", "'Storage_Pool use Other_"),
      output.replace('new Integer_Array', 'new Real_Array'),
    ]) {
      assert.notEqual(changed, output);
      assert.throws(() => translator.toMeta(changed, 'ada'));
    }
  });

  it('round-trips Ada text arrays with different element lengths', () => {
    const source =
      'function first(items) {return items[0];}\n' +
      'const words = ["short", "longer"];\n' +
      'console.log(first(words));\nconsole.log(first(["small", "larger"]));\n';
    const output = translate(source, 'javascript', 'ada');
    assert.match(output, /of Unbounded_String;/iu);
    assert.match(
      output,
      /Text_Array'\[0 => Ada\.Strings\.Unbounded\.To_Unbounded_String \("small"\)/iu
    );
    assert.match(readBack(source, 'ada'), /index/u);
  });

  it('keeps Ada array results initialized by function calls', () => {
    const source =
      'function make(n) {const values = new Array(n).fill(3);return values;}\n' +
      'const other = make(2);\nconsole.log(other[1]);\n';
    const output = translate(source, 'javascript', 'ada');
    assert.match(output, /Integer_Array := Make \(2\);/iu);
    assert.match(readBack(source, 'ada'), /index/u);
  });

  it('preserves Ada control characters in text arrays and output', () => {
    const source =
      'const fields = ["a\\tb", "\\r\\n", "c\fd"];\n' +
      'console.log(fields[0]);\nconsole.log("x\\ty");\n';
    const output = translate(source, 'javascript', 'ada');
    for (const control of ['HT', 'CR', 'LF', 'FF']) {
      assert.ok(output.includes(`Ada.Characters.Latin_1.${control}`));
    }
    assert.match(readBack(source, 'ada'), /index/u);
  });

  it('round-trips zero-based Ada array literals passed to subprograms', () => {
    const source = readFileSync(
      new URL(
        '../../examples/programs/collections/numeric-array-arguments.js',
        import.meta.url
      ),
      'utf8'
    );
    const written = translate(source, 'javascript', 'ada');
    assert.match(written, /Real_Array'\[0 => 1\.5, 1 => 2\.25, 2 => 4\.0\]/iu);
    assert.match(written, /Real_Array'\[0 => 3\.5\]/iu);
    assert.match(written, /Total \(\[0 \.\. -1 => <>\]\)/iu);
    assert.match(written, /Integer_Array'\[0 => 9, 1 => 8\]/iu);
    assert.match(readBack(source, 'ada'), /for-each value/u);
    assert.throws(
      () =>
        translator.toMeta(written.replace('[0 => 3.5]', '[1 => 3.5]'), 'ada'),
      /Ada array literal indices must start at zero and be consecutive/u
    );
  });
});

it('preserves Pascal CR, LF and NUL in text', () => {
  const source = 'const field = "a\\r\\nb\\0c";\nconsole.log(field);\n';
  const written = translate(source, 'javascript', 'pascal');
  for (const code of [0, 10, 13]) {
    assert.ok(written.includes(`System.Chr(${code})`));
  }
  readBack(source, 'pascal');
});

describe('open arrays and slices', () => {
  it('round-trips Pascal open array parameters and empty real vectors', () => {
    const { source } = JSON.parse(
      readFileSync(
        new URL('../../examples/rosetta/780.json', import.meta.url),
        'utf8'
      )
    );
    const meta = readBack(source, 'pascal');
    assert.match(meta, /parameter .+ \(type array<real>\)/u);
    assert.match(meta, /for-each value/u);

    const written = translate(source, 'javascript', 'pascal');
    assert.match(written, /\(const values: array of Double\)/iu);
    assert.throws(
      () =>
        translator.toMeta(
          written.replace(/\(const values:/iu, '(values:'),
          'pascal'
        ),
      /Pascal open array parameters require const/u
    );
  });

  it('round-trips Zig numeric slice parameters, named arrays and literals', () => {
    const { source } = JSON.parse(
      readFileSync(
        new URL('../../examples/rosetta/780.json', import.meta.url),
        'utf8'
      )
    );
    const program = `${source}\nconsole.log(sumSquares([1.5, 2.5]));\n`;
    const written = translate(program, 'javascript', 'zig');
    assert.match(written, /fn sumSquares\(values: \[\]const f64\)/u);
    assert.match(written, /sumSquares\(singleton\[0\.\.\]\)/u);
    assert.match(written, /sumSquares\(&\.\{/u);
    assert.match(readBack(program, 'zig'), /for-each value/u);
    assert.throws(() =>
      translator.toMeta(
        written.replace('singleton[0..]', 'singleton[1..]'),
        'zig'
      )
    );

    const integers =
      'function first(items) { return items[0]; }\nconsole.log(first([8, 9]));\n';
    assert.match(translate(integers, 'javascript', 'zig'), /\[\]const i64/u);
    assert.match(readBack(integers, 'zig'), /index/u);
  });

  it('keeps returned Zig numeric arrays alive for the caller', () => {
    const source =
      'function make(n) { const result = new Array(n).fill(0); result[0] = 4; return result; }\nconst sample = make(2);\nconsole.log(sample[0]);\n';
    const written = translate(source, 'javascript', 'zig');
    assert.match(written, /fn make\(n: i64\) \[\]i64/u);
    assert.doesNotMatch(written, /free\(result\)/u);
    assert.match(written, /defer common_library\.releaseInput\(\);/u);
    assert.match(readBack(source, 'zig'), /index/u);
    const real =
      'function pair(a) { const values = [a, 2.5]; return values; }\nconst sample = pair(1.5);\nconsole.log(sample[1]);\n';
    const pair = translate(real, 'javascript', 'zig');
    assert.match(pair, /fn pair\(a: f64\) \[\]f64/u);
    assert.match(pair, /common_library\.copyNumbers\(f64/u);
    assert.match(readBack(real, 'zig'), /index/u);
  });

  it('passes writable Zig slices through forwarding calls and owns literal arguments', () => {
    const source =
      'function replace(items) { items[0] = 4; }\nfunction forward(data) { replace(data); }\nconst sample = [8, 9];\nforward(sample);\nforward([1]);\nconsole.log(sample[0]);\n';
    const written = translate(source, 'javascript', 'zig');
    assert.match(written, /replace\(items: \[\]i64\)/u);
    assert.match(written, /forward\(data: \[\]i64\)/u);
    assert.match(written, /forward\(common_library\.copyNumbers\(i64/u);
    assert.match(written, /sample = common_library\.copyNumbers\(i64/u);
    assert.match(readBack(source, 'zig'), /index/u);
    const real =
      'function update(data, costs) { data[0] = costs[0]; return data[0]; }\nconsole.log(update([1.25], [2.5]));\n';
    assert.match(
      translate(real, 'javascript', 'zig'),
      /update\(data: \[\]f64, costs: \[\]const f64\)/u
    );
    assert.match(readBack(real, 'zig'), /index/u);
  });
});

describe('real arithmetic and arrays across grammars', () => {
  const example = (task) =>
    readFileSync(
      new URL(`../../examples/programs/${task}.js`, import.meta.url),
      'utf8'
    );

  it('round-trips functions, comparisons and remainder in the machine and Rocq grammars', () => {
    const operations = readFileSync(
      new URL(
        '../../examples/printing/real-machine-operators.js',
        import.meta.url
      ),
      'utf8'
    );
    for (const target of [...machineTargetIds, 'rocq']) {
      assert.match(
        readBack(example('temperature-conversion'), target),
        /parameter .+ \(type real\)/u
      );
      assert.match(
        readBack(operations, target),
        /binary remainder \(type real\)/u
      );
    }
  });

  it('reads the real element type from initializers and indexed writes', () => {
    const filled =
      'const measurements = Array(3).fill(1.25);\nconsole.log(measurements[2]);\n';
    const mixed =
      'const start = 2;\nconst measurements = [start, 1.25];\nmeasurements[0] = start;\nconsole.log(measurements[0]);\n';
    const updated =
      'const measurements = [1, 2];\nmeasurements[0] = 1.25;\nconsole.log(measurements[0]);\n';
    for (const target of [...grammarLanguageIds, ...machineTargetIds]) {
      if (target === 'bash') {
        continue;
      }
      for (const source of [example('real-array'), filled, mixed, updated]) {
        const read = readBack(source, target);
        assert.match(
          read,
          /declaration measurements .+\(type array<real>\)/u,
          target
        );
        assert.match(read, /index \(type real\)/u, target);
      }
    }
  });
});

describe('closed real vector reductions', () => {
  const cases = `function norm(data) {
  let total = 0.0;
  for (const x of data) {
    total += x * x;
  }
  return total;
}
const a = Array(0).fill(0.0);
const b = [-2.5, 0.25, 4.0];
console.log(norm(a));
console.log(norm(b));
console.log(norm(b));
`;
  for (const to of ['bash', 'sql']) {
    it(`round trips ordered sums and sums of squares in ${to}`, () => {
      for (const source of [cases, cases.replace('x * x', 'x')]) {
        const result = checkEquivalence(translator, {
          source,
          from: 'javascript',
          to,
        });
        assert.ok(result.equivalent, JSON.stringify(result.differences));
        assert.match(
          result.translation,
          to === 'bash' ? /awk/u : /WITH RECURSIVE/u
        );
        const alternate =
          to === 'bash'
            ? result.translation.replace(
                'i = 1; i <= NF; ++i',
                'i = NF; i >= 1; --i'
              )
            : result.translation.replace(
                /ut_total \+ (json_extract.*)/u,
                '$1 + ut_total'
              );
        assert.notEqual(alternate, result.translation);
        assert.ok(
          checkEquivalence(translator, {
            source,
            from: 'javascript',
            to,
            translation: alternate,
          }).equivalent
        );
        const invalid =
          to === 'bash'
            ? alternate.replace('i >= 1', 'i > 1')
            : alternate.replace('+ ut_total', '- ut_total');
        assert.throws(() => translator.toMeta(invalid, to));
        const changed = result.translation.replace('-2.5', '-2.75');
        assert.equal(
          checkEquivalence(translator, {
            source,
            from: 'javascript',
            to,
            translation: changed,
          }).equivalent,
          false
        );
        for (const forged of [
          result.translation.replace(
            to === 'bash' ? 'i <= NF' : 'ORDER BY ut_key',
            to === 'bash' ? 'i < NF' : 'ORDER BY ut_key DESC'
          ),
          result.translation.replace('-2.5', '-0.1'),
          `${result.translation}echo forged\n`,
        ]) {
          assert.throws(() => translator.toMeta(forged, to));
        }
      }
    });
    it(`rejects effects and inexact or oversized vectors in ${to}`, () => {
      for (const source of [
        cases.replace('return total;', 'console.log(total); return total;'),
        cases.replace('x * x', 'x * x + 1.0'),
        cases.replace('-2.5', '0.1'),
        cases.replace('Array(0)', 'Array(9999999)'),
      ]) {
        assert.throws(() => translator.translate(source, 'javascript', to));
      }
    });
  }
});

it('prints round-tripping GML reals without the two-place debug conversion', () => {
  const input = 'console.log(17.828125);\nconsole.log(23.3125);\n';
  const written = translate(input, 'javascript', 'gml');
  assert.match(written, /show_debug_message\(ut_real_text\(17\.828125\)\);/u);
  readBack(input, 'gml');
  readBack('const n = 17.828125;\nconsole.log(`result ${n}`);', 'gml');
  assert.doesNotMatch(
    translate('console.log(7);', 'javascript', 'gml'),
    /function ut_real_text/u
  );
  // The decimal routine uses syntax shared by GML and JavaScript. Supply
  // its four native functions and compare with binary64's shortest form.
  const printer = new Function(
    'floor',
    'abs',
    'array_create',
    'string_format',
    `${written.slice(
      0,
      written.indexOf('show_debug_message(')
    )}\nreturn ut_real_text;`
  )(
    Math.floor,
    Math.abs,
    (size, n) => Array(size).fill(n),
    (n) => (Object.is(n, -0) ? '-0' : n.toFixed(0))
  );
  for (const n of [
    0,
    -0,
    1,
    1.005,
    -23.3125,
    17.828125,
    1 / 3,
    1e-6,
    1e-7,
    1e20,
    1e21,
    Math.PI,
    Number.MAX_SAFE_INTEGER,
    Number.MIN_VALUE,
    2 ** -1022,
    Number.MAX_VALUE,
    1 + Number.EPSILON,
  ]) {
    assert.equal(printer(n), Object.is(n, -0) ? '-0' : String(n));
  }
});

it('refines earlier empty and integer arrays from a later real argument', () => {
  const { sources } = JSON.parse(
    readFileSync('examples/rosetta/780.json', 'utf8')
  );
  const original = translator.toMeta(sources.python, 'python');
  for (const [target, spellings] of [
    [
      'go',
      [
        'vector []float64',
        'squaredNorm([]float64{})',
        '[]float64{-3.0, 4.0, -12.0}',
      ],
    ],
    ['rust', ['vector: Vec<f64>', 'vec![-3.0, 4.0, -12.0]']],
  ]) {
    const written = translator.fromMeta(original, target);
    for (const spelling of spellings) {
      expect(written).toContain(spelling);
    }
    assert.ok(sameMeaning(original, translator.toMeta(written, target)));
  }
});

it('passes C text arrays with verified logical lengths, including empty inputs', () => {
  const source =
    'function last(words) { if (words.length === 0) { return "-"; } return words[words.length - 1]; } function relay(parts) { return last(parts); } console.log(relay(["a", "🍊"])); console.log(relay([])); console.log(relay([""]));';
  const written = translate(source, 'javascript', 'c');
  assert.match(written, /const char \*words\[\], ut_array_length ut_count/u);
  assert.ok(written.includes('relay((const char *[]){""}, 0)'));
  assert.ok(written.includes('relay((const char *[]){""}, 1)'));
  assert.ok(
    sameMeaning(
      translator.toMeta(source, 'javascript'),
      translator.toMeta(written, 'c')
    )
  );
  for (const invalid of ['{"wrong"}, 0', '{0}, 0', '{""}, 2']) {
    assert.throws(
      () => translator.toMeta(written.replace('{""}, 0', invalid), 'c'),
      /array argument|text literals/u
    );
  }
});

it('lowers bounded append loops to verified fixed integer storage', () => {
  const source =
    'function build() { const a = [1, 1]; for (let i = 1; i < 5; i++) { a.push(a[i - 1] + a[i]); a.push(a[i]); } return a.length; } console.log(build());';
  const result = checkEquivalence(translator, {
    source,
    from: 'javascript',
    to: 'c',
  });
  for (const to of [
    'java',
    'csharp',
    'csharp@5',
    'kotlin',
    'scala',
    'scala@2.9',
    'd',
    'dart',
    'groovy',
    ...machineTargetIds,
  ]) {
    const checked = checkEquivalence(translator, {
      source,
      from: 'javascript',
      to,
    });
    assert.ok(checked.equivalent, to);
    const dynamic = source.replace('a[i - 1]', 'a.length');
    if (to === 'd') {
      const slice = checkEquivalence(translator, {
        source: dynamic,
        from: 'javascript',
        to,
      });
      assert.match(
        slice.translation,
        /a ~= \[cast\(long\) a\.length \+ a\[i\]\]/u
      );
      assert.ok(slice.equivalent);
    } else if (to === 'dart') {
      const list = checkEquivalence(translator, {
        source: dynamic,
        from: 'javascript',
        to,
      });
      assert.ok(list.translation.includes('a.add(a.length + a[i])'));
      assert.ok(list.equivalent);
    } else {
      assert.throws(
        () => translator.translate(dynamic, 'javascript', to),
        /array-growth/u
      );
    }
  }
  assert.match(result.translation, /int a\[10\]/u);
  assert.ok(result.equivalent);
  for (const edit of [
    result.translation.replace('a[10]', 'a[11]'),
    result.translation.replace('ut_used_a = 2', 'ut_used_a = 3'),
    result.translation.replace('return ', 'ut_used_a = 2; return '),
  ]) {
    assert.notEqual(edit, result.translation);
    assert.ok(
      !formatMeta(translator.toMeta(edit, 'c')).includes('array-append')
    );
    assert.ok(
      !checkEquivalence(translator, {
        source,
        from: 'javascript',
        to: 'c',
        translation: edit,
      }).equivalent
    );
  }
  for (const unsafe of [
    source.replace('i < 5', 'i < 500000'),
    source.replace('a[i - 1]', 'a[i + 1]'),
    source.replace('a[i - 1]', 'a.length'),
    source.replace('const a', 'let ut_used_a = 3; const a'),
  ]) {
    assert.throws(
      () => translator.translate(unsafe, 'javascript', 'c'),
      /array-growth/u
    );
  }
});

it('allocates returned integer arrays in the consuming C caller', () => {
  const source =
    'function bins(a) { const result = new Array(a.length + 1).fill(0); for (let i = 0; i < a.length; i++) { result[i + 1] = a[i] + 1; } return result; } function last(a) { return a[a.length - 1]; } function run(data) { return last(bins(data)); } console.log(run([1, 2])); console.log(run([]));';
  const result = checkEquivalence(translator, {
    source,
    from: 'javascript',
    to: 'c',
  });
  assert.match(result.translation, /void bins\(int a\[\].*int result\[\]/u);
  assert.match(result.translation, /ut_heap_i32\(ut_out_bins,/u);
  assert.ok(result.equivalent);
  const changed = result.translation.replace(
    'return last(ut_out_bins',
    'return last(data'
  );
  assert.notEqual(changed, result.translation);
  assert.throws(() => translator.toMeta(changed, 'c'), /array length/u);
  for (const unsafe of [
    source.replace(
      'return result;',
      'if (a.length > 2) {return a;} return result;'
    ),
    source.replace('last(bins(data))', 'last(bins([1]))'),
  ]) {
    assert.throws(
      () => translator.translate(unsafe, 'javascript', 'c'),
      /array length|array result/u
    );
  }
});

it('finishes reading a fresh local array before replacing its contents in C', () => {
  const source =
    'function flip(a) { const n = a.length; const out = new Array(n).fill(0); for(let j=0;j<n;j++){out[j]=a[n-1-j];} return out; } function run(n) { let data = new Array(n).fill(0); data[0] = 4; let i=0; while(i<3){data=flip(data);i++;} return data[n-1]; } console.log(run(2));';
  const result = checkEquivalence(translator, {
    source,
    from: 'javascript',
    to: 'c',
  });
  assert.match(result.translation, /void flip\(int a\[\]/u);
  assert.match(result.translation, /a\[ut_copy_flip\] = out\[ut_copy_flip\]/u);
  assert.ok(result.equivalent);
  const tampered = result.translation.replace(
    '= out[ut_copy_flip]',
    '= out[0]'
  );
  assert.notEqual(result.translation, tampered);
  assert.equal(
    checkEquivalence(translator, {
      source,
      from: 'javascript',
      to: 'c',
      translation: tampered,
    }).equivalent,
    false
  );
  for (const unsafe of [
    source.replace('new Array(n)', 'new Array(n + 1)'),
    source
      .replace('data[0] = 4;', 'const saved = data; data[0] = 4;')
      .replace('return data[n-1];', 'return saved[0];'),
    source.replace('return out;', 'if(n>5){return a;}return out;'),
  ]) {
    assert.throws(
      () => translator.translate(unsafe, 'javascript', 'c'),
      /array length|array result|array type/u
    );
  }
});

it('carries a borrowed C array length across repeated in-place returns', () => {
  const source =
    'function shift(a, d) { for (let i=0; i<a.length; i++) { a[i]=a[i]+d; } return a; } function run(data, n) { let values = data; if(n>0){ values=shift(values,n); } values=shift(values,1); return values[0]+values.length; } console.log(run([4,5], 2));';
  for (const input of [source, source.replace('[4,5]', '[4000000000,5]')]) {
    const { translation, equivalent } = checkEquivalence(translator, {
      source: input,
      from: 'javascript',
      to: 'c',
    });
    const type = input === source ? 'int' : 'long long';
    assert.ok(translation.includes(`${type}* shift(`), translation);
    assert.ok(translation.includes(`${type}* values = data;`), translation);
    assert.match(translation, /shift\(values, ut_count\d*,/u);
    assert.ok(equivalent);
    for (const edit of [
      translation.replace('return a;', 'return values;'),
      translation.replace(/shift\(values, ut_count\d*,/u, 'shift(values, 0,'),
      translation.replace('= shift(values,', '= shift(data,'),
    ]) {
      assert.notEqual(edit, translation);
      assert.throws(() => translator.toMeta(edit, 'c'), /array length/u);
    }
  }
  assert.throws(
    () =>
      translator.translate(
        source.replace('return a;', 'if(d>4){return [0];} return a;'),
        'javascript',
        'c'
      ),
    /array length|array result/u
  );
});

it('retains empty C arguments even when no length is read', () => {
  const source =
    'function pick(items, fallback) { if (fallback > 0) { return fallback; } return items[0]; } console.log(pick([], 1)); console.log(pick([0], 0));';
  const written = translate(source, 'javascript', 'c');
  assert.ok(written.includes('pick((int[]){0}, 0, 1)'), written);
  assert.ok(written.includes('pick((int[]){0}, 1, 0)'), written);
  assert.ok(
    sameMeaning(
      translator.toMeta(source, 'javascript'),
      translator.toMeta(written, 'c')
    )
  );
});

it('reserves exactly the slots needed for consecutive integer appends', () => {
  const source =
    'const cells = [5]; const a = []; a.push(cells[0]); a.push(42); console.log(a.length);';
  for (const to of [
    'c',
    'java',
    'csharp',
    'kotlin',
    'scala',
    'd',
    'dart',
    'groovy',
    ...machineTargetIds,
  ]) {
    for (const input of [
      source,
      source.replace('[]; a.push(cells[0]);', '[cells[0]];'),
    ]) {
      const result = checkEquivalence(translator, {
        source: input,
        from: 'javascript',
        to,
      });
      assert.ok(result.equivalent, to);
    }
  }
  const output = translate(source, 'javascript', 'c');
  assert.match(output, /int a\[2\]/u);
  for (const edit of [
    output.replace('a[2]', 'a[3]'),
    output.replace('ut_used_a += 1', 'ut_used_a += 2'),
    output.replace('printf(', 'ut_used_a = 0; printf('),
  ]) {
    assert.notEqual(edit, output);
    assert.ok(
      !formatMeta(translator.toMeta(edit, 'c')).includes('array-append')
    );
    assert.ok(
      !checkEquivalence(translator, {
        source,
        from: 'javascript',
        to: 'c',
        translation: edit,
      }).equivalent
    );
  }
  for (const unsafe of ['a[0]', 'a.length', '1.5']) {
    assert.throws(
      () =>
        translator.translate(source.replace('42', unsafe), 'javascript', 'c'),
      /array-growth/u
    );
  }
});

it('owns C array results and checks the length of file arguments', () => {
  const alias =
    'function pair(n) { return [n, n + 1]; } function run(n) { let a = pair(n); const saved = a; a = pair(n + 1); return saved[1]; } console.log(run(3));';
  assert.throws(
    () => translator.translate(alias, 'javascript', 'c'),
    /array result replacement/u
  );
  for (const [source, expected, invalid] of [
    [
      'function pair(n) { return [n, n + 1]; } function run(n) { let a = pair(n); a = pair(2); a = pair(3); return a[1]; } console.log(run(3));',
      'ut_heap_replace(a, pair(2))',
      'a = pair(2)',
    ],
    [
      'function pair(n) { return [n, n + 1]; } function run(n) { let a = [n]; a = pair(a[0]); return a.length; } console.log(run(3));',
      'ut_heap_replace(a, pair(a[0]))',
      'ut_heap_replace(b, pair(a[0]))',
    ],
    [
      'function pair(n) { return [n, n + 1]; } function run(n) { let a = pair(n); a = pair(n + 1); return a[1]; } console.log(run(3));',
      'ut_heap_replace(a, pair(n + 1))',
      'ut_heap_replace(a, other(n + 1))',
    ],
    [
      'function next(data) { return [data[0] + 1]; } function run(seed) { let a = seed; a = next(a); return a[0] + a.length; } console.log(run([2, 4]));',
      'ut_heap_borrow(a, seed, ut_count2)',
      'ut_heap_borrow(a, seed, ut_count)',
    ],
    [
      'function next(data) { return [data[0] + 1]; } function run(seed) { let a = seed; a = next(a); return a[0] + a.length; } console.log(run([2, 4]));',
      'ut_heap_replace(a, next(a, ut_heap_size(a)))',
      'ut_heap_replace(a, next(a, 2))',
    ],
    [
      'function pair(n) { return [n, n + 1]; } const a = pair(3); console.log(a[0]);',
      'ut_heap_take(a, pair(3))',
      'ut_heap_take(a, other(3))',
    ],
    [
      'function make(n) { const data = new Array(n).fill(0); return data; } const a = make(3); console.log(a.length);',
      'ut_heap_from_heap(data)',
      'ut_heap_from_array(data)',
    ],
    [
      'function make(n) { const data = new Array(0).fill(0); return data; } const a = make(3); console.log(a.length);',
      'ut_heap_i32(data, 0, ut_empty_array)',
      'ut_heap_i32(data, 1, 0)',
    ],
    [
      'function make(n) { const data = new Array(3).fill(0); return data; } const a = make(3); console.log(a.length);',
      'ut_heap_from_array(data)',
      'ut_heap_from_heap(data)',
    ],
    [
      'import {readFileBytes} from "./common-library.mjs";\nfunction count(bytes) { return bytes.length; } const data = readFileBytes("in"); console.log(count(data));',
      'count(data, ut_file_length(data))',
      'count(data, ut_file_length(other))',
    ],
    [
      'import {writeFileBytes} from "./common-library.mjs";\nfunction make(n) { const data = new Array(n).fill(1); return data; } const a = make(0); writeFileBytes("out", a);',
      'ut_heap_write("out", a)',
      'ut_heap_write("out", data)',
    ],
  ]) {
    const written = translate(source, 'javascript', 'c');
    assert.ok(written.includes(expected), written);
    assert.ok(
      sameMeaning(
        translator.toMeta(source, 'javascript'),
        translator.toMeta(written, 'c')
      ),
      written
    );
    assert.throws(
      () => translator.toMeta(written.replace(expected, invalid), 'c'),
      /Invalid C array/u
    );
  }
});

it('declares named Pascal result arrays before forward declarations', () => {
  for (const [literal, element] of [
    ['[1, 2]', 'Int64'],
    ['[1.5, 2.5]', 'Double'],
    ['["a", "b"]', 'UTF8String'],
  ]) {
    const source = `function copy() { return values(); }
function values() { return ${literal}; }
const items = copy();
console.log(items.length);`;
    const written = translate(source, 'javascript', 'pascal');
    readBack(source, 'pascal');
    assert.ok(written.includes(`= array of ${element};`), written);
    assert.ok(written.indexOf('type ') < written.indexOf('forward;'), written);
    assert.doesNotMatch(written, /function .*: array of/u);
  }
});

it('resets zero-filled Pascal arrays on each loop iteration', () => {
  const source =
    'for (let i = 0; i < 2; i++) { const used = new Array(3).fill(0); console.log(used[1]); used[1] = 9; }';
  const written = translate(source, 'javascript', 'pascal');
  assert.match(written, /Used := nil; SetLength\(Used, 3\);/u);
  readBack(source, 'pascal');
});

it('allocates real matrix results in the consuming C caller', () => {
  const source =
    'function square(a, n) { const result = new Array(n*n).fill(0.0); result[0] = a[0]; return result; } function get(a, i) { return a[a.length-i]; } function run(data, width) { return get(square(data,width),width); } console.log(run([1.5],1));';
  const { translation, equivalent } = checkEquivalence(translator, {
    source,
    from: 'javascript',
    to: 'c',
  });
  assert.match(translation, /void square\(double a\[\]/u);
  assert.match(translation, /ut_heap_real\(ut_out_square,/u);
  assert.ok(equivalent);
  for (const edit of [
    translation.replace('return get(ut_out_square', 'return get(data'),
    translation.replace('width * width', 'width * 2'),
  ]) {
    assert.notEqual(edit, translation);
    let parsed;
    try {
      parsed = translator.toMeta(edit, 'c');
    } catch (error) {
      assert.match(error.message, /array/u);
      continue;
    }
    assert.ok(!sameMeaning(translator.toMeta(source, 'javascript'), parsed));
  }
});
