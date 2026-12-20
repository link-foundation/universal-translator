import { withText } from './strings.mjs';
import { suffixScores } from './text-patterns.mjs';

const lines = ['Hello,How,Are,You,Today', 'A,,B,', ',', 'single', '', 'a,☃,🐈'];
const tokenize = withText({
  pageid: 377,
  revision: 419457,
  name: 'tokenize',
  inputs: lines.map((line) => [line]),
  expected: lines.map((s) => s.split(',').join('.')),
  javascript: `function tokenize(text) {
  const size = ut_scalar_length(text) + 1;
  const words = new Array(size).fill("");
  let count = 0;
  const n = ut_scalar_length(text);
  let start = 0;
  for (let i = 0; i <= n; i++) {
    if (i === n || ut_scalar_compare(ut_scalar_at(text, i), ",") === 0) {
      words[count] = ut_scalar_slice(text, start, i);
      count++;
      start = i + 1;
    }
  }
  let output = "";
  for (let j = 0; j < count; j++) {
    if (j > 0) {
      output += ".";
    }
    output += words[j];
  }
  return output;
}`,
  python: `def tokenize(text):
    fields = [""] * (ut_scalar_length(text) + 1)
    count = 0
    word = ""
    for i in range(ut_scalar_length(text)):
        c = ut_scalar_at(text, i)
        if ut_scalar_compare(c, ",") == 0:
            fields[count] = word
            count += 1
            word = ""
        else:
            word += c
    fields[count] = word
    count += 1
    out = ""
    for pos in range(count):
        if pos > 0:
            out += "."
        out += fields[pos]
    return out`,
  go: `func tokenize(text string) string {
    words := make([]string, ut_scalar_length(text) + 1)
    count := 0
    n := ut_scalar_length(text)
    start := 0
    for i := 0; i < n; i++ {
        if ut_scalar_compare(ut_scalar_at(text, i), ",") == 0 {
            words[count] = ut_scalar_slice(text, start, i)
            count++
            start = i + 1
        }
    }
    words[count] = ut_scalar_slice(text, start, n)
    count++
    result := ""
    for j := 0; j < count; j++ {
        if j != 0 {
            result += "."
        }
        result += words[j]
    }
    return result
}`,
  rust: `fn tokenize(text: &str) -> String {
    let n = ut_scalar_length(text);
    let size = n + 1;
    let mut fields = vec![String::new(); size as usize];
    let mut count = 0;
    let mut start = 0;
    for pos in 0..n + 1 {
        if pos == n || ut_scalar_compare(&ut_scalar_at(text, pos), ",") == 0 {
            fields[count as usize] = ut_scalar_slice(text, start, pos);
            count += 1;
            start = pos + 1;
        }
    }
    let mut result = String::new();
    for j in 0..count {
        if j != 0 {
            result.push_str(".");
        }
        result.push_str(&fields[j as usize]);
    }
    return result;
}`,
});

// Python also provides os.path.commonpath for the native separator.
// Here the caller selects any single Unicode scalar as the separator.
const folders = [
  [
    [
      '/home/user1/tmp/coverage/test',
      '/home/user1/tmp/covert/operator',
      '/home/user1/tmp/coven/members',
    ],
    '/',
    '/home/user1/tmp',
  ],
  [['/a', '/ab'], '/', '/'],
  [['/abc', '/abc/def'], '/', '/abc'],
  [['x:y:z', 'x:y', 'x:y:a'], ':', 'x:y'],
  [['猫|α', '猫|α|🐈'], '|', '猫|α'],
  [['foo', 'fooz'], '/', ''],
  [['/solo/'], '/', '/solo'],
  [['/abc', '/abc'], '/', '/abc'],
];
const common = withText({
  pageid: 4334,
  revision: 415820,
  name: 'common',
  textLists: true,
  inputs: folders.map(([v, s]) => [v, s]),
  expected: folders.map(([, , answer]) => answer),
  javascript: `function common(paths, sep) {
  let prefix = paths[0];
  prefix += sep;
  let length = ut_scalar_length(prefix);
  for (let i = 1; i < paths.length; i++) {
    let path = paths[i];
    path += sep;
    let j = 0;
    while (j < length && j < ut_scalar_length(path) && ut_scalar_compare(ut_scalar_at(prefix, j), ut_scalar_at(path, j)) === 0) {
      j++;
    }
    length = j;
  }
  while (length > 0 && ut_scalar_compare(ut_scalar_at(prefix, length - 1), sep) !== 0) {
    length--;
  }
  while (length > 1 && ut_scalar_compare(ut_scalar_at(prefix, length - 1), sep) === 0) {
    length--;
  }
  return ut_scalar_slice(prefix, 0, length);
}`,
  python: `def common(paths, sep):
    first = paths[0]
    first += sep
    width = ut_scalar_length(first)
    for i in range(1, len(paths)):
        path = paths[i]
        path += sep
        size = ut_scalar_length(path)
        if size < width:
            width = size
        j = 0
        while j < width and ut_scalar_compare(ut_scalar_at(first, j), ut_scalar_at(path, j)) == 0:
            j += 1
        width = j
    end = 0
    for pos in range(width):
        if ut_scalar_compare(ut_scalar_at(first, pos), sep) == 0:
            end = pos
    if end == 0 and width > 0 and ut_scalar_compare(ut_scalar_at(first, 0), sep) == 0:
        end = 1
    while end > 1 and ut_scalar_compare(ut_scalar_at(first, end - 1), sep) == 0:
        end -= 1
    return ut_scalar_slice(first, 0, end)`,
  go: `func common(paths []string, sep string) string {
    first := paths[0]
    first += sep
    width := ut_scalar_length(first)
    for i := 1; i < len(paths); i++ {
        p := paths[i]
        p += sep
        k := 0
        for k < width && k < ut_scalar_length(p) && ut_scalar_compare(ut_scalar_at(first, k), ut_scalar_at(p, k)) == 0 {
            k++
        }
        width = k
    }
    for width > 0 && ut_scalar_compare(ut_scalar_at(first, width - 1), sep) != 0 {
        width--
    }
    for width > 1 && ut_scalar_compare(ut_scalar_at(first, width - 1), sep) == 0 {
        width--
    }
    return ut_scalar_slice(first, 0, width)
}`,
  rust: `fn common(paths: Vec<String>, sep: &str) -> String {
    let mut first = String::new();
    first.push_str(&paths[0]);
    first.push_str(sep);
    let mut width = ut_scalar_length(&first);
    let n = paths.len() as i64;
    for i in 1..n {
        let mut path = String::new();
        path.push_str(&paths[i as usize]);
        path.push_str(sep);
        let mut j = 0;
        let size = ut_scalar_length(&path);
        while j < width && j < size && ut_scalar_compare(&ut_scalar_at(&first, j), &ut_scalar_at(&path, j)) == 0 {
            j += 1;
        }
        width = j;
    }
    let mut end = 0;
    for k in 0..width {
        if ut_scalar_compare(&ut_scalar_at(&first, k), sep) == 0 {
            end = k + 1;
        }
    }
    while end > 1 && ut_scalar_compare(&ut_scalar_at(&first, end - 1), sep) == 0 {
        end -= 1;
    }
    return ut_scalar_slice(&first, 0, end);
}`,
});

