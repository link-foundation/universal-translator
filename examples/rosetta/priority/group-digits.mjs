import { withText } from './strings.mjs';

// Options use a one-based start and an explicit flag for the default
// parameter set. The 65 fractional digits of pi form 13 full groups.
const defaults = [
  '"-in Aus$+1411.8millions"',
  '===US$0017440 millions=== (in 2000 dollars)',
  '123.e8000 is pretty big.',
  'The land area of the earth is  57268900(29% of the surface) square miles.',
  "Ain't no numbers in this here words, nohow, no way, Jose.",
  'James was never known as  0000000007',
  'Arthur Eddington wrote: I believe there are 15747724136275002577605653961181555468044717914527116709366231425076185631031296 protons in the universe.',
  '   $-140000±100  millions.',
  '6/9/1946 was a good year for some.',
  '0000000005714.882',
  '1247e12',
  '57256.1D-4',
  '4444^60',
  '7500∙10**35',
  '8500x10**35',
  '9500↑35',
  '+55000↑3',
  '1000**100',
  '2048²',
  '10000pow(pi)',
  '9.7e+12000',
  '--+10000.22e12345',
  '',
];
const rows = [
  [
    'pi=3.14159265358979323846264338327950288419716939937510582097494459231',
    0,
    6,
    5,
    ' ',
  ],
  [
    'The author has two Z$100000000000000 Zimbabwe notes (100 trillion).',
    0,
    1,
    3,
    '.',
  ],
  ...defaults.map((text) => [text, 1, 0, 0, '']),
  ['X1234 Y001234567', 0, 7, 2, ' : '],
  ['123456', 0, 1, 0, '.'],
  ['123456', 0, 0, 2, '.'],
  ['123456', 0, 20, 2, '.'],
];
const grouping = withText({
  pageid: 10079,
  revision: 420437,
  name: 'group_digits',
  inputs: rows,
  expected: rows.map(([text, standard, start, width, sep]) => {
    const index = standard ? 0 : start - 1;
    const period = standard ? 3 : width;
    if (index < 0 || period < 1) {
      return text;
    }
    return (
      text.slice(0, index) +
      text
        .slice(index)
        .replace(/[0-9]+/, (s) =>
          s.replace(/[1-9][0-9]*/, (v) =>
            v.replace(
              new RegExp(`\\B(?=(?:[0-9]{${period}})+$)`, 'g'),
              standard ? ',' : sep
            )
          )
        )
    );
  }),
  javascript: `function is_digit(c) {
  return ut_scalar_compare(c, "0") >= 0 && ut_scalar_compare(c, "9") <= 0;
}

function group_digits(text, standard, start, width, sep) {
  if (standard === 1) {
    start = 1;
    width = 3;
    sep = ",";
  }
  const n = ut_scalar_length(text);
  if (start < 1 || width < 1 || start > n) {
    return text;
  }
  let first = start - 1;
  while (first < n && !is_digit(ut_scalar_at(text, first))) {
    first++;
  }
  while (first < n && ut_scalar_compare(ut_scalar_at(text, first), "0") === 0) {
    first++;
  }
  let end = first;
  while (end < n && is_digit(ut_scalar_at(text, end))) {
    end++;
  }
  let output = ut_scalar_slice(text, 0, first);
  for (let i = first; i < end; i++) {
    if (i > first && (end - i) % width === 0) {
      output += sep;
    }
    output += ut_scalar_at(text, i);
  }
  output += ut_scalar_slice(text, end, n);
  return output;
}`,
  python: `def is_digit(c):
    return ut_scalar_compare(c, "0") >= 0 and ut_scalar_compare(c, "9") <= 0

def group_digits(text, standard, start, width, sep):
    if standard == 1:
        start = 1
        width = 3
        sep = ","
    n = ut_scalar_length(text)
    if start <= 0 or width <= 0 or start > n:
        return text
    i = start - 1
    while i < n and not is_digit(ut_scalar_at(text, i)):
        i += 1
    while i < n and ut_scalar_compare(ut_scalar_at(text, i), "0") == 0:
        i += 1
    end = i
    while end < n and is_digit(ut_scalar_at(text, end)):
        end += 1
    tail = ut_scalar_slice(text, end, n)
    while end - i > width:
        tail = sep + ut_scalar_slice(text, end - width, end) + tail
        end -= width
    return ut_scalar_slice(text, 0, end) + tail`,
  go: `func is_digit(c string) bool {
    return ut_scalar_compare(c, "0") >= 0 && ut_scalar_compare(c, "9") <= 0
}

func group_digits(text string, standard int, start int, width int, sep string) string {
    if standard == 1 {
        return group_digits(text, 0, 1, 3, ",")
    }
    n := ut_scalar_length(text)
    if start < 1 || start > n || width <= 0 {
        return text
    }
    left := start - 1
    for left < n && !is_digit(ut_scalar_at(text, left)) {
        left++
    }
    right := left
    for right < n && is_digit(ut_scalar_at(text, right)) {
        right++
    }
    for left < right && ut_scalar_compare(ut_scalar_at(text, left), "0") == 0 {
        left++
    }
    cut := left + (right - left) % width
    if cut == left && left < right {
        cut += width
    }
    out := ut_scalar_slice(text, 0, cut)
    for cut < right {
        out += sep
        out += ut_scalar_slice(text, cut, cut + width)
        cut += width
    }
    out += ut_scalar_slice(text, right, n)
    return out
}`,
  rust: `fn is_digit(c: &str) -> bool {
    return ut_scalar_compare(c, "0") >= 0 && ut_scalar_compare(c, "9") <= 0;
}

fn group_digits(text: &str, standard: i64, start: i64, width: i64, sep: &str) -> String {
    if standard == 1 {
        return group_digits(text, 0, 1, 3, ",");
    }
    let n = ut_scalar_length(text);
    if start < 1 || width < 1 || start > n {
        return String::from(text);
    }
    let mut pos = start - 1;
    while pos < n && !is_digit(&ut_scalar_at(text, pos)) {
        pos += 1;
    }
    let mut first = pos;
    while pos < n && is_digit(&ut_scalar_at(text, pos)) {
        if pos == first && ut_scalar_compare(&ut_scalar_at(text, pos), "0") == 0 {
            first += 1;
        }
        pos += 1;
    }
    let mut output = ut_scalar_slice(text, 0, first);
    let mut i = first;
    while i < pos {
        output.push_str(&ut_scalar_at(text, i));
        i += 1;
        if i < pos && (pos - i) % width == 0 {
            output.push_str(sep);
        }
    }
    output.push_str(&ut_scalar_slice(text, pos, n));
    return output;
}`,
});
export const groupDigits = [grouping];
