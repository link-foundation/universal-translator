import { withText } from './strings.mjs';

const times = [
  [7259, '2 hr, 59 sec'],
  [86400, '1 d'],
  [6000000, '9 wk, 6 d, 10 hr, 40 min'],
  [1, '1 sec'],
  [60, '1 min'],
  [3600, '1 hr'],
  [604799, '6 d, 23 hr, 59 min, 59 sec'],
  [604800, '1 wk'],
  [694861, '1 wk, 1 d, 1 hr, 1 min, 1 sec'],
  [130, '2 min, 10 sec'],
];
const duration = {
  pageid: 10666,
  revision: 417212,
  name: 'duration',
  inputs: times.map(([n]) => [n]),
  expected: times.map(([, s]) => s),
  javascript: `function duration(seconds) {
  const scale = [604800, 86400, 3600, 60, 1];
  const units = ["wk", "d", "hr", "min", "sec"];
  let output = "";
  let rest = seconds;
  for (let i = 0; i < 5; i++) {
    const count = Math.floor(rest / scale[i]);
    rest = rest % scale[i];
    if (count > 0) {
      if (output !== "") {
        output += ", ";
      }
      output = \`\${output}\${count} \${units[i]}\`;
    }
  }
  return output;
}`,
  python: `def duration(seconds):
    factors = [60, 60, 24, 7]
    labels = ["sec", "min", "hr", "d", "wk"]
    values = [0] * 5
    current = seconds
    for i in range(4):
        values[i] = current % factors[i]
        current = current // factors[i]
    values[4] = current
    out = ""
    for k in range(5):
        j = 4 - k
        if values[j] != 0:
            if out != "":
                out += ", "
            out = f"{out}{values[j]} {labels[j]}"
    return out`,
  go: `func duration(seconds int) string {
    sizes := []int{604800, 86400, 3600, 60, 1}
    names := []string{"wk", "d", "hr", "min", "sec"}
    result := ""
    rest := seconds
    for i := 0; i < len(sizes); i++ {
        if rest >= sizes[i] {
            value := rest / sizes[i]
            rest -= value * sizes[i]
            if result != "" {
                result += ", "
            }
            result = fmt.Sprintf("%v%v %v", result, value, names[i])
        }
    }
    return result
}`,
  rust: `fn duration(seconds: i64) -> String {
    let amounts = vec![seconds / 604800, seconds / 86400 % 7, seconds / 3600 % 24, seconds / 60 % 60, seconds % 60];
    let units = vec![String::from("wk"), String::from("d"), String::from("hr"), String::from("min"), String::from("sec")];
    let mut result = String::new();
    let mut terms = 0;
    for i in 0..5 {
        let value = amounts[i as usize];
        if value > 0 {
            if terms > 0 {
                result.push_str(", ");
            }
            result = format!("{}{} {}", result, value, units[i as usize]);
            terms += 1;
        }
    }
    return result;
}`,
};

