import { wireworld } from './wireworld.mjs';
import { fileEdits, editFixture } from './file-edits.mjs';
import { withText } from './strings.mjs';

const six = 'a\n\nc\nd\n\nf\n';
const seventh = withText({
  pageid: 7423,
  revision: 417581,
  name: 'seventh',
  samples: [
    ['', 'missing line'],
    [six, 'missing line'],
    [`${six}\nnext`, 'empty line'],
    [`${six}last`, 'last'],
    [`${six + '🍏'.repeat(16)}\nnext`, '🍏'.repeat(16)],
    [six + 'x'.repeat(17), 'line too long'],
    [`${six.replaceAll('\n', '\r\n')}  é 🍏  \r\n8`, '  é 🍏  '],
  ],
  javascript: `function seventh(text) {
  const size = ut_scalar_length(text);
  let start = 0;
  let line = 1;
  for (let i = 0; i < size; i++) {
    if (ut_scalar_at(text, i) === "\\n" && line < 7) {
      start = i + 1;
      line++;
    }
  }
  if (line < 7 || start === size) {
    return "missing line";
  }
  let end = start;
  while (end < size && ut_scalar_at(text, end) !== "\\n") {
    end++;
  }
  if (end < size && end > start && ut_scalar_at(text, end - 1) === "\\r") {
    end--;
  }
  if (end === start) {
    return "empty line";
  }
  if (end - start > 16) {
    return "line too long";
  }
  const value = ut_scalar_slice(text, start, end);
  return value;
}`,
  python: `def seventh(data):
    size = ut_scalar_length(data)
    pos = 0
    for i in range(0, 6):
        while pos < size and ut_scalar_at(data, pos) != "\\n":
            pos += 1
        pos += 1
    if pos >= size:
        return "missing line"
    count = 0
    while pos + count < size and ut_scalar_at(data, pos + count) != "\\n":
        count += 1
    if pos + count < size and count > 0 and ut_scalar_at(data, pos + count - 1) == "\\r":
        count -= 1
    if count > 16:
        return "line too long"
    if count == 0:
        return "empty line"
    line = ut_scalar_slice(data, pos, pos + count)
    return line`,
  go: `func seventh(contents string) string {
    length := ut_scalar_length(contents)
    skipped := 0
    index := 0
    for index < length && skipped < 6 {
        if ut_scalar_at(contents, index) == "\\n" {
            skipped++
        }
        index++
    }
    if index == length {
        return "missing line"
    }
    first := index
    for index < length && ut_scalar_at(contents, index) != "\\n" {
        index++
    }
    if index > first && index < length && ut_scalar_at(contents, index - 1) == "\\r" {
        index--
    }
    if index == first {
        return "empty line"
    }
    if index > first + 16 {
        return "line too long"
    }
    selected := ut_scalar_slice(contents, first, index)
    return selected
}`,
  rust: `fn seventh(input: &str) -> String {
    let n = ut_scalar_length(input);
    let mut remaining = 6;
    let mut left: i64 = 0;
    while remaining > 0 && left < n {
        if ut_scalar_at(input, left) == "\\n" {
            remaining -= 1;
        }
        left += 1;
    }
    if left >= n {
        return String::from("missing line");
    }
    let mut right = left;
    while right < n && ut_scalar_at(input, right) != "\\n" {
        right += 1;
    }
    if right < n && left < right && ut_scalar_at(input, right - 1) == "\\r" {
        right -= 1;
    }
    if right - left > 16 {
        return String::from("line too long");
    }
    if right == left {
        return String::from("empty line");
    }
    let selected = ut_scalar_slice(input, left, right);
    return selected;
}`,
});

const upper = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';
const lower = upper.toLowerCase();
const letters = withText({
  pageid: 7826,
  revision: 420036,
  name: 'letters',
  samples: ['', 'a A b! A.\r\nZz 🍏 Ωäßſ', upper + lower, 'Rosetta Code\n'].map(
    (text) => [
      text,
      Array.from(
        upper,
        (ch) =>
          text.replace(/[a-z]/gu, (c) => c.toUpperCase()).split(ch).length - 1
      ).join(' '),
    ]
  ),
  javascript: `function letters(text) {
  const counts = new Array(26).fill(0);
  for (let i = 0; i < ut_scalar_length(text); i++) {
    const symbol = ut_scalar_at(text, i);
    for (let k = 0; k < 26; k++) {
      if (symbol === ut_scalar_at("${upper}", k) || symbol === ut_scalar_at("${lower}", k)) {
        counts[k]++;
      }
    }
  }
  let row = "";
  for (let j = 0; j < 26; j++) {
    if (j > 0) {
      row += " ";
    }
    row = \`\${row}\${counts[j]}\`;
  }
  return row;
}`,
  python: `def letters(source):
    answer = ""
    for i in range(0, 26):
        lo = ut_scalar_at("${lower}", i)
        hi = ut_scalar_at("${upper}", i)
        total = 0
        for pos in range(0, ut_scalar_length(source)):
            symbol = ut_scalar_at(source, pos)
            if symbol == lo or symbol == hi:
                total += 1
        if i > 0:
            answer += " "
        answer = f"{answer}{total}"
    return answer`,
  go: `func letters(input string) string {
    table := make([]int, 26)
    for pos := 0; pos < ut_scalar_length(input); pos++ {
        ch := ut_scalar_at(input, pos)
        index := 0
        for index < 52 && ut_scalar_at("${upper}${lower}", index) != ch {
            index++
        }
        if index < 52 {
            table[index % 26] += 1
        }
    }
    result := ""
    for j := 0; j < 26; j++ {
        result = fmt.Sprintf("%v%v", result, table[j])
        if j != 25 {
            result += " "
        }
    }
    return result
}`,
  rust: `fn letters(data: &str) -> String {
    let mut result = String::new();
    let mut k: i64 = 0;
    while k < 26 {
        let mut count = 0;
        let mut end = ut_scalar_length(data);
        while end > 0 {
            end -= 1;
            let value = ut_scalar_at(data, end);
            if value == ut_scalar_at("${upper}", k) || value == ut_scalar_at("${lower}", k) {
                count += 1;
            }
        }
        if k != 0 {
            result.push_str(" ");
        }
        result = format!("{}{}", result, count);
        k += 1;
    }
    return result;
}`,
});

export const fileTasks = [seventh, letters, wireworld, ...fileEdits];

export function fileFixture(task) {
  if (fileEdits.includes(task)) {
    return editFixture(task);
  }
  const { revision, name } = task;
  return {
    revision,
    scope: 'priority',
    source: `import { readFile } from './common-library.mjs';\n\n${task.javascript}\n\nconst input = readFile("input.txt");\nconsole.log(${name}(input));\n`,
    sources: {
      python: `from common_library import read_file\n\n${task.python}\n\ncontents = read_file("input.txt")\nprint(${name}(contents))\n`,
      go: `package main\n\nimport "fmt"\n\n${task.go}\n\nfunc main() {\n    text := utReadFile("input.txt")\n    fmt.Println(${name}(text))\n}\n`,
      rust: `mod common_library;\nuse common_library::read_file;\n\n${task.rust}\n\nfn main() {\n    let source = read_file("input.txt");\n    println!("{}", ${name}(&source));\n}\n`,
    },
    runs: task.samples.map(([input, expected]) => ({
      files: { 'input.txt': input },
      stdout: `${expected}\n`,
    })),
  };
}
