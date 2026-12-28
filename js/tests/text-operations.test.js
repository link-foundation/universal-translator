import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { machineTargetIds } from '../src/formal/machine-targets.js';
import { meaningDifference } from '../src/meta/tree.js';
import { describe, expect, it } from 'test-anywhere';
import { createTranslator, termsOf } from '../src/index.js';

const translator = createTranslator();
const native = (source) =>
  execFileSync('node', ['--input-type=module'], {
    input: source,
    encoding: 'utf8',
  });
const read = (task) => readFileSync(`examples/programs/${task}.js`, 'utf8');

const scalarSliceTargets = [
  'c',
  'objc',
  'scala',
  'scala@2.9',
  'groovy',
  'vb',
  'd',
  'nim',
  'pascal',
  'fortran',
  'bash',
  'ada',
  'zig',
  'julia',
  'matlab',
  'lean',
  'rocq',
  'gml',
  ...machineTargetIds,
];

const examples = {
  'reverse-a-string': ['text-character-iteration', '\u0301e😀a\n'],
  'string-length': ['text-length', '4\n0\n'],
  substring: ['text-substring', '😀e\u0301\na😀\n\n'],
  'string-comparison': ['text-comparison', '1\n-1\n0\n1\n'],
  'palindrome-detection': ['text-indexing', 'yes\nno\nyes\n'],
  'count-occurrences-of-a-substring': ['text-substring', '2\n2\n0\n'],
};

describe('Unicode scalar text operations', () => {
  for (const [task, [concept, expected]] of Object.entries(examples)) {
    it(`verifies ${task} and reads back its ${concept} capability`, () => {
      const source = read(task);
      expect(native(source)).toBe(expected);
      for (const target of ['python', 'python@2', 'rust', 'cpp', 'english']) {
        const translated = translator.translate(source, 'javascript', target);
        expect(
          termsOf(translator.toMeta(translated, target)).has(concept)
        ).toBe(true);
      }
    });
  }

  it('distinguishes scalar operations on typed text from operations on arrays', () => {
    const source =
      'word = "a😀é"\nitems = [5, 6]\nprint(len(word))\nprint(word[1])\nprint(items[1])\nprint("😀" > "")\n';
    const terms = termsOf(translator.toMeta(source, 'python'));
    for (const term of [
      'text-length',
      'text-indexing',
      'Index',
      'text-comparison',
    ]) {
      expect(terms.has(term)).toBe(true);
    }
    const output = translator.translateFragment(source, 'python', 'javascript');
    expect(native(output)).toBe('4\n😀\n6\ntrue\n');
    expect(
      termsOf(translator.toMeta(output, 'javascript')).has('TextItem')
    ).toBe(true);
  });

  it('keeps native C++ string lengths and byte indexes', () => {
    const source = readFileSync(
      'examples/programs/library/cpp-string-initialization.cpp',
      'utf8'
    );
    const meta = translator.toMeta(source, 'cpp');
    const terms = termsOf(meta);
    expect(terms.has('text-length')).toBe(false);
    expect(terms.has('text-indexing')).toBe(false);
    expect(translator.fromMeta(meta, 'cpp', { from: 'cpp' })).toContain(
      "repeated[1] != '\\0'"
    );
  });

  it('reads back scalar slices on native and machine targets', () => {
    const source = 'word = "a😀é"\nprint(word[1])\n';
    const fragment = translator.translateFragment(source, 'python', 'c');
    expect(fragment).toContain('static const char *ut_text(');
    expect(
      termsOf(translator.parseFragment(fragment, 'c').program).has(
        'text-indexing'
      )
    ).toBe(true);
    for (const target of scalarSliceTargets) {
      const written = translator.translate(
        read('substring'),
        'javascript',
        target
      );
      expect(
        termsOf(translator.toMeta(written, target)).has('text-substring')
      ).toBe(true);
    }
  });

  it('preserves U+0000 where representable and refuses a truncated C literal', () => {
    const source = 'word = "a\\u0000😀"\nprint(len(word))\n';
    expect(native(translator.translate(source, 'python', 'javascript'))).toBe(
      '3\n'
    );
    expect(() => translator.translate(source, 'python', 'c')).toThrow(
      'NUL-terminated'
    );
  });

  it('distinguishes UTF-8 bytes, UTF-16 code units, and Unicode scalars', () => {
    const source = `
const text = "mø𝔘é\\0\\u007f\\u0080\\u07ff\\u0800";
console.log(Array.from(text).length);
console.log(text.length);
console.log(new TextEncoder().encode(text).length);
`;
    const expected = '10\n11\n19\n';
    expect(native(source)).toBe(expected);
    const terms = termsOf(translator.toMeta(source, 'javascript'));
    for (const kind of ['TextLength', 'TextUtf16Length', 'TextUtf8Length']) {
      expect(terms.has(kind)).toBe(true);
    }
    const python = translator.translate(source, 'javascript', 'python');
    const written = translator.translate(python, 'python', 'javascript@es5');
    expect(native(written)).toBe(expected);
    expect(
      termsOf(translator.toMeta(written, 'javascript@es5')).has(
        'TextUtf8Length'
      )
    ).toBe(true);
  });

  it('requires an explicit UTF-8 encoding and a standard encoder', () => {
    const python = 'text = "møøse"\nprint(len(text.encode("UTF-8")))\n';
    expect(
      termsOf(translator.toMeta(python, 'python@3.5')).has('TextUtf8Length')
    ).toBe(true);
    expect(
      termsOf(translator.toMeta(python, 'python@2')).has('TextUtf8Length')
    ).toBe(false);
    expect(
      termsOf(
        translator.toMeta(python.replace('UTF-8', 'UTF-16'), 'python')
      ).has('TextUtf8Length')
    ).toBe(false);
    const shadowed =
      'const TextEncoder = customEncoder; console.log(new TextEncoder().encode("møøse").length);';
    expect(
      termsOf(translator.toMeta(shadowed, 'javascript')).has('TextUtf8Length')
    ).toBe(false);
    const imported =
      'import { CustomEncoder as TextEncoder } from "./encoder.js"; console.log(new TextEncoder().encode("møøse").length);';
    expect(
      termsOf(translator.toMeta(imported, 'javascript')).has('TextUtf8Length')
    ).toBe(false);
    const go =
      'package main\nimport "fmt"\nfunc main(){word := "møøse"; items := []int{1, 2}; fmt.Println(len(word)); fmt.Println(len(items))}';
    const terms = termsOf(translator.toMeta(go, 'go'));
    expect(terms.has('TextUtf8Length')).toBe(true);
    expect(terms.has('Length')).toBe(true);
  });
});