// Preserve whitespace inside the matched region. Example 3 shows
// "Hello" but omits the space in the result. Test both delimiters.
const hello = 'Hello Rosetta Code world';
const delimiters = [
  [hello, 'Hello ', ' world'],
  [hello, 'start', ' world'],
  [hello, 'Hello ', 'end'],
  [hello, 'Hello', 'end'],
  [
    '</div><div style="chinese">你好嗎</div>',
    '<div style="chinese">',
    '</div>',
  ],
  [
    '<text>Hello <span>Rosetta Code</span> world</text><table style="myTable">',
    '<text>',
    '<table>',
  ],
  [
    '<table style="myTable"><tr><td>hello world</td></tr></table>',
    '<table>',
    '</table>',
  ],
  ['The quick brown fox jumps over the lazy other fox', 'quick ', ' fox'],
  ['One fish two fish red fish blue fish', 'fish ', ' red'],
  ['FooBarBazFooBuxQuux', 'Foo', 'Foo'],
  ['🐈🌱⭐', '🐈', '⭐'],
  ['abc', 'start', 'end'],
  ['', 'start', 'end'],
  ['aaab', 'aa', 'ab'],
];
function extract(s, left, right) {
  const at = left === 'start' ? 0 : s.indexOf(left);
  if (at < 0) {
    return '';
  }
  const begin = left === 'start' ? 0 : at + left.length;
  const end = right === 'end' ? -1 : s.indexOf(right, begin);
  return s.slice(begin, end < 0 ? undefined : end);
}
const between = withText({
  pageid: 11844,
  revision: 420675,
  name: 'between',
  inputs: delimiters,
  expected: delimiters.map((row) => extract(...row)),
  javascript: `function between(text, left, right) {
  const size = ut_scalar_length(text);
  let i = 0;
  if (left !== "start") {
    const m = ut_scalar_length(left);
    while (i + m <= size && ut_scalar_slice(text, i, i + m) !== left) {
      i++;
    }
    i += m;
    if (i > size) {
      return "";
    }
  }
  if (right !== "end") {
    const n = ut_scalar_length(right);
    for (let j = i; j <= size - n; j++) {
      if (ut_scalar_slice(text, j, j + n) === right) {
        return ut_scalar_slice(text, i, j);
      }
    }
  }
  return ut_scalar_slice(text, i, size);
}`,
  python: `def between(text, left, right):
    size = ut_scalar_length(text)
    pos = 0
    if left != "start":
        m = ut_scalar_length(left)
        pos = m
        while pos <= size and ut_scalar_slice(text, pos - m, pos) != left:
            pos += 1
        if pos > size:
            return ""
    if right != "end":
        n = ut_scalar_length(right)
        for i in range(pos, size - n + 1):
            if ut_scalar_slice(text, i, i + n) == right:
                return ut_scalar_slice(text, pos, i)
    return ut_scalar_slice(text, pos, size)`,
  go: `func between(text string, left string, right string) string {
    n := ut_scalar_length(text)
    begin := 0
    if left != "start" {
        width := ut_scalar_length(left)
        begin = -1
        for i := 0; i <= n - width; i++ {
            if begin < 0 && ut_scalar_slice(text, i, i + width) == left {
                begin = i + width
            }
        }
        if begin < 0 {
            return ""
        }
    }
    end := n
    if right != "end" {
        m := ut_scalar_length(right)
        for j := n - m; j >= begin; j-- {
            if ut_scalar_slice(text, j, j + m) == right {
                end = j
            }
        }
    }
    return ut_scalar_slice(text, begin, end)
}`,
  rust: `fn between(text: &str, left: &str, right: &str) -> String {
    let n = ut_scalar_length(text);
    let mut pos = 0;
    if left != "start" {
        let width = ut_scalar_length(left);
        while pos + width <= n && ut_scalar_slice(text, pos, pos + width) != left {
            pos += 1;
        }
        pos += width;
        if pos > n {
            return String::new();
        }
    }
    if right != "end" {
        let m = ut_scalar_length(right);
        let mut j = pos;
        while j + m <= n {
            if ut_scalar_slice(text, j, j + m) == right {
                return ut_scalar_slice(text, pos, j);
            }
            j += 1;
        }
    }
    return ut_scalar_slice(text, pos, n);
}`,
});

