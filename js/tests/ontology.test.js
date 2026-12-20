import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'test-anywhere';

import {
  checkEquivalence,
  createTranslator,
  grammarLanguageIds,
  machineTargetIds,
  naturalLanguageIds,
  queryLanguageIds,
} from '../src/index.js';
import { versionsOf } from '../src/formal/versions.js';
import {
  fieldSort,
  fieldsOf,
  ontology,
  parentOf,
  reaches,
  termsOf,
  termsUnder,
  unsupportedConcepts,
  unsupportedReason,
  validateOntology,
  validateSupport,
} from '../src/meta/ontology.js';
import { programFiles } from '../../examples/programs/verify-native.mjs';

const translator = createTranslator();
const targets = [
  ...grammarLanguageIds,
  ...queryLanguageIds,
  ...machineTargetIds,
];

it('preserves literal writes to stdout and stderr independently', () => {
  const source = [
    'console.log("out");',
    'console.error("error");',
    'process.stderr.write("café {raw}");',
  ].join('\n');
  const terms = termsOf(translator.toMeta(source, 'javascript'));
  for (const term of [
    'Print',
    'PrintError',
    'library-print-line',
    'library-print-error-line',
    'library-print-error',
  ]) {
    assert.ok(terms.has(term), term);
  }
  for (const target of [
    'python',
    'rust',
    'java',
    'csharp',
    'dart',
    'wat',
    'jvm',
    ...naturalLanguageIds(),
  ]) {
    const result = checkEquivalence(translator, {
      source,
      from: 'javascript',
      to: target,
    });
    assert.ok(
      result.equivalent,
      `${target}: ${JSON.stringify(result.differences)}`
    );
  }
  const wrongStream = checkEquivalence(translator, {
    source,
    from: 'javascript',
    to: 'javascript',
    translation: source.replace('console.error', 'console.log'),
  });
  assert.equal(wrongStream.equivalent, false);
});

it('keeps calls on a locally declared console or process out of the stderr concept', () => {
  for (const [root, call] of [
    ['console', 'console.error'],
    ['process', 'process.stderr.write'],
  ]) {
    const meta = translator.toMeta(
      `function write(${root}) { ${call}("custom"); }`,
      'javascript'
    );
    assert.equal(termsOf(meta).has('PrintError'), false, call);
  }
});

it('preserves explicit Python print destinations', () => {
  const source = [
    'import sys',
    'print("error", file=sys.stderr)',
    'print("café", "{raw}", sep=": ", end="", file=sys.stderr)',
    'print("out", file=sys.stdout)',
    'print("default", file=None)',
  ].join('\n');
  const translation = [
    'console.error("error");',
    'process.stderr.write("café: {raw}");',
    'console.log("out");',
    'console.log("default");',
  ].join('\n');
  const result = checkEquivalence(translator, {
    source,
    from: 'python',
    to: 'javascript',
    translation,
  });
  assert.ok(result.equivalent, JSON.stringify(result.differences));
  for (const program of [
    'print("elsewhere", file=handle)',
    'import sys\ndef f(sys):\n  print("custom", file=sys.stderr)',
  ]) {
    const terms = termsOf(translator.toMeta(`${program}\n`, 'python'));
    assert.equal(terms.has('Print'), false, program);
    assert.equal(terms.has('PrintError'), false, program);
  }
});

it('preserves standard error through dialect-specific destinations', () => {
  const { source: reference, sources } = JSON.parse(
    readFileSync(new URL('../../examples/rosetta/1623.json', import.meta.url))
  );
  const mixed = [
    'process.stdout.write("out");',
    'console.error("err");',
    `process.stderr.write(${JSON.stringify("café 'raw'%\\n")});`,
  ].join('\n');
  for (const language of ['ada', 'bash', 'matlab']) {
    const read = checkEquivalence(translator, {
      source: sources[language],
      from: language,
      to: 'javascript',
      translation: reference,
    });
    const write = checkEquivalence(translator, {
      source: mixed,
      from: 'javascript',
      to: language,
    });
    assert.ok(
      read.equivalent,
      `${language}: ${JSON.stringify(read.differences)}`
    );
    assert.ok(
      write.equivalent,
      `${language}: ${JSON.stringify(write.differences)}`
    );
  }
  for (const [language, input] of [
    ['bash', 'printf \'%s\' "$value" >&2\n'],
    ['bash', "printf() { echo different; }\nprintf '%s' 'literal' >&2\n"],
    ['matlab', "fprintf(2, '%d', 'text');\n"],
  ]) {
    assert.throws(() => translator.toMeta(input, language), /standard error/u);
  }
});

it('preserves Pascal and Fortran diagnostic text streams', () => {
  const { source: reference, sources } = JSON.parse(
    readFileSync(new URL('../../examples/rosetta/1623.json', import.meta.url))
  );
  const mixed = 'console.log("out");\nprocess.stderr.write("café {raw}");\n';
  for (const language of ['fortran', 'pascal']) {
    const read = checkEquivalence(translator, {
      source: sources[language],
      from: language,
      to: 'javascript',
      translation: reference,
    });
    assert.ok(
      read.equivalent,
      `${language}: ${JSON.stringify(read.differences)}`
    );
    const write = checkEquivalence(translator, {
      source:
        language === 'pascal'
          ? mixed.replace('{raw}', '{raw}\\r\\n\\0')
          : `let ut_error_unit = 7;\n${mixed}`,
      from: 'javascript',
      to: language,
    });
    assert.ok(
      write.equivalent,
      `${language}: ${JSON.stringify(write.differences)}`
    );
  }
  assert.throws(
    () => translator.toMeta(sources.fortran.replace('(A)', '(I0)'), 'fortran'),
    /standard error requires the \(A\) text format/u
  );
});

