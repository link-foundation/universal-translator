import runtime from '../../../data/runtime/runtime-operations.json' with { type: 'json' };

// The four sources call native conversion routines. The readers recognize
// these adapters only after comparing their complete definitions.
function radixTask(task, kind, name) {
  for (const language of ['javascript', 'python', 'go', 'rust']) {
    const comment = language === 'python' ? '#' : '//';
    const body = runtime[language][kind].replaceAll('@NAME@', name);
    task[language] =
      `${comment} Universal Translator integer radix operation: ${name}\n${body}\n\n${task[language]}`;
  }
  task.goImports = ['strconv'];
  return task;
}

const rows = [
  ['12345', 10, 12345],
  ['-42', 10, -42],
  ['+00017', 10, 17],
  ['101110', 2, 46],
  ['1234', 8, 668],
  ['FaCe', 16, 64206],
  ['i0', 19, 342],
  ['Zz', 36, 1295],
  ['0XFE', 0, 254],
  ['-0b1011', 0, -11],
  ['+0O77', 0, 63],
  ['010', 0, 10],
  ['-0', 0, 0],
  ['1fffffffffffff', 16, 9007199254740991],
  ['20000000000000', 16, 0],
  ['1f?', 16, 0],
  ['0x+1', 0, 0],
  ['1_0', 10, 0],
  ['2', 2, 0],
  ['0x', 0, 0],
  ['+', 10, 0],
  ['11', 1, 0],
  ['10', 37, 0],
  ['１２', 10, 0],
];
export const radixInput = radixTask(
  {
    pageid: 2221,
    revision: 420508,
    name: 'numeral',
    inputs: rows.map(([digits, base]) => [digits, base]),
    expected: rows.map(([, , n]) => n),
    javascript: `function numeral(digits, base) {
  return ut_parse_integer_radix(digits, base);
}`,
    python: `def numeral(text, radix):
    number = ut_parse_integer_radix(text, radix)
    return number`,
    go: `func numeral(digits string, radix int) int {
    return ut_parse_integer_radix(digits, radix)
}`,
    rust: `fn numeral(input: &str, base: i64) -> i64 {
    let n = ut_parse_integer_radix(input, base);
    return n;
}`,
  },
  'ParseIntegerRadix',
  'ut_parse_integer_radix'
);

const bases = [2, 8, 10, 16];
const samples = Array.from({ length: 18 }, (_, n) => n);
samples.push(-255, 511, 65535);
export const radixOutput = radixTask(
  {
    pageid: 1658,
    revision: 414901,
    name: 'representations',
    inputs: samples.map((value) => [value]),
    expected: samples.map((value) =>
      bases.map((radix) => value.toString(radix)).join(' ')
    ),
    javascript: `function representations(n) {
  const binary = ut_format_integer_radix(n, 2);
  const octal = ut_format_integer_radix(n, 8);
  const decimal = ut_format_integer_radix(n, 10);
  const hex = ut_format_integer_radix(n, 16);
  return \`\${binary} \${octal} \${decimal} \${hex}\`;
}`,
    python: `def representations(value):
    binary = ut_format_integer_radix(value, 2)
    octal = ut_format_integer_radix(value, 8)
    decimal = ut_format_integer_radix(value, 10)
    hexadecimal = ut_format_integer_radix(value, 16)
    return f"{binary} {octal} {decimal} {hexadecimal}"`,
    go: `func representations(number int) string {
    left := ut_format_integer_radix(number, 2) + " " + ut_format_integer_radix(number, 8)
    right := ut_format_integer_radix(number, 10) + " " + ut_format_integer_radix(number, 16)
    return left + " " + right
}`,
    rust: `fn representations(value: i64) -> String {
    let a = ut_format_integer_radix(value, 2);
    let b = ut_format_integer_radix(value, 8);
    let c = ut_format_integer_radix(value, 10);
    let d = ut_format_integer_radix(value, 16);
    return format!("{} {} {} {}", a, b, c, d);
}`,
  },
  'FormatIntegerRadix',
  'ut_format_integer_radix'
);
