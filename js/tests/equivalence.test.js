import { translationOnly } from './translation-only.js';
// The equivalence check: a translation does what its source does when both
// read into the same meta program, comments, imports, blank lines, types
// and mutability left out.
import { readFileSync, readdirSync } from 'node:fs';
import { describe, it, expect } from 'test-anywhere';
import {
  checkEquivalence,
  createTranslator,
  effectOf,
  translate,
} from '../src/index.js';
import { runCli } from '../../bin/universal-translator.js';
import {
  extensions,
  observeProgram,
} from '../../examples/programs/verify-native.mjs';

const translator = createTranslator();
// The meta program of each source, shared by the targets it is checked
// against.
const metas = new Map();
const metaOf = (source) => {
  if (!metas.has(source)) {
    metas.set(source, translator.toMeta(source, 'javascript'));
  }
  return metas.get(source);
};
const SUM = `let total = 0;
for (let i = 1; i <= 3; i++) {
  total = total + i;
}
console.log(total);
`;
const check = (translation, to = 'python') =>
  checkEquivalence(translator, {
    source: SUM,
    from: 'javascript',
    to,
    ...(translation === undefined ? {} : { translation }),
  });

describe('Equivalence of a translation', () => {
  it('reads back WebAssembly array arguments with their element types', () => {
    const source = readFileSync(
      new URL(
        '../../examples/rosetta/sum-of-squares/sum-of-squares.js',
        import.meta.url
      ),
      'utf8'
    );
    const result = checkEquivalence(translator, {
      source,
      from: 'javascript',
      to: 'wat',
    });
    expect(result.differences).toEqual([]);
    expect(result.translation).toContain('(param $values i64)');
    expect(result.translation).toContain('f64.load');
    expect(() =>
      translator.translate(
        'function first(items) { return items[0]; } const ints = [1, 2]; console.log(first(ints)); const reals = [1.5, 2.5]; console.log(first(reals));',
        'javascript',
        'wat'
      )
    ).toThrow('argument 1 of "first" as array');
  });

  it('preserves evaluation of the fill expression for an empty array', () => {
    const request = {
      source:
        'function fill() { console.log(7); return 1; } const xs = Array(0).fill(fill()); console.log(xs.length);',
      from: 'javascript',
      to: 'wat',
    };
    expect(checkEquivalence(translator, request).equivalent).toBe(true);
    expect(
      checkEquivalence(translator, {
        ...request,
        to: 'javascript',
        translation: request.source.replace('Array(0).fill(fill())', '[]'),
      }).equivalent
    ).toBe(false);
  });

  it('reads back the generated carrier of a thrown text literal', () => {
    for (const to of ['javascript', 'python']) {
      const request = {
        source: 'int main() { throw "failure"; }',
        from: 'cpp',
        to,
      };
      const result = checkEquivalence(translator, request);
      expect(result.equivalent).toBe(true);
      expect(
        checkEquivalence(translator, {
          ...request,
          translation: result.translation.replace('"text"', '"integer"'),
        }).equivalent
      ).toBe(false);
    }
  });

  for (const [file, from] of [
    ['wasm-stack.wasm', 'wasm'],
    ['StackArithmetic.class', 'jvm-class'],
    [undefined, 'wat'],
  ]) {
    it(`compares ${from} with its own decoded program`, () => {
      const source = file
        ? readFileSync(
            new URL(`../../examples/programs/binary/${file}`, import.meta.url)
          )
        : translate(SUM, 'javascript', 'wat');
      const request = { source, from, to: 'javascript' };
      const stages = [];
      const traced = createTranslator({ trace: (stage) => stages.push(stage) });
      expect(checkEquivalence(traced, request).equivalent).toBe(true);
      expect(stages.filter((stage) => stage === 'lifted').length).toBe(1);
      stages.length = 0;
      expect(
        checkEquivalence(traced, {
          ...request,
          translation: 'console.log(0);',
        }).equivalent
      ).toBe(false);
      expect(stages.filter((stage) => stage === 'lifted').length).toBe(1);
    });
  }

  it('holds for what the translator writes', () => {
    const result = check();
    expect(result.equivalent).toBe(true);
    expect(result.differences).toEqual([]);
    expect(result.translation).toContain('range(1, 4)');
  });

  it('leaves out comments, blank lines and the spelling of an update', () => {
    const python =
      '# sum\ntotal = 0\n\nfor i in range(1, 4):\n    total += i  # add\nprint(total)\n';
    expect(check(python).equivalent).toBe(true);
  });

  it('leaves out types and mutability', () => {
    const rust = `fn main() {
    let mut total: i64 = 0;
    for i in 1..=3 {
        total += i;
    }
    println!("{}", total);
}
`;
    expect(check(rust, 'rust').equivalent).toBe(true);
  });

  it('finds a bound that is one off', () => {
    const result = check(
      'total = 0\nfor i in range(1, 3):\n    total += i\nprint(total)\n'
    );
    expect(result.equivalent).toBe(false);
    expect(result.differences).toEqual([
      { line: 10, source: 'number 4', target: 'number 3' },
    ]);
  });

  it('finds another operator', () => {
    const result = check(
      'total = 0\nfor i in range(1, 4):\n    total = total * i\nprint(total)\n'
    );
    expect(result.differences.map((it) => [it.source, it.target])).toEqual([
      ['binary add', 'binary multiply'],
    ]);
  });

  it('keeps what a program does in the meta program', () => {
    const program = translator.toMeta(
      '// note\nlet x: number = 1;\n\nconsole.log(x);\n',
      'typescript'
    );
    const effect = JSON.stringify(effectOf(program));
    for (const left of [
      'note',
      '"type"',
      '"mutable"',
      '"Blank"',
      '"comments"',
    ]) {
      expect(effect.includes(left)).toBe(false);
    }
    expect(effect).toContain('"Declaration"');
  });
});

