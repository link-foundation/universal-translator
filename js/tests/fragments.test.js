import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'test-anywhere';

import { runCli } from '../../bin/universal-translator.js';
import {
  createTranslator,
  fragmentKinds,
  grammarLanguageIds,
  machineTargetIds,
  parseFragment,
  translateFragment,
} from '../src/index.js';

const translator = createTranslator();
const { expectedFragments, fragmentSources } =
  await import('../../examples/programs/fragments/write-fragments.mjs');
const sources = Object.fromEntries(
  fragmentSources().map(({ name, source }) => [name, source])
);
const expected = expectedFragments();

describe('Lean Nat match fragments', () => {
  it('translates a recursive Nat match with Lean selected explicitly', () => {
    const source = readFileSync('examples/translation/sum-to.lean', 'utf8');
    const expected = readFileSync('examples/translation/sum-to.rs', 'utf8');
    const result = translator.translatePartial(source, 'lean', 'rust', {
      fragment: true,
      mode: 'context-dependent',
    });
    expect(result.complete).toBe(true);
    expect(result.errors).toEqual([]);
    expect(result.text).toBe(expected);
  });

  it('auto-detects and translates a recursive Lean Nat match', () => {
    const source = readFileSync('examples/translation/sum-to.lean', 'utf8');
    const expected = readFileSync('examples/translation/sum-to.rs', 'utf8');
    const output = [];
    const errors = [];
    const status = runCli(
      [
        'translate',
        'auto',
        'rust',
        '--fragment',
        '--mode',
        'context-dependent',
      ],
      {
        read: () => source,
        write: (text) => output.push(text),
        stderr: (text) => errors.push(text),
      }
    );
    expect(status).toBe(0);
    expect(errors).toEqual(['Detected language: lean']);
    expect(output.join('')).toBe(expected);
    expect(translator.parseFragment(source, 'lean').kind).toBe('functions');
  });

  it('reads Lean Nat patterns in either order and keeps the successor binding local', () => {
    const source = `def predecessor (n : Nat) : Nat := match n with
  | n + 1 =>
    n
  | Nat.zero => n
def nonzero (n : Nat) : Bool := match n with | .zero => false | .succ _ => true
`;
    const output = translator.translateFragment(source, 'lean', 'rust');
    expect(output).toContain('if n == 0 {\n        return n;');
    expect(output).toContain('let n: i64 = n - 1;\n        return n;');
    expect(output).toContain('fn nonzero(n: i64) -> bool');
    expect(output).not.toContain('let _:');
  });

  it('rejects unsupported, incomplete and duplicate Lean Nat patterns', () => {
    const definition = 'def f (n : Nat) : Nat := match n with';
    for (const [arms, message] of [
      ['| 0 => 0', 'Expected "|"'],
      [
        '| 0 => 0 | Nat.zero => 1',
        'Expected just the zero and successor patterns',
      ],
      [
        '| 0 => 0 | Nat.succ k => k | _ => 1',
        'Expected just the zero and successor patterns',
      ],
      ['| 0 => 0 | k + 2 => k', 'Expected a Nat successor pattern'],
      [
        '| 0 => 0 | Nat.succ k => k - n',
        'Unsupported arithmetic in a Nat match arm',
      ],
    ]) {
      expect(() => translator.toMeta(`${definition} ${arms}`, 'lean')).toThrow(
        message
      );
    }
  });
});

