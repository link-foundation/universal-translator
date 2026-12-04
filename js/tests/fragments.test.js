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

describe('Lean natural number matches', () => {
  it('translates a recursive function using fragment and partial options', () => {
    const example = (extension) =>
      readFileSync(
        new URL(
          `../../examples/translation/lean-nat-match/sum-to.${extension}`,
          import.meta.url
        ),
        'utf8'
      );
    const source = example('lean').trimEnd();
    const result = translator.translatePartial(source, 'lean', 'rust', {
      mode: 'context-dependent',
      fragment: true,
    });
    expect(result.complete).toBe(true);
    expect(result.errors).toEqual([]);
    expect(result.text).toBe(example('rs'));
    expect(parseFragment(source, 'lean').kind).toBe('functions');
  });

  it('reads successor-first arms, constructor aliases and indented values', () => {
    const source = `def positive (value : Nat) : Bool := match value with
  -- A successor is positive.
  | .succ _ =>
    true
  | Nat.zero => false -- Zero is the base case.

def existing (n : Int) : Int := Id.run do
  return n
`;
    expect(translateFragment(source, 'lean', 'rust'))
      .toBe(`fn positive(value: u64) -> bool {
    if value == 0 {
        return false; // Zero is the base case.
    } else {
        // A successor is positive.
        return true;
    }
}

fn existing(n: i64) -> i64 {
    return n;
}
`);
  });

  it('rejects incomplete matches and matches without a Nat parameter', () => {
    const definition = 'def f (n : Nat) : Nat := match n with';
    for (const source of [
      `${definition} | 0 => 0`,
      `${definition} | 0 => 0 | Nat.zero => 1`,
      `${definition} | 0 => 0 | Nat.succ k => k | _ => 1`,
      'def f (n : Int) : Int := match n with | 0 => 0 | Nat.succ k => k',
    ]) {
      expect(() => parseFragment(source, 'lean')).toThrow();
    }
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