// Enumerate candidate prefixes in increasing length, prioritizing the
// second input on ties. The implementations use suffix LCS lengths.
function firstShortest(left, right) {
  const a = [...left],
    b = [...right];
  const queue = [[0, 0, '']];
  const seen = new Set();
  for (const [i, j, s] of queue) {
    if (i === a.length && j === b.length) {
      return s;
    }
    const key = `${i},${j}`;
    if (seen.has(key)) {
      continue;
    }
    seen.add(key);
    if (j < b.length) {
      queue.push([i + Number(a[i] === b[j]), j + 1, s + b[j]]);
    }
    if (i < a.length) {
      queue.push([i + 1, j + Number(a[i] === b[j]), s + a[i]]);
    }
  }
  throw new Error('No common supersequence');
}
const pairs = [
  ['abcbdab', 'bdcaba'],
  ['aba', 'aab'],
  ['cat', 'cats'],
  ['x', 'XYZ'],
  ['🦊雪', '雪🐈'],
  ['', ''],
  ['abc', ''],
  ['', 'zzz'],
];
const supersequence = withText({
  pageid: 9292,
  revision: 418354,
  name: 'supersequence',
  inputs: pairs,
  expected: pairs.map(([a, b]) => firstShortest(a, b)),
  javascript: `function supersequence(a, b) {
${suffixScores.javascript}
  let output = "";
  let row = 0;
  let col = 0;
  while (row < m && col < n) {
    const pos = row * stride + col;
    const ch = ut_scalar_at(a, row);
    if (ut_scalar_compare(ch, ut_scalar_at(b, col)) === 0) {
      output += ch;
      row++;
      col++;
    } else if (dp[pos + stride] > dp[pos + 1]) {
      output += ch;
      row++;
    } else {
      output += ut_scalar_at(b, col);
      col++;
    }
  }
  output += ut_scalar_slice(a, row, m);
  output += ut_scalar_slice(b, col, n);
  return output;
}`,
  python: `def supersequence(a, b):
${suffixScores.python}
    result = ""
    pos = 0
    i = 0
    j = 0
    while i < height or j < width:
        if j == width or (i < height and ut_scalar_at(a, i) != ut_scalar_at(b, j) and lengths[pos + 1] > lengths[pos + step]):
            result += ut_scalar_at(a, i)
            i += 1
            pos += 1
        else:
            c = ut_scalar_at(b, j)
            if i < height and c == ut_scalar_at(a, i):
                i += 1
                pos += 1
            result += c
            j += 1
            pos += step
    return result`,
  go: `func supersequence(a string, b string) string {
${suffixScores.go}
    result := ""
    x := 0
    y := 0
    for x < m && y < n {
        p := x * step + y
        if ut_scalar_at(a, x) == ut_scalar_at(b, y) {
            result += ut_scalar_at(a, x)
            x++
            y++
        } else if scores[p + 1] == scores[p] {
            result += ut_scalar_at(b, y)
            y++
        } else {
            result += ut_scalar_at(a, x)
            x++
        }
    }
    result += ut_scalar_slice(b, y, n)
    result += ut_scalar_slice(a, x, m)
    return result
}`,
  rust: `fn supersequence(a: &str, b: &str) -> String {
${suffixScores.rust}
    let mut answer = String::new();
    let mut i = 0;
    let mut j = 0;
    while i < m && j < n {
        let index = i * width + j;
        let c = ut_scalar_at(a, i);
        if c == ut_scalar_at(b, j) {
            answer.push_str(&c);
            i += 1;
            j += 1;
        } else if scores[(index + width) as usize] > scores[(index + 1) as usize] {
            answer.push_str(&c);
            i += 1;
        } else {
            answer.push_str(&ut_scalar_at(b, j));
            j += 1;
        }
    }
    answer.push_str(&ut_scalar_slice(a, i, m));
    answer.push_str(&ut_scalar_slice(b, j, n));
    return answer;
}`,
});
export const textBoundaries = [tokenize, common, supersequence];
