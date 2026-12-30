// The for-each loop of the meta language: ForEach { variable, array, body }.
// Languages with a for-each syntax write it natively, the others write the
// counting loop over a fresh index. The Rust twin is rust/tests/for_each.rs.
import { describe, expect, it } from 'test-anywhere';
import { readFileSync } from 'node:fs';
import { checkEquivalence } from '../src/index.js';

import { createGrammarTranslator } from '../src/translator.js';
import { grammarLanguageIds } from '../src/formal/languages.js';
import { meaningDifference, walk } from '../src/meta/tree.js';
import { freshName } from '../src/meta/for-each.js';
import { naturalLanguageIds } from '../src/natural/catalog.js';
import doors from '../../examples/rosetta/564.json' with { type: 'json' };

const translator = createGrammarTranslator();

it('keeps searching for a free index past the first ten names', () => {
  const used = new Set(['index', 'position', 'slot', 'place']);
  for (let count = 2; count <= 10; count++) {
    used.add(`index-${count}`);
  }
  expect(freshName(used)).toBe('index-11');
});

const source = `const numbers = [3, 4, 5];
let total = 0;
for (const number of numbers) {
  total += number;
}
console.log(total);
`;

const kinds = (meta) => {
  const found = [];
  walk(meta, (node) => found.push(node.kind));
  return found;
};

it('reads Rust copied numeric vector elements only in iteration context', () => {
  const rust = `fn main() {
      let data = vec![1.25, 2.5];
      for x in data.iter().copied() { println!("{}", x); }
      println!("{}", data[0]);
    }`;
  const loop = translator.toMeta(rust, 'rust').main.statements[1];
  expect(loop.array.name).toBe('data');
  expect(loop.type).toBe('real');
  expect(translator.translate(rust, 'rust', 'python')).toContain(
    'for x in data:'
  );
  for (const other of [
    'data.iter(1).copied()',
    'data.iter().copied(1)',
    'unknown.iter().copied()',
  ]) {
    const source = rust.replace('data.iter().copied()', other);
    expect(
      translator.toMeta(source, 'rust').main.statements[1].array.kind
    ).toBe('Call');
  }
});