it('preserves literal standard error text in Lean, Zig, and CIL', () => {
  const { source: reference, sources } = JSON.parse(
    readFileSync(new URL('../../examples/rosetta/1623.json', import.meta.url))
  );
  const mixed =
    'console.log("out");\nconsole.error("err");\nprocess.stderr.write("café {raw} 😃\\0");\n';
  for (const language of ['lean', 'zig', 'cil']) {
    const read = checkEquivalence(translator, {
      source: sources[language],
      from: language,
      to: 'javascript',
      translation: reference,
    });
    const write = checkEquivalence(translator, {
      source: mixed,
      from: 'javascript',
      to: language,
    });
    for (const result of [read, write]) {
      assert.ok(
        result.equivalent,
        `${language}: ${JSON.stringify(result.differences)}`
      );
    }
  }
  assert.throws(
    () =>
      translator.toMeta(sources.zig.replace('Goodbye, World!', '{d}'), 'zig'),
    /standard error requires a literal text format/u
  );
  assert.throws(
    () => translator.toMeta(sources.cil.replace('get_Error', 'get_Out'), 'cil'),
    /unknown instruction/u
  );
});

it('preserves literal standard error written through native stream arguments', () => {
  const { source: reference, sources } = JSON.parse(
    readFileSync(new URL('../../examples/rosetta/1623.json', import.meta.url))
  );
  const mixed = 'console.log("out");\nprocess.stderr.write("café {raw}");\n';
  for (const language of [
    'c',
    'cpp',
    'go',
    'julia',
    'lua',
    'objc',
    'php',
    'ruby',
  ]) {
    for (const input of [
      {
        from: language,
        to: 'javascript',
        source: sources[language],
        translation: reference,
      },
      { from: 'javascript', to: language, source: mixed },
    ]) {
      const result = checkEquivalence(translator, input);
      assert.ok(
        result.equivalent,
        `${language}: ${JSON.stringify(result.differences)}`
      );
    }
  }
  const output = sources.c.replace('stderr', 'stdout');
  assert.equal(
    termsOf(translator.toMeta(output, 'c')).has('PrintError'),
    false
  );
});

it('preserves both GameMaker remainder spellings at native precedence', () => {
  const source = readFileSync(
    new URL(
      '../../experiments/issue-57-session/gml-remainder.gml',
      import.meta.url
    ),
    'utf8'
  );
  const expected = `
console.log(3 + -8 % (3 * 2));
console.log(3 + -8 % (3 * 2));
console.log(3 + (-8 % 3) * 2);`;
  const result = checkEquivalence(translator, {
    source,
    from: 'gml',
    to: 'javascript',
    translation: expected,
  });
  expect(result.equivalent).toBe(true, JSON.stringify(result.differences));
  const roundTrip = checkEquivalence(translator, {
    source: expected,
    from: 'javascript',
    to: 'gml',
  });
  expect(roundTrip.equivalent).toBe(
    true,
    JSON.stringify(roundTrip.differences)
  );
});

it('writes GameMaker templates as OpenGML string expressions', () => {
  const source =
    'const first = 12;\nconst second = 45;\nconsole.log(`${first} ${second}`);\n';
  const written = translator.translate(source, 'javascript', 'gml');
  expect(written).toContain(
    'show_debug_message(string(first) + " " + string(second));'
  );
  expect(
    checkEquivalence(translator, {
      source,
      from: 'javascript',
      to: 'gml',
      translation: written,
    }).equivalent
  ).toBe(true);
  const existing = written.replace(
    'string(first) + " " + string(second)',
    '$"{first} {second}"'
  );
  expect(translator.translate(existing, 'gml', 'javascript')).toBe(
    translator.translate(written, 'gml', 'javascript')
  );
});

it('round-trips bounded GameMaker loops that build a line', () => {
  const source = readFileSync(
    new URL('../../examples/rosetta/loops-for/triangle.gml', import.meta.url),
    'utf8'
  );
  const canonical = `
for (let width = 1; width < 6; width++) {
  for (let column = 0; column < width; column++) {
    process.stdout.write("*");
  }
  console.log("");
}`;
  for (const [input, from, to, translation] of [
    [source, 'gml', 'javascript', canonical],
    [canonical, 'javascript', 'gml', undefined],
  ]) {
    const result = checkEquivalence(translator, {
      source: input,
      from,
      to,
      translation,
    });
    expect(result.differences).toEqual([]);
    expect(result.equivalent).toBe(true);
  }
  const collision = `const utLine0 = "keep";\n${canonical}\nconsole.log(utLine0);`;
  expect(translator.translate(collision, 'javascript', 'gml')).toContain(
    'var utLine1 = "";'
  );
  const reused = `${source}\nshow_debug_message(row);`;
  expect(translator.translate(reused, 'gml', 'javascript')).toContain(
    'console.log(row);'
  );
  for (const unsafe of [
    canonical.replace('width < 6', 'width < 9007199254740991'),
    canonical.replace('write("*")', 'write(compute())'),
    canonical.replace('console.log("");', ''),
  ]) {
    expect(() => translator.translate(unsafe, 'javascript', 'gml')).toThrow(
      'writes whole lines only'
    );
  }
});

it('preserves GameMaker stdout fragments and leaves other file writes intact', () => {
  const source = readFileSync(
    new URL(
      '../../examples/rosetta/hello-no-newline/greeting.gml',
      import.meta.url
    ),
    'utf8'
  );
  const canonical = 'process.stdout.write("Goodbye, World!");';
  const mixed =
    'process.stdout.write("café"); console.log("😀"); process.stdout.write("end");';
  for (const [input, from, to, translation] of [
    [source, 'gml', 'javascript', canonical],
    [mixed, 'javascript', 'gml', undefined],
  ]) {
    const result = checkEquivalence(translator, {
      source: input,
      from,
      to,
      translation,
    });
    expect(result.differences).toEqual([]);
    expect(result.equivalent).toBe(true);
  }
  for (const other of [
    source.replace('/dev/stdout', 'other.txt'),
    source.replace(
      'file_text_write_string(destination',
      'file_text_write_string(other'
    ),
    source.replace('file_text_close(destination);', ''),
  ]) {
    expect(translator.translate(other, 'gml', 'javascript')).toContain(
      'file_text_write_string'
    );
  }
});