describe('Unicode scalar sequences', () => {
  for (const target of [
    'ada',
    'pascal',
    'objc',
    'c',
    'd',
    'nim',
    'zig',
    'julia',
    'perl',
    'javascript@es5',
    'scala',
    'scala@2.9',
    'groovy',
    'vb',
    ...machineTargetIds,
  ]) {
    it(`round-trips an owned scalar sequence in ${target}`, () => {
      const source = read('reverse-a-string');
      const output = translator.translate(source, 'javascript', target);
      const restored = translator.toMeta(output, target);
      expect(termsOf(restored).has('text-character-iteration')).toBe(true);
      const back = translator.translate(output, target, 'javascript');
      expect(native(back)).toBe(examples['reverse-a-string'][1]);
    });
  }

  it('carries the managed C scalar count through an array parameter', () => {
    const [helper] = read('reverse-a-string').split('const input');
    const source = `${helper}
function count(chars) { return chars.length; }
const letters = ut_scalar_characters("a😀");
console.log(count(letters));
`;
    const written = translator.translate(source, 'javascript', 'c');
    expect(written).toContain('count(letters, ut_file_length(letters))');
    expect(native(translator.translate(written, 'c', 'javascript'))).toBe(
      '2\n'
    );
    expect(() =>
      translator.toMeta(written.replace('ut_file_length(letters)', '1'), 'c')
    ).toThrow('length of its array argument');
  });

  it('keeps an ordinary lookalike function as an ordinary call', () => {
    const source =
      '// Universal Translator Unicode scalar operation: ut_scalar_length\nfunction ut_scalar_length(text) {\n  return 7;\n}\nconsole.log(ut_scalar_length("😀"));\n';
    const terms = termsOf(translator.toMeta(source, 'javascript'));
    expect(terms.has('Call')).toBe(true);
    expect(terms.has('text-length')).toBe(false);
  });
});

it('recovers all three text lengths from machine targets', () => {
  const source = `const word = "\\uFEFF\\u0000😀e\\u0301 ";
console.log(Array.from(word).length);
console.log(new TextEncoder().encode(word).length);
console.log(word.length);`;
  for (const target of ['nasm', 'gas', 'arm64', 'llvm', 'cil', 'jvm', 'wat']) {
    const written = translator.translate(source, 'javascript', target);
    const terms = termsOf(translator.toMeta(written, target));
    for (const kind of ['TextLength', 'TextUtf8Length', 'TextUtf16Length']) {
      expect(terms.has(kind)).toBe(true);
    }
  }
});

