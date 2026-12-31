import runtime from '../../data/runtime/runtime-operations.json' with { type: 'json' };
import { meaningDifference } from '../src/meta/tree.js';
import { languageSyntax } from '../src/formal/languages.js';
import { tokenize } from '../src/formal/lexer.js';
import { expect, it } from 'test-anywhere';
import { createTranslator } from '../src/index.js';

const translator = createTranslator();

it('preserves explicit integer bases and the Go leading zero rule', () => {
  for (const [language, source] of [
    ['go', 'func main(){fmt.Println(010 + 0_7 + 0O_11 + 0b1_0 + 0X_fF)}'],
    ['javascript', 'console.log(0O10 + 7 + 0o11 + 0B1_0 + 0xf_F);'],
    ['typescript', 'console.log(0o10 + 7 + 0O11 + 0B1_0 + 0Xf_F);'],
    ['python', 'print(0o_10 + 7 + 0O11 + 0b1_0 + 0X_fF)'],
    ['rust', 'fn main(){println!("{}", 0o10 + 7 + 0o11 + 0b1_0 + 0x_fF);}'],
  ]) {
    expect(translator.translate(source, language, 'python')).toBe(
      'print(8 + 7 + 9 + 2 + 255)\n'
    );
  }
  expect(
    translator.translate(
      'func main(){var (n = -010); a:=[010]int{1};fmt.Println(n+len(a))}',
      'go',
      'python'
    )
  ).toBe('n = -8\na = [0] * 8\na[0] = 1\nprint(n + len(a))\n');
  expect(
    translator.translate(
      'func main(){fmt.Println(010.5 + 010e1)}',
      'go',
      'python'
    )
  ).toBe('print(10.5 + 100.0)\n');
});

it('keeps Rust suffixes separate from the digits of a based integer', () => {
  expect(
    translator.translate(
      'fn main(){println!("{}", 0x_2a_i64);println!("{}", 0b10__10usize);println!("{}", 0o7_);}',
      'rust',
      'python'
    )
  ).toBe('print(42)\nprint(10)\nprint(7)\n');
});

it('reads grouped decimals without consuming type suffixes or quotes', () => {
  for (const [language, source] of [
    [
      'java',
      'public class Main {public static void main(String[] args) {System.out.println(1__234_567L);}}',
    ],
    ['kotlin', 'fun main(){println(1__234_567L)}'],
    [
      'csharp',
      'using System; class Program {public static void Main(){Console.WriteLine(1__234_567L);}}',
    ],
    [
      'cpp',
      "#include <iostream>\nint main(){std::cout << 1'234'567LL << std::endl;return 0;}",
    ],
    ['ruby', 'puts 1_234_567'],
    ['php', '<?php echo 1_234_567, "\\n";'],
    ['crystal', 'puts 1_234_567_i64'],
    ['elixir', 'IO.puts 1_234_567'],
  ]) {
    expect(translator.translate(source, language, 'python')).toBe(
      'print(1234567)\n'
    );
  }
});

it('rejects invalid digits, separators, prefixes and inexact integers', () => {
  for (const [language, source] of [
    [
      'java',
      'public class Main {public static void main(String[] args) {System.out.println(1_L);}}',
    ],
    ['kotlin', 'fun main(){println(1_)}'],
    ['ruby', 'puts 1__2'],
    ['php', '<?php echo 1__2, "\\n";'],
    ['ruby', 'puts 9_007_199_254_740_993'],
    [
      'cpp',
      "#include <iostream>\nint main(){std::cout << 1''2 << std::endl;return 0;}",
    ],
    ['go', 'func main(){fmt.Println(089)}'],
    ['go', 'func main(){fmt.Println(0b102)}'],
    ['go', 'func main(){fmt.Println(0400000000000000001)}'],
    ['javascript', 'console.log(0x_ff);'],
    ['python', 'print(0o1__2)'],
    ['rust', 'fn main(){let x=0O7;}'],
    ['rust', 'fn main(){let x=0x_i64;}'],
    ['rust', 'fn main(){let x=0b102usize;}'],
    ['rust', 'fn main(){let x=0x1i64foo;}'],
  ]) {
    expect(() => translator.toMeta(source, language)).toThrow();
  }
});