describe('Equivalence of the example programs', () => {
  const directory = new URL('../../examples/programs/', import.meta.url);
  const programs = readdirSync(directory).filter((file) =>
    file.endsWith('.js')
  );
  for (const to of [
    'python',
    'rust',
    'c',
    'java',
    'go',
    'ruby',
    'haskell',
    'nasm',
    'wat',
  ].filter((id) =>
    translator.languages().some((language) => language.id === id)
  )) {
    it(`holds from JavaScript to ${to}`, () => {
      for (const file of programs) {
        const source = readFileSync(new URL(file, directory), 'utf8');
        // A pair the support declarations decline is refused, not written.
        if (
          translator.unsupportedConceptsOfMeta(metaOf(source), to, {
            from: 'javascript',
          }).length
        ) {
          expect(() => translator.translate(source, 'javascript', to)).toThrow(
            `${to} does not support`
          );
          continue;
        }
        const result = checkEquivalence(translator, {
          source,
          from: 'javascript',
          to,
        });
        expect([file, result.differences]).toEqual([file, []]);
      }
    });
  }
});

// JavaScript -> Rust -> JavaScript: the Rosetta tasks keep what they do,
// and writing the read-back JavaScript in Rust again gives the same Rust.
describe('Equivalence of the committed translations', () => {
  const directory = new URL('../../examples/programs/', import.meta.url);
  for (const task of ['factorial', 'greatest-common-divisor']) {
    it(`holds for every committed translation of ${task}`, () => {
      const source = readFileSync(new URL(`${task}.js`, directory), 'utf8');
      for (const [to, extension] of Object.entries(extensions)) {
        const file = `translated/${task}/${task}${extension}`;
        const result = checkEquivalence(translator, {
          source,
          from: 'javascript',
          to,
          translation: readFileSync(new URL(file, directory), 'utf8'),
        });
        expect([to, result.differences]).toEqual([to, []]);
      }
    });
  }
});

