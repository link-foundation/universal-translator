import runtime from '../../data/runtime/runtime-operations.json' with { type: 'json' };
import { meaningDifference } from '../src/meta/tree.js';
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

it('rejects invalid digits, separators, prefixes and inexact integers', () => {
  for (const [language, source] of [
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
    'ada',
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
  ]) {
    const written = translator.fromMeta(meta, target, { from: 'javascript' });
    expect(meaningDifference(meta, translator.toMeta(written, target))).toBe(
      undefined
    );
  }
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