describe('Standard library text length views', () => {
  for (const [language, file, changed, operation] of [
    ['go', 'length.go', ['"unicode/utf8"', '"example.org/utf8"'], 'TextLength'],
    [
      'dart',
      'length.dart',
      ["'dart:convert'", "'example.dart'"],
      'TextUtf8Length',
    ],
    [
      'kotlin',
      'Length.kt',
      ['Charsets.UTF_8', 'Charsets.UTF_16'],
      'TextUtf8Length',
    ],
    ['lua', 'length.lua', ['utf8.len', 'utf8.offset'], 'TextLength'],
    ['lua@5.1', 'length51.lua', ['128, 45, 191', '127, 45, 191'], 'TextLength'],
    ['php', 'length.php', ['/./us', '/./u'], 'TextLength'],
    ['php@5', 'length.php', ['/./us', '/./s'], 'TextLength'],
    ['perl', 'length.pl', ['"UTF-8"', '"UTF-16LE"'], 'TextUtf8Length'],
    ['r', 'length.R', ['type = "chars"', 'type = "width"'], 'TextLength'],
    ['julia', 'length.jl', ['ncodeunits', 'sizeof'], 'TextUtf8Length'],
    ['csharp', 'Length.cs', [' / 4', ' / 4.0'], 'TextLength'],
    ['csharp@5', 'Length.cs', ['UTF8', 'Unicode'], 'TextUtf8Length'],
    [
      'java@1.4',
      'java-1.4/Main.java',
      [String.raw`\\xBF`, String.raw`\\xBE`],
      'TextLength',
    ],
    ['vb', 'Length.vb', [' \\ 4', ' / 4'], 'TextLength'],
    [
      'scala',
      'Main.scala',
      ['0, sample.length', '1, sample.length'],
      'TextLength',
    ],
    ['scala@2.9', 'Main.scala', ['"UTF-8"', '"UTF-16"'], 'TextUtf8Length'],
    ['groovy', 'length.groovy', ['"UTF-8"', '"UTF-16"'], 'TextUtf8Length'],
    ['lean', 'length.lean', ['String.length', 'String.isEmpty'], 'TextLength'],
    [
      'zig',
      'length.zig',
      ['@import("std")', '@import("custom")'],
      'TextLength',
    ],
  ]) {
    it(`reads ${language} scalar counts and byte lengths from native source`, () => {
      const source = readFileSync(
        `examples/rosetta/string-length/${file}`,
        'utf8'
      );
      const terms = termsOf(translator.toMeta(source, language));
      expect(terms.has('TextLength')).toBe(true);
      expect(terms.has('TextUtf8Length')).toBe(true);
      expect(native(translator.translate(source, language, 'javascript'))).toBe(
        '5\n7\n7\n28\n9\n14\n0\n0\n'
      );
      const different = termsOf(
        translator.toMeta(source.replace(...changed), language)
      );
      expect(different.has(operation)).toBe(false);
    });
  }

  it('respects standard library availability and scope for text length', () => {
    const lua = readFileSync(
      'examples/rosetta/string-length/length.lua',
      'utf8'
    );
    const r = readFileSync('examples/rosetta/string-length/length.R', 'utf8');
    const perl = readFileSync(
      'examples/rosetta/string-length/length.pl',
      'utf8'
    );
    for (const [source, language, operation] of [
      [lua, 'lua@5.1', 'TextLength'],
      [`local utf8 = custom\n${lua}`, 'lua', 'TextLength'],
      [`local string = custom\n${lua}`, 'lua', 'TextUtf8Length'],
      [`utf8.len = custom\n${lua}`, 'lua', 'TextLength'],
      [`string["len"] = custom\n${lua}`, 'lua', 'TextUtf8Length'],
      [r.replace('enc2utf8(sample)', 'sample'), 'r', 'TextUtf8Length'],
      [perl.replace('use Encode ();', ''), 'perl', 'TextUtf8Length'],
      [perl.replace('use utf8;', ''), 'perl', 'TextLength'],
    ]) {
      expect(termsOf(translator.toMeta(source, language)).has(operation)).toBe(
        false,
        `${operation} must remain an ordinary call in ${source}`
      );
    }
  });
});

describe('Bash length operations in locale-scoped substitutions', () => {
  const source = readFileSync(
    'examples/rosetta/string-length/length.sh',
    'utf8'
  );

  it('distinguishes scalar count from byte count', () => {
    const meta = translator.toMeta(source, 'bash');
    const terms = termsOf(meta);
    expect(terms.has('TextLength')).toBe(true);
    expect(terms.has('TextUtf8Length')).toBe(true);
    expect(native(translator.fromMeta(meta, 'javascript'))).toBe(
      '5\n7\n7\n28\n9\n14\n0\n0\n'
    );
  });

  it('reads back quoted parentheses and escapes inside generated substitutions', () => {
    const sample = JSON.stringify('😀$\'"(\\\n)');
    const program = `console.log(Array.from(${sample}).length);
console.log(new TextEncoder().encode(${sample}).length);`;
    const bash = translator.translate(program, 'javascript', 'bash');
    expect(native(translator.translate(bash, 'bash', 'javascript'))).toBe(
      '8\n11\n'
    );
  });

  it('requires a scalar parameter that keeps its original value', () => {
    const array = source.replace(
      'local sample=$1',
      "local sample=$1\n    sample=('example')"
    );
    expect(() => translator.toMeta(array, 'bash')).toThrow(
      'Bash text length requires an unchanged scalar parameter "sample"'
    );
    expect(() =>
      translator.toMeta(source.replace('C.UTF-8', 'POSIX'), 'bash')
    ).toThrow();
  });
});