it('reads back scalar positions computed from wide parsed integers', () => {
  const source = [
    ['ParseIntegerRadix', 'ut_parse_integer_radix'],
    ['TextItem', 'ut_scalar_at'],
    ['TextSlice', 'ut_scalar_slice'],
  ]
    .map(([kind, name]) => {
      const operation =
        kind === 'ParseIntegerRadix' ? 'integer radix' : 'Unicode scalar';
      const body = runtime.javascript[kind].replaceAll('@NAME@', name);
      return `// Universal Translator ${operation} operation: ${name}\n${body}`;
    })
    .concat([
      'const n = ut_parse_integer_radix("1", 10);',
      'console.log(ut_scalar_at("a😀c", n));',
      'console.log(ut_scalar_slice("a😀c", n, 3));',
    ])
    .join('\n');
  const meta = translator.toMeta(source, 'javascript');
  for (const target of ['csharp', 'csharp@5', 'kotlin']) {
    const written = translator.translate(source, 'javascript', target);
    const kotlin = target === 'kotlin';
    expect(written).toContain(kotlin ? 'index: Number' : 'long index');
    expect(written).toContain(
      kotlin ? 'start: Number, end: Number' : 'long start, long end'
    );
    expect(meaningDifference(meta, translator.toMeta(written, target))).toBe(
      undefined
    );
  }
});

it('preserves nested radix operations and checks the native adapter bodies', () => {
  const name = 'ut_parse_integer_radix';
  const helper = (kind, binding) =>
    `// Universal Translator integer radix operation: ${binding}\n${runtime.javascript[kind].replaceAll('@NAME@', binding)}`;
  const source = [
    helper('ParseIntegerRadix', name),
    helper('FormatIntegerRadix', 'ut_format_integer_radix'),
    'console.log(ut_format_integer_radix(ut_parse_integer_radix("-0xff", 0), 19));',
  ].join('\n');
  const meta = translator.toMeta(source, 'javascript');
  for (const target of [
    'elixir',
    'crystal',
    'matlab',
    'gml',
    'ada',
    'fortran',
    'pascal',
    'lua',
    'lua@5.1',
    'r',
    'go',
    'python',
    'rust',
    'typescript',
    'english',
    'c',
    'objc',
    'cpp',
    'java',
    'java@1.4',
    'csharp',
    'csharp@5',
    'kotlin',
    'ruby',
    'perl',
    'vb',
    'swift',
    'swift@1',
    'scala',
    'scala@2.9',
    'groovy',
    'dart',
    'd',
    'nim',
    'julia',
    'zig',
    'php',
    'bash',
    'lean',
    'agda',
    'rocq',
    'arm64',
    'nasm',
    'gas',
    'cil',
    'jvm',
    'llvm',
    'wat',
  ]) {
    const written = translator.fromMeta(meta, target, { from: 'javascript' });
    expect(meaningDifference(meta, translator.toMeta(written, target))).toBe(
      undefined
    );
  }
  const collision =
    'function utIntegerParse(first, second) { return first + second; }';
  const occupied = translator.toMeta(`${collision}\n${source}`, 'javascript');
  const bash = translator.fromMeta(occupied, 'bash', { from: 'javascript' });
  expect(meaningDifference(occupied, translator.toMeta(bash, 'bash'))).toBe(
    undefined
  );
  const changedDigits = bash.replaceAll(
    'abcdefghijklmnopqrstuvwxyz',
    'bacdefghijklmnopqrstuvwxyz'
  );
  expect(
    meaningDifference(occupied, translator.toMeta(changedDigits, 'bash')) !==
      undefined
  ).toBe(true);
  // Zig character constants in a later helper must not hide the text builder.
  const labelled = `${
    source
  }\nconst n = 255;\nconst label = \`hex \${ut_format_integer_radix(n, 16)}\`;\nconsole.log(label);`;
  const combined = translator.toMeta(labelled, 'javascript');
  const zig = translator.fromMeta(combined, 'zig', { from: 'javascript' });
  expect(meaningDifference(combined, translator.toMeta(zig, 'zig'))).toBe(
    undefined
  );
  // A small base can produce a result well beyond a signed 32-bit integer.
  const wrapper = [
    helper('ParseIntegerRadix', name),
    'function numeral(text, base) { return ut_parse_integer_radix(text, base); }',
    'console.log(numeral("1fffffffffffff", 16));',
  ].join('\n');
  const original = translator.toMeta(wrapper, 'javascript');
  for (const [target, format] of [
    ['lua@5.1', 'string.format'],
    ['r', 'base::sprintf'],
  ]) {
    const written = translator.translate(wrapper, 'javascript', target);
    expect(written).toContain(`${format}("%.0f", value)`);
    expect(
      meaningDifference(original, translator.toMeta(written, target))
    ).toBe(undefined);
    // Changed precision must no longer normalize to the same operation.
    const changed = written.replace('%.0f', '%.1f');
    if (target === 'r') {
      expect(() => translator.toMeta(changed, target)).toThrow();
    } else {
      expect(
        meaningDifference(original, translator.toMeta(changed, target)) !==
          undefined
      ).toBe(true);
    }
  }
  for (const target of ['csharp', 'csharp@5', 'kotlin']) {
    const written = translator.translate(wrapper, 'javascript', target);
    expect(written).toContain(
      target === 'kotlin'
        ? 'fun numeral(text: String, base: Long): Long'
        : 'static long Numeral('
    );
    expect(
      meaningDifference(
        translator.toMeta(wrapper, 'javascript'),
        translator.toMeta(written, target)
      )
    ).toBe(undefined);
  }
  expect(() =>
    translator.fromMeta(meta, 'sql', { from: 'javascript' })
  ).toThrow();
  expect(() =>
    translator.toMeta(source.replace('9007199254740991', '50'), 'javascript')
  ).toThrow();
});

