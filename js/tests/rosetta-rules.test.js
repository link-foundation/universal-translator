import { describe, expect, it } from 'test-anywhere';
import { checkEquivalence } from '../src/index.js';
import { createGrammarTranslator } from '../src/translator.js';

// Rules that the Rosetta Code tasks in examples/programs rely on.
const translator = createGrammarTranslator();
const to = (code, target) => translator.translate(code, 'javascript', target);

describe('Rosetta Code translation rules', () => {
  const outputPrograms = {
    kotlin: 'fun main() {\n  print("*")\n  println()\n}\n',
    dart: 'import "dart:io";\nvoid main() {\n  stdout.write("*");\n  stdout.writeln();\n}\n',
  };
  for (const [language, program] of Object.entries(outputPrograms)) {
    it(`distinguishes ${language} writes from line output`, () => {
      const { equivalent, differences } = checkEquivalence(translator, {
        source: program,
        from: language,
        to: 'javascript',
        translation: 'process.stdout.write("*");\nconsole.log("");\n',
      });
      expect(differences).toEqual([]);
      expect(equivalent).toBe(true);
    });
  }

  it('reads nested Zig ranges with an exclusive upper bound', () => {
    const source = `for (1..6) |length| {
  for (0..length) |_| {
    out.print("*", .{}) catch {};
  }
  out.print("\\n", .{}) catch {};
}`;
    const { equivalent, differences } = checkEquivalence(translator, {
      source,
      from: 'zig',
      to: 'javascript',
      translation: `for (let length = 1; length < 6; length++) {
  for (let zigUnused0 = 0; zigUnused0 < length; zigUnused0++) {
    process.stdout.write("*");
  }
  console.log("");
}`,
    });
    expect(differences).toEqual([]);
    expect(equivalent).toBe(true);
  });

  it('rejects Zig ranges whose bounds may be reversed', () => {
    for (const range of ['6..1', '0..limit', '1..length']) {
      const source = `for (0..5) |length| { for (${range}) |_| {} }`;
      expect(() => translator.translate(source, 'zig', 'javascript')).toThrow(
        'Zig for requires an ordered portable integer range'
      );
    }
  });

  it('keeps discarded Zig range captures separate from source names', () => {
    const source = `const zig_unused0: i64 = 3;
for (0..2) |_| { out.print("{d}\\n", .{zig_unused0}) catch {}; }`;
    expect(translator.translate(source, 'zig', 'javascript')).toContain(
      'for (let zigUnused1 = 0; zigUnused1 < 2; zigUnused1++)'
    );
  });

  it('renames identifiers that are reserved in the target language', () => {
    const r = to('let next = 1;\nconsole.log(next);\n', 'r');
    expect(r).toContain('next_ <- 1L');
    expect(r).not.toMatch(/\bnext <-/);
  });

  it('reads a renamed reserved identifier back as the original name', () => {
    const nim = to('let result = 1;\nconsole.log(result);\n', 'nim');
    expect(nim).toContain('resultValue');
    expect(nim).not.toMatch(/result_/);
    const back = translator.translate(nim, 'nim', 'javascript');
    expect(back).toContain('const result = 1;');
    const ada = to('let delay = 1;\nconsole.log(delay);\n', 'ada');
    expect(ada).toContain('Delay_Value');
    expect(translator.translate(ada, 'ada', 'javascript')).toContain(
      'const delay = 1;'
    );
  });

  it('keeps a name declared over a built-in the writer avoids', () => {
    // Nim's `int` may be shadowed, so `intValue` is the program's own name.
    const python = translator.translate(
      'var intValue = 5\necho intValue\n',
      'nim',
      'python'
    );
    expect(python).toContain('int_value = 5');
    expect(python).toContain('print(int_value)');
  });

  it('includes stdbool.h when C code uses bool', () => {
    const c = to(
      'function isEven(n) {\n  return n % 2 === 0;\n}\nconsole.log(isEven(4));\n',
      'c'
    );
    expect(c).toContain('#include <stdbool.h>');
  });

  it('parenthesizes and inside or', () => {
    const c = to(
      'function leap(y) {\n  return (y % 4 === 0 && y % 100 !== 0) || y % 400 === 0;\n}\nconsole.log(leap(2000));\n',
      'c'
    );
    expect(c).toContain('(y % 4 == 0 && y % 100 != 0) ||');
  });

  it('writes integer division without a compound /=', () => {
    const code = 'let x = 123;\nx = Math.trunc(x / 10);\nconsole.log(x);\n';
    expect(to(code, 'php')).not.toContain('/=');
    expect(to(code, 'python')).toContain('//');
  });

  it('leaves an R function without a value by return(invisible())', () => {
    const code =
      'function f(n) {\n  if (n === 0) {\n    return;\n  }\n  console.log(n);\n}\nf(1);\n';
    const r = to(code, 'r');
    expect(r).toContain('return(invisible())');
    expect(translator.translate(r, 'r', 'javascript')).toContain('return;');
  });

  it('raises R while loops back to counting loops', () => {
    const code = 'for (let i = 1; i <= 3; i++) {\n  console.log(i);\n}\n';
    const r = to(code, 'r');
    expect(translator.translate(r, 'r', 'javascript')).toContain('for (');
  });

  it('lowers other C-style loops into a while loop', () => {
    const code = 'for (let n = 3; n > 0; n--) {\n  console.log(n);\n}\n';
    const python = to(code, 'python');
    expect(python).toContain('n = 3\nwhile n > 0:');
    expect(python).toContain('n -= 1');
  });

  it('reads 0 and 1 returned by Perl conditions as booleans', () => {
    const code =
      'function odd(n) {\n  if (n % 2 === 0) {\n    return false;\n  }\n  return true;\n}\nif (odd(3)) {\n  console.log(3);\n}\n';
    const perl = to(code, 'perl');
    expect(perl).toContain('return 0;');
    expect(translator.translate(perl, 'perl', 'python')).toContain(
      'return False'
    );
    const nasm = to(code, 'nasm');
    expect(translator.translate(nasm, 'nasm', 'python')).toContain(
      'if odd(3):'
    );
  });
});

