import { throws } from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'test-anywhere';

import { createTranslator, languages, machineTargetIds } from '../src/index.js';
import { translatePair } from '../src/live/translate-pair.js';

const translator = createTranslator();

const sign = [
  'function sign(a) {',
  '  if (a > 0) {',
  '    return 1;',
  '  } else {',
  '    return 0;',
  '  }',
  '}',
  '',
].join('\n');

describe('brace placement and indent width', () => {
  it('preserves verified runtime definitions when styling user code', () => {
    const source =
      'function scale(x) {\n    return x * 2;\n}\nconsole.log(scale(21));\n';
    for (const target of ['r', 'agda']) {
      for (const options of [{}, { indent: 3 }]) {
        const { text, errors } = translator.translatePartial(
          source,
          'javascript',
          target,
          options
        );
        expect(errors).toEqual([]);
        translator.toMeta(text, target);
        if (target === 'r' && options.indent) {
          expect(text).toContain('\n   return(');
        }
      }
    }
  });

  it('keeps generated library and query templates readable in styled demos', () => {
    for (const [target, demo] of [
      ['c', 'sieve-of-eratosthenes'],
      ['objc', 'sieve-of-eratosthenes'],
      ['rocq', 'temperature-conversion'],
      ['sql', 'mutual-recursion'],
    ]) {
      const source = readFileSync(
        new URL(`../../examples/programs/${demo}.js`, import.meta.url),
        'utf8'
      );
      for (const options of [{}, { indent: 3 }]) {
        const { text, errors } = translator.translatePartial(
          `\n${source}`,
          'javascript',
          target,
          options
        );
        expect(errors).toEqual([]);
        translator.toMeta(text, target);
      }
    }
  });

  it('puts each opening brace of C# on a line of its own', () => {
    const { text, lineMap } = translator.translatePartial(
      sign,
      'javascript',
      'csharp',
      { braces: 'next-line' }
    );
    expect(text).toContain(
      [
        '    static int Sign(int a)',
        '    {',
        '        if (a > 0)',
        '        {',
        '            return 1;',
        '        }',
        '        else',
        '        {',
        '            return 0;',
        '        }',
        '    }',
      ].join('\n')
    );
    // A structural region owns its delimiters. Splitting its header and brace
    // retains both lines, while each nested return keeps its separate origin.
    const regions = [
      [
        [0, 6],
        [2, 3, 12],
      ],
      [
        [1, 3, 5],
        [4, 5, 7, 8, 9, 11],
      ],
      [[2], [6]],
      [[4], [10]],
    ];
    expect(lineMap).toEqual(
      regions
        .flatMap(([sources, targets]) =>
          sources.flatMap((source) => targets.map((target) => [source, target]))
        )
        .sort(([a, b], [c, d]) => a - c || b - d)
    );
  });

  it('indents JavaScript by two spaces and Rust by a tab', () => {
    const wide = sign.replaceAll('  ', '    ');
    expect(
      translator.translatePartial(wide, 'javascript', 'javascript', {
        indent: 2,
      }).text
    ).toBe(sign);
    expect(
      translator.translate(sign, 'javascript', 'rust', { indent: 'tab' })
    ).toBe(
      [
        'fn sign(a: i64) -> i64 {',
        '\tif a > 0 {',
        '\t\treturn 1;',
        '\t} else {',
        '\t\treturn 0;',
        '\t}',
        '}',
        '',
        'fn main() {',
        '}',
        '',
      ].join('\n')
    );
  });

  it('indents blocks without braces and leaves their lines alone', () => {
    expect(
      translator.translatePartial(sign, 'javascript', 'python', {
        braces: 'next-line',
        indent: 3,
      }).text
    ).toBe(
      [
        'def sign(a):',
        '   if a > 0:',
        '      return 1',
        '   else:',
        '      return 0',
        '',
      ].join('\n')
    );
  });

  it('rejects styles a language cannot be written in', () => {
    throws(
      () =>
        translator.translatePartial(sign, 'javascript', 'go', {
          braces: 'next-line',
        }),
      /Go needs the opening brace on the line of its statement/u
    );
    throws(
      () =>
        translator.translatePartial(sign, 'javascript', 'c', {
          braces: 'below',
        }),
      /Unsupported brace style "below": same-line or next-line/u
    );
    throws(
      () => translator.translate(sign, 'javascript', 'c', { indent: 0 }),
      /Unsupported indent "0": a number of spaces from 1 to 16 or "tab"/u
    );
  });
});

describe('target naming conventions', () => {
  const source = [
    'function addOne(inputValue) {',
    '  return inputValue + 1;',
    '}',
    'const valueHere = addOne(2);',
    'console.log(valueHere);',
    '',
  ].join('\n');
  const names = { functionNaming: 'pascal', variableNaming: 'screaming-snake' };

  it('spells declarations on every target with ordinary bindings', () => {
    for (const target of [...Object.keys(languages), ...machineTargetIds]) {
      if (target === 'sql') {
        continue;
      }
      const code = translator.translate(source, 'javascript', target, names);
      expect(code).toContain('AddOne');
      expect(code).toContain('INPUT_VALUE');
      expect(code).toContain('VALUE_HERE');
    }
  });

  it('preserves SQLite internal state columns', () => {
    const sum =
      'const userAge = 1; const itemCount = 2; console.log(userAge + itemCount);';
    expect(translator.translate(sum, 'javascript', 'sql', names)).toContain(
      'v_user_age, v_item_count'
    );
  });

  it('styles references and declarations together in live and Meta output', () => {
    const options = { ...names, indent: 2 };
    const expected =
      'def AddOne(INPUT_VALUE):\n  return INPUT_VALUE + 1\nVALUE_HERE = AddOne(2)\nprint(VALUE_HERE)\n';
    const pair = translatePair({
      input: source,
      from: 'javascript',
      to: 'python',
      ...options,
    });
    expect(pair.text).toBe(expected);
    expect(pair.views[1].source).toBe(expected);
    const program = translator.toMeta(source, 'javascript');
    const adapted = translator.specializeMeta(program, 'python', names);
    expect(translator.emitMeta(adapted, 'python', { indent: 2 })).toBe(
      expected
    );
    expect(
      translator.fromMeta(program, 'python', { from: 'javascript', ...options })
    ).toBe(expected);
  });

  it('leaves other roles and later requests at their defaults', () => {
    expect(
      translator.translate(source, 'javascript', 'python', {
        functionNaming: 'ada',
      })
    ).toContain('def Add_One(input_value)');
    expect(
      translator.translate(source, 'javascript', 'python', {
        variableNaming: 'camel',
      })
    ).toContain('def add_one(inputValue)');
    expect(translator.translate(source, 'javascript', 'python')).toContain(
      'def add_one(input_value)'
    );
    expect(
      translator.translate(source, 'javascript', 'javascript', {
        functionNaming: 'snake',
      })
    ).toContain('function add_one(inputValue)');
  });

  it('keeps distinct declarations when case folding would merge them', () => {
    const pair = 'const Test = 1; const test = 2; console.log(Test + test);';
    expect(translator.translate(pair, 'javascript', 'python', names)).toContain(
      'print(utid_54_65_73_74 + utid_74_65_73_74)'
    );
  });

  it('rejects unknown conventions before attempting partial translation', () => {
    throws(
      () =>
        translator.translatePartial(source, 'javascript', 'python', {
          variableNaming: 'constructor',
        }),
      /Unknown naming convention "constructor"/u
    );
  });
});