it('round-trips Ada fragment output with an explicit standard output stream', () => {
  const source = readFileSync(
    new URL(
      '../../examples/rosetta/hello-no-newline/main.adb',
      import.meta.url
    ),
    'utf8'
  );
  const canonical = 'process.stdout.write("Goodbye, World!");';
  const mixed =
    'process.stdout.write("start"); console.log("middle"); process.stdout.write("end");';
  for (const [input, from, to, translation] of [
    [source, 'ada', 'javascript', canonical],
    [mixed, 'javascript', 'ada', undefined],
  ]) {
    const result = checkEquivalence(translator, {
      source: input,
      from,
      to,
      translation,
    });
    expect(result.equivalent).toBe(true);
    expect(result.differences).toEqual([]);
  }
  const otherStream = source.replace('Standard_Output', 'Other_Stream');
  expect(translator.translate(otherStream, 'ada', 'javascript')).toContain(
    'Other_Stream'
  );
});

it('reads pure conditional Rocq definitions and fixpoints', () => {
  const source = readFileSync(
    new URL(
      '../../experiments/issue-57-session/rocq-conditional-result.v',
      import.meta.url
    ),
    'utf8'
  );
  const expected = `
function identity(value) { return value; }
function absolute(value) { if (value < 0) { return -value; } else { return value; } }
function countDown(value) { if (value <= 0) { return absolute(value); } else { return 1 + countDown(value - 1); } }
console.log(identity(7));
console.log(countDown(4));
console.log(countDown(-2));`;
  const result = checkEquivalence(translator, {
    source,
    from: 'rocq',
    to: 'javascript',
    translation: expected,
  });
  expect(result.equivalent).toBe(true, JSON.stringify(result.differences));
});

it('preserves increment and decrement in C-style prefix loop updates', () => {
  const source = readFileSync(
    new URL(
      '../../experiments/issue-57-session/for-prefix-updates.c',
      import.meta.url
    ),
    'utf8'
  );
  const postfix = source.replace('++i', 'i++').replace('--i', 'i--');
  const meta = translator.toMeta(source, 'c');
  expect(meta).toEqual(translator.toMeta(postfix, 'c'));
  expect(termsOf(meta).has('CountingLoop')).toBe(true);
  expect(termsOf(meta).has('While')).toBe(true);
});

it('reads consecutive Bash positional declarations as one function signature', () => {
  const source = readFileSync(
    new URL(
      '../../experiments/issue-57-session/bash-positional-bindings.sh',
      import.meta.url
    ),
    'utf8'
  );
  const expected =
    'function weightedSum(first, second, third) { return first * 100 + second * 10 + third; }\nconsole.log(weightedSum(3, 1, 4));';
  const result = checkEquivalence(translator, {
    source,
    from: 'bash',
    to: 'javascript',
    translation: expected,
  });
  expect(result.equivalent).toBe(true);
  expect(translator.translate(source, 'bash', 'javascript')).toContain(
    'Keep the second and third arguments'
  );
  expect(() =>
    translator.toMeta(source.replace('second=$2', 'second=$3'), 'bash')
  ).toThrow('Expected Bash positional argument $2');
});

it('evaluates Ada object initializers in declaration order before begin', () => {
  const source = readFileSync(
    new URL(
      '../../experiments/issue-57-session/ada_initialized_locals.adb',
      import.meta.url
    ),
    'utf8'
  );
  const translation =
    'function scale(input) { let shifted = input + 2; const doubled = shifted * 2; shifted = doubled + 1; return shifted; }\nconst bonus = 3;\nconsole.log(scale(4) + bonus);';
  const result = checkEquivalence(translator, {
    source,
    from: 'ada',
    to: 'javascript',
    translation,
  });
  expect(result.equivalent).toBe(true, JSON.stringify(result.differences));
});

it('preserves Pascal function results across writes and bare Exit', () => {
  const source = readFileSync(
    new URL(
      '../../experiments/issue-57-session/pascal_named_result.pas',
      import.meta.url
    ),
    'utf8'
  );
  const result = checkEquivalence(translator, {
    source,
    from: 'pascal',
    to: 'javascript',
    translation:
      'function score(input, pascalResult) { let pascalResult2 = 0; pascalResult2 = input + pascalResult; if (input === 3) { return pascalResult2; } console.log(input); pascalResult2 += input; return pascalResult2; }\nconsole.log(score(3, 2));\nconsole.log(score(7, 2));',
  });
  expect(result.equivalent).toBe(true, JSON.stringify(result.differences));
});

it('preserves the first match and fallback of an expressionless Go switch', () => {
  const source = readFileSync(
    new URL('../../experiments/issue-57-session/go-switch.go', import.meta.url),
    'utf8'
  );
  const { equivalent, differences, translation } = checkEquivalence(
    translator,
    {
      source,
      from: 'go',
      to: 'javascript',
    }
  );
  assert.match(
    translation,
    /matches\("first", false\) \|\| matches\("second", true\)\) \|\| matches\("third", true\)/
  );
  assert.match(translation, /else if \(matches\("later case", true\)\)/);
  assert.match(translation, /else \{\n\s+console\.log\("fallback"\);/);
  assert.ok(equivalent, JSON.stringify(differences));
});

it('reports control flow it cannot preserve in an expressionless Go switch', () => {
  const source =
    'package main\nfunc main() { switch { case true: fallthrough; case false: } }';
  assert.throws(
    () => translator.toMeta(source, 'go'),
    /Unsupported Go statement "fallthrough"/
  );
});

it('lowers Fortran logical IF actions to the same branches as block IF', () => {
  const source = readFileSync(
    new URL('../../examples/rosetta/100-doors/doors.f90', import.meta.url),
    'utf8'
  );
  const expanded = source
    .replace(
      ') is_open = .not. is_open',
      ') then\n        is_open = .not. is_open\n      end if'
    )
    .replace(
      ") print '(i0)', door",
      ") then\n      print '(i0)', door\n    end if"
    );
  const meta = translator.toMeta(source, 'fortran');
  expect(meta).toEqual(translator.toMeta(expanded, 'fortran'));
  expect(termsOf(meta).has('If')).toBe(true);
});

it('keeps THEN mandatory after Fortran ELSE IF', () => {
  const source = `program main
  if (.false.) then
    print '(i0)', 1
  else if (.true.) print '(i0)', 2
  end if
end program main
`;
  assert.throws(() => translator.toMeta(source, 'fortran'), /Expected "then"/);
});