describe('for-each loop', () => {
  it('reads nested unbraced loops from the 100 doors task', () => {
    for (const language of ['javascript', 'typescript']) {
      const python = translator.translate(doors.source, language, 'python');
      expect(python).toContain(
        'for pass_ in range(1, 101):\n    door = pass_ - 1\n    while door < 100:\n        doors[door] = 1 - doors[door]\n        door += pass_\n'
      );
    }
  });

  it('reads exactly one for-of body despite its semicolon', () => {
    const python = translator.translate(
      'const values = [1, 2];\nfor (const value of values) /* keep */ console.log(value);\nconsole.log(3);\n',
      'javascript',
      'python'
    );
    expect(python).toContain(
      'for value in values: # keep\n    print(value)\nprint(3)\n'
    );
  });

  it('reads for...of as a ForEach over the array', () => {
    const meta = translator.toMeta(source, 'javascript');
    const loop = meta.main.statements.find(({ kind }) => kind === 'ForEach');
    expect(loop.variable).toBe('number');
    expect(loop.array.name).toBe('numbers');
    expect(kinds(meta)).not.toContain('CountingLoop');
  });

  it('reads a range loop as a counting loop, not a for-each loop', () => {
    const meta = translator.toMeta(
      'let total = 0;\nfor (let index = 0; index < 3; index++) {\n  total += index;\n}\n',
      'javascript'
    );
    expect(kinds(meta)).toContain('CountingLoop');
    expect(kinds(meta)).not.toContain('ForEach');
  });

  it('reads Python for x in a: over an array', () => {
    const meta = translator.toMeta(
      'numbers = [3, 4]\nfor number in numbers:\n    print(number)\n',
      'python'
    );
    const loop = meta.main.statements.find(({ kind }) => kind === 'ForEach');
    expect(loop.variable).toBe('number');
    expect(loop.array.name).toBe('numbers');
  });

  it('still reads Python for i in range(n): as a counting loop', () => {
    const meta = translator.toMeta(
      'for index in range(3):\n    print(index)\n',
      'python'
    );
    expect(kinds(meta)).toContain('CountingLoop');
  });

  it('types the loop variable with the element type of the array', () => {
    const meta = translator.toMeta(source, 'javascript');
    const loop = meta.main.statements.find(({ kind }) => kind === 'ForEach');
    expect(loop.type).toBe('integer');
  });

  it('writes the loop natively in the languages that have one', () => {
    const written = {
      javascript: 'for (const number of numbers) {',
      python: 'for number in numbers:',
      java: 'for (int number : numbers) {',
      go: 'for _, number := range numbers {',
      rust: 'for &number in &numbers {',
      kotlin: 'for (number in numbers) {',
      php: 'foreach ($numbers as $number) {',
      csharp: 'foreach (int number in numbers) {',
      lua: 'for _, number in ipairs(numbers) do',
    };
    for (const [language, line] of Object.entries(written)) {
      expect(translator.translate(source, 'javascript', language)).toContain(
        line
      );
    }
  });

  it('writes a counting loop over a fresh index where there is no for-each', () => {
    const c = translator.translate(source, 'javascript', 'c');
    expect(c).toContain(
      'for (int index = 0; index < (int) (sizeof numbers / sizeof numbers[0]); index++) {'
    );
    expect(c).toContain('int number = numbers[index];');
    const pascal = translator.translate(source, 'javascript', 'pascal');
    expect(pascal).toContain('Number := Numbers[Index];');
  });

  it('picks an index that no name of the program uses', () => {
    const named = source.replace('total', 'index');
    const c = translator.translate(named, 'javascript', 'c');
    expect(c).toContain('for (int position = 0;');
    expect(c).toContain('int number = numbers[position];');
  });

  it('writes a counting loop when the body changes the loop variable', () => {
    const changing = `const numbers = [3, 4];
for (let number of numbers) {
  number += 1;
  console.log(number);
}
`;
    const python = translator.translate(changing, 'javascript', 'python');
    expect(python).not.toContain('for number in numbers');
    expect(python).toContain('numbers[index]');
  });

  it('round-trips JavaScript to meta and back to the same program', () => {
    const meta = translator.toMeta(source, 'javascript');
    const written = translator.fromMeta(meta, 'javascript');
    expect(written).toContain('for (const number of numbers) {');
    expect(
      meaningDifference(meta, translator.toMeta(written, 'javascript'))
    ).toBeUndefined();
  });

  it('keeps its meaning through every grammar language', () => {
    const meta = translator.toMeta(source, 'javascript');
    for (const language of grammarLanguageIds) {
      const text = translator.fromMeta(meta, language);
      const back = translator.toMeta(text, language);
      expect([language, meaningDifference(meta, back)]).toEqual([
        language,
        undefined,
      ]);
    }
  });

  it('writes a sentence in the controlled languages that have one', () => {
    const meta = translator.toMeta(source, 'javascript');
    const english = translator.fromMeta(meta, 'english');
    expect(english).toContain('For each number in numbers, repeat this');
    expect(
      meaningDifference(meta, translator.toMeta(english, 'english'))
    ).toBeUndefined();
  });

  it('lowers the loop in the controlled languages without a sentence', () => {
    const meta = translator.toMeta(source, 'javascript');
    const german = translator.fromMeta(meta, 'german');
    expect(
      meaningDifference(meta, translator.toMeta(german, 'german'))
    ).toBeUndefined();
  });
});

