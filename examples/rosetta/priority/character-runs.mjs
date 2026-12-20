import { withText } from './strings.mjs';
import { decimal } from './word-lists.mjs';

const messages = [
  '',
  '"If I were two-faced, would I be wearing this one?" --- Abraham Lincoln ',
  `..${'1'.repeat(63)}7777888`,
  "I never give 'em hell, I just tell the truth, and they think it's hell. ",
  `${' '.repeat(52)}--- Harry S Truman  `,
];
const brackets = (text) => `<<<${text}>>> ${[...text].length}`;

// Both tasks use the same inputs and output conventions. Squeezing only
// removes repeats of the target. Collapsing shortens all character runs.
function runCases(selective) {
  const name = selective ? 'squeeze' : 'collapse';
  const inputs = selective
    ? [
        [messages[0], ' '],
        [messages[1], '-'],
        [messages[2], '7'],
        [messages[3], '.'],
        [messages[4], ' '],
        [messages[4], '-'],
        [messages[4], 'r'],
      ]
    : messages.map((s) => [s]);
  return {
    pageid: selective ? 12643 : 12639,
    revision: selective ? 418373 : 417239,
    name,
    inputs,
    expected: inputs.map(([text, target]) => {
      const after = text.replace(/(.)\1+/gu, (run, c) =>
        !selective || c === target ? c : run
      );
      return `${selective ? `<<<${target}>>> ` : ''}${brackets(text)} ${brackets(after)}`;
    }),
  };
}
function runs(selective) {
  const cases = runCases(selective);
  const { name } = cases;
  return withText({
    ...cases,
    javascript: `${decimal.javascript}

function ${name}(text${selective ? ', target' : ''}) {
  const n = ut_scalar_length(text);
  let result = "";
  for (let i = 0; i < n; i++) {
    const c = ut_scalar_at(text, i);
    if (i === 0 || ${selective ? 'ut_scalar_compare(c, target) !== 0 || ' : ''}ut_scalar_compare(c, ut_scalar_at(text, i - 1)) !== 0) {
      result += c;
    }
  }
  let line = "<<<";
  ${selective ? 'line += target;\n  line += ">>> <<<";\n  ' : ''}line += text;
  line += ">>> ";
  line += decimal(n);
  line += " <<<";
  line += result;
  line += ">>> ";
  line += decimal(ut_scalar_length(result));
  return line;
}`,
    python: `${decimal.python}

def ${name}(text${selective ? ', target' : ''}):
    size = ut_scalar_length(text)
    result = ""
    pos = 0
    while pos < size:
        c = ut_scalar_at(text, pos)
        result += c
        pos += 1
        while pos < size and ${selective ? 'c == target and ' : ''}ut_scalar_at(text, pos) == c:
            pos += 1
    line = "<<<"
    ${selective ? 'line += target\n    line += ">>> <<<"\n    ' : ''}line += text
    line += ">>> "
    line += decimal(size)
    line += " <<<"
    line += result
    line += ">>> "
    line += decimal(ut_scalar_length(result))
    return line`,
    go: `${decimal.go}

func ${name}(text string${selective ? ', target string' : ''}) string {
    n := ut_scalar_length(text)
    last := ""
    result := ""
    for i := 0; i < n; i++ {
        letter := ut_scalar_at(text, i)
        if letter != last${selective ? ' || letter != target' : ''} {
            result += letter
        }
        last = letter
    }
    output := "<<<"
    ${selective ? 'output += target\n    output += ">>> <<<"\n    ' : ''}output += text
    output += ">>> "
    output += decimal(n)
    output += " <<<"
    output += result
    output += ">>> "
    output += decimal(ut_scalar_length(result))
    return output
}`,
    rust: `${decimal.rust}

fn ${name}(text: &str${selective ? ', target: &str' : ''}) -> String {
    let n = ut_scalar_length(text);
    let mut line = String::new();
    line.push_str("<<<");
    ${selective ? 'line.push_str(target);\n    line.push_str(">>> <<<");\n    ' : ''}line.push_str(text);
    line.push_str(">>> ");
    line.push_str(&decimal(n));
    line.push_str(" <<<");
    let mut kept = 0;
    for i in 0..n {
        let c = ut_scalar_at(text, i);
        if i + 1 == n || ${selective ? 'ut_scalar_compare(&c, target) != 0 || ' : ''}c != ut_scalar_at(text, i + 1) {
            line.push_str(&c);
            kept += 1;
        }
    }
    line.push_str(">>> ");
    line.push_str(&decimal(kept));
    return line;
}`,
  });
}

