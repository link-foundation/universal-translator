import assert from 'node:assert/strict';
import { describe, expect, it } from 'test-anywhere';
import { readFileSync, readdirSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';

import {
  programFiles,
  referencePrograms,
} from '../../examples/programs/verify-native.mjs';
import { checkEquivalence } from '../src/translation/equivalence.js';
import { createGrammarTranslator } from '../src/translator.js';
import { grammarLanguageIds } from '../src/formal/languages.js';
import { meaningDifference, rewrite } from '../src/meta/tree.js';
import { nameWords, spellName } from '../src/formal/names.js';
import { contextRules, understandingRules } from '../src/formal/rules.js';
import { lowerProgram } from '../src/formal/lowering.js';

const translator = createGrammarTranslator();
const programs = referencePrograms();
const source = (task) => programs.find((program) => program.task === task);
const read = (program) => readFileSync(program.path, 'utf8');

const issueC = `// Hello World in C

#include <stdio.h>

int main() {
    // print "Hello World!" into console followed by new line symbol by function call
    printf("Hello World!\\n");
    return 0;
}
`;

it('reads fixed-width Unicode escapes in JavaScript and TypeScript text', () => {
  const source = String.raw`const message = "caf\u00E9\u00005\uD83C\uDF0D\\u00E9";`;
  for (const language of ['javascript', 'typescript']) {
    const [declaration] = translator.toMeta(source, language).main.statements;
    expect(declaration.value.value).toBe('café\u00005🌍\\u00E9');
  }
});

function assertNativeStatuses(main) {
  for (const [to, required] of [
    ['gml', '"ut_gml_exit", dll_cdecl, ty_real, 1, ty_real), 7);'],
    ['swift', 'import Foundation'],
    ['dart', "import 'dart:io';"],
    ['d', 'import core.stdc.stdlib : exit;'],
    ['zig', 'std.process.Init) u8'],
    ['lean', 'IO UInt32 := do'],
    ['ada', 'Ada.Command_Line.Set_Exit_Status (7);'],
    ['fortran', 'stop 7, quiet=.true.'],
    ['matlab', 'argument_values{3}'],
  ]) {
    const output = translator.fromMeta(main, to);
    assert.ok(output.includes(required), output);
  }
  const fortran = translator.fromMeta(main, 'fortran');
  assert.throws(() =>
    translator.toMeta(
      fortran.replace('quiet=.true.', 'quiet=.false.'),
      'fortran'
    )
  );
}

it('recognizes managed process exits only in entry points', () => {
  for (const [to, entry, exit] of [
    ['jvm', 'main(', 'invokestatic java/lang/System/exit(I)V'],
    [
      'cil',
      'Main(',
      'call void [System.Runtime]System.Environment::Exit(int32)',
    ],
  ]) {
    const output = translator.translate('int main(){return 7;}', 'c', to);
    assert.ok(output.includes(exit), output);
    assert.throws(() => translator.toMeta(output.replace(entry, 'other('), to));
    assert.throws(() =>
      translator.toMeta(output.replace(exit, `${exit}Other`), to)
    );
  }
});

describe('C-family entry point', () => {
  it('returns the converted LLVM main status', () => {
    const ir = translator.translate('int main(){return 7;}', 'c', 'llvm');
    assert.ok(ir.includes('trunc i64 7 to i32'));
    assert.ok(ir.includes('ret i32 %t.'));
    const broken = ir.replace('ret i32 %t.', 'ret i32 %other.');
    assert.throws(
      () => translator.toMeta(broken, 'llvm'),
      /expected a main status return/u
    );
  });

  it('retains argument bindings and text element types in C and C++', () => {
    const input = readFileSync(
      new URL(
        '../../examples/programs/library/c-command-line.c',
        import.meta.url
      ),
      'utf8'
    );
    const main = translator.toMeta(input, 'c');
    expect(main.mainParameters).toEqual([
      { kind: 'Parameter', name: 'argument-count', type: 'integer' },
      { kind: 'Parameter', name: 'argument-values', type: 'array<text>' },
    ]);
    for (const target of ['c', 'cpp']) {
      const emitted = translator.fromMeta(main, target);
      expect(emitted).toContain(
        'int main(int argument_count, char **argument_values)'
      );
      expect(emitted).toContain('argument_values[2]');
      const readBack = translator.toMeta(emitted, target);
      expect(readBack.mainParameters).toEqual(main.mainParameters);
      expect(readBack.main.statements.at(-1).value.type).toBe('text');
    }
    expect(translator.fromMeta(main, 'c')).toContain('printf("%s\\n",');
    const python = translator.fromMeta(main, 'python');
    expect(python).toContain('argument_values = sys.argv');
    expect(python).toContain('argument_count = len(argument_values)');
    expect(python).toContain('sys.exit(7)');
    for (const to of [
      'python',
      'javascript',
      'typescript',
      'rust',
      'go',
      'java',
      'csharp',
      'kotlin',
      'scala',
      'ruby',
      'php',
      'julia',
      'nim',
      'perl',
      'lua',
      'english',
      'russian',
      'swift',
      'swift@1',
      'dart',
      'd',
      'objc',
      'vb',
      'groovy',
      'pascal',
      'ada',
      'elixir',
      'fortran',
      'matlab',
      'rattle',
      'crystal',
      'r',
      'bash',
      'lean',
      'zig',
      'gml',
      'wat',
      'jvm',
      'cil',
      'llvm',
      'arm64',
      'gas',
      'nasm',
    ]) {
      const check = checkEquivalence(translator, {
        source: input,
        from: 'c',
        to,
      });
      assert.ok(check.equivalent, to);
    }
    assertNativeStatuses(main);
    const changed = checkEquivalence(translator, {
      source: input,
      from: 'c',
      to: 'python',
      translation: python.replace('exit(7)', 'exit(0)'),
    });
    assert.equal(changed.equivalent, false);
  });

  it('requires positive in-range argument indexes on every path', () => {
    const program = (body) =>
      `#include <stdio.h>\nint main(int n, char **v) { ${body} }`;
    const guarded = program(
      'if (n > 1) { if (n >= 3) { puts(v[2]); } puts(v[1]); }'
    );
    assert.ok(
      checkEquivalence(translator, { source: guarded, from: 'c', to: 'python' })
        .equivalent
    );
    for (const body of [
      'if (n > 0) { puts(v[0]); }',
      'if (n < 2) { puts("bad"); } puts(v[1]);',
      'if (n == 2) { puts(v[2]); }',
      'if (n > 1) { v[1] = "changed"; }',
      'if (n < 2) { return 256; } puts(v[1]);',
      'n = 4; puts(v[3]);',
      'leak(v);',
    ]) {
      assert.throws(
        () => translator.translate(program(body), 'c', 'python'),
        /native-entry/u,
        body
      );
    }
  });

  it('keeps an assignment to argc as a binding update', () => {
    const input = `int main(int count, char **args) {
      count = 3;
      return count;
    }`;
    const tree = translator.toMeta(input, 'cpp');
    expect(tree.main.statements[0].kind).toBe('Assignment');
    expect(translator.fromMeta(tree, 'cpp')).toContain('    count = 3;');
    const unused = 'int main(int count, char **args) { return 0; }';
    expect(translator.toMeta(unused, 'cpp').mainParameters).toBe(undefined);
  });
});

describe('grammar translator: the issue example', () => {
  it('retains literal C headers needed by native calls in C output', () => {
    const source = `# include <stdio.h>  // byte input
#include "local.h"
int main(void) {
    int byte = getchar();
    printf("%d\\n", byte != EOF);
    return 0;
}
`;
    const emitted = translator.translate(source, 'c', 'c');
    expect(emitted).toContain('#include <stdio.h>  // byte input\n');
    expect(emitted).toContain('#include "local.h"\n');
    expect(emitted.match(/#include <stdio\.h>/gu)?.length).toBe(1);
    expect(emitted).toContain('getchar()');
    expect(emitted).toContain('EOF');
  });

  it('adapts comments to the target language by default', () => {
    const csharp = translator.translate(issueC, 'c', 'csharp');
    expect(csharp).toContain('Hello World in C#');
    expect(csharp).toContain('by method call');
    expect(csharp).toContain('System.Console.WriteLine("Hello World!");');
    expect(csharp).toContain('static void Main()');
  });

  it('keeps comments word for word in literal mode', () => {
    const csharp = translator.translate(issueC, 'c', 'csharp', {
      mode: 'literal',
    });
    expect(csharp).toContain('Hello World in C ');
    expect(csharp).toContain('by function call');
  });

  it('keeps only the behaviour in same-effect mode', () => {
    const csharp = translator.translate(issueC, 'c', 'csharp', {
      mode: 'same-effect',
    });
    expect(csharp).not.toContain('Hello World in');
    expect(csharp).toContain('System.Console.WriteLine("Hello World!");');
  });

  it('rejects unknown modes and languages', () => {
    expect(() =>
      translator.translate(issueC, 'c', 'csharp', { mode: 'loose' })
    ).toThrow('Unsupported mode');
    expect(() => translator.translate(issueC, 'c', 'cobol')).toThrow(
      'does not describe'
    );
  });
});

describe('grammar translator: meaning is preserved', () => {
  for (const program of referencePrograms({ callables: false })) {
    it(`${program.file} returns to the same meta program from every language`, () => {
      const meta = translator.toMeta(read(program), program.language);
      for (const language of grammarLanguageIds) {
        // A pair the support declarations decline is refused, not written.
        if (
          translator.unsupportedConceptsOfMeta(meta, language, {
            from: program.language,
          }).length
        ) {
          continue;
        }
        const target = translator.fromMeta(meta, language, {
          from: program.language,
        });
        expect([
          language,
          meaningDifference(meta, translator.toMeta(target, language)),
        ]).toEqual([language, undefined]);
      }
    });
  }

  for (const program of programFiles().filter(
    ({ file }) => dirname(file) === 'hand-written'
  )) {
    it(`hand-written ${program.file} preserves structure and native arithmetic contracts`, () => {
      let expected = translator.toMeta(
        read(source(program.task)),
        'javascript'
      );
      // The handwritten examples use native %, whose signed contract differs
      // from JavaScript. Their positive example inputs did not expose this.
      if (['python', 'ruby', 'perl'].includes(program.language)) {
        expected = rewrite(expected, (item) =>
          item.kind === 'Binary' && item.operator === 'remainder'
            ? { ...item, operator: 'modulo' }
            : item
        );
      }
      expect(
        meaningDifference(
          expected,
          translator.toMeta(read(program), program.language)
        )
      ).toBe(undefined);
    });
  }
});

describe('grammar translator: target conventions', () => {
  const gcd = read(source('greatest-common-divisor'));

  it('spells declared names in each language convention', () => {
    expect(translator.translate(gcd, 'javascript', 'python')).toContain(
      'def greatest_common_divisor(first, second):'
    );
    expect(translator.translate(gcd, 'javascript', 'csharp')).toContain(
      'static int GreatestCommonDivisor(int first, int second)'
    );
    expect(translator.translate(gcd, 'javascript', 'go')).toContain(
      'func greatestCommonDivisor(first int, second int) int {'
    );
    expect(nameWords('greatestCommonDivisor')).toEqual([
      'greatest',
      'common',
      'divisor',
    ]);
    expect(nameWords('HTTPServer_port')).toEqual(['http', 'server', 'port']);
    expect(spellName('greatest-common-divisor', 'pascal')).toBe(
      'GreatestCommonDivisor'
    );
  });

  it('copies reassigned parameters where parameters are immutable', () => {
    expect(translator.translate(gcd, 'javascript', 'rust')).toContain(
      'let mut first: i64 = first;'
    );
    expect(translator.translate(gcd, 'javascript', 'kotlin')).toContain(
      'var first = first'
    );
    expect(translator.translate(gcd, 'javascript', 'python')).not.toContain(
      'first = first'
    );
  });

  it('copies only Lean array parameters updated by indexed writes', () => {
    const source =
      'function update(a, b) { a[0] = b[0]; return a[0]; } console.log(update([1], [2]));';
    const lean = translator.translate(source, 'javascript', 'lean');
    expect(lean).toContain('let mut a : Array Int := a');
    expect(lean).not.toContain('let mut b');
  });

  it('adds a Lean fallback only when a branch can fall through', () => {
    const complete =
      'function sign(n) { if (n < 0) { return -1; } else if (n > 0) { return 1; } else { return 0; } } console.log(sign(-2));';
    const partial = complete.replace(' else { return 0; }', '');
    expect(translator.translate(complete, 'javascript', 'lean')).not.toContain(
      'return default'
    );
    expect(translator.translate(partial, 'javascript', 'lean')).toContain(
      'return default'
    );
  });

  it('writes compound assignment only where the language has it', () => {
    const squares = read(source('sum-of-squares'));
    expect(translator.translate(squares, 'javascript', 'lua')).toContain(
      'total = total + number * number'
    );
    expect(translator.translate(squares, 'javascript', 'python')).toContain(
      'total += number * number'
    );
  });

  it('turns text concatenation into each language interpolation', () => {
    const factorial = read(source('factorial'));
    expect(translator.translate(factorial, 'javascript', 'python')).toContain(
      'print(f"{number}! = {factorial(number)}")'
    );
    expect(translator.translate(factorial, 'javascript', 'swift')).toContain(
      'print("\\(number)! = \\(factorial(number))")'
    );
    expect(translator.translate(factorial, 'javascript', 'c')).toContain(
      'printf("%d! = %d\\n", number, factorial(number));'
    );
  });

  it('names a format call with unresolved placeholders in its refusal', () => {
    const go = (line) =>
      `package main\n\nimport "fmt"\n\nfunc main() {\n\ta := 1\n\tb := 2\n\t${line}\n\tfmt.Println(s)\n}\n`;
    const python = (program, from) =>
      translator.translate(program, from, 'python');
    expect(python(go('s := fmt.Sprintf("%d and %d", a, b)'), 'go')).toContain(
      's = f"{a} and {b}"'
    );
    for (const call of [
      'fmt.Sprintf("%x and %d", a, b)',
      'fmt.Sprintf("%d %d", a)',
    ]) {
      const source = go(`s := ${call}`);
      expect(() => python(source, 'go')).toThrow('"fmt.Sprintf"');
      expect(translator.translate(source, 'go', 'go')).toContain(call);
    }
    expect(() =>
      python(
        'int main(void) { double x = 1.5; printf("%.2f\\n", x); return 0; }',
        'c'
      )
    ).toThrow('"printf"');
  });

  it('escapes backslashes before braces in Lean interpolated text', () => {
    const program = 'const name = "x";\nconsole.log(`a\\\\b {c} ${name}`);\n';
    expect(translator.translate(program, 'javascript', 'lean')).toContain(
      'IO.println s!"a\\\\b \\{c} {name}"'
    );
  });
});

describe('grammar translator: replaceable rule layers', () => {
  const hello = read(source('hello-world'));

  it('applies custom meta to meta layers before the context rules', () => {
    const shout = (program) =>
      rewrite(program, (current) =>
        current.kind === 'Text'
          ? { ...current, value: current.value.toUpperCase() }
          : current
      );
    const custom = createGrammarTranslator({ layers: [[shout]] });
    expect(custom.translate(hello, 'javascript', 'python')).toContain(
      'print("HELLO WORLD!")'
    );
  });

  it('lets callers remove or decorate a rule', () => {
    const calls = [];
    const decorated = contextRules.map((rule) => (program, settings) => {
      calls.push(rule.name);
      return rule(program, settings);
    });
    const withoutComments = createGrammarTranslator({
      context: decorated.filter(
        (_, index) => contextRules[index].name !== 'adaptComments'
      ),
    });
    expect(withoutComments.translate(hello, 'javascript', 'ruby')).toContain(
      '# Hello World in JavaScript'
    );
    expect(calls).toEqual([
      'copyReassignedParameters',
      'lowerCArrayResults',
      'expandArrayFills',
      'expandForEach',
      'lowerTextEquality',
      'spellTruthBindings',
      'spellNames',
      'spellCommonLibrary',
      'lowerSocketParameters',
    ]);
    expect(understandingRules.map((rule) => rule.name)).toContain(
      'recognizePrint'
    );
  });

  it('reports every stage through the trace hook', () => {
    const stages = [];
    createGrammarTranslator({ trace: (stage) => stages.push(stage) }).translate(
      hello,
      'javascript',
      'go'
    );
    expect(stages).toEqual([
      'parsed',
      'understood',
      'typed',
      'transformed',
      'adapted',
    ]);
  });

  it('explains syntax errors with the line number', () => {
    expect(() => translator.toMeta('let = ;', 'javascript')).toThrow('line 1');
  });
});

describe('shared golden translations', () => {
  it('matches every file under examples/programs/translated', async () => {
    const { expectedTranslations } =
      await import('../../examples/programs/write-translations.mjs');
    for (const { path, text } of expectedTranslations()) {
      expect(readFileSync(path, 'utf8')).toBe(text);
    }
  });

  it('has no file for a pair the support declarations decline', async () => {
    const { declinedTranslations, expectedTranslations } =
      await import('../../examples/programs/write-translations.mjs');
    const expected = new Set(expectedTranslations().map(({ path }) => path));
    const folder = 'examples/programs/translated';
    for (const task of readdirSync(folder)) {
      for (const file of readdirSync(join(folder, task))) {
        expect(expected.has(resolve(folder, task, file))).toBe(true);
      }
    }
    // Every declined pair names a declared capability with its reason, and
    // the translator refuses it with that reason.
    for (const { task, target, concept, reason } of declinedTranslations()) {
      expect(reason.length).toBeGreaterThan(0);
      const input = source(task);
      expect(() =>
        translator.translate(read(input), input.language, target)
      ).toThrow(`${target} does not support ${concept}: ${reason}`);
    }
  });
});

describe('machine targets', () => {
  const lower = (code) =>
    lowerProgram(translator.toMeta(code, 'javascript')).main.code;

  it('adapts comments and spells names for assembly, CIL and JVM', () => {
    const gcd = read(source('greatest-common-divisor'));
    const nasm = translator.translate(gcd, 'javascript', 'nasm');
    expect(nasm).toContain(
      '; Greatest common divisor in x86-64 assembly (NASM)'
    );
    expect(nasm).toContain('call greatest_common_divisor');
    const cil = translator.translate(gcd, 'javascript', 'cil');
    expect(cil).toContain('call int64 Program::GreatestCommonDivisor');
    const jvm = translator.translate(gcd, 'javascript', 'jvm', {
      mode: 'same-effect',
    });
    expect(jvm).toContain('invokestatic Program/greatestCommonDivisor(JJ)J');
    expect(jvm).not.toContain('; Greatest');
  });

  it('short-circuits conditions with jumps', () => {
    expect(
      lower('let a = 1;\nif (a > 0 && !(a === 2)) {\n  console.log(a);\n}\n')
    ).toEqual([
      ['push', 1],
      ['store', 0],
      ['load', 0],
      ['push', 0],
      ['compare-jump', 'lessOrEqual', 'L1'],
      ['load', 0],
      ['push', 2],
      ['compare-jump', 'equal', 'L1'],
      ['load', 0],
      ['print-integer'],
      ['print-newline'],
      ['jump', 'L2'],
      ['label', 'L1'],
      ['label', 'L2'],
      ['return-nothing'],
    ]);
    const either = lower(
      'let a = 1;\nwhile (a < 0 || a === 1) {\n  a += 1;\n}\n'
    );
    expect(either.slice(2, 10)).toEqual([
      ['label', 'L1'],
      ['load', 0],
      ['push', 0],
      ['compare-jump', 'less', 'L3'],
      ['load', 0],
      ['push', 1],
      ['compare-jump', 'notEqual', 'L2'],
      ['label', 'L3'],
    ]);
  });

  it('refuses programs it cannot lower, with the declared reason', () => {
    // data/ontology/support.lino names the capability and the reason.
    assert.throws(
      () =>
        translator.translate(
          'const add = (x, y) => x + y; const copy = add; console.log(copy(1, 2));\n',
          'javascript',
          'nasm'
        ),
      /nasm does not support function-value/
    );
  });
});

describe('grammar translator: library spellings and names', () => {
  it('reads integer division written by the JavaScript and PHP emitters', () => {
    expect(
      translator.translate(
        'console.log(Math.trunc(7 / 2));\n',
        'javascript',
        'python'
      )
    ).toContain('print(ut_integer_divide(7, 2))');
    expect(
      translator.translate('<?php\necho intdiv(7, 2);\n', 'php', 'lua')
    ).toContain('ut_integer_divide(7, 2)');
  });

  it('writes integer division in JavaScript, TypeScript and PHP', () => {
    const source = 'a = 7 // 2\nprint(a)\n';
    for (const [target, spelling] of [
      ['javascript', 'utIntegerFloorDivide(7, 2)'],
      ['typescript', 'utIntegerFloorDivide(7, 2)'],
      ['php', 'utIntegerFloorDivide(7, 2)'],
    ]) {
      expect(translator.translate(source, 'python', target)).toContain(
        spelling
      );
    }
  });

  it('treats names inherited by JavaScript objects as ordinary names', () => {
    expect(
      translator.translate('toString("hi {}", 1);\n', 'rust', 'python')
    ).toContain('toString("hi {}", 1)');
    expect(
      translator.translate('constructor;\n', 'javascript', 'python')
    ).toContain('constructor');
  });
});

describe('text built at run time', () => {
  const input = readFileSync(
    new URL('../../examples/texts/growing-text.js', import.meta.url),
    'utf8'
  );
  for (const target of ['c', 'objc', 'pascal', 'fortran', 'ada', 'zig']) {
    it(`reads constructed text back from ${target}`, () => {
      const expected = translator.toMeta(input, 'javascript');
      const written = translator.fromMeta(expected, target);
      expect(
        meaningDifference(expected, translator.toMeta(written, target))
      ).toBe(undefined);
    });
  }
});