describe('Python stepped range', () => {
  it('uses the direction of the stride to convert Lua inclusive limits', () => {
    const source =
      'for index in range(-4, 8, 3):\n    print(index)\n' +
      'for index in range(7, 0, -2):\n    print(index)\n';
    const meta = translator.toMeta(source, 'python');
    for (const language of ['lua', 'lua@5.1']) {
      const written = translator.fromMeta(meta, language);
      expect(written).toContain('for index = -4, 7, 3 do');
      expect(written).toContain('for index = 7, 1, -2 do');
      expect(
        meaningDifference(meta, translator.toMeta(written, language))
      ).toBeUndefined();
    }
  });

  it('requires an exact nonzero integer stride and safe Lua loop arithmetic', () => {
    for (const [python, lua] of [
      ['1, 4, 0', '1, 3, 0'],
      ['1, 4, stride', '1, 3, stride'],
      ['1.5, 4, 2', '1.5, 3, 2'],
      [
        '9007199254740990, 9007199254740991, 2',
        '9007199254740990, 9007199254740990, 2',
      ],
      [
        '-9007199254740991, -9007199254740988, 3',
        '-9007199254740991, -9007199254740989, 3',
      ],
    ]) {
      for (const language of ['lua', 'lua@5.1']) {
        expect(() =>
          translator.translate(
            `for index in range(${python}):\n    print(index)\n`,
            'python',
            language
          )
        ).toThrow('Lua stepped ranges require');
        expect(() =>
          translator.toMeta(
            `for index = ${lua} do\n  print(index)\nend\n`,
            language
          )
        ).toThrow('Lua stepped ranges require');
      }
    }
  });

  it('keeps the exclusive bounds and the step in controlled-language loops', () => {
    const meta = translator.toMeta(doors.sources.python, 'python');
    for (const profile of naturalLanguageIds()) {
      const written = translator.fromMeta(meta, profile);
      expect(meaningDifference(meta, translator.toMeta(written, profile))).toBe(
        undefined
      );
    }
    const signed = translator.translate(
      'for index in range(7, 0, -2):\n    print(index)\n',
      'python',
      'english'
    );
    expect(signed).toContain(
      'For each index from 7 to 0 exclusive in steps of -2, repeat this:'
    );
    const japanese = translator.translate(
      'for index in range(7, 0, -2):\n    print(index)\n',
      'python',
      'japanese'
    );
    expect(japanese).toContain('「range」 (7) (0) (-2)');
  });

  it('keeps the signed step in Python range loops and preserves it on read-back', () => {
    const source =
      'values = [0] * 6\nfor index in range(0, 6, 2,):\n    values[index] = 4\n' +
      'for index in range(5, 0, -2):\n    print(values[index])\n';
    const meta = translator.toMeta(source, 'python');
    const loops = meta.main.statements.filter(
      ({ kind }) => kind === 'CountingLoop'
    );
    expect(loops.map(({ step }) => step.value)).toEqual([2, -2]);
    const written = translator.fromMeta(meta, 'python');
    expect(written).toContain('range(0, 6, 2)');
    expect(written).toContain('range(5, 0, -2)');
    expect(
      meaningDifference(meta, translator.toMeta(written, 'python'))
    ).toBeUndefined();
    const go = translator.fromMeta(meta, 'go');
    expect(go).toContain('range utIntegerRange(5, 0, -2)');
    expect(
      meaningDifference(meta, translator.toMeta(go, 'go'))
    ).toBeUndefined();
  });

  it('reads the variable stride in the independent Python 100 doors program', () => {
    const meta = translator.toMeta(doors.sources.python, 'python');
    const nestedLoop = meta.main.statements[1].body.statements[0];
    expect(nestedLoop.step).toEqual({
      kind: 'Name',
      name: 'stride',
      type: 'integer',
    });
    expect(translator.fromMeta(meta, 'python')).toContain(
      'range(stride, 101, stride)'
    );
  });
});

describe('Verified stepped range helpers', () => {
  it('writes and reads a lazy signed range in modern JavaScript and TypeScript', () => {
    const meta = translator.toMeta(doors.sources.python, 'python');
    for (const language of ['javascript', 'typescript']) {
      const written = translator.fromMeta(meta, language);
      expect(written).toContain(
        'for (let door of utIntegerRange(stride, 101, stride))'
      );
      expect(
        meaningDifference(meta, translator.toMeta(written, language))
      ).toBeUndefined();
    }
    expect(() => translator.fromMeta(meta, 'javascript@es5')).toThrow(
      'does not support stepped-range'
    );
  });

  it('captures signed controls once and verifies Go and Rust range helpers', () => {
    const source =
      'ut_integer_range = 9\nstride = -2\nlimit = 0\nfor term in range(7, limit, stride):\n    print(term)\n    limit = 6\n    stride = 1\n    term = 42\nprint(ut_integer_range)\n';
    for (const [language, helper] of [
      ['go', 'utIntegerRange2'],
      ['rust', 'ut_integer_range2'],
    ]) {
      for (const input of [
        source,
        doors.sources.python,
        'stride = 2\nfor term in range(1, 4, stride):\n    print(1)\n',
      ]) {
        const meta = translator.toMeta(input, 'python');
        const written = translator.fromMeta(meta, language);
        expect(
          meaningDifference(meta, translator.toMeta(written, language))
        ).toBeUndefined();
      }
      const written = translator.translate(source, 'python', language);
      expect(written).toContain(`${helper}(7, limit, stride)`);
      expect(written).toContain('range() arg 3 must not be zero');
      expect(() =>
        translator.toMeta(written.replace('step > 0', 'step < 0'), language)
      ).toThrow();
      expect(() =>
        translator.translate(
          'for term in range(0, 3, 0.5):\n    print(term)\n',
          'python',
          language
        )
      ).toThrow('integer controls');
    }
  });

  it('only treats the verified helper as a signed range in its own loop header', () => {
    const source =
      'ut_integer_range = 9\nfor index in range(5, 0, -2):\n    print(index)\nprint(ut_integer_range)\n';
    const javascript = translator.translate(source, 'python', 'javascript');
    expect(javascript).toContain('function* utIntegerRange2(');
    expect(javascript).toContain('of utIntegerRange2(5, 0, -2)');
    expect(
      kinds(
        translator.toMeta(
          'let utIntegerRange = [0];\nfor (let number of utIntegerRange) console.log(number);\n',
          'javascript'
        )
      )
    ).toContain('ForEach');
    for (const replacement of [
      'utIntegerRange2(5, 0, -2).values',
      'utIntegerRange2(5, 0)',
    ]) {
      const edited = javascript.replace(
        'utIntegerRange2(5, 0, -2)',
        replacement
      );
      expect(() => translator.toMeta(edited, 'javascript')).toThrow();
    }
  });
});