// Use Duval's left-to-right order. For example "10" can only factor as
// "1 0", so the page's description of this order as increasing is a typo.
// Check the small examples by repeatedly finding the least suffix.
const words = [
  '',
  '0',
  '1',
  '10',
  '00101',
  '0101',
  '001001010010',
  'banana',
  'abracadabra',
  'bbbaa',
  '🐈a🐈a',
];
function factors(word) {
  const chars = [...word];
  const result = [];
  while (chars.length) {
    let least = chars.length - 1;
    for (let i = least - 1; i >= 0; i--) {
      const a = chars.slice(i).map((c) => c.codePointAt(0)),
        b = chars.slice(least).map((c) => c.codePointAt(0));
      let k = 0;
      while (k < b.length && a[k] === b[k]) {
        k++;
      }
      if (k < b.length && a[k] < b[k]) {
        least = i;
      }
    }
    result.unshift(chars.splice(least).join(''));
  }
  return result.join(' ');
}
const lyndon = withText({
  pageid: 20275,
  revision: 418456,
  name: 'lyndon',
  inputs: words.map((s) => [s]),
  expected: words.map(factors),
  javascript: `function lyndon(word) {
  const size = ut_scalar_length(word);
  let i = 0;
  let output = "";
  while (i < size) {
    let j = i + 1;
    let k = i;
    while (j < size && ut_scalar_compare(ut_scalar_at(word, k), ut_scalar_at(word, j)) <= 0) {
      if (ut_scalar_at(word, k) === ut_scalar_at(word, j)) {
        k++;
      } else {
        k = i;
      }
      j++;
    }
    const step = j - k;
    while (i <= k) {
      if (i > 0) {
        output += " ";
      }
      output += ut_scalar_slice(word, i, i + step);
      i += step;
    }
  }
  return output;
}`,
  python: `def lyndon(text):
    n = ut_scalar_length(text)
    start = 0
    out = ""
    while start < n:
        pos = start + 1
        period = 1
        while pos < n and ut_scalar_compare(ut_scalar_at(text, pos - period), ut_scalar_at(text, pos)) <= 0:
            if ut_scalar_at(text, pos - period) != ut_scalar_at(text, pos):
                period = pos - start + 1
            pos += 1
        while start + period <= pos:
            if start != 0:
                out += " "
            out += ut_scalar_slice(text, start, start + period)
            start += period
    return out`,
  go: `func lyndon(text string) string {
    n := ut_scalar_length(text)
    output := ""
    start := 0
    for start < n {
        p := start
        q := start + 1
        for q < n && ut_scalar_compare(ut_scalar_at(text, p), ut_scalar_at(text, q)) <= 0 {
            if ut_scalar_at(text, p) != ut_scalar_at(text, q) {
                p = start
            } else {
                p++
            }
            q++
        }
        width := q - p
        factor := ut_scalar_slice(text, start, start + width)
        for start <= p {
            if start != 0 {
                output += " "
            }
            output += factor
            start += width
        }
    }
    return output
}`,
  rust: `fn lyndon(word: &str) -> String {
    let n = ut_scalar_length(word);
    let mut i = 0;
    let mut line = String::new();
    while i < n {
        let mut j = i + 1;
        let mut length = 1;
        while j < n && ut_scalar_compare(&ut_scalar_at(word, j - length), &ut_scalar_at(word, j)) <= 0 {
            if ut_scalar_at(word, j - length) != ut_scalar_at(word, j) {
                length = j - i + 1;
            }
            j += 1;
        }
        while i + length <= j {
            if i != 0 {
                line.push_str(" ");
            }
            line.push_str(&ut_scalar_slice(word, i, i + length));
            i += length;
        }
    }
    return line;
}`,
});
// Show the reassignment and the expression form, which only needs one
// reference to the original variable. The prefix is a literal in both.
const samplesOfText = ['world', 'Rosetta Code', '', '🌕', '  spaced', '🐈雪'];
const prepend = {
  pageid: 9741,
  revision: 420048,
  name: ['prepend', 'greeting'],
  inputs: samplesOfText.map((text) => [text]),
  expected: samplesOfText.flatMap((text) => [`Hello ${text}`, `Hello ${text}`]),
  javascript: `function prepend(text) {
  let value = text;
  value = \`Hello \${value}\`;
  return value;
}

function greeting(text) {
  return \`Hello \${text}\`;
}`,
  python: `def prepend(text):
    value = text
    value = f"Hello {value}"
    return value

def greeting(text):
    return f"Hello {text}"`,
  go: `func prepend(text string) string {
    value := text
    value = fmt.Sprintf("Hello %v", value)
    return value
}

func greeting(text string) string {
    return fmt.Sprintf("Hello %v", text)
}`,
  rust: `fn prepend(text: &str) -> String {
    let mut value = String::new();
    value.push_str(text);
    value = format!("Hello {}", value);
    return value;
}

fn greeting(text: &str) -> String {
    return format!("Hello {}", text);
}`,
};
export const formattedStrings = [duration, between, lyndon, prepend];