describe('fragment kinds', () => {
  it('reads a whole program, functions or statements', () => {
    expect(fragmentKinds).toEqual([
      'program',
      'functions',
      'definitions',
      'statements',
    ]);
    const kinds = Object.fromEntries(
      Object.entries(sources).map(([name, source]) => [
        name,
        parseFragment(source, 'javascript').kind,
      ])
    );
    expect(kinds).toEqual({
      block: 'statements',
      declaration: 'statements',
      function: 'functions',
      functions: 'functions',
      print: 'statements',
      program: 'program',
      statement: 'statements',
    });
  });

  it('keeps a whole program with its main function', () => {
    const rust = 'fn main() {\n    println!("hi");\n}\n';
    expect(parseFragment(rust, 'rust').kind).toBe('program');
    expect(translateFragment(rust, 'rust', 'python')).toBe('print("hi")\n');
  });

  it('translates a standalone class with an instance method in both directions', () => {
    const javascript = `class Counter {
    constructor(self) {
        this.value = self;
    }
    read() {
        return this.value;
    }
}
`;
    const python = `class Counter:
    def __init__(self_, self):
        self_.value = self
    def read(self):
        return self.value
`;
    expect(parseFragment(javascript, 'javascript').kind).toBe('definitions');
    expect(translateFragment(javascript, 'javascript', 'python')).toBe(python);
    expect(translateFragment(python, 'python', 'javascript')).toBe(javascript);
  });

  it('reads back the Python pass in an empty constructor', () => {
    const javascript = `class Counter {
    constructor() {
    }
    read() {
        return 0;
    }
}
`;
    const python = translateFragment(javascript, 'javascript', 'python');
    expect(python).toContain('def __init__(self):\n        pass\n');
    expect(translateFragment(python, 'python', 'javascript')).toBe(javascript);
  });

  it('writes statements and functions without a main or a class', () => {
    expect(translateFragment('x = x + 1;', 'javascript', 'java')).toBe(
      'x += 1;\n'
    );
    expect(
      translateFragment(sources.function, 'javascript', 'java')
    ).not.toContain('class');
    expect(translateFragment(sources.print, 'javascript', 'c')).not.toContain(
      'main'
    );
  });

  it('is a method of the translator as well', () => {
    expect(translator.translateFragment('x = 2', 'python', 'ruby')).toBe(
      translateFragment('x = 2', 'python', 'ruby')
    );
    expect(translator.parseFragment('x = 2', 'python').kind).toBe('statements');
  });
});

describe('fragments in every language', () => {
  it('match the shared goldens under examples/programs/fragments', () => {
    for (const { path, text } of expected) {
      expect(readFileSync(path, 'utf8')).toBe(text);
    }
  });

  it('read every golden back into the same JavaScript fragment', () => {
    for (const { name, target, text } of expected) {
      const back = translateFragment(text, target, 'javascript');
      const again = translateFragment(
        sources[name],
        'javascript',
        'javascript'
      );
      expect(`${name} ${target}\n${back}`).toBe(`${name} ${target}\n${again}`);
    }
  });

  it('cover every grammar language', () => {
    const targets = new Set(expected.map(({ target }) => target));
    expect([...targets].sort()).toEqual([...grammarLanguageIds].sort());
  });

  it('end every Rocq function group with its period', () => {
    const functions = translator.translateFragment(
      sources.functions,
      'javascript',
      'rocq'
    );
    expect(functions.trimEnd().endsWith('.')).toBe(true);
    expect(functions).not.toContain('fragmentEnd');
  });
});

describe('incomplete fragments', () => {
  const failures = [
    [
      'javascript',
      'function square(value) {\n  return value * value;\n',
      'The fragment is not complete: it ends before its closing (line 2)',
    ],
    [
      'javascript',
      'if (x > 0) {\n  x = 0;\n',
      'The fragment is not complete: it ends before its closing (line 2)',
    ],
    [
      'javascript',
      'let y = (1 + 2;',
      'The fragment is not complete: Expected ")" but found ";" (line 1)',
    ],
    [
      'python',
      'def square(value):\n',
      'The fragment is not complete: it ends before its closing (line 1)',
    ],
    [
      'pascal',
      'function Square(Value: Int64): Int64;\nbegin\n  Exit(Value * Value);\n',
      'The fragment is not complete: it ends before its closing (line 3)',
    ],
    ['javascript', '  \n', 'The fragment is empty'],
  ];

  it('fail with the reason and the line', () => {
    for (const [from, source, message] of failures) {
      expect(() => parseFragment(source, from)).toThrow(message);
    }
  });
});

describe('fragments in natural languages and machine code', () => {
  it('reads and writes a sentence as a statement', () => {
    expect(
      translateFragment('Change x to x plus 1.', 'english', 'javascript')
    ).toBe('x += 1;\n');
    expect(translateFragment('x = x + 1;', 'javascript', 'english')).toContain(
      'x'
    );
  });

  it('rejects statements and functions for machine targets', () => {
    for (const target of machineTargetIds) {
      expect(() =>
        translateFragment('x = x + 1;', 'javascript', target)
      ).toThrow(
        `Machine targets hold whole programs only, not statements on their own (${target})`
      );
    }
  });
});