it('reads decimal real syntax and f64 suffixes without losing the real type', () => {
  for (const [from, source] of [
    ['javascript', 'console.log(125.e-2 + .5 + 2.);'],
    ['typescript', 'console.log(125.e-2 + .5 + 2.);'],
    ['python', 'print(125.e-2 + .5 + 2.)'],
    ['go', 'func main(){fmt.Println(125.e-2 + .5 + 2.)}'],
    ['rust', 'fn main(){println!("{}",1.2_5_f64 + 5e-1f64 + 2f64);}'],
  ]) {
    expect(translator.translate(source, from, 'python')).toBe(
      'print(1.25 + 0.5 + 2.0)\n'
    );
  }
});

it('rounds Go hexadecimal reals once, including midpoint cases', () => {
  for (const [literal, decimal] of [
    ['0x_1.f_4p+0_4', '31.25'],
    ['0X.8P+0', '0.5'],
    ['0x1.p+2', '4.0'],
    ['0x1p-4', '0.0625'],
    ['0x1.00000000000008p0', '1.0'],
    ['0x1.0000000000000801p0', '1.0000000000000002'],
    ['0x1.00000000000018p0', '1.0000000000000004'],
    ['0x0p+4000', '0.0'],
  ]) {
    const program = `func main(){fmt.Println(${literal})}`;
    expect(translator.translate(program, 'go', 'python')).toBe(
      `print(${decimal})\n`
    );
  }
});

it('rejects malformed or overflowing Go hexadecimal reals', () => {
  for (const value of [
    '0x_1._fp0',
    '0x.p1',
    '0x.1_p2',
    '0x_1.2',
    '0x_1.2p',
    '0x1p_2',
    '0x1p1024',
    '0x1p+2_',
  ]) {
    expect(() =>
      translator.toMeta(`func main(){fmt.Println(${value})}`, 'go')
    ).toThrow();
  }
});

it('does not consume Rust member names as decimal exponents', () => {
  const tokens = tokenize('125.e2', languageSyntax('rust'));
  expect(tokens.slice(0, 3).map(({ value }) => value)).toEqual([
    '125',
    '.',
    'e2',
  ]);
});

it('uses integer(8) throughout Fortran constant arguments', () => {
  const source =
    'function echo(n) { return n; } console.log(echo(0 - 100), echo((14 * 25173 + 13849) % 65536));';
  const written = translator.translate(source, 'javascript', 'fortran');
  expect(written).toContain('echo(0_8 - 100_8)');
  expect(written).toContain('echo(mod(14_8 * 25173_8 + 13849_8, 65536_8))');
});

it('uses octal for leading-zero C family integers only', () => {
  for (const from of ['c', 'cpp', 'objc']) {
    const parse = (digits) =>
      translator.translate(
        `int main(){int x=${digits}; double y=010.5;return 0;}`,
        from,
        'python'
      );
    expect(parse('010')).toBe('x = 8\ny = 10.5\n');
    expect(parse('01777777777777777777777')).toContain('18446744073709551615');
    expect(() => parse('018')).toThrow();
    expect(() => parse('02000000000000000000000')).toThrow();
  }
});

it('reads wide integer suffixes and Kotlin array indices without narrowing values', () => {
  for (const [language, source] of [
    ['groovy', 'println(4294967296L)'],
    ['d', 'import std.stdio; void main() { writeln(4294967296L); }'],
  ]) {
    expect(translator.translate(source, language, 'python')).toBe(
      'print(4294967296)\n'
    );
  }
  const source = `fun main() {
  val a = longArrayOf(4294967296L)
  val b = LongArray(Math.toIntExact(1L)) { 0L }
  b[Math.toIntExact(0L)] = a[Math.toIntExact(0L)]
  println(b[Math.toIntExact(0L)])
}`;
  expect(translator.translate(source, 'kotlin', 'python')).toBe(
    'a = [4294967296]\nb = [0] * 1\nb[0] = a[0]\nprint(b[0])\n'
  );
});

it('qualifies wide Fortran operands and avoids the fraction intrinsic', () => {
  const source =
    'function fraction(n) { return n > 140737488355328; } console.log(fraction(4000000000000000));';
  const written = translator.translate(source, 'javascript', 'fortran');
  expect(written).toContain('fraction_(4000000000000000_8)');
  expect(written).toContain('n > 140737488355328_8');
  expect(
    meaningDifference(
      translator.toMeta(source, 'javascript'),
      translator.toMeta(written, 'fortran')
    )
  ).toBe(undefined);
});