// Table of all printable ASCII characters from space through tilde. This
// is the character domain of the code and hexadecimal reporting examples.
const ascii = JSON.stringify(
  Array.from({ length: 95 }, (_, i) => String.fromCodePoint(i + 32)).join('')
);
const codes = withText({
  pageid: 1454,
  revision: 419019,
  name: 'convert',
  inputs: [
    ['a', 97],
    ['A', 122],
    [' ', 48],
    ['~', 33],
    ['0', 65],
  ],
  expected: ['97 a', '65 z', '32 0', '126 !', '48 A'],
  javascript: `function convert(letter, code) {
  const table = ${ascii};
  let value = 32;
  while (value < 127 && ut_scalar_compare(ut_scalar_at(table, value - 32), letter) !== 0) {
    value++;
  }
  const symbol = ut_scalar_at(table, code - 32);
  return \`\${value} \${symbol}\`;
}`,
  python: `def convert(letter, code):
    table = ${ascii}
    value = 0
    for i in range(95):
        if ut_scalar_at(table, i) == letter:
            value = i + 32
    symbol = ut_scalar_at(table, code - 32)
    return f"{value} {symbol}"`,
  go: `func convert(letter string, code int) string {
    table := ${ascii}
    pos := 0
    for pos < 95 && ut_scalar_at(table, pos) != letter {
        pos++
    }
    value := pos + 32
    symbol := ut_scalar_at(table, code - 32)
    return fmt.Sprintf("%v %v", value, symbol)
}`,
  rust: `fn convert(letter: &str, code: i64) -> String {
    let table = ${ascii};
    let mut value = 0;
    for i in 32..127 {
        if ut_scalar_at(table, i - 32) == letter {
            value = i;
        }
    }
    let symbol = ut_scalar_at(table, code - 32);
    return format!("{} {}", value, symbol);
}`,
});