describe('Lean text length operations', () => {
  it('keeps NUL in native literals and groups lengths inside applications', () => {
    const source = `const sample = "\\uFEFF\\u0000😀 ";
function double(n) { return n * 2; }
console.log(double(Array.from(sample).length));
console.log(double(new TextEncoder().encode(sample).length));`;
    const lean = translator.translate(source, 'javascript', 'lean');
    expect(lean).toContain('\\x00');
    expect(lean).not.toContain('\0');
    expect(native(translator.translate(lean, 'lean', 'javascript'))).toBe(
      '8\n18\n'
    );
    const array = `def main : IO Unit := do
  let sample : Array Int := #[1, 2]
  IO.println sample.length`;
    expect(termsOf(translator.toMeta(array, 'lean')).has('TextLength')).toBe(
      false
    );
  });
});

describe('Zig UTF-8 length operations', () => {
  const source = readFileSync(
    'examples/rosetta/string-length/length.zig',
    'utf8'
  );

  it('counts valid UTF-8 byte escapes and preserves NUL inside the slice', () => {
    const escaped = source
      .replace('report("");', 'report("\\u{FEFF}\\x00\\xc3\\xa9😀 ");')
      .replace(
        'std.unicode.utf8CountCodepoints(sample) catch unreachable',
        '(std.unicode.utf8CountCodepoints(sample) catch unreachable)'
      );
    expect(native(translator.translate(escaped, 'zig', 'javascript'))).toBe(
      '5\n7\n7\n28\n9\n14\n5\n11\n'
    );
    expect(() =>
      translator.toMeta(escaped.replace('\\xc3\\xa9', '\\xff'), 'zig')
    ).toThrow('Zig string literal is outside the UTF-8 text subset');
    expect(() =>
      translator.toMeta(escaped.replace('catch unreachable', 'catch 0'), 'zig')
    ).toThrow('unreachable');
  });
});

describe('MATLAB and Octave UTF-8 length operations', () => {
  const source = readFileSync(
    'examples/rosetta/string-length/length.m',
    'utf8'
  );

  it('distinguishes scalar length from byte length and keeps embedded NUL', () => {
    const boundary = source.replace(
      "report('');",
      "report(sprintf('\uFEFF%cA7é😀%%\\\\ ', 0));"
    );
    const meta = translator.toMeta(boundary, 'matlab');
    expect(termsOf(meta).has('TextLength')).toBe(true);
    expect(termsOf(meta).has('TextUtf8Length')).toBe(true);
    const generated = translator.fromMeta(meta, 'matlab');
    expect(generated).toContain('%cA7');
    expect(generated).not.toContain('\0');
    expect(
      native(translator.translate(generated, 'matlab', 'javascript'))
    ).toBe('5\n7\n7\n28\n9\n14\n9\n15\n');
  });

  it('keeps a different encoding, mask or user-defined encoder distinct', () => {
    for (const sourceVariant of [
      source.replaceAll('UTF-8', 'ISO-8859-1'),
      source.replace(
        '1;',
        '1;\nfunction result = unicode2native(sample, encoding)\n  result = 42;\nend'
      ),
    ]) {
      const terms = termsOf(translator.toMeta(sourceVariant, 'matlab'));
      expect(terms.has('TextLength')).toBe(false);
      expect(terms.has('TextUtf8Length')).toBe(false);
    }
    const differentMask = translator.toMeta(
      source.replace('192', '224'),
      'matlab'
    );
    expect(termsOf(differentMask).has('TextLength')).toBe(false);
    expect(termsOf(differentMask).has('TextUtf8Length')).toBe(true);
  });
});