describe('fragments on the command line', () => {
  it('translates a statement with --fragment', () => {
    const output = [];
    const status = runCli(['translate', 'javascript', 'pascal', '--fragment'], {
      read: () => 'x = x + 1;',
      write: (text) => output.push(text),
      stdout: (text) => output.push(text),
      stderr: (text) => output.push(text),
    });
    expect(status).toBe(0);
    expect(output.join('')).toBe('x := x + 1;\n');
  });
});

describe('fragments that use an array they do not declare', () => {
  const loop =
    'for (let index = 0; index < numbers.length; index++) {\n    total += numbers[index];\n}\n';

  it('reads the length of an indexed array in every language', () => {
    expect(translateFragment(loop, 'javascript', 'python')).toBe(
      'for index in range(len(numbers)):\n    total += numbers[index]\n'
    );
    for (const to of [
      'python',
      'english',
      'arabic',
      'fortran',
      'minimal-english',
    ]) {
      const written = translateFragment(loop, 'javascript', to);
      expect(translateFragment(written, to, 'javascript')).toBe(loop);
    }
  });
});

describe('standalone comments', () => {
  it('adapts the language in programs and fragments through the same meta comment', () => {
    const source = '// Leap year in JavaScript\n';
    const options = { mode: 'context-dependent', fragment: true };
    const expected = '# Leap year in Perl\n';
    expect(
      translator.translate(source, 'javascript', 'perl', options)
    ).toContain(expected);
    expect(
      translator.translateFragment(source, 'javascript', 'perl', options)
    ).toBe(expected);
    const result = translator.translatePartial(
      source,
      'javascript',
      'perl',
      options
    );
    expect(result.complete).toBe(true);
    expect(result.text).toBe(expected);
  });

  it('keeps multiple notes without adding a program wrapper', () => {
    expect(translateFragment('-- one\n-- two\n', 'lua', 'javascript')).toBe(
      '// one\n// two\n'
    );
  });
});

describe('Elixir statement return scope', () => {
  for (const source of [
    'return 42;',
    'return;',
    'if (number <= 1) { return 1; }',
    'while (true) { return 7; }',
    'return 2;\nconsole.log(3);',
  ]) {
    it(`keeps the return in ${source}`, () => {
      const code = translator.translateFragment(source, 'javascript', 'elixir');
      expect(code.startsWith('try do\n')).toBe(true);
      expect(code).toContain('throw({:ut_return,');
      expect(code).toContain('catch\n');
      const back = translator.translateFragment(code, 'elixir', 'javascript');
      expect(back).toBe(
        translator.translateFragment(source, 'javascript', 'javascript')
      );
      expect(() =>
        translator.toMeta(code.replace('-> value', '-> 0'), 'elixir')
      ).toThrow();
    });
  }

  it('keeps an escaping return invalid outside a fragment', () => {
    expect(() =>
      translator.translate('return 42;', 'javascript', 'elixir')
    ).toThrow();
  });
});

describe('function returns in top-level dialects', () => {
  for (const target of [
    'ruby',
    'lua',
    'lua@5.3',
    'lua@5.1',
    'php',
    'php@7',
    'php@5',
    'swift',
    'swift@2',
    'swift@1',
    'perl',
    'r',
    'groovy',
    'nim',
    'bash',
    'crystal',
  ]) {
    it(`keeps an extracted return local in ${target}`, () => {
      for (const source of [
        'return 42;',
        'if (x < 2) { return x; }',
        'return;',
      ]) {
        const code = translator.translateFragment(source, 'javascript', target);
        expect(translator.translateFragment(code, target, 'javascript')).toBe(
          translator.translateFragment(source, 'javascript', 'javascript')
        );
      }
      expect(() =>
        translator.translate('return 42;', 'javascript', target)
      ).toThrow(/entry point/u);
    });
  }
});