// Positions are one-based. At the first unequal character all preceding
// characters agree, so comparing against the first is sufficient.
function inspectionCases(unique) {
  const values = unique
    ? [
        '',
        '.',
        'abcABC',
        'XYZ ZYX',
        '1234567890ABCDEFGHIJKLMN0PQRSTUVWXYZ',
        'abca',
        'a a',
        '~~',
      ]
    : ['', '   ', '2', '333', '.55', 'tttTTT', '4444 444k', '~~!'];
  return {
    inputs: values.map((s) => [s]),
    expected: values.map((s) => {
      const i = [...s].findIndex((c, k) =>
        unique ? s.indexOf(c) < k : c !== s[0]
      );
      const intro = brackets(s);
      if (i < 0) {
        return `${intro} ${unique ? 'unique' : 'same'}`;
      }
      const ch = s[i];
      const problem = unique ? 'duplicate' : 'different';
      const first = unique ? `${s.indexOf(ch) + 1} and ` : '';
      return `${intro} ${problem} <${ch}> at ${first}${i + 1} 0x${ch.codePointAt(0).toString(16).toUpperCase()}`;
    }),
  };
}
function inspect(unique) {
  const name = unique ? 'distinct' : 'uniform';
  const success = unique ? 'unique' : 'same';
  const problem = unique ? 'duplicate' : 'different';
  return withText({
    pageid: unique ? 12615 : 12617,
    revision: unique ? 417238 : 417237,
    name,
    ...inspectionCases(unique),
    javascript: `${decimal.javascript}

function ${name}(text) {
  const table = ${ascii};
  const hex = "0123456789ABCDEF";
  const n = ut_scalar_length(text);
  let result = "<<<";
  result += text;
  result += ">>> ";
  result += decimal(n);
  for (let i = 1; i < n; i++) {
    const ch = ut_scalar_at(text, i);
    ${unique ? 'let j = 0;\n    while (j < i && ut_scalar_compare(ch, ut_scalar_at(text, j)) !== 0) {\n      j++;\n    }\n    if (j < i)' : 'if (ut_scalar_compare(ch, ut_scalar_at(text, i - 1)) !== 0)'} {
      result += " ${problem} <";
      result += ch;
      result += "> at ";
      ${unique ? 'result += decimal(j + 1);\n      result += " and ";\n      ' : ''}result += decimal(i + 1);
      let code = 32;
      while (code < 127 && ut_scalar_compare(ut_scalar_at(table, code - 32), ch) !== 0) {
        code++;
      }
      result += " 0x";
      result += ut_scalar_at(hex, Math.floor(code / 16));
      result += ut_scalar_at(hex, code % 16);
      return result;
    }
  }
  result += " ${success}";
  return result;
}`,
    python: `${decimal.python}

def ${name}(text):
    table = ${ascii}
    digits = "0123456789ABCDEF"
    size = ut_scalar_length(text)
    line = "<<<"
    line += text
    line += ">>> "
    line += decimal(size)
    for i in range(1, size):
        c = ut_scalar_at(text, i)
        ${unique ? 'first = 0\n        while ut_scalar_at(text, first) != c:\n            first += 1\n        if first < i' : 'if c != ut_scalar_at(text, 0)'}:
            line += " ${problem} <"
            line += c
            line += "> at "
            ${unique ? 'line += decimal(first + 1)\n            line += " and "\n            ' : ''}line += decimal(i + 1)
            line += " 0x"
            for k in range(32, 127):
                if ut_scalar_at(table, k - 32) == c:
                    line += ut_scalar_at(digits, k // 16)
                    line += ut_scalar_at(digits, k % 16)
            return line
    line += " ${success}"
    return line`,
    go: `${decimal.go}

func ${name}(text string) string {
    table := ${ascii}
    digits := "0123456789ABCDEF"
    n := ut_scalar_length(text)
    result := "<<<"
    result += text
    result += ">>> "
    result += decimal(n)
    for i := 1; i < n; i++ {
        letter := ut_scalar_at(text, i)
        ${unique ? 'prior := 0\n        for prior < i && letter != ut_scalar_at(text, prior) {\n            prior++\n        }\n        if prior < i' : 'if letter != ut_scalar_at(text, i - 1)'} {
            result += " ${problem} <"
            result += letter
            result += "> at "
            ${unique ? 'result += decimal(prior + 1)\n            result += " and "\n            ' : ''}result += decimal(i + 1)
            code := 32
            for code < 127 && ut_scalar_at(table, code - 32) != letter {
                code++
            }
            result += " 0x"
            result += ut_scalar_at(digits, code / 16)
            result += ut_scalar_at(digits, code % 16)
            return result
        }
    }
    result += " ${success}"
    return result
}`,
    rust: `${decimal.rust}

fn ${name}(text: &str) -> String {
    let table = ${ascii};
    let digits = "0123456789ABCDEF";
    let size = ut_scalar_length(text);
    let mut line = String::new();
    line.push_str("<<<");
    line.push_str(text);
    line.push_str(">>> ");
    line.push_str(&decimal(size));
    for i in 1..size {
        let c = ut_scalar_at(text, i);
        ${unique ? 'let mut first = 0;\n        while ut_scalar_at(text, first) != c {\n            first += 1;\n        }\n        if first < i' : 'if c != ut_scalar_at(text, 0)'} {
            line.push_str(" ${problem} <");
            line.push_str(&c);
            line.push_str("> at ");
            ${unique ? 'line.push_str(&decimal(first + 1));\n            line.push_str(" and ");\n            ' : ''}line.push_str(&decimal(i + 1));
            line.push_str(" 0x");
            for k in 32..127 {
                if c == ut_scalar_at(table, k - 32) {
                    line.push_str(&ut_scalar_at(digits, k / 16));
                    line.push_str(&ut_scalar_at(digits, k % 16));
                }
            }
            return line;
        }
    }
    line.push_str(" ${success}");
    return line;
}`,
  });
}
export const characterRuns = [
  runs(false),
  runs(true),
  codes,
  inspect(true),
  inspect(false),
];