describe('Fortran length operations on assumed-length character arguments', () => {
  it('reads Fortran byte counts and single-character substring positions', () => {
    const source = readFileSync(
      'examples/rosetta/string-length/length.f90',
      'utf8'
    );
    const boundary = source.replace("report('')", "report('\uFEFF😀 ')");
    const meta = translator.toMeta(boundary, 'fortran');
    const terms = termsOf(meta);
    expect(terms.has('TextUtf8Byte')).toBe(true);
    expect(terms.has('TextUtf8Length')).toBe(true);
    const emitted = translator.fromMeta(meta, 'fortran');
    expect(native(translator.translate(emitted, 'fortran', 'javascript'))).toBe(
      '5\n7\n7\n28\n9\n14\n3\n8\n'
    );
    for (const [declaration, binding] of [
      ['character(kind=4, len=*), intent(in)', 'intrinsic :: len'],
      ['character(len=10), intent(in)', 'intrinsic :: len'],
      ['character(len=*), intent(in)', 'external :: len'],
    ]) {
      const measured = `program example
  implicit none
contains
  subroutine report(sample)
    ${declaration} :: sample
    ${binding}
    print '(i0)', len(sample)
  end subroutine
end program`;
      expect(
        termsOf(translator.toMeta(measured, 'fortran')).has('TextUtf8Length')
      ).toBe(false);
    }
  });

  it('quotes Fortran tabs and carriage returns without changing records', () => {
    const source = [
      'const ut_text_cr = "a\\rb";',
      'function sample() { return "\\t\\r\\n"; }',
      'console.log(ut_text_cr + sample());',
    ].join('\n');
    const written = translator.translate(source, 'javascript', 'fortran');
    expect(written).not.toContain('\r');
    expect(written).not.toContain('\t');
    expect(written).toContain('ut_text_cr2 => c_carriage_return');
    expect(written).toContain('ut_text_tab => c_horizontal_tab');
    expect(native(translator.translate(written, 'fortran', 'javascript'))).toBe(
      'a\rb\t\r\n\n'
    );
  });

  it('uses the intrinsic NUL constant and keeps ordinary variables distinct', () => {
    const javascript = [
      'const ut_text_nul = "\\u0000😀";',
      'function sample() { return "\\u0000a"; }',
      'console.log(ut_text_nul + sample());',
    ].join('\n');
    const generated = translator.translate(javascript, 'javascript', 'fortran');
    expect(generated).not.toContain('\0');
    expect(generated).toContain('ut_text_nul2 => c_null_char');
    expect(
      native(translator.translate(generated, 'fortran', 'javascript'))
    ).toBe('\0😀\0a\n');
    const shadowed = `program example
  use, intrinsic :: iso_c_binding, only: unit => c_null_char
  implicit none
  call report('x')
contains
  subroutine report(unit)
    character(len=*), intent(in) :: unit
    print '(a)', unit
  end subroutine
end program`;
    expect(
      native(translator.translate(shadowed, 'fortran', 'javascript'))
    ).toBe('x\n');
  });
});