describe('standalone array construction', () => {
  it('keeps the fill and avoids binding the length as its own result', () => {
    const expression = 'new Array(values + 1).fill(7);';
    for (const to of [
      'javascript@es5',
      'java',
      'java@5',
      'java@1.4',
      'd',
      'csharp',
      'csharp@6',
      'csharp@5',
      'c',
      'cpp',
      'objc',
      'zig',
      'ada',
      'lua',
      'lua@5.1',
      'lua@5.3',
      'pascal',
      'vb',
      'bash',
    ]) {
      const output = translateFragment(expression, 'javascript', to);
      expect(output).toContain('7');
      expect(output.toLowerCase()).toContain('values');
      expect(output.toLowerCase()).toContain('items');
      expect(output).toBe(
        translateFragment(`const items = ${expression}`, 'javascript', to)
      );
      if (to === 'ada') {
        expect(output.trim()).toMatch(/begin\s+null;\s+end;$/u);
      }
    }
    expect(
      translateFragment(expression, 'javascript', 'javascript').trim()
    ).toBe(expression);
  });
});

describe('SQL projection fragments', () => {
  it('reads and writes scalar expressions without turning them into output statements', () => {
    for (const [source, sql] of [
      ['42', '42'],
      ['"O\'Reilly"', "'O''Reilly'"],
      ['limit + 1', '("limit" + 1)'],
      ['3.0 / 2', '(3.0 / 2)'],
      ['celsius * 9.0 / 5', '(("celsius" * 9.0) / 5)'],
      ['(count + 2) * 3', '(("count" + 2) * 3)'],
      ['value % 2 === 0', '(("value" % 2) = 0)'],
      ['number !== 1', '("number" <> 1)'],
      ['[1.0, 2.5]', 'json_array(1.0, 2.5)'],
      [
        'measurements[0] + 2.75',
        '(json_extract("measurements", printf(\'$[%d]\', 0)) + 2.75)',
      ],
      [
        'numbers[index + 1]',
        'json_extract("numbers", printf(\'$[%d]\', ("index" + 1)))',
      ],
      ['numbers.length', 'json_array_length("numbers")'],
      ['Math.abs(value)', 'abs("value")'],
      ['factorial(number)', `ut_call('factorial', "number")`],
      ['f(g(a, b), 3)', `ut_call('f', ut_call('g', "a", "b"), 3)`],
      ['toCelsius(99.5)', "ut_call('toCelsius', 99.5)"],
      ['abs(-3)', "ut_call('abs', -3)"],
      ['repeat("😀", 2)', "ut_call('repeat', '😀', 2)"],
    ]) {
      const written = translateFragment(source, 'javascript', 'sql');
      expect(written.trim()).toBe(sql);
      expect(translateFragment(written, 'sql', 'javascript')).toBe(
        translateFragment(source, 'javascript', 'javascript')
      );
    }
    expect(translateFragment('SELECT 42;', 'sql', 'javascript').trim()).toBe(
      'console.log(42);'
    );
  });

  it('rejects trailing clauses, malformed SQL and invalid whole programs', () => {
    for (const source of [
      'SELECT',
      '1 +',
      '1, 2',
      '1 FROM x',
      '1; SELECT 2;',
      '1 -- title',
      '1 IS NULL',
      'abs(1, 2)',
      'json_extract(numbers, 1)',
      "json_extract(numbers, printf('bad', 2))",
      "json_extract(numbers, printf('$[%d]', -1))",
      "json_extract(numbers, printf('$[%d]', 1.5))",
      'json_array_length(1, 2)',
      'json_array(unknown(1))',
      'ut_call()',
      'ut_call("column", 1)',
      "ut_call('a.b', 1)",
      "ut_call('f)', 1)",
      "ut_call('f', unknown(1))",
    ]) {
      expect(() => parseFragment(source, 'sql')).toThrow();
    }
    expect(() => translator.translate('42;', 'javascript', 'sql')).toThrow();
  });
});

describe('function output variables in statement fragments', () => {
  for (const target of ['fortran', 'matlab']) {
    it(`keeps the return value and exits its branch in ${target}`, () => {
      for (const expression of [
        'return 42;',
        'if (x < 2) { return x; }',
        'if (x < 2) { return x; } return 3;',
        'return ut_fragment_result + 1;',
      ]) {
        const output = translateFragment(expression, 'javascript', target);
        expect(output).not.toContain('undefined');
        expect(output).not.toContain('stop ');
        expect(output).toContain('return');
        expect(translateFragment(output, target, 'javascript')).toBe(
          translateFragment(expression, 'javascript', 'javascript')
        );
      }
      const ordinary =
        target === 'matlab'
          ? 'ut_fragment_result = x;\nreturn;'
          : 'ut_fragment_result = x\nreturn';
      expect(translateFragment(ordinary, target, 'javascript')).not.toContain(
        'return x;'
      );
    });
  }
});

