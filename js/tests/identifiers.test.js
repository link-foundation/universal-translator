// Identifier languages: the names a program declares are
// translated to another natural language, through the meta program or, when
// the programming language stays, in place. The Rust twin is
// rust/tests/identifiers.rs.
import { describe, expect, it } from 'test-anywhere';

import { runCli } from '../../bin/universal-translator.js';
import {
  checkEquivalence,
  createTranslator,
  translate,
  translatePartial,
} from '../src/index.js';
import { asciiName, nameWords } from '../src/formal/names.js';

const source = `// Sum of squares
function sumOfSquares(numbers) {
  let total = 0;
  for (let index = 0; index < numbers.length; index++) {
    total += numbers[index] * numbers[index];
  }
  return total;
}
console.log(sumOfSquares([1, 2, 3]));
`;

// A fixed dictionary, so the tests do not depend on the vocabulary.
const words = {
  sum: 'сумма',
  of: '',
  squares: 'квадратов',
  numbers: 'числа',
  total: 'итог',
  index: 'индекс',
};
const translateComment = (text) =>
  text
    .split(' ')
    .map((word) => words[word.toLowerCase()] ?? word)
    .join(' ');
const russian = { identifierLanguage: 'russian', translateComment };

describe('identifier language', () => {
  it('renames the declared names in place, keeping every other character', () => {
    expect(translate(source, 'javascript', 'javascript', russian)).toBe(
      source
        .replaceAll('sumOfSquares', 'суммаКвадратов')
        .replaceAll('numbers', 'числа')
        .replaceAll('total', 'итог')
        .replaceAll('index', 'индекс')
    );
  });

  it('keeps the names of library procedures', () => {
    const output = translate(source, 'javascript', 'javascript', russian);
    expect(output).toContain('console.log(суммаКвадратов');
    expect(output).toContain('.length');
  });

  it('spells translated names in the convention of the target', () => {
    const output = translate(source, 'javascript', 'python', russian);
    expect(output).toContain('def сумма_квадратов(числа):');
    expect(output).toContain('print(сумма_квадратов([1, 2, 3]))');
  });

  it('transliterates names for languages with ASCII names only', () => {
    const output = translate(source, 'javascript', 'c', russian);
    expect(output).toContain('summa_kvadratov(');
    expect(output).toContain('int itog = 0;');
    expect(/[^ -~\n\t]/.test(output.replace(/\/\*.*\*\//, ''))).toBe(false);
  });

  it('translates the comments and the names together', () => {
    const output = translate(source, 'javascript', 'javascript', {
      ...russian,
      commentLanguage: 'russian',
    });
    expect(output.split('\n')[0]).toBe('// сумма  квадратов');
    expect(output).toContain('function суммаКвадратов(числа) {');
  });

  // The names are taken in sorted order: "sum" gets the translation first.
  it('never makes two names one', () => {
    const twins = 'let total = 1;\nlet sum = 2;\nconsole.log(total + sum);\n';
    const output = translate(twins, 'javascript', 'javascript', {
      identifierLanguage: 'russian',
      translateComment: () => 'итог',
    });
    expect(output).toBe(
      'let total = 1;\nlet итог = 2;\nconsole.log(total + итог);\n'
    );
  });

  it('renames names inside interpolated texts through the meta program', () => {
    const quoted = 'let total = 1;\nconsole.log(`${total}`);\n';
    const output = translate(quoted, 'javascript', 'javascript', russian);
    expect(output).toContain('итог');
    expect(output).not.toContain('total');
  });

  it('reads names written in other scripts', () => {
    const cyrillic = 'let итог = 1;\nconsole.log(итог);\n';
    expect(translate(cyrillic, 'javascript', 'python')).toBe(
      'итог = 1\nprint(итог)\n'
    );
    expect(nameWords('суммаКвадратов')).toEqual(['сумма', 'квадратов']);
    expect(asciiName('größeÉtat', 'c')).toBe('grosseEtat');
    expect(asciiName('世', 'c')).toBe('u4e16');
    expect(asciiName('итог', 'python')).toBe('итог');
  });

  it('refuses identifier languages that do not exist', () => {
    expect(() =>
      translatePartial(source, 'javascript', 'python', {
        identifierLanguage: 'klingon',
      })
    ).toThrow();
  });

  it('is an option of the command line', () => {
    let output = '';
    const code = runCli(
      [
        'translate',
        'javascript',
        'python',
        '-',
        '--identifier-language',
        'russian',
        '--identifier-from',
        'english',
      ],
      {
        read: () => 'let total = 1;\nconsole.log(total);\n',
        write: (text) => (output += text),
      }
    );
    expect(code).toBe(0);
    expect(output).not.toContain('total');
  });
});

describe('variable sigils', () => {
  for (const [language, input, variable] of [
    [
      'perl',
      'my $last = 1;\nwhile ($last < 3) { $last = $last + 1; last; }\nprint $last, "\\n";\n',
      'last',
    ],
    [
      'php',
      '<?php\n$echo = 1;\nwhile ($echo < 3) { $echo = $echo + 1; break; }\necho $echo, "\\n";\n',
      'echo',
    ],
  ]) {
    it(`keeps ${language} variables distinct from control words`, () => {
      const result = translate(input, language, 'javascript');
      expect(result).toContain(`${variable} += 1;`);
      expect(result).toContain('break;');
      expect(result).toContain(`console.log(${variable});`);
    });
  }
  it('keeps Boolean spellings after a sigil as variable names', () => {
    expect(
      translate('<?php\n$true = 12;\necho $true, "\\n";\n', 'php', 'javascript')
    ).toMatch(/console.log\(true_+\);/u);
  });
});

it('escapes PHP and Perl built-in function names without renaming unrelated variables', () => {
  const input = [
    'function pack(n) { return n + 1; }',
    'function pack_(n) { return n + 2; }',
    'const shuffle = 4;',
    'console.log(pack(shuffle) + pack_(5));',
  ].join('\n');
  for (const to of ['php', 'php@5', 'perl']) {
    const output = translate(input, 'javascript', to);
    expect(output).toContain(to === 'perl' ? 'sub pack_ ' : 'function pack_(');
    expect(output).toContain(
      to === 'perl' ? 'sub pack__ ' : 'function pack__('
    );
    expect(output).toContain('pack_($shuffle)');
    expect(
      checkEquivalence(createTranslator(), {
        source: input,
        from: 'javascript',
        to,
      }).differences
    ).toEqual([]);
  }
});

describe('case-sensitive declarations', () => {
  const translator = createTranslator();
  const source = 'let Δ = 1; let δ = 7; Δ++; console.log(Δ); console.log(δ);';
  for (const to of [
    'python',
    'go',
    'rust',
    'javascript',
    'c',
    'cpp',
    'java',
    'kotlin',
    'scala',
    'scala@2.9',
    'groovy',
    'd',
    'swift',
    'csharp',
    'ruby',
  ]) {
    it(`distinguishes scalar variable names in ${to}`, () => {
      const check = (translation) =>
        checkEquivalence(translator, {
          source,
          from: 'javascript',
          to,
          translation,
        });
      const report = check();
      expect(report.equivalent).toBe(true);
      expect(report.translation.match(/Δ/gu)?.length).toBe(3);
      expect(report.translation.match(/δ/gu)?.length).toBe(2);
      expect(
        check(report.translation.replace(/δ(?=[^δ]*$)/u, 'Δ')).equivalent
      ).toBe(false);
    });
  }
  for (const to of [
    'vb',
    'ada',
    'pascal',
    'fortran',
    'python@2',
    'zig',
    'sql',
  ]) {
    it(`separates case, symbols and literal escape names in ${to}`, () => {
      const input = {
        source:
          'let dog = 1; let Dog = 2; let DOG = 4; let Δ = 8; let δ = 16; let utid_394 = 32; let dogCount = 64; let dogcount = 128; console.log(dog + Dog + DOG + Δ + δ + utid_394); console.log(dogCount + dogcount);',
        from: 'javascript',
        to,
      };
      const report = checkEquivalence(translator, input);
      expect(report.equivalent).toBe(true);
      const sum =
        to === 'sql' ? 'utid_394) + v_utid_3b4' : 'utid_394 + utid_3b4';
      expect(report.translation).toContain(sum);
      expect(report.translation).not.toMatch(/[Δδ]/u);
      expect(
        checkEquivalence(translator, {
          ...input,
          translation: report.translation.replace(
            sum,
            sum.replace('3b4', '394')
          ),
        }).equivalent
      ).toBe(false);
    });
  }
  it('protects case and underscore-insensitive Nim spellings', () => {
    const input = {
      source:
        'let dog = 1; let Dog = 2; let DOG = 4; let Δ = 8; let δ = 16; let utid000394 = 32; let dogCount = 64; let dogcount = 128; console.log(dog + Dog + DOG + Δ + δ + utid000394); console.log(dogCount + dogcount);',
      from: 'javascript',
      to: 'nim',
    };
    const report = checkEquivalence(translator, input);
    expect(report.equivalent).toBe(true);
    expect(report.translation).toContain('utid_000394 + utid_0003b4');
    expect(report.translation).not.toContain('let utid000394 =');
    const changed = report.translation.replace(
      'utid_0003b4 +',
      'utid_000394 +'
    );
    expect(
      checkEquivalence(translator, { ...input, translation: changed })
        .equivalent
    ).toBe(false);
  });

  it('keeps distinct scalar bindings in ASCII Dart identifiers', () => {
    const input = {
      source:
        'let Δ = 1; let δ = 7; let D = 3; let d = 2; console.log(Δ + δ + D + d);',
      from: 'javascript',
      to: 'dart',
    };
    const report = checkEquivalence(translator, input);
    expect(report.equivalent).toBe(true);
    expect(report.translation).toContain('utid_394 + utid_3b4 + D + d');
    expect(
      checkEquivalence(translator, {
        ...input,
        translation: report.translation.replace('utid_3b4 +', 'utid_394 +'),
      }).equivalent
    ).toBe(false);
  });
  it('keeps capitalized local variables out of the Ruby constant namespace', () => {
    const input =
      'function pets(){let dog=1;let Dog=2;let DOG=3;return dog+Dog+DOG;} console.log(pets());';
    const result = checkEquivalence(translator, {
      source: input,
      from: 'javascript',
      to: 'ruby',
    });
    expect(result.translation).toContain('return dog + _Dog + _DOG');
    expect(result.equivalent).toBe(true);
  });
  it('preserves a single Unicode symbol even without a competing binding', () => {
    expect(
      translate('Δ = 1\nΔ += 1\nprint(Δ)\n', 'python', 'javascript')
    ).toContain('console.log(Δ);');
  });
  it('distinguishes case and separator collisions without changing unrelated words', () => {
    const output = translate(
      'let dog = 1; let Dog = 2; let DOG = 3; let dogCount = dog + Dog + DOG; console.log(dogCount);',
      'javascript',
      'python'
    );
    expect(output).toContain('dog_count = dog + Dog + DOG');
    expect(
      translate(
        'let dogCount = 1; let dog_count = 2; console.log(dogCount + dog_count);',
        'javascript',
        'python'
      )
    ).toContain('print(dogCount + dog_count)');
  });
});

describe('range bindings', () => {
  for (const to of ['python', 'go']) {
    it(`keeps user bindings separate from the ${to} counting range`, () => {
      const translator = createTranslator();
      for (const local of ['n', 'range_']) {
        const input = `function total(${local}) { let range = 0; for (let k = 1; k < ${local}; k++) { range += k; } return range; } console.log(total(5));`;
        const result = checkEquivalence(translator, {
          source: input,
          from: 'javascript',
          to,
        });
        expect(result.equivalent).toBe(true);
        expect(result.translation).toContain('range_ += k');
        if (local === 'range_') {
          expect(result.translation).toContain('range__');
        }
        if (to === 'python') {
          expect(result.translation).toContain('for k in range(1, ');
        }
      }
    });
  }
});

it('avoids Lean syntax keywords in function names and parameters', () => {
  const result = checkEquivalence(createTranslator(), {
    source:
      'function matches(prefix) { return prefix + 1; } console.log(matches(2));',
    from: 'javascript',
    to: 'lean',
  });
  expect(result.equivalent).toBe(true);
  expect(result.translation).toContain('def matches_ (prefix_ : Int)');
  expect(result.translation).toContain('IO.println (matches_ 2)');
});

it('separates Rust reserved keywords from names already ending in underscores', () => {
  const translator = createTranslator();
  const result = checkEquivalence(translator, {
    source:
      'function gen(box, box_) { let priv = box + box_; return priv; } console.log(gen(3, 5));',
    from: 'javascript',
    to: 'rust',
  });
  expect(result.equivalent).toBe(true);
  expect(result.translation).toContain('fn gen_(box_: i64, box__: i64)');
  expect(result.translation).toContain('return priv_;');
});

it('avoids strict-mode arguments and eval bindings in ECMAScript', () => {
  const translator = createTranslator();
  for (const to of ['javascript', 'javascript@es5', 'typescript']) {
    const result = checkEquivalence(translator, {
      source:
        'arguments = 1\neval = 2\narguments_ = 3\nprint(arguments + eval + arguments_)',
      from: 'python',
      to,
    });
    expect(result.equivalent).toBe(true);
    expect(result.translation).toContain('arguments_ = 1');
    expect(result.translation).toContain('eval_ = 2');
    expect(result.translation).toContain('arguments__ = 3');
  }
});

it('keeps Go slice builtins separate from user bindings and suffixes', () => {
  const result = checkEquivalence(createTranslator(), {
    source:
      'function size(len, len_, make) { const cells = new Array(make).fill(0); return cells.length + len + len_; } console.log(size(1, 2, 3));',
    from: 'javascript',
    to: 'go',
  });
  expect(result.equivalent).toBe(true);
  expect(result.translation).toContain('make([]int, make_)');
  expect(result.translation).toContain('len(cells) + len_ + len__');
});

it('keeps import words used as local variables', () => {
  const translator = createTranslator();
  for (const [from, source] of [
    [
      'go',
      'package main\nimport "fmt"\nfunc main(){\nuse := 1\nuse++\nfmt.Println(use)\n}\n',
    ],
    ['python', 'using = 1\nusing += 1\nprint(using)\n'],
    [
      'javascript',
      'let require = [1]; require[0] = 2; console.log(require[0]);',
    ],
  ]) {
    const result = checkEquivalence(translator, { source, from, to: 'rust' });
    expect(result.equivalent).toBe(true);
    expect(result.translation).toContain('println!');
  }
});

it('keeps Pascal array primitives available when a variable is named length', () => {
  const result = checkEquivalence(createTranslator(), {
    source:
      'const values = [1, 2]; const length = values.length; console.log(length);',
    from: 'javascript',
    to: 'pascal',
  });
  expect(result.equivalent).toBe(true);
  expect(result.translation).toContain('Length_ := Length(Values)');
});

it('resolves Pascal Length from open array parameter types without a subscript', () => {
  const result = checkEquivalence(createTranslator(), {
    source:
      'function delta(a,b) { return a.length - b.length; } console.log(delta([1,2],[4]));',
    from: 'javascript',
    to: 'pascal',
  });
  expect(result.equivalent).toBe(true);
  expect(result.translation).toContain('Length(A) - Length(B)');
});

describe('Scala type annotations', () => {
  const translator = createTranslator();
  for (const to of ['scala', 'scala@2.9']) {
    it(`separates escaped names from type annotations in ${to}`, () => {
      const report = checkEquivalence(translator, {
        source:
          'function test(match) { let yieldCount = match; let type = 0; type += yieldCount; return type; } console.log(test(1));',
        from: 'javascript',
        to,
      });
      expect(report.translation).toContain('match_ : Long');
      expect(report.translation).toContain('var type_ : Long');
      expect(report.equivalent).toBe(true);
    });
  }
});

for (const name of ['sign', 'rank', 'Rank']) {
  it(`avoids shadowing the Fortran ${name} intrinsic`, () => {
    const report = checkEquivalence(createTranslator(), {
      source: `function ${name}(n) { return n; } console.log(${name}(1));`,
      from: 'javascript',
      to: 'fortran',
    });
    expect(report.equivalent).toBe(true);
    expect(report.translation.toLowerCase()).toContain(
      `function ${name.toLowerCase()}_(`
    );
    expect(report.translation.toLowerCase()).toContain(
      `${name.toLowerCase()}_(1_8)`
    );
  });
}

it('preserves distinct Unicode variables in ASCII Rattle source', () => {
  const result = checkEquivalence(createTranslator(), {
    source: 'let Δ = 1; let δ = 2; console.log(Δ + δ);',
    from: 'javascript',
    to: 'rattle',
  });
  expect(result.equivalent).toBe(true);
  expect(result.translation).toContain('utid_394 + utid_3b4');
});

for (const name of ['mean', 'power']) {
  it(`keeps a user function distinct from the GameMaker ${name} builtin`, () => {
    const result = checkEquivalence(createTranslator(), {
      source: `function ${name}(value) { return value + 1; } console.log(${name}(7));`,
      from: 'javascript',
      to: 'gml',
    });
    expect(result.equivalent).toBe(true);
    expect(result.translation).toContain(`function ${name}_(value)`);
    expect(result.translation).toContain(`show_debug_message(${name}_(7));`);
  });
}

it('keeps case-sensitive names distinct in SQLite temporary tables', () => {
  const source =
    'const dog = "a"; const Dog = "b"; console.log(`${dog}${Dog}`);';
  const report = checkEquivalence(createTranslator(), {
    source,
    from: 'javascript',
    to: 'sql',
  });
  expect(report.equivalent).toBe(true);
  expect(report.translation).toContain('CREATE TEMP TABLE v_utid_64_6f_67');
  expect(report.translation).toContain('CREATE TEMP TABLE v_utid_44_6f_67');
});