it('preserves the visible Fortran DO variable on normal completion', () => {
  const source = `program progression
  implicit none
  integer :: term
  do term = 7, 0, -2
    print '(i0)', term
  end do
  print '(i0)', term
end program progression
`;
  const expanded = source
    .replace('do term = 7, 0, -2', 'term = 7\n  do while (term >= 0)')
    .replace('  end do', '    term = term - 2\n  end do');
  expect(translator.toMeta(source, 'fortran')).toEqual(
    translator.toMeta(expanded, 'fortran')
  );
  for (const invalid of [
    '7, 0, 0',
    '7, 0, term',
    '2147483646, 2147483647, 2',
  ]) {
    assert.throws(
      () => translator.toMeta(source.replace('7, 0, -2', invalid), 'fortran'),
      /nonzero default-integer literal controls/
    );
  }
});

it('round trips signed literal Julia ranges and rejects unsafe bounds', () => {
  const source = 'for term in 7:-2:0\n    println(term)\nend\n';
  const python = 'for term in range(7, -1, -2):\n    print(term)\n';
  const pair = { source: python, from: 'python', to: 'julia' };
  const read = checkEquivalence(translator, { ...pair, translation: source });
  expect(read.equivalent).toBe(true);
  const written = checkEquivalence(translator, pair);
  expect(written.translation).toContain('7:-2:0');
  expect(written.equivalent).toBe(true);
  for (const invalid of [
    '7:0:0',
    '7:-2.0:0',
    '7:stride:0',
    '0:2:9007199254740991',
  ]) {
    assert.throws(
      () => translator.toMeta(source.replace('7:-2:0', invalid), 'julia'),
      /Julia stepped ranges require literal safe integer bounds/
    );
  }
});

it('round trips Kotlin downTo progressions with a positive step magnitude', () => {
  const source = `fun main() {
    for (term in 7 downTo 0 step 2) { println(term) }
  }`;
  const python = 'for term in range(7, -1, -2):\n    print(term)\n';
  const pair = { source: python, from: 'python', to: 'kotlin' };
  expect(
    checkEquivalence(translator, { ...pair, translation: source }).equivalent
  ).toBe(true);
  const written = checkEquivalence(translator, pair);
  expect(written.equivalent).toBe(true);
  expect(written.translation).toContain('7 downTo 0 step 2');
  for (const invalid of ['0', '-2', '2.0', 'stride', '2147483648']) {
    assert.throws(
      () =>
        translator.toMeta(
          source.replace('step 2', `step ${invalid}`),
          'kotlin'
        ),
      /Kotlin stepped ranges require literal Int bounds/
    );
  }
});

it('round trips signed Scala steps in both editions and enforces the range size', () => {
  const source = `object Main {
    def main(args: Array[String]): Unit = {
      for (term <- 7 to 0 by -2) { println(term) }
    }
  }`;
  const python = 'for term in range(7, -1, -2):\n    print(term)\n';
  for (const to of ['scala', 'scala@2.9']) {
    const pair = { source: python, from: 'python', to };
    expect(
      checkEquivalence(translator, { ...pair, translation: source }).equivalent
    ).toBe(true);
    const written = checkEquivalence(translator, pair);
    expect(written.equivalent).toBe(true);
    expect(written.translation).toContain('7L until -1L by -2L');
    for (const invalid of [
      '7 to 0 by 0',
      '7 to 0 by stride',
      '0L to 4294967294L by 2L',
    ]) {
      assert.throws(
        () => translator.toMeta(source.replace('7 to 0 by -2', invalid), to),
        /Scala stepped ranges require literal safe integer controls/
      );
    }
  }
});

it('round trips Swift stride calls and validates the integer controls', () => {
  const swift = `for term in Swift.stride(from: 7, through: 0, by: -2) {
    print(term)
  }`;
  const source = 'for term in range(7, -1, -2):\n    print(term)\n';
  const pair = { source, from: 'python', to: 'swift' };
  expect(
    checkEquivalence(translator, { ...pair, translation: swift }).equivalent
  ).toBe(true);
  const written = checkEquivalence(translator, pair);
  expect(written.equivalent).toBe(true);
  expect(written.translation).toContain(
    'Swift.stride(from: 7, to: -1, by: -2)'
  );
  for (const invalid of ['0', 'sideEffect()', '0.5']) {
    assert.throws(
      () =>
        translator.toMeta(swift.replace('by: -2', `by: ${invalid}`), 'swift'),
      /Swift stepped ranges require literal safe integer bounds/
    );
  }
  assert.throws(
    () => checkEquivalence(translator, { ...pair, to: 'swift@1' }),
    /swift@1 does not support stepped-range/
  );
});

it('round trips signed Ruby numeric steps and preserves ordinary Range.each', () => {
  const ruby = '(-4...8).step(3) do |term|\n  puts term\nend';
  const source = 'for term in range(-4, 8, 3):\n    print(term)\n';
  const result = checkEquivalence(translator, {
    source,
    from: 'python',
    to: 'ruby',
    translation: ruby,
  });
  expect(result.equivalent).toBe(true);
  expect(
    checkEquivalence(translator, {
      source: 'for term in range(7, 0, -2):\n    print(term)\n',
      from: 'python',
      to: 'ruby',
    }).translation
  ).toContain('(7).step(1, -2) do |term|');
  expect(
    checkEquivalence(translator, {
      source: 'for term in range(-4, 8):\n    print(term)\n',
      from: 'python',
      to: 'ruby',
      translation: ruby.replace('step(3)', 'each'),
    }).equivalent
  ).toBe(true);
  for (const invalid of ['0', '-3', '3.0', 'size()']) {
    assert.throws(
      () =>
        translator.toMeta(ruby.replace('step(3)', `step(${invalid})`), 'ruby'),
      /Ruby numeric steps require literal safe integer controls/
    );
  }
});

it('round trips reversed Rust integer ranges and checks step_by controls', () => {
  const rust =
    'fn main() { for term in (0..8).rev().step_by(2usize) { println!("{}", term); } }';
  const pair = {
    source: 'for term in range(7, -1, -2):\n    print(term)\n',
    from: 'python',
    to: 'rust',
  };
  expect(
    checkEquivalence(translator, { ...pair, translation: rust }).equivalent
  ).toBe(true);
  const generated = checkEquivalence(translator, pair);
  expect(generated.equivalent).toBe(true);
  expect(generated.translation).toContain('(0i64..=7).rev().step_by(2)');
  expect(
    checkEquivalence(translator, {
      ...pair,
      source: 'for term in range(0, 8, 2):\n    print(term)\n',
      translation: rust.replace('.rev()', '').replace('2usize', '2'),
    }).equivalent
  ).toBe(true);
  for (const invalid of ['0', '-2', '2i64', 'size()', '4294967296']) {
    assert.throws(
      () => translator.toMeta(rust.replace('2usize', invalid), 'rust'),
      /Rust stepped ranges require literal safe integer bounds/
    );
  }
});

