import { withText } from './strings.mjs';
import { decimal } from './word-lists.mjs';

const sentences = [
  'hi there, how are you today?',
  "I'd like to present to you the washing machine 9001.",
  'You have been nominated to win one of these!',
  "Just make sure you don't break it",
];
const classify = withText({
  pageid: 13967,
  revision: 418450,
  name: 'classify',
  inputs: [
    ...sentences,
    sentences.join(' '),
    '   Why?  Yes!  ',
    'Ok. Fine',
    '🍏!',
  ].map((s) => [s]),
  expected: ['Q', 'S', 'E', 'N', 'QSEN', 'QE', 'SN', 'E'],
  javascript: `function classify(text) {
  let output = "";
  let pending = 0;
  for (let i = 0; i < ut_scalar_length(text); i++) {
    const ch = ut_scalar_at(text, i);
    if (ut_scalar_compare(ch, "!") === 0) {
      output += "E";
      pending = 0;
    } else if (ut_scalar_compare(ch, "?") === 0) {
      output += "Q";
      pending = 0;
    } else if (ut_scalar_compare(ch, ".") === 0) {
      output += "S";
      pending = 0;
    } else if (ut_scalar_compare(ch, " ") !== 0) {
      pending = 1;
    }
  }
  if (pending === 1) {
    output += "N";
  }
  return output;
}`,
  python: `def classify(text):
    result = ""
    pos = 0
    size = ut_scalar_length(text)
    while pos < size:
        while pos < size and ut_scalar_at(text, pos) == " ":
            pos += 1
        if pos < size:
            ch = ut_scalar_at(text, pos)
            while pos < size and ch != "!" and ch != "?" and ch != ".":
                pos += 1
                ch = ut_scalar_at(text, pos)
            if ch == "!":
                result += "E"
            elif ch == "?":
                result += "Q"
            elif ch == ".":
                result += "S"
            else:
                result += "N"
            pos += 1
    return result`,
  go: `func classify(text string) string {
    result := ""
    start := 0
    n := ut_scalar_length(text)
    for i := 0; i < n; i++ {
        c := ut_scalar_at(text, i)
        if c == "?" {
            result += "Q"
            start = i + 1
        } else if c == "." {
            result += "S"
            start = i + 1
        } else if c == "!" {
            result += "E"
            start = i + 1
        }
    }
    for start < n && ut_scalar_at(text, start) == " " {
        start++
    }
    if start < n {
        result += "N"
    }
    return result
}`,
  rust: `fn classify(text: &str) -> String {
    let n = ut_scalar_length(text);
    let mut result = String::new();
    let mut pending = 0;
    for i in 0..n {
        let c = ut_scalar_at(text, i);
        if c != " " {
            pending = 1;
        }
        for j in 0..3 {
            if c == ut_scalar_at("!?.", j) {
                result.push_str(&ut_scalar_at("EQS", j));
                pending = 0;
            }
        }
    }
    if pending == 1 {
        result.push_str("N");
    }
    return result;
}`,
});

// Compare the compressed text to an independent oracle before checking
// decompression. No program receives the reference encoding as an input.
const examples = [
  [
    'WWWWWWWWWWWWBWWWWWWWWWWWWBBBWWWWWWWWWWWWWWWWWWWWWWWWBWWWWWWWWWWWWWW',
    '12W1B12W3B24W1B14W',
  ],
  ['', ''],
  ['A', '1A'],
  ['AABBBA', '2A3B1A'],
  ['ABAB', '1A1B1A1B'],
  ['Z'.repeat(100), '100Z'],
];
const runs = withText({
  pageid: 1990,
  revision: 419973,
  name: ['pack', 'roundtrip'],
  inputs: examples.map(([s]) => [s]),
  expected: examples.flatMap(([s, packed]) => [packed, s]),
  javascript: `${decimal.javascript}

function pack(text) {
  let result = "";
  let start = 0;
  const n = ut_scalar_length(text);
  while (start < n) {
    const letter = ut_scalar_at(text, start);
    let end = start + 1;
    while (end < n && ut_scalar_compare(ut_scalar_at(text, end), letter) === 0) {
      end++;
    }
    result += decimal(end - start);
    result += letter;
    start = end;
  }
  return result;
}

function unpack(text) {
  let result = "";
  let count = 0;
  for (let i = 0; i < ut_scalar_length(text); i++) {
    const c = ut_scalar_at(text, i);
    let d = 0;
    while (d < 10 && ut_scalar_compare(ut_scalar_at("0123456789", d), c) !== 0) {
      d++;
    }
    if (d < 10) {
      count = count * 10 + d;
    } else {
      while (count > 0) {
        result += c;
        count--;
      }
    }
  }
  return result;
}

function roundtrip(text) {
  return unpack(pack(text));
}`,
  python: `${decimal.python}

def pack(text):
    size = ut_scalar_length(text)
    result = ""
    count = 0
    for i in range(size):
        count += 1
        if i + 1 == size or ut_scalar_at(text, i) != ut_scalar_at(text, i + 1):
            result += decimal(count)
            result += ut_scalar_at(text, i)
            count = 0
    return result

def unpack(text):
    result = ""
    count = 0
    for i in range(ut_scalar_length(text)):
        c = ut_scalar_at(text, i)
        if c >= "A" and c <= "Z":
            for j in range(count):
                result += c
            count = 0
        else:
            for digit in range(10):
                if c == ut_scalar_at("0123456789", digit):
                    count = count * 10 + digit
    return result

def roundtrip(text):
    return unpack(pack(text))`,
  go: `${decimal.go}

func pack(text string) string {
    n := ut_scalar_length(text)
    answer := ""
    start := 0
    for i := 1; i <= n; i++ {
        if i == n || ut_scalar_at(text, i) != ut_scalar_at(text, start) {
            answer += decimal(i - start)
            answer += ut_scalar_at(text, start)
            start = i
        }
    }
    return answer
}

func unpack(text string) string {
    result := ""
    count := 0
    for i := 0; i < ut_scalar_length(text); i++ {
        ch := ut_scalar_at(text, i)
        pos := 0
        for pos < 10 && ut_scalar_at("0123456789", pos) != ch {
            pos++
        }
        if pos == 10 {
            for j := 0; j < count; j++ {
                result += ch
            }
            count = 0
        } else {
            count = count * 10 + pos
        }
    }
    return result
}

func roundtrip(text string) string {
    return unpack(pack(text))
}`,
  rust: `${decimal.rust}

fn pack(text: &str) -> String {
    let n = ut_scalar_length(text);
    let mut result = String::new();
    let mut pos = 0;
    while pos < n {
        let c = ut_scalar_at(text, pos);
        let begin = pos;
        while pos < n && ut_scalar_at(text, pos) == c {
            pos += 1;
        }
        result.push_str(&decimal(pos - begin));
        result.push_str(&c);
    }
    return result;
}

fn unpack(text: &str) -> String {
    let mut result = String::new();
    let n = ut_scalar_length(text);
    let mut length = 0;
    for i in 0..n {
        let c = ut_scalar_at(text, i);
        let mut digit = 10;
        for k in 0..10 {
            if ut_scalar_at("0123456789", k) == c {
                digit = k;
            }
        }
        if digit < 10 {
            length = length * 10 + digit;
        } else {
            while length > 0 {
                result.push_str(&c);
                length -= 1;
            }
        }
    }
    return result;
}

fn roundtrip(text: &str) -> String {
    return unpack(&pack(text));
}`,
});
export const textStreams = [classify, runs];
