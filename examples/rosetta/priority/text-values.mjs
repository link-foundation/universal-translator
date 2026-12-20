import { withText } from './strings.mjs';

const samples = ['', 'Hello', '🍏 and 🍊', '  ', 'λ', 'a!'];
const inputs = samples.map((s) => [s]);

const append = withText({
  pageid: 9740,
  revision: 420026,
  name: 'appendmark',
  inputs,
  expected: samples.map((s) => `${s}!`),
  javascript: `function appendmark(text) {
  let message = text;
  message += "!";
  return message;
}`,
  python: `def appendmark(text):
    message = text
    message += "!"
    return message`,
  go: `func appendmark(text string) string {
    message := text
    message += "!"
    return message
}`,
  rust: `fn appendmark(text: &str) -> String {
    let mut message = ut_scalar_slice(text, 0, ut_scalar_length(text));
    message.push_str("!");
    return message;
}`,
});

// JavaScript, Python and Go strings have immutable value semantics.
// Rebuild the contents explicitly. Rust copies the borrowed text into
// a separate owned buffer, which can later be modified independently.
const copy = withText({
  pageid: 423,
  revision: 418049,
  name: 'duplicate',
  inputs,
  expected: samples,
  javascript: `function duplicate(text) {
  let result = "";
  for (let i = 0; i < ut_scalar_length(text); i++) {
    result += ut_scalar_at(text, i);
  }
  return result;
}`,
  python: `def duplicate(text):
    result = ""
    pos = 0
    while pos < ut_scalar_length(text):
        result += ut_scalar_at(text, pos)
        pos += 1
    return result`,
  go: `func duplicate(text string) string {
    limit := ut_scalar_length(text)
    return ut_scalar_slice(text, 0, limit)
}`,
  rust: `fn duplicate(text: &str) -> String {
    let mut result = String::new();
    result.push_str(text);
    return result;
}`,
});

const empty = withText({
  pageid: 7375,
  revision: 418055,
  name: ['empty', 'nonempty'],
  inputs,
  predicates: true,
  expected: samples.flatMap((s) => [Number(s === ''), Number(s !== '')]),
  javascript: `function empty(text) {
  const blank = "";
  return ut_scalar_compare(text, blank) === 0;
}

function nonempty(text) {
  return ut_scalar_length(text) > 0;
}`,
  python: `def empty(text):
    blank = ""
    return text == blank

def nonempty(text):
    return text != ""`,
  go: `func empty(text string) bool {
    blank := ""
    return text == blank
}

func nonempty(text string) bool {
    return ut_scalar_length(text) != 0
}`,
  rust: `fn empty(text: &str) -> bool {
    let blank = String::new();
    return ut_scalar_compare(text, &blank) == 0;
}

fn nonempty(text: &str) -> bool {
    return ut_scalar_length(text) > 0;
}`,
});