describe('Length operations on native UTF-8 strings', () => {
  it('distinguishes C++ UTF-8 byte length from decoded scalar length', () => {
    const source = readFileSync(
      'examples/rosetta/string-length/length.cpp',
      'utf8'
    );
    const withNul = source.replace(
      'report("")',
      'report(std::string("a\\0007😀", 7))'
    );
    const meta = translator.toMeta(withNul, 'cpp');
    const terms = termsOf(meta);
    expect(terms.has('TextLength')).toBe(true);
    expect(terms.has('TextUtf8Length')).toBe(true);
    const emitted = translator.fromMeta(meta, 'cpp');
    expect(emitted).toContain('std::string("a\\0007😀", 7)');
    expect(emitted).toContain('sample.data() + sample.size()).size()');
    expect(native(translator.translate(emitted, 'cpp', 'javascript'))).toBe(
      '5\n7\n7\n28\n9\n14\n4\n7\n'
    );
    for (const changed of [
      source.replace('#include <codecvt>\n', ''),
      source.replace('#include <string>\n', ''),
      source.replaceAll('char32_t', 'wchar_t'),
      source.replace(
        'sample.data(), sample.data() + sample.size()',
        'sample.c_str()'
      ),
    ]) {
      expect(termsOf(translator.toMeta(changed, 'cpp')).has('TextLength')).toBe(
        false
      );
    }
    for (const count of ['', ', 3']) {
      const literal = `std::string("a\\0007😀"${count})`;
      const differentOverload = withNul.replace(
        'std::string("a\\0007😀", 7)',
        literal
      );
      expect(translator.translate(differentOverload, 'cpp', 'cpp')).toContain(
        literal
      );
    }
  });

  for (const [language, importLine] of [
    ['nim', 'import unicode\n'],
    ['d', 'import std.utf;\n'],
  ]) {
    it(`distinguishes scalar and byte length in ${language}`, () => {
      const source = readFileSync(
        `examples/rosetta/string-length/length.${language}`,
        'utf8'
      );
      const withNul = source.replace('report("")', 'report("a\\x00😀")');
      const meta = translator.toMeta(withNul, language);
      const emitted = translator.fromMeta(meta, language);
      expect(emitted).toContain('a\\x00');
      expect(
        native(translator.translate(emitted, language, 'javascript'))
      ).toBe('5\n7\n7\n28\n9\n14\n3\n6\n');
      const noImport = translator.toMeta(
        source.replace(importLine, ''),
        language
      );
      expect(termsOf(noImport).has('TextLength')).toBe(false);
      expect(termsOf(noImport).has('TextUtf8Length')).toBe(true);
    });
  }

  it('reads the Pascal UCS-4 terminator adjustment and UTF-8 encoding', () => {
    const source = readFileSync(
      'examples/rosetta/string-length/length.pas',
      'utf8'
    );
    const sample = `${'ø'.repeat(150)}\0`;
    const withLongText = source.replace("Report('')", `Report('${sample}')`);
    const meta = translator.toMeta(withLongText, 'pascal');
    const emitted = translator.fromMeta(meta, 'pascal');
    expect(emitted).toContain('{$codepage utf8}');
    expect(emitted).toContain('Sample: UTF8String');
    expect(native(translator.translate(emitted, 'pascal', 'javascript'))).toBe(
      '5\n7\n7\n28\n9\n14\n151\n301\n'
    );
    for (const [changed, operation] of [
      [source.replace(' - 1', ' - 2'), 'TextLength'],
      [source.replace(' - 1', ' - 1.0'), 'TextLength'],
      [
        source.replace(
          'System.UTF8Encode(System.UTF8Decode(Sample))',
          'Sample'
        ),
        'TextUtf8Length',
      ],
    ]) {
      expect(termsOf(translator.toMeta(changed, 'pascal')).has(operation)).toBe(
        false
      );
    }
  });

  it('counts an initial byte-order mark in Ada text', () => {
    const source = readFileSync(
      'examples/rosetta/string-length/length.adb',
      'utf8'
    );
    const withMark = source.replace('Report ("")', 'Report ("\uFEFFa")');
    const meta = translator.toMeta(withMark, 'ada');
    const emitted = translator.fromMeta(meta, 'ada');
    expect(emitted).toContain(
      'with Ada.Strings.UTF_Encoding.Wide_Wide_Strings;'
    );
    expect(native(translator.translate(emitted, 'ada', 'javascript'))).toBe(
      '5\n7\n7\n28\n9\n14\n2\n4\n'
    );
    for (const [changed, operation] of [
      [source.replace('" " & Sample', 'Sample'), 'TextLength'],
      [source.replace(' - 1', ' - 2'), 'TextLength'],
      [
        source.replace('Encoding.UTF_8)', 'Encoding.UTF_16LE)'),
        'TextUtf8Length',
      ],
      [
        source.replace(
          'with Ada.Strings.UTF_Encoding.Wide_Wide_Strings;\n',
          ''
        ),
        'TextLength',
      ],
    ]) {
      expect(termsOf(translator.toMeta(changed, 'ada')).has(operation)).toBe(
        false
      );
    }
  });
});

