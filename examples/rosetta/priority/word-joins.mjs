import { withText } from './strings.mjs';

const lists = [
  [],
  ['ABC'],
  ['ABC', 'DEF'],
  ['ABC', 'DEF', 'G', 'H'],
  ['ONE', 'TWO', 'THREE'],
];
const commas = {
  pageid: 9746,
  revision: 417785,
  name: 'quibble',
  textLists: true,
  inputs: lists.map((words) => [words]),
  expected: lists.map(
    (words) =>
      `{${
        words.length < 2
          ? words.join('')
          : `${words.slice(0, -1).join(', ')} and ${words.at(-1)}`
      }}`
  ),
  javascript: `function quibble(words) {
  let out = "{";
  for (let i = 0; i < words.length; i++) {
    if (i > 0) {
      if (i + 1 === words.length) {
        out += " and ";
      } else {
        out += ", ";
      }
    }
    out += words[i];
  }
  return out + "}";
}`,
  python: `def quibble(words):
    n = len(words)
    out = "{"
    if n > 0:
        out += words[0]
    for i in range(1, n - 1):
        out += ", "
        out += words[i]
    if n > 1:
        out += " and "
        out += words[n - 1]
    return out + "}"`,
  go: `func quibble(words []string) string {
    out := "{"
    for i := 0; i < len(words); i++ {
        out += words[i]
        if i + 2 == len(words) {
            out += " and "
        } else if i + 2 < len(words) {
            out += ", "
        }
    }
    return out + "}"
}`,
  rust: `fn quibble(words: Vec<String>) -> String {
    let n = words.len() as i64;
    let mut out = String::from("{");
    for i in 0..n {
        if i > 0 {
            if i == n - 1 {
                out.push_str(" and ");
            } else {
                out.push_str(", ");
            }
        }
        out.push_str(&words[i as usize]);
    }
    out.push_str("}");
    return out;
}`,
};

// Render every field, including empties, in brackets. Each delimiter
// is followed by its zero-based Unicode scalar position.
const separators = [
  ['a!===b=!=c', ['==', '!=', '=']],
  ['a!===b=!=c', ['=', '!=', '==']],
  ['----', ['--', '-']],
  ['🍊:a🍎:b:', ['🍎:', ':']],
  ['', ['x']],
  ['abc', []],
  ['a|b.c', ['.', '|']],
];
const split = withText({
  pageid: 6730,
  revision: 420393,
  name: 'multisplit',
  textLists: true,
  inputs: separators,
  expected: separators.map(([text, delims]) => {
    let out = '[';
    let start = 0;
    while (start < text.length) {
      const next = delims
        .map((d) => [text.indexOf(d, start), d])
        .filter(([i]) => i >= 0)
        .sort(([a], [b]) => a - b)[0];
      if (!next) {
        break;
      }
      const [index, d] = next;
      out += `${text.slice(start, index)}]${d}@${
        [...text.slice(0, index)].length
      }[`;
      start = index + d.length;
    }
    return `${out + text.slice(start)}]`;
  }),
  javascript: `function multisplit(text, separators) {
  const size = ut_scalar_length(text);
  let start = 0;
  let pos = 0;
  let out = "[";
  while (pos < size) {
    let match = "";
    let j = 0;
    while (j < separators.length && match === "") {
      const sep = separators[j];
      const end = pos + ut_scalar_length(sep);
      if (end <= size && ut_scalar_slice(text, pos, end) === sep) {
        match = sep;
      }
      j++;
    }
    if (match === "") {
      pos++;
    } else {
      out += ut_scalar_slice(text, start, pos);
      out = \`\${out}]\${match}@\${pos}[\`;
      pos += ut_scalar_length(match);
      start = pos;
    }
  }
  out += ut_scalar_slice(text, start, size);
  return out + "]";
}`,
  python: `def multisplit(text, separators):
    out = "["
    n = ut_scalar_length(text)
    pos = 0
    while pos < n:
        width = 0
        for k in range(len(separators)):
            word = separators[k]
            m = ut_scalar_length(word)
            if width == 0 and m > 0 and pos + m <= n and ut_scalar_slice(text, pos, pos + m) == word:
                out = f"{out}]{word}@{pos}["
                width = m
        if width == 0:
            out += ut_scalar_at(text, pos)
            pos += 1
        else:
            pos += width
    return out + "]"`,
  go: `func multisplit(text string, separators []string) string {
    out := "["
    size := ut_scalar_length(text)
    pos := 0
    for pos < size {
        hit := ""
        for i := len(separators) - 1; i >= 0; i-- {
            word := separators[i]
            end := pos + ut_scalar_length(word)
            if end > pos && end <= size && ut_scalar_slice(text, pos, end) == word {
                hit = word
            }
        }
        if hit != "" {
            out = fmt.Sprintf("%v]%v@%v[", out, hit, pos)
            pos += ut_scalar_length(hit)
        } else {
            out += ut_scalar_at(text, pos)
            pos++
        }
    }
    return out + "]"
}`,
  rust: `fn multisplit(text: &str, separators: Vec<String>) -> String {
    let mut out = String::from("[");
    let mut pos = 0;
    let size = ut_scalar_length(text);
    while pos < size {
        let mut next = pos;
        for i in 0..separators.len() as i64 {
            let width = ut_scalar_length(&separators[i as usize]);
            if next == pos && width > 0 && pos + width <= size && ut_scalar_slice(text, pos, pos + width) == separators[i as usize] {
                next = pos + width;
            }
        }
        if next > pos {
            let sep = ut_scalar_slice(text, pos, next);
            out = format!("{}]{}@{}[", out, sep, pos);
            pos = next;
        } else {
            out.push_str(&ut_scalar_at(text, pos));
            pos += 1;
        }
    }
    out.push_str("]");
    return out;
}`,
});