describe('Inclusive counting loops', () => {
  const vbStep = (first, last, step) => `Module Countdown
    Sub Main()
        For term As Long = ${first} To ${last} Step ${step}
            Console.WriteLine(term)
        Next
    End Sub
End Module`;

  const nimCountdown = (first, last, step = '') =>
    `for term in system.countdown(${first}, ${last}${step}):\n  echo term\n`;

  const descendingLoops = {
    ada: (first, last) => `procedure Main is
begin
  for Term in reverse Long_Long_Integer range ${last} .. ${first} loop
    Put (Term, 0); New_Line;
  end loop;
end Main;`,
    nim: nimCountdown,
    pascal: (first, last) => `program Countdown;
var Term: Int64;
begin
  for Term := ${first} downto ${last} do WriteLn(Term);
end.`,
    rust: (first, last) => `fn main() {
  for term in (${last}..=${first}).rev() {
    println!("{}", term);
  }
}`,
    vb: (first, last) => vbStep(first, last, -1),
  };
  for (const [from, source] of Object.entries(descendingLoops)) {
    it(`reads inclusive, signed and empty descending ranges in ${from}`, () => {
      for (const [first, last] of [
        [2, -2],
        [0, 0],
        [-4, -2],
      ]) {
        const { equivalent, differences } = checkEquivalence(translator, {
          source: source(first, last),
          from,
          to: 'python',
          translation: `for term in range(${first}, ${last - 1}, -1):\n    print(term)\n`,
        });
        expect(differences).toEqual([]);
        expect(equivalent).toBe(true);
      }
    });

    it(`rejects a descending ${from} range without a safe exclusive end`, () => {
      expect(() =>
        translator.translate(source(0, -9007199254740991), from, 'javascript', {
          mode: 'literal',
        })
      ).toThrow(/descending ranges|Rust stepped ranges|safe literal range/iu);
    });
  }

  it('reads Nim countdown strides and rejects invalid integer controls', () => {
    const result = checkEquivalence(translator, {
      source: nimCountdown(7, 0, ', 2'),
      from: 'nim',
      to: 'python',
      translation: 'for term in range(7, -1, -2):\n    print(term)\n',
    });
    expect(result.differences).toEqual([]);
    for (const step of ['0', '-1', '1.0', 'size()']) {
      expect(() =>
        translator.toMeta(nimCountdown(7, 0, `, ${step}`), 'nim')
      ).toThrow(/positive literal integer stride/u);
    }
  });

  it('reads ascending Visual Basic Step loops and rejects unsupported controls', () => {
    const result = checkEquivalence(translator, {
      source: vbStep(-2, 4, 2),
      from: 'vb',
      to: 'python',
      translation: 'for term in range(-2, 5, 2):\n    print(term)\n',
    });
    expect(result.differences).toEqual([]);
    for (const step of ['0', '1.0', 'Size()']) {
      expect(() => translator.toMeta(vbStep(0, 4, step), 'vb')).toThrow(
        /nonzero literal integer stride/u
      );
    }
  });
});