it('keeps Agda application fragments closed around their continuation', () => {
  for (const input of [
    'return 42;',
    'if (x < 2) { return x; }',
    'if (x < 0) { console.log(1); } else if (x < 3) { console.log(2); } else { console.log(x); }',
    'for (const line of lines) { console.log(line); }',
    'x + 1',
    '[]',
    'console.log(Math.abs(signedValue));',
    "import { stackPop } from './common-library.mjs';\nconsole.log(stackPop(stack));",
    "import { queuePeek } from './common-library.mjs';\nconsole.log(queuePeek(queue));",
    'function isSmall(n) { if (n < 2) {return true;} return false; }',
  ]) {
    const output = translateFragment(input, 'javascript', 'agda');
    expect(translateFragment(output, 'agda', 'javascript')).toBe(
      translateFragment(input, 'javascript', 'javascript')
    );
  }
  expect(translateFragment('return 42;', 'javascript', 'agda')).toBe(
    '(next (yield (integer (pos 42))) done)\n'
  );
  for (const source of [
    '(next (yield (integer (pos 42))) (',
    '(next (yield unit) done) done',
  ]) {
    expect(() => parseFragment(source, 'agda')).toThrow();
  }
});

describe('SQLite Unicode projections', () => {
  it('preserves the shared text operations in either direction', () => {
    for (const expression of [
      'ut_scalar_length("word")',
      'ut_utf16_length("word")',
      'ut_scalar_at("word", 2)',
      'ut_scalar_slice("word", -2, 3)',
      "ut_compare('😀', '')",
      'ut_join(\'Item \', ("index" + 1), \': \', ut_scalar_at("word", 1))',
    ]) {
      const js = translateFragment(expression, 'sql', 'javascript');
      expect(translateFragment(js, 'javascript', 'sql').trim()).toBe(
        expression
      );
    }
    for (const source of [
      'ut_scalar_length(1)',
      'ut_scalar_at("value", 1.25)',
      'ut_scalar_slice("word", 1)',
      'ut_compare(1, 2)',
      "ut_join('value', TRUE)",
      "ut_join('flag', (1 = 2))",
      "ut_join('value', 1.25)",
      "ut_join('alone')",
      "ut_remove_file('x')",
    ]) {
      expect(() => parseFragment(source, 'sql')).toThrow();
    }
  });
});

describe('SQLite projections with a host binding', () => {
  it('keeps imported operations distinct from free calls', () => {
    for (const to of ['javascript', 'javascript@es5', 'typescript']) {
      for (const sql of [
        "ut_collection('stack-create')",
        "ut_call('stackCreate')",
        'ut_read_line()',
      ]) {
        const js = translateFragment(sql, 'sql', to);
        expect(translateFragment(js, to, 'sql').trim()).toBe(sql);
      }
    }
  });
  it('round-trips collection operations, arrays and individual input and output actions', () => {
    for (const sql of [
      "ut_collection('stack-create')",
      `ut_collection('queue-enqueue', "items", 2)`,
      `ut_collection('queue-dequeue', "items")`,
      `ut_collection('map-set', "colors", 'blue', 23)`,
      `ut_join("key", ' ', ut_collection('map-get', "colors", "key"))`,
      `ut_array_fill(("limit" + 1), 1)`,
      'ut_scalar_characters("word")',
      'ut_arguments()',
      'ut_read_line()',
      "ut_read_file('in.txt')",
      "ut_read_file_lines('in.txt')",
      `ut_write_file('out.txt', "contents")`,
    ]) {
      const js = translateFragment(sql, 'sql', 'javascript');
      expect(translateFragment(js, 'javascript', 'sql').trim()).toBe(sql);
    }
  });
  it('requires a known operation with the right arity and isolates effects', () => {
    for (const sql of [
      "ut_collection('unknown')",
      `ut_collection('stack-create', "items")`,
      `ut_collection('map-set', "colors", 'blue')`,
      "ut_collection('map-get', 5, 'blue')",
      `ut_collection('stack-pop', "a") + 1`,
      'ut_join(ut_read_line(), ut_read_line())',
      "ut_write_file('x')",
      'ut_arguments(1)',
      'ut_array_fill(1.25, 0)',
      'ut_scalar_characters(1)',
    ]) {
      expect(() => parseFragment(sql, 'sql')).toThrow();
    }
  });
});