describe('Qualified native text length expressions', () => {
  it('reads ES5 surrogate and UTF-8 width counting using standard replacements', () => {
    const source = readFileSync(
      'examples/rosetta/string-length/length-es5.js',
      'utf8'
    );
    const boundary = '\0\u007f\u0080\u07ff\u0800\uffff\u{10000}\u{10ffff}';
    const withBoundaries = `${source}\nreport(${JSON.stringify(boundary)});`;
    expect(
      native(
        translator.translate(withBoundaries, 'javascript@es5', 'javascript')
      )
    ).toBe('5\n7\n7\n28\n9\n14\n0\n0\n8\n20\n');
    for (const [changed, operation] of [
      [source.replace("'g'", "''"), 'TextLength'],
      [source.replace("'aa'", () => "'$&'"), 'TextUtf8Length'],
      [source.replaceAll('07FF', '07FE'), 'TextUtf8Length'],
      [`var RegExp = custom;\n${source}`, 'TextLength'],
      [`var RegExp = custom;\n${source}`, 'TextUtf8Length'],
    ]) {
      expect(
        termsOf(translator.toMeta(changed, 'javascript@es5')).has(operation)
      ).toBe(false);
    }
  });

  it('distinguishes Python 2 UTF-8 bytes from scalar counts', () => {
    const source = readFileSync(
      'examples/rosetta/string-length/length27.py',
      'utf8'
    );
    const terms = termsOf(translator.toMeta(source, 'python@2'));
    expect(terms.has('TextLength')).toBe(true);
    expect(terms.has('TextUtf8Length')).toBe(true);
    expect(native(translator.translate(source, 'python@2', 'javascript'))).toBe(
      '5\n7\n7\n28\n9\n14\n0\n0\n'
    );
    for (const [changed, operation] of [
      [source.replace('UTF-32LE', 'UTF-32'), 'TextLength'],
      [source.replace('UTF-32LE', 'UTF32LE'), 'TextLength'],
      [source.replace('// 4', '// 4.0'), 'TextLength'],
      [source.replaceAll('.decode("UTF-8")', ''), 'TextUtf8Length'],
      [
        source.replace('def report(sample):', 'def report(sample, len):'),
        'TextLength',
      ],
      ['print(len("møøse"))', 'TextLength'],
    ]) {
      expect(
        termsOf(translator.toMeta(changed, 'python@2')).has(operation)
      ).toBe(false);
    }
    const generated = translator.translate(source, 'python@2', 'javascript');
    const python = translator.translate(generated, 'javascript', 'python@2');
    const readBack = termsOf(translator.toMeta(python, 'python@2'));
    expect(readBack.has('TextLength')).toBe(true);
    expect(readBack.has('TextUtf8Length')).toBe(true);
  });

  it('resolves .NET text encodings with an unambiguous namespace', () => {
    const csharp = readFileSync(
      'examples/rosetta/string-length/Length.cs',
      'utf8'
    );
    const aliased = csharp.replace('using System;', 'using System = Custom;');
    const absolute = aliased.replaceAll(
      'System.Text.Encoding',
      'global::System.Text.Encoding'
    );
    const vb = readFileSync('examples/rosetta/string-length/Length.vb', 'utf8');
    const vbAbsolute = vb.replaceAll(
      'System.Text.Encoding',
      'GLOBAL.System.Text.encoding'
    );
    for (const [source, language, supported] of [
      [aliased, 'csharp', false],
      [absolute, 'csharp', true],
      [vbAbsolute, 'vb', true],
    ]) {
      const terms = termsOf(translator.toMeta(source, language));
      expect(terms.has('TextLength')).toBe(supported);
      expect(terms.has('TextUtf8Length')).toBe(supported);
    }
  });

  it('leaves a Kotlin partial range and a Dart non-string view unresolved', () => {
    const kotlin = readFileSync(
      'examples/rosetta/string-length/Length.kt',
      'utf8'
    );
    const dart = readFileSync(
      'examples/rosetta/string-length/length.dart',
      'utf8'
    );
    expect(
      termsOf(
        translator.toMeta(
          kotlin.replace('0, sample.length', '1, sample.length'),
          'kotlin'
        )
      ).has('TextLength')
    ).toBe(false);
    expect(
      termsOf(
        translator.toMeta(
          dart.replace('String sample', 'List<int> sample'),
          'dart'
        )
      ).has('TextLength')
    ).toBe(false);
  });

  it('reads Java code-point counts over the full string and UTF-8 arrays', () => {
    const source = `
public class Main {
    public static void main(String[] args) throws java.io.UnsupportedEncodingException {
        String word = "mø𝔘é";
        String other = "two";
        System.out.println(word.codePointCount(0, word.length()));
        System.out.println(word.getBytes("UTF-8").length);
    }
}
`;
    expect(native(translator.translate(source, 'java', 'javascript'))).toBe(
      '5\n10\n'
    );
    for (const [changed, operation] of [
      [source.replace('0, word.length()', '1, word.length()'), 'TextLength'],
      [source.replace('0, word.length()', '0, other.length()'), 'TextLength'],
      [source.replace('"UTF-8"', '"UTF-16"'), 'TextUtf8Length'],
    ]) {
      expect(termsOf(translator.toMeta(changed, 'java')).has(operation)).toBe(
        false
      );
    }
  });

  it('reads Swift Unicode scalar and UTF-8 views of declared text', () => {
    const source = `
let sample = "mø𝔘é"
print(sample.unicodeScalars.count)
print(sample.utf8.count)
`;
    expect(native(translator.translate(source, 'swift', 'javascript'))).toBe(
      '5\n10\n'
    );
    const unrelated = source.replace('"mø𝔘é"', '[1, 2]');
    const terms = termsOf(translator.toMeta(unrelated, 'swift'));
    expect(terms.has('TextLength')).toBe(false);
    expect(terms.has('TextUtf8Length')).toBe(false);
  });
});

describe('scalar indexing and ordering in line input', () => {
  for (const target of ['nim', 'julia', 'd']) {
    it(`round-trips indexes and comparisons in ${target}`, () => {
      const source =
        'word = "a😀é"\nprint(len(word))\nprint(word[1])\nprint("😀" > "")\n';
      const text = translator.translate(source, 'python', target);
      const back = translator.toMeta(text, target);
      expect(meaningDifference(translator.toMeta(source, 'python'), back)).toBe(
        undefined
      );
      for (const term of ['text-length', 'text-indexing', 'text-comparison']) {
        expect(termsOf(back).has(term)).toBe(true);
      }
      expect(
        native(translator.fromMeta(back, 'javascript', { from: target }))
      ).toBe('4\n😀\ntrue\n');
    });
  }
});