it('round trips signed MATLAB colon ranges and checks the integer controls', () => {
  const matlab = "for term = 7:-2:0\n    fprintf('%d\\n', term);\nend\n";
  const pair = {
    source: 'for term in range(7, -1, -2):\n    print(term)\n',
    from: 'python',
    to: 'matlab',
  };
  expect(
    checkEquivalence(translator, { ...pair, translation: matlab }).equivalent
  ).toBe(true);
  const generated = checkEquivalence(translator, pair);
  expect(generated.equivalent).toBe(true);
  expect(generated.translation).toContain('for term = 7:-2:0');
  for (const invalid of ['0', '2.0', 'n', '2147483648']) {
    assert.throws(
      () => translator.toMeta(matlab.replace(':-2:', `:${invalid}:`), 'matlab'),
      /MATLAB stepped ranges require literal 32-bit integer controls/
    );
  }
});

it('round trips signed R sequences and gives empty ranges an empty vector', () => {
  const r =
    'for (term in base::seq.int(7L, 0L, by = -2L)) {\n    cat(term, "\\n", sep = "")\n}\n';
  const pair = {
    source: 'for term in range(7, -1, -2):\n    print(term)\n',
    from: 'python',
    to: 'r',
  };
  expect(
    checkEquivalence(translator, { ...pair, translation: r }).equivalent
  ).toBe(true);
  const empty = checkEquivalence(translator, {
    ...pair,
    source: pair.source.replace('-1', '8'),
  });
  expect(empty.equivalent).toBe(true);
  expect(empty.translation).toContain(
    'if (FALSE) base::seq.int(7L, 9L, by = -2L) else base::integer()'
  );
  for (const invalid of ['0L', '2L', '-2.0', 'size()', '-2147483648L']) {
    assert.throws(
      () => translator.toMeta(r.replace('-2L', invalid), 'r'),
      /R stepped sequences require integer controls/
    );
  }
});

describe('the ontology of the meta language', () => {
  it('defines every term by links to other terms', () => {
    expect(validateOntology()).toEqual([]);
    expect(ontology().size).toBeGreaterThan(150);
  });

  it('defines the root term by itself and every other term under it', () => {
    expect(parentOf('concept')).toBe('concept');
    for (const term of ontology().keys()) {
      expect([term, reaches(term, 'concept')]).toEqual([term, true]);
    }
  });

  it('knows the fields of a node kind and what each holds', () => {
    expect(fieldsOf('Block')).toEqual(['statements']);
    expect(fieldSort('Block', 'statements')).toBe('statements');
    expect(fieldSort('Binary', 'operator')).toBe('binary-operator');
    expect(fieldSort('Declaration', 'type')).toBe('type');
    expect(fieldsOf('Function')).toContain('parameters');
    expect(termsUnder('binary-operator')).toContain('floorDivide');
    expect(termsUnder('type')).toContain('array<text>');
  });

  it('covers every term the example programs use', () => {
    const undefinedTerms = new Set();
    for (const { path, language } of programFiles()) {
      if (language !== 'javascript') {
        continue;
      }
      const meta = translator.toMeta(readFileSync(path, 'utf8'), language);
      for (const term of termsOf(meta)) {
        if (!ontology().has(term)) {
          undefinedTerms.add(term);
        }
      }
    }
    expect([...undefinedTerms]).toEqual([]);
  });

  it('derives capabilities from the typed program', () => {
    const meta = translator.toMeta(
      'const half = 7 / 2;\nconsole.log(half);\n',
      'javascript'
    );
    const terms = termsOf(meta);
    expect(terms.has('real-number')).toBe(true);
    expect(terms.has('real-printing')).toBe(true);
    expect(terms.has('unknown-member')).toBe(false);
  });
});

describe('the declared support of the targets', () => {
  it('names only capabilities, targets, groups and ways, each with a reason', () => {
    expect(validateSupport(targets)).toEqual([]);
    expect(validateSupport([])).toContain(
      'real-number: bash is not a target, a group or a way'
    );
  });

  it('declares what a way of translating cannot write', () => {
    const route = { readBack: true, ways: ['common-library'] };
    expect(unsupportedReason('real-printing', 'javascript', route)).toContain(
      'no write for a real'
    );
    expect(unsupportedReason('real-printing', 'javascript')).toBe(undefined);
    expect(unsupportedReason('real-number', 'bash', route)).toBe(undefined);
  });
});