describe('SQL statements in a single-row frame', () => {
  it('keeps free columns and the distinction between initialization and updates', () => {
    for (const [source, sql] of [
      [
        'const itemCount = numbers.length;',
        'UPDATE "ut_frame" AS "ut_declare" SET "itemCount" = json_array_length("numbers");',
      ],
      [
        'const measurements = [1.0, 2.5];',
        'UPDATE "ut_frame" AS "ut_declare" SET "measurements" = json_array(1.0, 2.5);',
      ],
      [
        'console.log(number === 1);',
        `INSERT INTO "ut_output" ("line") SELECT iif(("number" = 1), 'true', 'false') FROM "ut_frame";`,
      ],
      [
        'total += number;',
        'UPDATE "ut_frame" SET "total" = ("total" + "number");',
      ],
      [
        'numbers[i] = 3;',
        `UPDATE "ut_frame" SET "numbers" = json_replace("numbers", printf('$[%d]', "i"), 3);`,
      ],
      [
        'return total;',
        'INSERT INTO "ut_return" ("value") SELECT "total" FROM "ut_frame";',
      ],
      ['return;', 'INSERT INTO "ut_return" DEFAULT VALUES;'],
      [
        'console.log(number);',
        'INSERT INTO "ut_output" ("line") SELECT "number" FROM "ut_frame";',
      ],
    ]) {
      const output = translateFragment(source, 'javascript', 'sql');
      expect(output.trim()).toBe(sql);
      expect(translateFragment(output, 'sql', 'javascript')).toBe(
        translateFragment(source, 'javascript', 'javascript')
      );
    }
  });
  it('rejects other relations, mismatched arrays, invalid paths and trailing statements', () => {
    for (const source of [
      'UPDATE "data" SET "total" = 1;',
      'UPDATE "ut_frame" SET "id" = 1; DELETE FROM "data";',
      'UPDATE "ut_frame" SET "id" = 1 WHERE "x";',
      `UPDATE "ut_frame" SET "items" = json_replace("other", printf('$[%d]', 0), 2);`,
      `UPDATE "ut_frame" SET "items" = json_replace("items", printf('$[%d]', 1.1), 2);`,
      'INSERT INTO "ut_return" ("value") SELECT 1 FROM "other";',
      'INSERT INTO "ut_output" ("line") SELECT 1, 2 FROM "ut_frame";',
    ]) {
      expect(() => parseFragment(source, 'sql')).toThrow();
    }
  });
});

describe('SQLite control flow in a caller frame', () => {
  it('preserves branches, nested loops, array updates and isolated functions', () => {
    for (const source of [
      'if (a < b) { return a; } else if (a === b) { return; } else { return b; }',
      'for (const item of items) { if (item === wanted) { return item; } console.log(item); }',
      'for (let i = 0; i < size; i++) { while (items[i] < i) { items[i] += 1; } }',
      'function sumUp(count) { let total = 0; for (let i = 0; i < count; i++) { total += i; } return total; }',
      'function factorial(n) { if (n <= 1) { return 1; } return n * factorial(n - 1); }',
    ]) {
      const sql = translateFragment(source, 'javascript', 'sql');
      expect(sql.includes('AFTER UPDATE OF "tick"')).toBe(true);
      expect(translateFragment(sql, 'sql', 'javascript')).toBe(
        translateFragment(source, 'javascript', 'javascript')
      );
    }
  });
  it('rejects altered targets, extra side effects and non-integer indices', () => {
    const sql = translateFragment(
      'while (a > 0) { a -= 1; }',
      'javascript',
      'sql'
    );
    for (const changed of [
      sql.replace("'1_b1',", "'1',"),
      sql.replace('END;', 'DELETE FROM ut_frame;\nEND;'),
      `${sql}DROP TABLE ut_frame;`,
    ]) {
      expect(changed === sql).toBe(false);
      expect(() => parseFragment(changed, 'sql')).toThrow();
    }
    expect(() =>
      translateFragment('if (ok) { data[1.5] = 3; }', 'javascript', 'sql')
    ).toThrow();
  });
});