// Preserve leading zeroes for decimal strings, including arbitrarily
// long runs of nines. The oracle uses exact integer arithmetic.
const decimals = [
  '0',
  '9',
  '99',
  '88',
  '101',
  '000',
  '009',
  '0999',
  '100009099',
  '9'.repeat(30),
];
const increment = withText({
  pageid: 424,
  revision: 418876,
  name: 'increment',
  inputs: decimals.map((value) => [value]),
  expected: decimals.map((value) =>
    (BigInt(value) + 1n).toString().padStart(value.length, '0')
  ),
  javascript: `function increment(text) {
  const digits = "0123456789";
  let end = ut_scalar_length(text);
  let zeroes = "";
  while (end > 0 && ut_scalar_compare(ut_scalar_at(text, end - 1), "9") === 0) {
    zeroes += "0";
    end--;
  }
  let answer = "";
  if (end === 0) {
    answer += "1";
  } else {
    answer += ut_scalar_slice(text, 0, end - 1);
    let digit = 0;
    while (ut_scalar_compare(ut_scalar_at(digits, digit), ut_scalar_at(text, end - 1)) !== 0) {
      digit++;
    }
    answer += ut_scalar_at(digits, digit + 1);
  }
  answer += zeroes;
  return answer;
}`,
  python: `def increment(text):
    nextdigits = "123456789"
    size = ut_scalar_length(text)
    change = -1
    for i in range(size):
        if ut_scalar_at(text, i) != "9":
            change = i
    result = ""
    if change < 0:
        result += "1"
    else:
        result += ut_scalar_slice(text, 0, change)
        for digit in range(9):
            if ut_scalar_at("012345678", digit) == ut_scalar_at(text, change):
                result += ut_scalar_at(nextdigits, digit)
    for j in range(change + 1, size):
        result += "0"
    return result`,
  go: `func increment(text string) string {
    digits := "0123456789"
    n := ut_scalar_length(text)
    pos := n - 1
    for pos >= 0 && ut_scalar_at(text, pos) == "9" {
        pos--
    }
    result := ""
    if pos < 0 {
        result += "1"
    } else {
        result += ut_scalar_slice(text, 0, pos)
        digit := 0
        for ut_scalar_at(digits, digit) != ut_scalar_at(text, pos) {
            digit++
        }
        result += ut_scalar_at(digits, digit + 1)
    }
    for k := pos + 1; k < n; k++ {
        result += "0"
    }
    return result
}`,
  rust: `fn increment(text: &str) -> String {
    let digits = "123456789";
    let n = ut_scalar_length(text);
    let mut pos = n;
    while pos > 0 && ut_scalar_at(text, pos - 1) == "9" {
        pos -= 1;
    }
    let mut result = String::new();
    if pos == 0 {
        result.push_str("1");
    } else {
        result.push_str(&ut_scalar_slice(text, 0, pos - 1));
        let c = ut_scalar_at(text, pos - 1);
        for d in 0..9 {
            if ut_scalar_at("012345678", d) == c {
                result.push_str(&ut_scalar_at(digits, d));
            }
        }
    }
    for i in pos..n {
        result.push_str("0");
    }
    return result;
}`,
});

const lower = 'abcdefghijklmnopqrstuvwxyz';
const upper = lower.toUpperCase();
const sentences = [
  'The quick brown fox jumps over the lazy dog',
  'The quick brown fox jumped over the lazy dog',
  'Sphinx of black quartz, judge my vow.',
  'A'.repeat(26),
  upper,
  lower.slice(1),
  '',
  `😀${lower}`,
];
const pangram = withText({
  pageid: 3160,
  revision: 419980,
  name: 'pangram',
  predicates: true,
  inputs: sentences.map((s) => [s]),
  expected: sentences.map((s) =>
    Number(new Set(s.replace(/[^A-Za-z]/g, '').toLowerCase()).size === 26)
  ),
  javascript: `function pangram(text) {
  const lower = "${lower}";
  const upper = "${upper}";
  const n = ut_scalar_length(text);
  for (let k = 0; k < 26; k++) {
    let pos = 0;
    while (pos < n && ut_scalar_compare(ut_scalar_at(text, pos), ut_scalar_at(lower, k)) !== 0 && ut_scalar_compare(ut_scalar_at(text, pos), ut_scalar_at(upper, k)) !== 0) {
      pos++;
    }
    if (pos === n) {
      return false;
    }
  }
  return true;
}`,
  python: `def pangram(text):
    lower = "${lower}"
    upper = "${upper}"
    seen = [0] * 26
    for i in range(ut_scalar_length(text)):
        ch = ut_scalar_at(text, i)
        for k in range(26):
            if ch == ut_scalar_at(lower, k) or ch == ut_scalar_at(upper, k):
                seen[k] = 1
    for j in range(26):
        if seen[j] == 0:
            return False
    return True`,
  go: `func pangram(text string) bool {
    lower := "${lower}"
    upper := "${upper}"
    for i := 0; i < 26; i++ {
        first := ut_scalar_at(lower, i)
        second := ut_scalar_at(upper, i)
        found := 0
        for j := 0; j < ut_scalar_length(text); j++ {
            ch := ut_scalar_at(text, j)
            if ch == first || ch == second {
                found = 1
            }
        }
        if found == 0 {
            return false
        }
    }
    return true
}`,
  rust: `fn pangram(text: &str) -> bool {
    let lower = "${lower}";
    let upper = "${upper}";
    let mut remaining = 26;
    let mut seen = vec![0; 26];
    let size = ut_scalar_length(text);
    for i in 0..size {
        let c = ut_scalar_at(text, i);
        for j in 0..26 {
            if seen[j as usize] == 0 && (ut_scalar_at(lower, j) == c || ut_scalar_at(upper, j) == c) {
                remaining -= 1;
                seen[j as usize] = 1;
            }
        }
    }
    return remaining == 0;
}`,
});