describe('whole-program writer refusals', () => {
  it('derives whole-program refusals with their declared reasons', () => {
    const point = 'class Point { constructor(x) { this.x = x; } }';
    const cases = [
      [
        '// Print in JavaScript.\nconsole.log(1.5);',
        'javascript',
        'sql',
        'non-query-program',
      ],
      ['function f() { return 1; }', 'javascript', 'sql', 'non-query-program'],
      ['throw new Error("failed");', 'javascript', 'rust', 'exception'],
      ['[row for row in rows]\nprint(7)', 'python', 'sql', 'non-query-program'],
      ['(row for row in rows)', 'python', 'sql', 'deferred-query'],
      ['[row for row in rows]', 'python', 'javascript@es5', 'query'],
      [
        '[[row["age"]] for row in rows]',
        'python',
        'sql',
        'single-value-row-projection',
      ],
      [
        '[[row, row["age"]] for row in rows]',
        'python',
        'sql',
        'non-scalar-query-projection',
      ],
      [
        readFileSync('examples/programs/collections/record-write.js', 'utf8'),
        'javascript',
        'python',
        'record',
      ],
      [
        `${point}\n${point}`,
        'javascript',
        'rust',
        'duplicate-record-definition',
      ],
      [
        `${point}\nconsole.log(Point);`,
        'javascript',
        'javascript',
        'unresolved-record-reference',
      ],
      [
        readFileSync('examples/programs/library/c-command-line.c', 'utf8'),
        'c',
        'english',
        'native-entry',
      ],
    ];
    for (const [source, from, to, concept] of cases) {
      const meta = translator.toMeta(source, from);
      assert.ok(termsOf(meta).has(concept), concept);
      const reason = unsupportedReason(concept, to, { readBack: from === to });
      assert.ok(reason, concept);
      assert.deepEqual(translator.unsupportedConcepts(source, from, to), [
        { concept, reason },
      ]);
      assert.throws(() => translator.translate(source, from, to), {
        message: `${to} does not support ${concept}: ${reason}`,
      });
    }
  });

  it('reports an invalid C entry signature on an authored program', () => {
    const source = readFileSync(
      'examples/programs/library/c-command-line.c',
      'utf8'
    );
    const meta = translator.toMeta(source, 'c');
    meta.mainParameters = meta.mainParameters.slice(0, 1);
    const concept = 'native-entry-signature';
    const reason = unsupportedReason(concept, 'c', { readBack: true });
    const options = { from: 'c' };
    assert.ok(termsOf(meta).has(concept));
    assert.ok(reason);
    assert.deepEqual(translator.unsupportedConceptsOfMeta(meta, 'c', options), [
      { concept, reason },
    ]);
    assert.throws(() => translator.fromMeta(meta, 'c', options), {
      message: `c does not support ${concept}: ${reason}`,
    });
  });

  it('can lower a file-scope value used only by main to a machine local', () => {
    const source = 'int value = 7; int main() { return value; }';
    assert.deepEqual(translator.unsupportedConcepts(source, 'cpp', 'wat'), []);
    assert.match(
      translator.translate(source, 'cpp', 'wat'),
      /local\.get \$value/
    );
  });

  it('distinguishes a C++ loop binding from a file-scope reference', () => {
    const source = (result) => `
int value = 7;
int sum() {
  int total = 0;
  for (int value = 0; value < 3; value++) { total += value; }
  return ${result};
}
int main() { return sum(); }
`;
    assert.deepEqual(
      translator.unsupportedConcepts(source('total'), 'cpp', 'wat'),
      []
    );
    assert.match(
      translator.translate(source('total'), 'cpp', 'wat'),
      /local\.get \$value/
    );
    const [refusal] = translator.unsupportedConcepts(
      source('value'),
      'cpp',
      'wat'
    );
    assert.equal(refusal?.concept, 'cpp-file-scope-state');
    assert.throws(() => translator.translate(source('value'), 'cpp', 'wat'), {
      message: `wat does not support ${refusal.concept}: ${refusal.reason}`,
    });
  });
});

describe('translation by declared target support', () => {
  it('refuses a real number for a target without real arithmetic', () => {
    const source = 'const half = 7 / 2;\nconsole.log(half);\n';
    expect(unsupportedReason('real-number', 'bash')).toContain('integers');
    expect(unsupportedReason('real-number', 'python')).toBe(undefined);
    expect(() => translator.translate(source, 'javascript', 'bash')).toThrow(
      'bash does not support real-number'
    );
    expect(translator.translate(source, 'javascript', 'python')).toContain(
      'half = 7 / 2'
    );
  });

  it('lists what a translation would refuse, with the reason', () => {
    const repeat = readFileSync('examples/programs/repeat-a-string.js', 'utf8');
    const declined = (source, to) =>
      translator
        .unsupportedConcepts(source, 'javascript', to)
        .map(({ concept }) => concept);
    // A text built at run time and kept in a variable.
    for (const target of ['c', 'objc', 'fortran', 'pascal', 'ada', 'zig']) {
      expect(declined(repeat, target)).toEqual([]);
      expect(
        translator.translate(repeat, 'javascript', target).length
      ).toBeGreaterThan(0);
    }
    expect(declined(repeat, 'rust')).toEqual([]);
    expect(declined(repeat, 'cil')).toEqual([]);
    expect(declined(repeat, 'python')).toEqual([]);
    expect(declined(repeat, 'lean')).toEqual([]);
    expect(translator.translate(repeat, 'javascript', 'cil')).toContain(
      'MachineHostIO::join_text'
    );
    expect(translator.translate(repeat, 'javascript', 'rust')).toContain(
      'result.push_str(text);'
    );
    expect(translator.translate(repeat, 'javascript', 'lean')).toContain(
      'repeat_ '
    );
    // Real arithmetic is declined where a target has none; a target that
    // prints a real through a routine of its own writes it.
    const temperature = readFileSync(
      'examples/programs/temperature-conversion.js',
      'utf8'
    );
    expect(declined(temperature, 'bash')).toEqual(['real-number']);
    for (const target of [
      'fortran',
      'pascal',
      'ada',
      'lean',
      'rocq',
      'nasm',
      'gas',
      'arm64',
      'llvm',
      'wat',
      'cil',
      'jvm',
    ]) {
      expect([target, declined(temperature, target)]).toEqual([target, []]);
    }
    expect(declined(temperature, 'rust')).toEqual([]);
    expect(declined(temperature, 'c')).toEqual([]);
  });

  it('refuses a fragment as it refuses a program, by the first name', () => {
    // A statement fragment: the same refusal as the whole program.
    const real = 'x = 3.75\nprint(x)\n';
    expect(() => translator.translateFragment(real, 'python', 'bash')).toThrow(
      'bash does not support real-number'
    );
    expect(() => translator.translate(real, 'python', 'bash')).toThrow(
      'bash does not support real-number'
    );
    // Several declined capabilities are listed by name, so both engines
    // refuse with the same first one.
    const text =
      'word = "abc"\nprint(len(word))\nprint(word[0])\nprint(word.foo)\nfor letter in word:\n    print(letter)\n';
    expect(
      translator
        .unsupportedConcepts(text, 'python', 'bash')
        .map(({ concept }) => concept)
    ).toEqual(['text-character-iteration', 'unknown-member']);
    expect(() => translator.translate(text, 'python', 'bash')).toThrow(
      'bash does not support text-character-iteration'
    );
    // A language writes back what was read from it, and words describe
    // any program: nothing is declined, as a program or as a fragment.
    const member = 'values = [1, 2]\nprint(values.foo)\n';
    expect(translator.unsupportedConcepts(member, 'python', 'python')).toEqual(
      []
    );
    expect(translator.unsupportedConcepts(member, 'python', 'english')).toEqual(
      []
    );
    expect(translator.translateFragment(member, 'python', 'python')).toContain(
      'values.foo'
    );
    expect(() => translator.translate(member, 'python', 'ruby')).toThrow(
      'ruby does not support unknown-member'
    );
  });

  it('refuses a member of a declared value no reading resolved', () => {
    const source =
      'const someItems = [1];\nsomeItems.unresolved(2);\nMath.max(1, 2);\nsomeItems.unresolved(3);\n';
    expect(
      unsupportedConcepts(translator.toMeta(source, 'javascript'), 'python')
    ).toEqual([
      {
        concept: 'unknown-member',
        reason: `${unsupportedReason('unknown-member', 'python')}: "Math.max", "someItems.unresolved"`,
      },
    ]);
    expect(() => translator.translate(source, 'javascript', 'python')).toThrow(
      '"Math.max", "someItems.unresolved"'
    );
    expect(() =>
      translator.translateFragment('Math.max(1, 2);', 'javascript', 'python')
    ).toThrow('"Math.max"');
    // A library call on an undeclared receiver is kept as written.
    expect(
      translator.translate(
        'factory().first(1).second(2);\n',
        'javascript',
        'python'
      )
    ).toContain('factory().first(1).second(2)');
    // A language writes back what was read from it.
    expect(translator.translate(source, 'javascript', 'javascript')).toContain(
      'someItems.unresolved(2);'
    );
  });
});