it('escapes Swift terminal controls while preserving literal backslashes', () => {
  const source = 'console.log("\x07\x1b[H\x7f\\\\u{7}");';
  for (const target of ['swift', 'swift@1']) {
    const swift = translator.translate(source, 'javascript', target);
    expect(swift).toContain('"\\u{7}\\u{1b}[H\\u{7f}\\\\u{7}"');
    expect(
      meaningDifference(
        translator.toMeta(source, 'javascript'),
        translator.toMeta(swift, target)
      )
    ).toBe(undefined);
  }
});

it('recovers text arrays passed through machine parameters', () => {
  const source = `
function first(words) {
  if (words.length === 0) { return "-"; }
  return words[0];
}
console.log(first(["😀", "a"]));
console.log(first([]));
`;
  const meta = translator.toMeta(source, 'javascript');
  for (const target of machineTargetIds) {
    const written = translator.fromMeta(meta, target, { from: 'javascript' });
    const back = translator.toMeta(written, target);
    expect(meaningDifference(meta, back)).toBe(undefined);
  }
});

describe('Python scalar slice bounds', () => {
  it('counts from the end, clips both bounds and keeps unit steps', () => {
    const source = `word = "a😀é"
print(word[1:-1])
print(word[-60:])
print(word[:-2:1])
print(word[::1])
print(word[1::])
print(word[3:1])
print(word[-3])
print("x😀y"[1:-1])
`;
    const meta = translator.toMeta(source, 'python');
    expect(termsOf(meta).has('TextSlice')).toBe(true);
    const written = translator.translate(source, 'python', 'javascript');
    expect(native(written)).toBe('😀e\na😀é\na😀\na😀é\n😀é\n\n😀\n😀\n');
    expect(
      meaningDifference(meta, translator.toMeta(written, 'javascript'))
    ).toBe(undefined);
  });

  it('uses the runtime sign of each named bound before clipping', () => {
    const source = `def section(word: str, left: int, right: int) -> str:
    return word[left:right]

print(section("a😀é", 1, -1))
print(section("a😀é", -2, 4))
print(section("a😀é", -9, 20))
print(section("a😀é", 3, 0))
`;
    const meta = translator.toMeta(source, 'python');
    for (const target of [
      'javascript',
      'rust',
      'go',
      'python',
      'cpp',
      'c',
      'objc',
    ]) {
      const written = translator.translate(source, 'python', target);
      if (target === 'javascript') {
        expect(native(written)).toBe('😀e\né\na😀é\n\n');
      }
      expect(meaningDifference(meta, translator.toMeta(written, target))).toBe(
        undefined
      );
      if (target === 'cpp') {
        for (const changed of [
          written.replace('[=]', '[&]'),
          written.replace('})()', '})'),
          written.replace('-> int', '-> float'),
        ]) {
          expect(() => translator.toMeta(changed, target)).toThrow();
        }
      }
    }
  });

  it('keeps array indexing distinct and refuses unsupported slice forms', () => {
    for (const [source, language] of [
      ['xs = [1,2]\nprint(xs[:])', 'python'],
      ['print("a"[::0])', 'python'],
      ['print("a"[::-1])', 'python'],
      ['print("a"[1.5:])', 'python'],
      ['print("a"[:f()])', 'python'],
      ['print("a"[:record.limit])', 'python'],
      ['n = 1.5\nprint("a"[n:])', 'python'],
      ['n = "1"\nprint("a"[:n])', 'python'],
      ['print("a"[:1])', 'python@2'],
      ['print("a"[:1]);', 'javascript'],
    ]) {
      expect(() => translator.toMeta(source, language)).toThrow();
    }
    const meta = translator.toMeta('xs = [1,2]\nprint(xs[1])', 'python');
    expect(termsOf(meta).has('Index')).toBe(true);
    expect(termsOf(meta).has('TextItem')).toBe(false);
  });
});

it('keeps Pascal array literals and direct output in UTF-8', () => {
  const source = `const names = ["Sotz’", "😀"];
console.log(names[0]);
console.log("l'été");
console.log("東京😀");`;
  const output = translator.translate(source, 'javascript', 'pascal');
  expect(output).toContain('{$codepage utf8}');
  expect(output).toContain("System.UTF8String('Sotz’')");
  expect(output).toContain("System.UTF8String('l''été')");
  expect(output).toContain("System.UTF8String('東京😀')");
  const back = translator.translate(output, 'pascal', 'javascript');
  expect(native(back)).toBe("Sotz’\nl'été\n東京😀\n");
});