// Preserve all ten 40-column input lines, including three blank rows.
const lines = [
  '  ---------- Ice and Fire ------------',
  '',
  '  fire, in end will world the say Some',
  '  ice. in say Some',
  "  desire of tasted I've what From",
  '  fire. favor who those with hold I',
  '',
  '  ... elided paragraph last ...',
  '',
  '  Frost Robert -----------------------',
].map((s) => s.padEnd(40));
lines.push('Hey you, Bub! ', 'a   b 🍎🍏', '');
const backwards = withText({
  pageid: 10065,
  revision: 419103,
  name: 'backwards',
  inputs: lines.map((s) => [s]),
  expected: lines.map((s) => s.trim().split(/ +/).reverse().join(' ')),
  javascript: `function backwards(text) {
  let result = "";
  let pos = ut_scalar_length(text);
  while (pos > 0) {
    while (pos > 0 && ut_scalar_compare(ut_scalar_at(text, pos - 1), " ") === 0) {
      pos--;
    }
    const end = pos;
    while (pos > 0 && ut_scalar_compare(ut_scalar_at(text, pos - 1), " ") !== 0) {
      pos--;
    }
    if (pos < end) {
      if (ut_scalar_length(result) > 0) {
        result += " ";
      }
      result += ut_scalar_slice(text, pos, end);
    }
  }
  return result;
}`,
  python: `def backwards(text):
    result = ""
    pos = ut_scalar_length(text)
    end = pos
    while pos > 0:
        pos -= 1
        if ut_scalar_at(text, pos) == " ":
            if pos + 1 < end:
                if result != "":
                    result += " "
                result += ut_scalar_slice(text, pos + 1, end)
            end = pos
    if end > 0:
        if result != "":
            result += " "
        result += ut_scalar_slice(text, 0, end)
    return result`,
  go: `func backwards(text string) string {
    end := ut_scalar_length(text)
    output := ""
    for i := end - 1; i >= -1; i-- {
        if i < 0 || ut_scalar_at(text, i) == " " {
            if end > i + 1 {
                if output != "" {
                    output += " "
                }
                output += ut_scalar_slice(text, i + 1, end)
            }
            end = i
        }
    }
    return output
}`,
  rust: `fn backwards(text: &str) -> String {
    let mut result = String::new();
    let mut stop = ut_scalar_length(text);
    while stop > 0 {
        if ut_scalar_at(text, stop - 1) == " " {
            stop -= 1;
        } else {
            let mut start = stop - 1;
            while start > 0 && ut_scalar_at(text, start - 1) != " " {
                start -= 1;
            }
            if ut_scalar_length(&result) > 0 {
                result.push_str(" ");
            }
            result.push_str(&ut_scalar_slice(text, start, stop));
            stop = start;
        }
    }
    return result;
}`,
});
export const textValues = [append, copy, empty, increment, pangram, backwards];