describe('capability reporting and translation of whole examples', () => {
  const collections = readdirSync('examples/programs/collections')
    .filter((file) => file.endsWith('.js') || file.endsWith('.rs'))
    .map((file) => ({
      file: `collections/${file}`,
      path: `examples/programs/collections/${file}`,
      language: file.endsWith('.js') ? 'javascript' : 'rust',
    }));
  const library = readdirSync('examples/programs/library')
    .filter((file) => file.endsWith('.c') || file.endsWith('.cpp'))
    .map((file) => ({
      file: `library/${file}`,
      path: `examples/programs/library/${file}`,
      language: file.endsWith('.c') ? 'c' : 'cpp',
    }));
  const programs = [...programFiles(), ...collections, ...library].map(
    ({ file, path, language }) => ({
      file,
      source: readFileSync(path, 'utf8'),
      language,
    })
  );
  programs.push(
    {
      file: 'SQL selection',
      source: '-- Selection\nSELECT age FROM people;',
      language: 'sql',
    },
    {
      file: 'LINQ selection',
      source: 'from person in people select person.Name;',
      language: 'csharp',
    }
  );
  const versionedTargets = grammarLanguageIds.flatMap((id) =>
    versionsOf(id).map(({ version }) => `${id}@${version}`)
  );
  const allTargets = [...targets, ...versionedTargets, ...naturalLanguageIds()];
  for (const { file, source, language } of programs) {
    it(`reports exactly when translation refuses ${file}`, () => {
      // Reuse the default reader's typed program across targets. Both public
      // calls still run their target adaptation and support checks.
      const meta = translator.toMeta(source, language);
      const typed = createTranslator({
        parse: () => meta,
        understanding: [],
        infer: (program) => program,
        meaning: [],
      });
      for (const target of allTargets) {
        const [refusal] = typed.unsupportedConcepts(source, language, target);
        const translate = () => typed.translate(source, language, target);
        const pair = `${file} (${language} → ${target})`;
        if (refusal) {
          assert.throws(
            translate,
            {
              message: `${target} does not support ${refusal.concept}: ${refusal.reason}`,
            },
            pair
          );
        } else {
          assert.doesNotThrow(translate, pair);
        }
      }
    });
  }
});

describe('library members', () => {
  it('resolves array length, text length and absolute value by meaning', () => {
    const source = readFileSync(
      new URL(
        '../../examples/programs/library-member-resolution.js',
        import.meta.url
      ),
      'utf8'
    );
    const terms = termsOf(translator.toMeta(source, 'javascript'));
    for (const term of [
      'library-array-length',
      'library-utf16-length',
      'library-absolute-value',
      'library-print-line',
    ]) {
      expect(terms.has(term)).toBe(true);
    }
    const python = translator.translate(source, 'javascript', 'python');
    expect(python).toContain('abs(signed_value)');
    expect(python).toContain('len(items)');
    expect(python).toContain('ut_utf16_length(text)');
    expect(
      termsOf(translator.toMeta(python, 'python')).has('library-utf16-length')
    ).toBe(true);
    expect(
      termsOf(translator.toMeta('print(len("a😀"))', 'python')).has(
        'library-scalar-length'
      )
    ).toBe(true);
    expect(
      translator.unsupportedConcepts('print(abs(-4))', 'python', 'bash')[0]
        .reason
    ).toContain('"abs"');
  });

  it('records array construction, division wrappers, and introspection as library operations', () => {
    const source = `
const values = new Array(3).fill(0);
console.log(Math.trunc(7 / 2), Math.floor(-7 / 2));
console.log(Object.getPrototypeOf(values).constructor);
`;
    const terms = termsOf(translator.toMeta(source, 'javascript'));
    for (const term of [
      'library-array-construction',
      'library-integer-division',
      'library-floor-division',
      'library-question-type',
    ]) {
      expect(terms.has(term)).toBe(true);
    }
    const [issue] = translator.unsupportedConcepts(
      'import inspect as details\ndetails.getsource(meaning)\n',
      'python',
      'ruby'
    );
    expect(issue.concept).toBe('question');
    expect(issue.reason).toContain('"details.getsource"');
  });

  it('keeps array and string overloads in scope and honors a user function', () => {
    const source = `
function arrayCount() {
  const values = [1];
  return values.length;
}
function stringCount() {
  const values = '😀';
  return values.length;
}
console.log(arrayCount(), stringCount());
`;
    const python = translator.translate(source, 'javascript', 'python');
    expect(python).toContain('return len(values)');
    expect(python).toContain('return ut_utf16_length(values)');
    const shadowed =
      'def len(items):\n    return 17\nitems = [1]\nprint(len(items))\n';
    expect(
      termsOf(translator.toMeta(shadowed, 'python')).has('library-array-length')
    ).toBe(false);
  });

  it('requires the array length member form used by the source language', () => {
    for (const member of ['values.length()', 'values.count']) {
      const source = `const values = [1];\nconsole.log(${member});`;
      const [issue] = translator.unsupportedConcepts(
        source,
        'javascript',
        'python'
      );
      expect(issue.reason).toContain(`"${member.replace('()', '')}"`);
    }
  });

  it('preserves library operations when Python names shadow builtins', () => {
    const source = `
function abs(value) { return value; }
function len(value) { return 12; }
const values = [1, 2, 3];
console.log(Math.abs(4), abs(-4), values.length, len(values));
`;
    const python = translator.translate(source, 'javascript', 'python');
    expect(python).toContain('(4).__abs__()');
    expect(python).toContain('values.__len__()');
    const terms = termsOf(translator.toMeta(python, 'python'));
    expect(terms.has('library-absolute-value')).toBe(true);
    expect(terms.has('library-array-length')).toBe(true);
  });
});

