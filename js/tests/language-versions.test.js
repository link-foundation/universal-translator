import { translationOnly } from './translation-only.js';
import { readdirSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'test-anywhere';

import {
  checkEquivalence,
  createTranslator,
  translate,
  versionsOf,
} from '../src/index.js';

const SOURCE = [
  'const n = 7;',
  'const half = Math.trunc(n / 2);',
  'console.log(`n is ${n}, half ${half}`);',
  'const items = new Array(3).fill(0);',
  'const list = [1, 2, 3];',
  'console.log(list.length);',
  '',
].join('\n');

const tasks = readdirSync('examples/programs')
  .filter((file) => file.endsWith('.js'))
  .map((file) => file.slice(0, -3));
const read = (task) => readFileSync(`examples/programs/${task}.js`, 'utf8');
// Whether the support declarations decline a task for a target; a task is
// read once.
const translator = createTranslator();
const metas = new Map();
const metaOf = (task) => {
  if (!metas.has(task)) {
    metas.set(task, translator.toMeta(read(task), 'javascript'));
  }
  return metas.get(task);
};
const declined = (task, target) =>
  translator.unsupportedConceptsOfMeta(metaOf(task), target, {
    from: 'javascript',
  }).length > 0;
const to = (target) => translate(SOURCE, 'javascript', target);

it('preserves wide ES5 quotients, rounding direction and signed zero', () => {
  const source = [
    'console.log(Math.trunc(8589934595 / 2));',
    'console.log(Math.trunc(-8589934595 / 2));',
    'console.log(Math.floor(-8589934595 / 2));',
    'console.log(Math.trunc(-1 / 2));',
  ].join('\n');
  const to = 'javascript@es5';
  const translation = translate(source, 'javascript', to);
  if (!translationOnly) {
    const values = [];
    // Only the fixed arithmetic example above is evaluated.
    new Function('console', translation)({
      log: (value) => values.push(value),
    });
    expect(values).toEqual([4294967297, -4294967297, -4294967298, -0]);
    expect(Object.is(values.at(-1), -0)).toBe(true);
  }
  const result = checkEquivalence(translator, {
    source,
    from: 'javascript',
    translation,
    to,
  });
  expect(result.differences).toEqual([]);
  expect(result.equivalent).toBe(true);

  expect(translation).not.toContain('~~');
  expect(translation).not.toContain('Math.trunc');
});

describe('versions of popular languages', () => {
  it('lists the newer version first as the default', () => {
    for (const [id, versions] of [
      ['javascript', ['es6', 'es5']],
      ['php', ['7', '5']],
      ['csharp', ['6', '5']],
      ['scala', ['2.10', '2.9']],
    ]) {
      expect(versionsOf(id).map(({ version }) => version)).toEqual(versions);
      expect(versionsOf(id)[0].default).toBe(true);
    }
  });

  it('writes ECMAScript 5 with var, +, signed truncation and a fill loop', () => {
    const es5 = to('javascript@es5');
    expect(es5).not.toMatch(/\b(let|const)\b/);
    expect(es5).toContain('var n = 7;');
    expect(es5).toContain(
      'console.log("n is " + String(n) + ", half " + String(half));'
    );
    expect(es5).toContain('var half = ut_trunc(n / 2);');
    expect(es5).toContain('var items = new Array(3);');
    expect(es5).toContain(
      'for (var arrayFillIndex = 0; arrayFillIndex < 3; arrayFillIndex++) {'
    );
    expect(es5).not.toContain('.fill(');
    expect(es5).not.toContain('`');
  });

  it('keeps the default JavaScript for the newer version', () => {
    const es6 = to('javascript');
    expect(es6).toContain('const n = 7;');
    expect(es6).toContain('`n is ${n}, half ${half}`');
    expect(es6).toContain('Math.trunc(n / 2)');
    expect(to('javascript@es6')).toBe(es6);
  });

  it('reads complete ES5 array fills back as filled arrays', () => {
    const source =
      'const first = new Array(3).fill(7);\n' +
      'const second = new Array(4).fill(2);\n' +
      'console.log(first[1] + second[3]);\n';
    const es5 = translate(source, 'javascript', 'javascript@es5');
    const { equivalent, differences } = checkEquivalence(translator, {
      source,
      translation: es5,
      from: 'javascript',
      to: 'javascript@es5',
    });
    expect(differences).toEqual([]);
    expect(equivalent).toBe(true);
  });

  it('keeps sparse arrays and preserves visible fill cursors', () => {
    const shadowed = 'function build(Array) { return new Array(3).fill(9); }';
    const output = translate(shadowed, 'javascript', 'javascript@es5');
    expect(output).toContain('function build(Array)');
    expect(output).toContain('new Array(3).fill(9)');
    const sparse = 'var values = new Array(3);\n';
    const fill = 'for (var index = 0; index < 3; index++) values[index] = 7;\n';
    for (const source of [
      `${sparse}console.log(values[0]);\n`,
      `${sparse + fill.replace('< 3', '< 2')}console.log(values[2]);\n`,
      `${sparse + fill}console.log(index);\n`,
      `var Array = constructor;\n${sparse}${fill}`,
      `function build(Array) { ${sparse}${fill} return values; }`,
      `function build(index) { ${sparse}${fill} return values; }`,
      `${sparse + fill.replace('= 7', '= valueAt()')}console.log(values[0]);\n`,
    ]) {
      expect(translate(source, 'javascript@es5', 'javascript')).toContain(
        'new Array(3);'
      );
    }
  });

  it('writes PHP 5 with (int) and array(...), PHP 7 with intdiv and []', () => {
    const php5 = to('php@5');
    expect(php5).toContain('$half = (int) ($n / 2);');
    expect(php5).toContain('array(1, 2, 3)');
    expect(php5).not.toContain('intdiv');
    expect(php5).not.toContain('[1, 2, 3]');
    const php7 = to('php');
    expect(php7).toContain('$half = intdiv($n, 2);');
    expect(php7).toContain('[1, 2, 3]');
    expect(to('php@7')).toBe(php7);
  });

  it('writes C# 5 without string interpolation', () => {
    const csharp5 = to('csharp@5');
    expect(csharp5).toContain(
      '"n is " + System.Convert.ToString(n) + ", half " + System.Convert.ToString(half)'
    );
    expect(csharp5).not.toContain('$"');
    expect(to('csharp')).toContain('$"n is {n}, half {half}"');
  });

  it('refuses a version a language does not have', () => {
    expect(() => to('javascript@es3')).toThrow(
      'javascript has no version "es3"'
    );
    expect(() => to('php@4')).toThrow('php has no version "4"');
    expect(() => to('csharp@1')).toThrow('csharp has no version "1"');
  });

  it('reads every version back as the same program', () => {
    const source = 'const list = [1, 2, 3];\nconsole.log(Math.trunc(7 / 2));\n';
    const python = translate(source, 'javascript', 'python');
    for (const [target, language] of [
      ['javascript@es5', 'javascript'],
      ['php@5', 'php'],
      ['csharp@5', 'csharp'],
    ]) {
      const written = translate(source, 'javascript', target);
      expect(translate(written, language, 'python')).toBe(python);
    }
  });

  for (const target of ['javascript@es5', 'php@5', 'csharp@5']) {
    describe(`the example programs in ${target}`, () => {
      for (const task of tasks) {
        it(`translates ${task} without errors`, () => {
          if (declined(task, target)) {
            return;
          }
          const written = translate(read(task), 'javascript', target);
          expect(written.length).toBeGreaterThan(0);
        });
      }
    });
  }

  it('writes no let, const, fill or for...of in any ECMAScript 5 example', () => {
    const target = 'javascript@es5';
    for (const task of tasks) {
      if (declined(task, target)) {
        continue;
      }
      const es5 = translate(read(task), 'javascript', target);
      expect(es5).not.toMatch(/^\s*(let|const) /m);
      expect(es5).not.toMatch(/^\s*for \(\w+ \w+ of /m);
      expect(es5).not.toContain('.fill(');
    }
  });

  it('counts over the indexes of an array where ECMAScript 5 has no for...of', () => {
    const source =
      'const list = [1, 2, 3];\nfor (const item of list) {\n  console.log(item);\n}\n';
    const es5 = translate(source, 'javascript', 'javascript@es5');
    expect(es5).toContain(
      'for (var index = 0; index < list.length; index++) {'
    );
    expect(es5).toContain('var item = list[index];');
    const check = { source, from: 'javascript', to: 'javascript@es5' };
    expect(checkEquivalence(createTranslator(), check).equivalent).toBe(true);
  });
});

it('preserves distinct sigil variables and single numeric text fields', () => {
  const source = [
    'function digits(n) { return `${n}`; }',
    'const dog = 1; const Dog = 2; const DOG = 3; const Δ = 4;',
    'console.log(digits(dog + Dog + DOG + Δ));',
  ].join('\n');
  for (const to of ['php', 'php@5', 'perl']) {
    const { differences } = checkEquivalence(translator, {
      source,
      from: 'javascript',
      to,
    });
    expect(differences).toEqual([]);
  }
});

it('recognizes PHP array_push only for one discarded append', () => {
  const source = 'const values = [1]; values.push(3); console.log(values[1]);';
  for (const to of ['php', 'php@5']) {
    const output = translate(source, 'javascript', to);
    expect(output).toContain('array_push($values, 3);');
    expect(translate(output, to, 'javascript')).toContain('values.push(3);');
  }
  for (const line of [
    '$size = array_push($values, 3);',
    'array_push($values, 3, 4);',
    '$values = 2; array_push($values, 3);',
  ]) {
    const output = translate(`<?php\n${line}\n`, 'php', 'javascript');
    expect(output).not.toContain('values.push(');
  }
});

describe('ECMAScript 5 expressions and array fill counters', () => {
  it('keeps single fields inside comparisons and call arguments', () => {
    const source = [
      'function equal(left, right) { return left === right; }',
      'const n = 7;',
      'const text = "7";',
      'if (text === `${n}` && `${n}` !== "8" && equal(`${n}`, text)) { console.log(n); }',
    ].join('\n');
    for (const to of [
      'javascript@es5',
      'python@3.5',
      'python@2',
      'csharp@5',
      'scala@2.9',
    ]) {
      const { differences } = checkEquivalence(translator, {
        source,
        from: 'javascript',
        to,
      });
      expect(differences).toEqual([]);
    }
    const shadowed =
      'function String(n) { return n + 1; } if (String(4) === 5) { console.log(4); }';
    expect(translate(shadowed, 'javascript@es5', 'javascript')).toContain(
      'string(4)'
    );
  });

  it('keeps single and adjacent fields in concatenated text', () => {
    const source = [
      'function digits(n) { return `${n}`; }',
      'let out = `${3}`;',
      'const label = "rank";',
      'out = `${out}${label} - ${digits(4)}`;',
      'console.log(out);',
    ].join('\n');
    for (const to of [
      'javascript@es5',
      'csharp@5',
      'python@2',
      'python@3.5',
      'scala@2.9',
    ]) {
      const { differences } = checkEquivalence(translator, {
        source,
        from: 'javascript',
        to,
      });
      expect(differences).toEqual([]);
    }
    const shadowed = 'function String(n) { return n + 1; } var v = String(4);';
    expect(translate(shadowed, 'javascript@es5', 'javascript')).toContain(
      'string(4)'
    );
  });

  it('fills the allocated length once even for a computed size', () => {
    for (const [size, fill] of [
      ['n + 2', '1'],
      ['n', '""'],
      ['n', '"😀"'],
      ['size(n)', '0'],
    ]) {
      const source = [
        'function size(n) { return n + 1; }',
        'function first(n) {',
        `  const values = new Array(${size}).fill(${fill});`,
        '  return values[0];',
        '}',
        'console.log(first(3));',
      ].join('\n');
      const es5 = translate(source, 'javascript', 'javascript@es5');
      expect(es5).toContain('arrayFillIndex < values.length;');
      const { differences } = checkEquivalence(translator, {
        source,
        translation: es5,
        from: 'javascript',
        to: 'javascript@es5',
      });
      expect(differences).toEqual([]);
    }
  });

  it('leaves dynamic fills explicit when length or effects could differ', () => {
    const fill =
      'var n = 3; var values = new Array(n); for (var i = 0; i < values.length; i++) values[i] = "";';
    for (const source of [
      fill.replace('values.length', 'other.length'),
      fill.replace('values.length', 'n - 1'),
      fill.replace('""', 'next()'),
      `${fill} console.log(i);`,
    ]) {
      expect(translate(source, 'javascript@es5', 'javascript')).toContain(
        'new Array(n);'
      );
    }
  });

  it('distinguishes an Array element from its numeric size before filling', () => {
    for (const arg of ['"12"', 'label', 'true']) {
      const start = `var label = "12"; var a = new Array(${arg})`;
      for (const [from, suffix] of [
        ['javascript@es5', '; for (var i = 0; i < a.length; i++) a[i] = 9;'],
        ['javascript', '.fill(9);'],
        ['typescript', '.fill(9);'],
      ]) {
        expect(translate(start + suffix, from, 'python')).toContain('[9] * 1');
      }
    }
    const call =
      'function label() { console.log(7); return "x"; } var a = new Array(label()).fill(9);';
    expect(() => translate(call, 'javascript', 'python')).toThrow(
      /Array element/
    );
  });

  it('uses a private ES5 fill counter when another function uses index', () => {
    const source = [
      'function cursor() { const index = 3; return index; }',
      'function external() { return arrayFillIndex(); }',
      'const values = new Array(2).fill(-2.5);',
      'console.log(cursor() + values[0]);',
    ].join('\n');
    const es5 = translate(source, 'javascript', 'javascript@es5');
    expect(es5).toContain('for (var arrayFillIndex2 = 0;');
    const { differences } = checkEquivalence(translator, {
      source,
      translation: es5,
      from: 'javascript',
      to: 'javascript@es5',
    });
    expect(differences).toEqual([]);
  });
});

it('reads Scala array parameter access in the parameter scope', () => {
  const source = `object Main {
    def coordinates(value: Double): Double = { return value * value }
    def first(coordinates: Array[Double]): Double = { return coordinates(0) }
    def main(args: Array[String]): Unit = {
        val vector: Array[Double] = Array(2.5, 3.0)
        println(first(vector))
        println(coordinates(2.5))
    }
}
`;
  for (const edition of ['scala', 'scala@2.9']) {
    const javascript = translate(source, edition, 'javascript');
    expect(javascript).toContain('return coordinates[0];');
    expect(javascript).toContain('console.log(coordinates(2.5));');
  }
});

describe('versions of Java, Swift and Python 3', () => {
  const loop =
    'const list = [1, 2, 3];\nfor (const item of list) {\n  console.log(item);\n}\n';
  const prints = 'process.stdout.write("a");\nconsole.log("b");\n';

  it('counts over the indexes of an array where Java 1.4 has no for-each', () => {
    const java = translate(loop, 'javascript', 'java@1.4');
    expect(java).toContain(
      'for (int index = 0; index < list.length; index++) {'
    );
    expect(java).toContain('int item = list[index];');
    expect(translate(loop, 'javascript', 'java')).toContain(
      'for (int item : list) {'
    );
    expect(translate(java, 'java@1.4', 'javascript')).toContain(
      'console.log(item);'
    );
  });

  it('writes and reads println and print in Swift 1', () => {
    expect(translate(prints, 'javascript', 'swift@1')).toBe(
      'print("a")\nprintln("b")\n'
    );
    expect(
      translate('print("a")\nprintln("b")\n', 'swift@1', 'javascript')
    ).toBe(prints);
  });

  it('reads the empty terminator of Swift 2 and later as no line end', () => {
    const swift = translate(prints, 'javascript', 'swift');
    expect(swift).toBe('print("a", terminator: "")\nprint("b")\n');
    expect(translate(swift, 'swift', 'javascript')).toBe(prints);
  });

  it('prints any other terminator and separator after the values', () => {
    expect(
      translate(
        'print("a", terminator: "!")\nprint("a", "b", separator: "-")\n',
        'swift',
        'javascript'
      )
    ).toBe('process.stdout.write("a!");\nconsole.log(`a-b`);\n');
    expect(
      translate(
        'print("a", end="!")\nprint("a", "b", sep=", ", end=".\\n")\n',
        'python',
        'javascript'
      )
    ).toBe('process.stdout.write("a!");\nconsole.log("a, b.");\n');
  });

  it('joins text with + and str() in Python 3.5, before f-strings', () => {
    const source = 'const n = 7;\nconsole.log(`n is ${n}`);\n';
    expect(translate(source, 'javascript', 'python@3.5')).toBe(
      'n = 7\nprint("n is " + str(n))\n'
    );
    expect(translate(source, 'javascript', 'python')).toBe(
      'n = 7\nprint(f"n is {n}")\n'
    );
  });

  it('reads text joined from conversions as text, not as a sum', () => {
    expect(
      translate(
        'n = 7\nprint str(n) + str(n) + " items"\nprint str(n) + str(n)\nprint n + n\n',
        'python',
        'javascript'
      )
    ).toBe(
      'const n = 7;\nconsole.log(`${n}${n} items`);\nconsole.log(`${n}${n}`);\nconsole.log(n + n);\n'
    );
    const source =
      'const n = 7;\nconsole.log(`${n}${n} items`);\nconsole.log(`n is ${n}, half ${n}!`);\n';
    for (const version of ['python@2', 'python@3.5', 'csharp@5', 'scala@2.9']) {
      const written = translate(source, 'javascript', version);
      expect(translate(written, version, 'javascript')).toBe(source);
    }
  });

  it('joins text with + and String.valueOf in Scala 2.9, before s"..."', () => {
    const source = 'const n = 7;\nconsole.log(`n is ${n}`);\n';
    expect(translate(source, 'javascript', 'scala@2.9')).toContain(
      'println("n is " + String.valueOf(n))'
    );
    expect(translate(source, 'javascript', 'scala')).toContain(
      'println(s"n is ${n}")'
    );
    expect(
      translate(
        translate(source, 'javascript', 'scala@2.9'),
        'scala@2.9',
        'javascript'
      )
    ).toBe(source);
  });
});

it('uses Swift 1 parameter labels and array initializers', () => {
  const source =
    'function pick(items, index) { return items[index]; }\nconst values = new Array(8).fill(0);\nconsole.log(pick(values, 2));\n';
  const old = translate(source, 'javascript', 'swift@1');
  expect(old).toContain('func pick(items: [Int], index: Int)');
  expect(old).toContain('[Int](count: 8, repeatedValue: 0)');
  expect(translate(old, 'swift@1', 'javascript')).toContain(
    'return items[index];'
  );
  const modern = translate(source, 'javascript', 'swift');
  expect(modern).toContain('func pick(_ items: [Int], _ index: Int)');
  expect(modern).toContain('[Int](repeating: 0, count: 8)');
});

it('uses the Swift 1 count function for Unicode views', () => {
  const source = `function lengths(value) {
    console.log(Array.from(value).length);
    console.log(new TextEncoder().encode(value).length);
  }
  lengths("møøse");`;
  const legacy = translate(source, 'javascript', 'swift@1');
  expect(legacy).toContain('return count(text.unicodeScalars)');
  expect(legacy).toContain('return count(text.utf8)');
  expect(translate(source, 'javascript', 'swift')).toContain('text.utf8.count');
  const independent =
    'func sizes(term: String) {\n    println(count(term.unicodeScalars))\n    println(count(term.utf8))\n}\nsizes("møøse")\n';
  const js = translate(independent, 'swift@1', 'javascript');
  expect(js).toContain('ut_scalar_length(term)');
  expect(js).toContain('ut_utf8_length(term)');
});

it('uses the Swift 1 Darwin RNG and rejects altered draw helpers', () => {
  const source = 'console.log(Math.floor(Math.random() * 20));\n';
  const legacy = translate(source, 'javascript', 'swift@1');
  expect(legacy).toContain('import Darwin');
  expect(legacy).toContain('func ut_random_below(limit: Int)');
  expect(legacy).toContain('Darwin.arc4random_uniform(UInt32(limit))');
  expect(
    checkEquivalence(translator, {
      source,
      from: 'javascript',
      to: 'swift@1',
      translation: legacy,
    }).equivalent
  ).toBe(true);
  expect(() =>
    translate(
      legacy.replace('UInt32(limit)', 'UInt32(3)'),
      'swift@1',
      'javascript'
    )
  ).toThrow();
});

it('appends one value to a Perl array reference only for discarded push results', () => {
  const source = 'const values = [1]; values.push(3); console.log(values[1]);';
  const output = translate(source, 'javascript', 'perl');
  expect(output).toContain('push(@{$values}, 3);');
  expect(translate(output, 'perl', 'javascript')).toContain('values.push(3);');
  for (const line of [
    'my $count = push(@{$values}, 3);',
    'push(@{$values}, 3, 4);',
    'my $values = 2; push(@{$values}, 3);',
    'push($values, 3);',
  ]) {
    expect(translate(line, 'perl', 'javascript')).not.toContain('values.push(');
  }
});

it('distinguishes stored Perl truth values from numeric counters', () => {
  const source = [
    'let found = false;',
    'let count = 0;',
    'found = true;',
    'count = 1;',
    'if (found) { console.log(count); }',
    'function show(bit, n) { if (bit) { console.log(n); } } show(false, 1); show(true, 0);',
  ].join('\n');
  const output = translate(source, 'javascript', 'perl');
  expect(output).toContain('my $found = !(!0);');
  expect(output).toContain('$found = !(!1);');
  expect(output).toContain('my $count = 0;');
  expect(output).toContain('$count = 1;');
  expect(output).toContain('show(!(!0), 1);');
  expect(output).toContain('show(!(!1), 0);');
  expect(
    checkEquivalence(translator, {
      source,
      from: 'javascript',
      to: 'perl',
      translation: output,
    }).differences
  ).toEqual([]);
});

it('distinguishes Nim raw fmt strings from escaped arguments', () => {
  const ordinary =
    'import std/strformat\necho fmt("{{ {Pick(\\"\\\\}\\", \\"{\\")} }}\\n")';
  const raw = 'import std/strformat\necho fmt"\\n\\{Pick(""\\}"", ""{"")}"';
  expect(translate(ordinary, 'nim', 'javascript').trim()).toBe(
    'console.log(`{ ${Pick("}", "{")} }\\n`);'
  );
  expect(translate(raw, 'nim', 'javascript').trim()).toBe(
    'console.log(`\\\\n\\\\${Pick("}", "{")}`);'
  );
  expect(translate('echo fmt("{n}")', 'nim', 'javascript')).toContain(
    'fmt("{n}")'
  );
  const source = 'const out = `{ ${Pick("}", "{")} }\\n`;';
  const nim = translate(source, 'javascript', 'nim');
  expect(nim).toContain(ordinary.split('echo ')[1]);
  expect(translate(nim, 'nim', 'javascript').trim()).toBe(source);
});

it('reads nested template strings in ECMAScript interpolation fields', () => {
  for (const language of ['javascript', 'typescript']) {
    const source = 'console.log(`left ${`inner ${Pick("}", "${")}`} right`);';
    expect(translate(source, language, 'javascript').trim()).toBe(source);
    expect(
      translate(
        'console.log(`${`${x /* } ` */}`}`);',
        language,
        'javascript'
      ).trim()
    ).toBe('console.log(`${`${x}`}`);');
    expect(() =>
      translate('console.log(`${`${x}``);', language, 'javascript')
    ).toThrow();
  }
});

it('keeps nested quote scopes in interpolated text', () => {
  for (const [language, input] of [
    ['csharp', 'System.Console.WriteLine($"{{ {Pick("}", "{")} }}");'],
    ['kotlin', 'println("{ ${Pick("}", "{")} }")'],
    ['scala', 'println(s"{ ${Pick("}", /* } " */ "{")} }")'],
    ['julia', 'println("{ $(Pick("}", #= ) #= " =# =# "{")) }")'],
    ['groovy', 'println("{ ${Pick("}", /* } " */ "{")} }")'],
    ['dart', 'print("{ ${Pick("}", /* } " */ "{")} }");'],
    [
      'csharp',
      'System.Console.WriteLine($"{{ {Pick("}", /* } " */ "{")} }}");',
    ],
    ['kotlin', 'println("{ ${Pick("}", /* } " */ "{")} }")'],
  ]) {
    expect(translate(input, language, 'javascript').trim()).toBe(
      'console.log(`{ ${Pick("}", "{")} }`);'
    );
  }
  expect(
    translate('println(s"$${ ${Pick("${")}")', 'scala', 'javascript').trim()
  ).toBe('console.log(`\\${ ${Pick("${")}`);');
  expect(translate("print('${Pick('}')}');", 'dart', 'javascript').trim()).toBe(
    'console.log(`${Pick("}")}`);'
  );
  expect(translate('println("{$name}")', 'kotlin', 'javascript')).toContain(
    '`{${name}}`'
  );
  expect(
    translate('System.Console.WriteLine("{");', 'csharp', 'javascript')
  ).toContain('console.log("{")');
  for (const [language, input] of [
    ['csharp', 'System.Console.WriteLine($"{Pick("x")");'],
    ['kotlin', 'println("${Pick("x")")'],
    ['scala', 'println(s"${Pick("x")")'],
    ['julia', 'println("$(Pick("x")")'],
    ['groovy', 'println("${Pick("x")")'],
    ['dart', 'print("${Pick("x")");'],
  ]) {
    expect(() => translate(input, language, 'javascript')).toThrow();
  }
});

const vbMain = (body) =>
  ['Module Program', 'Sub Main()', body, 'End Sub', 'End Module'].join('\n');

it('balances nested Swift parentheses and escaped openers in arguments', () => {
  const input = 'print("x \\(Pick(")", "(", f("a"))) \\\\(end")';
  expect(translate(input, 'swift', 'javascript').trim()).toBe(
    'console.log(`x ${Pick(")", "(", f("a"))} \\\\(end`);'
  );
  expect(() =>
    translate('print("\\(Pick(")")")', 'swift', 'javascript')
  ).toThrow();
});

it('preserves doubled quotes, braces and literal slashes in Visual Basic fields', () => {
  const input = vbMain('Console.WriteLine($"{{ ""\\{Pick("}", "x""y")}"" }}")');
  expect(translate(input, 'vb', 'javascript').trim()).toBe(
    'console.log(`{ "\\\\${Pick("}", "x\\"y")}" }`);'
  );
  expect(() =>
    translate(vbMain('Console.WriteLine($"{Pick("x")")'), 'vb', 'javascript')
  ).toThrow();
});

it('reads multiline Visual Basic strings and literal joins without losing empty lines', () => {
  const input = vbMain(
    'Console.WriteLine($"a\n{n}\nb")\nConsole.WriteLine("a" & vbLf & "" & VBLF & "b")'
  );
  expect(translate(input, 'vb', 'javascript').trim()).toBe(
    'console.log(`a\\n${n}\\nb`);\nconsole.log("a\\n\\nb");'
  );
  const shadow = vbMain(
    'Dim vbLf As String = " " \nConsole.WriteLine("a" & vbLf & "b")'
  );
  expect(() => translate(shadow, 'vb', 'javascript')).toThrow();
});

describe('explicit text conversions', () => {
  for (const [from, source] of [
    [
      'javascript',
      'const p=7; let list=""; list+=String(p); console.log(list);',
    ],
    [
      'typescript',
      'const p=7; let list=""; list+=String(p); console.log(list);',
    ],
    ['python', 'p=7\nlist=""\nlist+=str(p)\nprint(list)\n'],
  ]) {
    it(`round trips a ${from} text conversion in a compound assignment`, () => {
      const to = 'javascript';
      const translation = translate(source, from, to);
      expect(translation).toContain('list = `${list}${p}`');
      expect(
        checkEquivalence(translator, { source, from, to, translation })
          .differences
      ).toEqual([]);
    });
  }
  it('converts an isolated integer to text before comparison', () => {
    const source =
      'const p=7; const text=String(p); console.log(text === "7");';
    expect(translate(source, 'javascript', 'javascript')).toContain(
      'text = `${p}`'
    );
  });
  it('preserves shadowed conversions in printing and joins', () => {
    const source =
      'function String(n){ return n+1; } console.log(String(3)); console.log("t"+String(3));';
    expect(
      translate(source, 'javascript', 'javascript').split('string(3)').length
    ).toBe(3);
  });
});

it('reads double-negated Perl bits in returns and process argument flags', () => {
  const source = String.raw`require "common_library.pl";
sub allowed {
  my ($n) = @_;
  if ($n < 1) { return !(!0); }
  return !(!1);
}
my $args = process_arguments(!(!0));
if (allowed(scalar(@{$args}))) { print(1 . "\n"); }
`;
  const result = checkEquivalence(translator, {
    source,
    from: 'perl',
    to: 'javascript',
  });
  expect(result.differences).toEqual([]);
  expect(result.translation).toContain('return false;');
  expect(result.translation).toContain('return true;');
  expect(result.translation).toContain('process.argv.slice(2)');
  expect(
    translate('my $n = 0; my $b = !(!$n);', 'perl', 'javascript')
  ).not.toContain('b = false;');
});

it('infers text or numeric addition before flattening a join with a conversion', () => {
  for (const [literal, field] of [
    ['"12"', '${x}${y}'],
    ['12', '${x + y}'],
  ]) {
    const source = `var x = ${literal}; var y = ${literal}; show_debug_message(x + y + " " + string(4));`;
    const result = checkEquivalence(translator, {
      source,
      from: 'gml',
      to: 'javascript',
    });
    expect(result.differences).toEqual([]);
    expect(result.translation).toContain(field);
  }
});