describe('Round trip of the example programs through Rust', () => {
  const directory = new URL('../../examples/programs/', import.meta.url);
  for (const file of readdirSync(directory).filter((name) =>
    name.endsWith('.js')
  )) {
    it(`keeps ${file}`, () => {
      const source = readFileSync(new URL(file, directory), 'utf8');
      if (translator.unsupportedConcepts(source, 'javascript', 'rust').length) {
        // Declined by the support declarations: refused, not written.
        expect(() => translate(source, 'javascript', 'rust')).toThrow(
          'rust does not support'
        );
        return;
      }
      const rust = translate(source, 'javascript', 'rust');
      const back = translate(rust, 'rust', 'javascript');
      const result = checkEquivalence(translator, {
        source,
        from: 'javascript',
        to: 'javascript',
        translation: back,
      });
      expect(result.differences).toEqual([]);
      expect(translate(back, 'javascript', 'rust')).toBe(rust);
    });
  }
});

describe('check-equivalence command', () => {
  const run = (args, files) => {
    const out = [];
    const errors = [];
    const code = runCli(['check-equivalence', ...args], {
      read: (file) => files[file],
      write: (text) => out.push(text),
      stderr: (text) => errors.push(text),
    });
    return { code, out: out.join(''), errors };
  };

  it('reports an equivalent translation', () => {
    const { code, out } = run(['javascript', 'python', 'sum.js'], {
      'sum.js': SUM,
    });
    expect(code).toBe(0);
    expect(out).toBe('equivalent: true\nmetaLines: 23\n');
  });

  it('fails on a translation that differs', () => {
    const { code, out, errors } = run(
      ['javascript', 'python', 'sum.js', 'sum.py'],
      {
        'sum.js': SUM,
        'sum.py':
          'total = 0\nfor i in range(1, 3):\n    total += i\nprint(total)\n',
      }
    );
    expect(code).toBe(1);
    expect(out).toBe(
      "equivalent: false\nmetaLines: 23\ndifferences:\n  (line 10) (source 'number 4') (target 'number 3')\n"
    );
    expect(errors).toEqual([
      'The python translation does not do what the javascript source does',
    ]);
  });
});

it('retains a function-local value initialized by different branches', () => {
  const source = `def pick(index):
    if index == 1:
        first = 21
    if index == 2:
        first = 17
    return first
print(pick(1))
print(pick(2))
`;
  const result = checkEquivalence(translator, {
    source,
    from: 'python',
    to: 'javascript',
  });
  expect(result.equivalent).toBe(true);
  if (!translationOnly) {
    expect(observeProgram(result.translation, 'javascript', {}).stdout).toBe(
      '21\n17\n'
    );
  }
  expect(translate(source, 'python', 'typescript')).toContain('var first =');
  const lexical = 'if (true) { const local = 1; } console.log(local);';
  expect(translate(lexical, 'javascript', 'typescript')).toContain(
    'const local ='
  );
});

it('declares reused implicit locals in sibling loops without shadowing the accumulator', () => {
  const python = `total = 0
while total < 2:
    scratch = total + 1
    total = scratch
while total < 5:
    scratch = total + 1
    total = scratch
print(total)
`;
  const result = translate(python, 'python', 'javascript');
  expect(result.match(/(?:let|const) scratch =/gu).length).toBe(2);
  expect(result.match(/let total =/gu).length).toBe(1);
});

it('compares short-circuit chains in evaluation order across machine branches', () => {
  for (const op of ['||', '&&']) {
    const source = `let x = 1; if (x === 1 ${op} x === 2 ${op} x === 3) { console.log(x); }`;
    const compare = (translation, to = 'javascript') =>
      checkEquivalence(translator, {
        source,
        from: 'javascript',
        to,
        translation,
      }).equivalent;
    expect(compare(undefined, 'wat')).toBe(true);
    expect(
      compare(source.replace('x === 2', '(x === 2').replace('3)', '3))'))
    ).toBe(true);
    expect(compare(source.replace(`1 ${op} x === 2`, `2 ${op} x === 1`))).toBe(
      false
    );
    expect(compare(source.replace(op, op === '||' ? '&&' : '||'))).toBe(false);
  }
});