it('keeps bounded arrays declared before the Ada procedure body', () => {
  const ada = `procedure Main is
    type Integer_Array is array (Long_Long_Integer range <>) of Long_Long_Integer;
    samples : constant Integer_Array (0 .. 2) := [3, -1, 3];
begin
    for pos in Long_Long_Integer range 0 .. samples'Length - 1 loop
        Put (samples (pos), 0); New_Line;
    end loop;
end Main;
`;
  const js = translator.translate(ada, 'ada', 'javascript');
  expect(js).toContain('samples = [3, -1, 3]');
  expect(js).toContain('samples[pos]');
  expect(() =>
    translator.translate(ada.replace('0 .. 2', '1 .. 3'), 'ada', 'javascript')
  ).toThrow();
});

it('preserves a compound constant numerator in Fortran integer division', () => {
  const source = 'console.log(Math.trunc((1280000 + 112) / 225));\n';
  const fortran = translator.translate(source, 'javascript', 'fortran');
  expect(fortran).toContain('mod((1280000 + 112), 225)');
  expect(translator.translate(fortran, 'fortran', 'javascript')).toBe(source);
});

it('makes only the truncated constant Shell sort gap explicit in Fortran', () => {
  const source = `let gap = Math.trunc(7 / 2);
gap = Math.trunc(gap / 2);
console.log(gap + Math.trunc(6 / 2));
`;
  const fortran = translator.translate(source, 'javascript', 'fortran');
  expect(fortran).toContain('gap = ((7 - mod(7, 2)) / 2)');
  expect(fortran).toContain('gap = gap / 2');
  expect(fortran).toContain('gap + 6 / 2');
  expect(translator.translate(fortran, 'fortran', 'javascript')).toBe(source);
});

it('preserves Fortran literal division inside calls to a user-defined scale', () => {
  const source =
    'function scale(a, b) { return a * b; }\nconsole.log(scale(Math.trunc(17 / 5), 2));\n';
  const fortran = translator.translate(source, 'javascript', 'fortran');
  expect(fortran).toContain('function scale_(');
  expect(fortran).toContain('scale_(((17_8 - mod(17_8, 5_8)) / 5_8), 2_8)');
  expect(translator.translate(fortran, 'fortran', 'javascript')).toContain(
    'scale(Math.trunc(17 / 5), 2)'
  );
});

it('avoids shadowing the Fortran PARITY intrinsic in declarations and calls', () => {
  const source =
    'function parity(n) { return n % 2; }\nconsole.log(parity(4));\n';
  const fortran = translator.translate(source, 'javascript', 'fortran');
  expect(fortran).toContain('function parity_(');
  expect(fortran).toContain('parity_(4');
  expect(translator.translate(fortran, 'fortran', 'javascript')).toContain(
    'parity(4)'
  );
});

it('rejects constant rebinding before inferring mutability and keeps shadowed locals independent', () => {
  for (const language of ['javascript', 'typescript']) {
    expect(() =>
      translator.toMeta('const x = 1;\nwhile (x < 2) { x++; }', language)
    ).toThrow();
    const source = `const x = [2];
x[0] = 4;
if (x[0] > 0) {
  let x = 1;
  x += 2;
  console.log(x);
}`;
    expect(kinds(translator.toMeta(source, language))).toContain(
      'IndexAssignment'
    );
  }
});

describe('repeated indexed calls with integer arrays', () => {
  const program = `function product(first, table, second) {
  return table[first + second];
}
const sample = [7, 11, 13];
for (let idx = 0; idx < 2; idx += 1) {
  console.log(product(idx, sample, 1));
}
`;
  for (const [language, call] of [
    ['rust', 'product(idx, sample.clone(), 1)'],
    ['fortran', 'product_(idx, sample, 1_8)'],
    ['bash', 'product "$idx" "${sample[*]}" 1'],
  ]) {
    it(`keeps the full table on every ${language} call`, () => {
      const result = translator.translate(program, 'javascript', language);
      expect(result).toContain(call);
      const back = translator.translate(result, language, 'javascript');
      expect(back).toContain('product(idx, sample, 1)');
    });
  }
});