describe('compound values', () => {
  it('keeps the C array bound and fills omitted initializer elements with zero', () => {
    const translate = (declaration, format = '%d') =>
      translator.translate(
        `int main(void) { ${declaration} printf("${format}\\n", values[3]); return 0; }`,
        'c',
        'javascript'
      );
    expect(translate('int values[4] = {0};')).toContain(
      'const values = new Array(4).fill(0);'
    );
    const mixed = translate('int values[4] = {5, 0, 7};');
    expect(mixed).toContain(
      'const values = new Array(4).fill(0);\nvalues[0] = 5;\nvalues[2] = 7;'
    );
    expect(translate('int values[4] = {1, 2, 3, 4};')).toContain(
      'const values = [1, 2, 3, 4];'
    );
    expect(translate('int values[] = {1, 2, 3, 4};')).toContain(
      'const values = [1, 2, 3, 4];'
    );
    expect(translate('double values[4] = {-0.0, 2.5};', '%g')).toContain(
      'const values = new Array(4).fill(0.0);\nvalues[0] = -0.0;\nvalues[1] = 2.5;'
    );
    expect(() => translate('int values[2] = {1, 2, 3};')).toThrow(
      'Too many elements in C array initializer'
    );
  });

  it('reads fixed Rust repeat arrays and preserves Rust vector growth', () => {
    for (const [array, emitted] of [
      ['[\n7\n;\n3\n]', 'new Array(3).fill(7)'],
      ['[-7; 0]', 'new Array(0).fill(-7)'],
      ['[7,\n9,]', '[7, 9]'],
      ['[]', '[]'],
    ]) {
      const source = `fn main() { let values = ${array}; println!("{}", values.len()); }`;
      const output = translator.translate(source, 'rust', 'javascript');
      expect(output).toContain(`const values = ${emitted};`);
      expect(output).toContain('console.log(values.length);');
    }

    const vector = `fn main() {
        let count = 3;
        let mut values = vec![\n7; count\n];
        values.push(8);
    }`;
    const output = translator.translate(vector, 'rust', 'javascript');
    expect(output).toContain('const values = new Array(count).fill(7);');
    expect(output).toContain('values.push(8);');
    expect(() =>
      translator.translate(
        vector.replace('vec![\n7; count\n]', '[7; 3]'),
        'rust',
        'javascript'
      )
    ).toThrow('does not support unknown-member');

    for (const array of [
      '[7; -1]',
      '[7; 2.0]',
      '[7; count]',
      '[effect(); 3]',
      '["x"; 3]',
    ]) {
      expect(() =>
        translator.toMeta(`fn main() { let values = ${array}; }`, 'rust')
      ).toThrow(
        'Rust array repetition requires a numeric literal and a nonnegative literal length'
      );
    }
  });

  it('resolves array append receivers in their own lexical scope', () => {
    const source = `
function total() {
  const values = [1];
  if (true) { values.push(2); }
  return values.length;
}
function scalar() {
  const values = 4;
  return values;
}
console.log(total(), scalar());
`;
    expect(translator.translate(source, 'javascript', 'python')).toContain(
      'values.append(2)'
    );
    const unresolved = source.replace('return values;', 'values.push(3);');
    expect(() =>
      translator.translate(unresolved, 'javascript', 'python')
    ).toThrow('python does not support unknown-member');
  });

  it('uses the same array growth in programs and fragments with declared target refusals', () => {
    const sources = [
      [
        'javascript',
        'const values = [1, 2];\nconsole.log(values.length);\nvalues.push(3);',
        'values.push(3);',
      ],
      [
        'python',
        'values = [1, 2]\nprint(len(values))\nvalues.append(3)',
        'values.append(3)',
      ],
      [
        'rust',
        'fn main() { let mut values = vec![1, 2]; println!("{}", values.len()); values.push(3); }',
        'values.push(3);',
      ],
    ];
    for (const [language, program, fragment] of sources) {
      const member = fragment.split('(')[0];
      const meta = translator.toMeta(program, language);
      expect(termsOf(meta).has('array-growth')).toBe(true);
      const python = translator.translate(program, language, 'python');
      expect(python).toContain('values.append(3)');
      const rust = translator.translateFragment(fragment, language, 'rust');
      expect(rust).toContain('values.push(3);');
      expect(translator.unsupportedConcepts(program, language, 'c')).toEqual([
        {
          concept: 'array-growth',
          reason: `${unsupportedReason('array-growth', 'c')}: "${member}"`,
        },
      ]);
      for (const target of ['c', 'nasm']) {
        expect(() =>
          translator.translateFragment(fragment, language, target)
        ).toThrow(`"${member}"`);
      }
    }
  });

  it('reports the declared collection capability even on the common library route', () => {
    const source = readFileSync('examples/programs/stack.js', 'utf8');
    const options = { commonLibrary: true };
    expect(
      termsOf(translator.toMeta(source, 'javascript')).has('common-collections')
    ).toBe(true);
    expect(
      translator.unsupportedConcepts(source, 'javascript', 'c', options)
    ).toEqual([
      {
        concept: 'common-collections',
        reason: `${unsupportedReason('common-collections', 'c')}: "stackCreate", "stackPeek", "stackPop", "stackPush", "stackSize"`,
      },
    ]);
  });
});