it('writes only a complete checked translation in the requested mode', () => {
  function checked(source, ...flags) {
    let output = '';
    const status = runCli(
      [
        'translate',
        'javascript',
        'python',
        '-',
        '--mode',
        'literal',
        '--check-equivalence',
        ...flags,
      ],
      {
        read: () => source,
        write: (text) => {
          output += text;
        },
        stderr: () => {},
      }
    );
    return { status, output };
  }
  expect(checked(SUM)).toEqual({
    status: 0,
    output: translate(SUM, 'javascript', 'python', { mode: 'literal' }),
  });
  for (const flag of ['--fragment', '--candidates']) {
    expect(checked(SUM, flag)).toEqual({ status: 1, output: '' });
  }
  expect(checked(`${SUM}const broken = ;`)).toEqual({ status: 1, output: '' });
});

it('compares integer predicates read back as booleans only for explicit zero tests', () => {
  const predicate = 'function flag(n) { if (n < 3) { return 0; } return 1; }\n';
  const branch = 'if (flag(1) === 0) { console.log(7); }\n';
  const compare = (source, to, translation) =>
    checkEquivalence(translator, {
      source,
      from: 'javascript',
      to,
      translation,
    });
  for (const to of [
    'perl',
    'bash',
    'wat',
    'arm64',
    'jvm',
    'cil',
    'llvm',
    'gas',
    'nasm',
  ]) {
    const source = predicate + branch;
    expect(compare(source, to).equivalent).toBe(true);
    const opposite = translate(source.replace('===', '!=='), 'javascript', to);
    expect(compare(source, to, opposite).equivalent).toBe(false);
  }
  const changed = translate(
    predicate.replace('return 0', 'return 1') + branch,
    'javascript',
    'perl'
  );
  expect(compare(predicate + branch, 'perl', changed).equivalent).toBe(false);
  const number = `${predicate}console.log(flag(1));\n`;
  expect(compare(number, 'wat').equivalent).toBe(true);
  expect(
    compare(
      number,
      'perl',
      translate(number.replace('flag(1)', 'flag(1) + 1'), 'javascript', 'perl')
    ).equivalent
  ).toBe(false);
});

for (const [command, options] of [
  ['translate-checked-batch', { mode: 'literal' }],
  ['translate-batch', {}],
]) {
  it(`${command} keeps programs in order across a read failure`, () => {
    function batch(input) {
      let output = '';
      const status = runCli([command, '-'], {
        read: () => JSON.stringify(input),
        write: (text) => {
          output += text;
        },
        stderr: () => {},
      });
      return { status, output };
    }
    const task = { from: 'javascript', to: 'python', source: SUM };
    const reverse = { from: 'python', to: 'javascript', source: 'print(3)\n' };
    const result = batch([task, { ...task, source: 'const x = ;' }, reverse]);
    expect(result.status).toBe(0);
    const rows = JSON.parse(result.output);
    expect(rows.length).toBe(3);
    for (const [index, { source, from, to }] of [
      [0, task],
      [2, reverse],
    ]) {
      expect(rows[index]).toEqual({
        translation: translate(source, from, to, options),
      });
    }
    expect(typeof rows[1].error).toBe('string');
    expect(Object.hasOwn(rows[1], 'translation')).toBe(false);
    for (const malformed of [
      task,
      [task, { to: 'python' }],
      [[SUM, 'javascript', 'python']],
      [{ ...task, source: 1 }],
    ]) {
      expect(batch(malformed)).toEqual({ status: 1, output: '' });
    }
  });
}
it('compares Rust scalar literals by value after character casts', () => {
  const source = `fn main(){println!("{}", 'π');}`;
  for (const [translation, expected] of [
    ['print("π")', true],
    ['print("p")', false],
    ['print(960)', false],
  ]) {
    expect(
      checkEquivalence(translator, {
        source,
        from: 'rust',
        to: 'python',
        translation,
      }).equivalent
    ).toBe(expected);
  }
  expect(
    translator.translate(
      `fn main(){println!("{}", 'π' as i64);}`,
      'rust',
      'python'
    )
  ).toBe('print(960)\n');
});