it('unpacks Bash integer literals only for array parameters', () => {
  const program =
    'function last(data) {return data[1];}\nconsole.log(last([7, -11, 13]));\n';
  const bash = translator.translate(program, 'javascript', 'bash');
  expect(bash).toContain("last '7 -11 13'");
  expect(translator.translate(bash, 'bash', 'javascript')).toContain(
    'last([7, -11, 13])'
  );
  for (const bad of ['7 * 13', '7  13', '0x10', '7 08']) {
    expect(() =>
      translator.toMeta(bash.replace('7 -11 13', bad), 'bash')
    ).toThrow(/packed Bash numeric array/);
  }
});

it('round trips real vectors passed directly, by name and through another function in Bash', () => {
  for (const example of ['arguments', 'assumed-shape', 'counts', 'lengths']) {
    const program = readFileSync(
      `examples/programs/collections/numeric-array-${example}.js`,
      'utf8'
    );
    const result = checkEquivalence(translator, {
      source: program,
      from: 'javascript',
      to: 'bash',
    });
    expect(result.equivalent).toBe(true);
    expect(result.translation).toContain('values=($1)');
    if (example === 'counts') {
      expect(result.translation).toContain('"${samples[*]}"');
      expect(result.translation).toContain("'1.5 -2.25 4.0'");
      expect(result.translation).toContain('awk');
    }
  }
});

it('indexes Objective-C directory listings and reads back the original loop', () => {
  const input = `import { listDirectory } from './common-library.mjs';
const entries = listDirectory("docs");
for (const entry of entries) {
  console.log(entry);
}
`;
  const code = translator.translate(input, 'javascript', 'objc');
  expect(code).toContain('ut_file_length(entries)');
  expect(code).toContain('entries[');
  expect(
    meaningDifference(
      translator.toMeta(input, 'javascript'),
      translator.toMeta(code, 'objc')
    )
  ).toBe(undefined);
});

it('uses a fresh local for each direct Objective-C directory listing', () => {
  const input = `import { listDirectory } from './common-library.mjs';
const utListing1 = "docs";
for (const entry of listDirectory(utListing1)) {
  console.log(entry);
}
`;
  const code = translator.translate(input, 'javascript', 'objc');
  expect(code.split('listDirectory(').length).toBe(2);
  expect(code).toContain('utListing2 = listDirectory(utListing1)');
  expect(code).toContain('ut_file_length(utListing2)');
  expect(code).toContain('utListing2[');
  expect(
    meaningDifference(
      translator.toMeta(input, 'javascript'),
      translator.toMeta(code, 'objc')
    )
  ).toBe(undefined);
});

it('retains an Objective-C directory binding used after iteration', () => {
  const input = `import { listDirectory } from './common-library.mjs';
const utListing1 = listDirectory("docs");
for (const entry of utListing1) {
  console.log(entry);
}
console.log(utListing1.length);
`;
  const code = translator.translate(input, 'javascript', 'objc');
  expect(
    meaningDifference(
      translator.toMeta(input, 'javascript'),
      translator.toMeta(code, 'objc')
    )
  ).toBe(undefined);
});

it('takes one snapshot of a literal before the loop changes an element input', () => {
  const source =
    'fn main() { let mut utiteration1 = 1; for n in vec![2, utiteration1, 4] { utiteration1 += n; } println!("{}", utiteration1); }';
  const input = translator.toMeta(source, 'rust');
  for (const target of [
    'fortran',
    'llvm',
    'wat',
    'nasm',
    'arm64',
    'gas',
    'cil',
    'jvm',
  ]) {
    const output = translator.translate(source, 'rust', target);
    expect(output).toContain('utiteration2');
    if (target === 'fortran') {
      expect(output).toContain('utiteration2 = [2_8, utiteration1, 4_8]');
    }
    expect(
      meaningDifference(input, translator.toMeta(output, target))
    ).toBeUndefined();
  }
  const named =
    'const utiteration1 = [2,4]; for (const n of utiteration1) console.log(n); console.log(utiteration1[1]);';
  const meta = translator.toMeta(named, 'javascript');
  expect(meta.main.statements[0].kind).toBe('Declaration');
  expect(meta.main.statements[1].array.kind).toBe('Name');
});