// Fold ASCII letters to capitals as in the pinned example. Count
// overlapping windows in order of first appearance, including spaces.
const windows = [
  ['Live and let live', 2],
  ['aAaaA', 3],
  ['a. b!', 1],
  ['🍊a🍊A🍊', 2],
  ['short', 8],
  ['', 1],
];
const grams = withText({
  pageid: 18559,
  revision: 420663,
  name: 'ngrams',
  inputs: windows,
  expected: windows.map(([s, n]) => {
    const text = [...s.replace(/[a-z]/g, (c) => c.toUpperCase())];
    const counts = new Map();
    for (let i = 0; i + n <= text.length; i++) {
      const key = text.slice(i, i + n).join('');
      counts.set(key, (counts.get(key) ?? 0) + 1);
    }
    return [...counts].map(([key, v]) => `${key} - ${v}`).join('\n');
  }),
  javascript: `function ngrams(text, width) {
  const size = ut_scalar_length(text);
  let normalized = "";
  for (let i = 0; i < size; i++) {
    let c = ut_scalar_at(text, i);
    for (let k = 0; k < 26; k++) {
      if (c === ut_scalar_at("abcdefghijklmnopqrstuvwxyz", k)) {
        c = ut_scalar_at("ABCDEFGHIJKLMNOPQRSTUVWXYZ", k);
      }
    }
    normalized += c;
  }
  let out = "";
  for (let p = 0; p + width <= size; p++) {
    const key = ut_scalar_slice(normalized, p, p + width);
    let first = true;
    let count = 0;
    for (let j = 0; j + width <= size; j++) {
      if (key === ut_scalar_slice(normalized, j, j + width)) {
        count++;
        if (j < p) {
          first = false;
        }
      }
    }
    if (first) {
      if (out !== "") {
        out += "\\n";
      }
      out = \`\${out}\${key} - \${count}\`;
    }
  }
  return out;
}`,
  python: `def ngrams(text, width):
    n = ut_scalar_length(text)
    upper = ""
    for i in range(n):
        c = ut_scalar_at(text, i)
        k = 0
        while k < 26 and ut_scalar_at("abcdefghijklmnopqrstuvwxyz", k) != c:
            k += 1
        if k == 26:
            upper += c
        else:
            upper += ut_scalar_at("ABCDEFGHIJKLMNOPQRSTUVWXYZ", k)
    words = [""] * n
    counts = [0] * n
    size = 0
    for p in range(n - width + 1):
        word = ut_scalar_slice(upper, p, p + width)
        j = 0
        while j < size and words[j] != word:
            j += 1
        if j == size:
            words[j] = word
            size += 1
        counts[j] += 1
    result = ""
    for t in range(size):
        if t > 0:
            result += "\\n"
        token = words[t]
        count = counts[t]
        result = f"{result}{token} - {count}"
    return result`,
  go: `func ngrams(text string, width int) string {
    n := ut_scalar_length(text)
    upper := ""
    for i := 0; i < n; i++ {
        c := ut_scalar_at(text, i)
        for k := 0; k < 26; k++ {
            if ut_scalar_at("abcdefghijklmnopqrstuvwxyz", k) == c {
                c = ut_scalar_at("ABCDEFGHIJKLMNOPQRSTUVWXYZ", k)
            }
        }
        upper += c
    }
    used := make([]int, n)
    result := ""
    for p := 0; p + width <= n; p++ {
        if used[p] == 0 {
            word := ut_scalar_slice(upper, p, p + width)
            count := 1
            for j := p + 1; j + width <= n; j++ {
                if ut_scalar_slice(upper, j, j + width) == word {
                    used[j] = 1
                    count++
                }
            }
            if p > 0 {
                result += "\\n"
            }
            result = fmt.Sprintf("%v%v - %v", result, word, count)
        }
    }
    return result
}`,
  rust: `fn ngrams(text: &str, width: i64) -> String {
    let n = ut_scalar_length(text);
    let mut upper = String::new();
    for i in 0..n {
        let c = ut_scalar_at(text, i);
        let mut j = 0;
        while j < 26 && ut_scalar_at("abcdefghijklmnopqrstuvwxyz", j) != c {
            j += 1;
        }
        if j < 26 {
            upper.push_str(&ut_scalar_at("ABCDEFGHIJKLMNOPQRSTUVWXYZ", j));
        } else {
            upper.push_str(&c);
        }
    }
    let mut counts = vec![0; n as usize];
    for start in 0..n - width + 1 {
        let token = ut_scalar_slice(&upper, start, start + width);
        let mut pos = 0;
        while pos < start && token != ut_scalar_slice(&upper, pos, pos + width) {
            pos += 1;
        }
        counts[pos as usize] += 1;
    }
    let mut out = String::new();
    for p in 0..n {
        if counts[p as usize] > 0 {
            if p > 0 {
                out.push_str("\\n");
            }
            let word = ut_scalar_slice(&upper, p, p + width);
            out = format!("{}{} - {}", out, word, counts[p as usize]);
        }
    }
    return out;
}`,
});
export const wordJoins = [commas, split, grams];
