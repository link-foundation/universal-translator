import { wordFrequency } from './word-frequency.mjs';
import { floatColumns } from './float-columns.mjs';
import { records } from './records.mjs';
import { invertedIndex } from './inverted-index.mjs';
import { fileInclusion } from './file-inclusion.mjs';
import { filesystem } from './filesystem.mjs';
import { appendRecord } from './append-record.mjs';
import { updateConfig } from './update-config.mjs';
import { traceback } from './traceback.mjs';
import { csv } from './csv.mjs';
import { readings } from './readings.mjs';
import { hq9 } from './hq9.mjs';
import { config } from './config.mjs';
import { licenseLog } from './license-log.mjs';
import { titleSearch } from './title-search.mjs';
import { chronologicalOrder } from './chronological-order.mjs';
import { withText } from './strings.mjs';

const quote = [
  '  "Diplomacy is the art of',
  "    saying  'Nice Doggy'",
  ' until you can find a rock."',
  ' ',
  `${' '.repeat(29)}--- Will Rodgers`,
];

const reverse = {
  pageid: 13766,
  revision: 420758,
  source: `import { readFileLines } from './common-library.mjs';

const lines = readFileLines("input.txt");
let remaining = lines.length;
while (remaining > 0) {
  remaining--;
  console.log(lines[remaining]);
}
`,
  sources: {
    python: `from common_library import read_file_lines

rows = read_file_lines("input.txt")
for pos in range(len(rows) - 1, -1, -1):
    print(rows[pos])
`,
    go: `package main

import "fmt"

func main() {
    records := utReadFileLines("input.txt")
    for offset := 1; offset <= len(records); offset++ {
        fmt.Println(records[len(records) - offset])
    }
}
`,
    rust: `mod common_library;
use common_library::read_file_lines;

fn main() {
    let rows = read_file_lines("input.txt");
    let size = rows.len() as i64;
    for i in 0..size {
        let index = size - 1 - i;
        println!("{}", rows[index as usize]);
    }
}
`,
  },
  runs: [
    [`${quote.join('\n')}\n`, `${[...quote].reverse().join('\n')}\n`],
    ['', ''],
    ['\n', '\n'],
    ['α\r\n\r\n  🍏  ', '  🍏  \n\nα\n'],
  ].map(([contents, stdout]) => ({ files: { 'input.txt': contents }, stdout })),
};

const goodbye = 'Goodbye London!';
const hello = 'Hello New York!';
const messages = [
  [goodbye, `🍏${goodbye}\r\n${goodbye}${goodbye}!`, 'Goodbye London'],
  ['', 'no matches\n', `Goodbye London? ${goodbye}`],
];

const replace = {
  pageid: 6122,
  revision: 417341,
  ...withText({
    javascript: `function rewrite(path) {
  const text = readFile(path);
  let changed = 0;
  const size = ut_scalar_length(text);
  let result = "";
  let start = 0;
  let i = 0;
  while (i + 15 <= size) {
    if (ut_scalar_slice(text, i, i + 15) === "Goodbye London!") {
      result += ut_scalar_slice(text, start, i);
      result += "Hello New York!";
      changed++;
      i += 15;
      start = i;
    } else {
      i++;
    }
  }
  result += ut_scalar_slice(text, start, size);
  writeFile(path, result);
  return changed;
}`,
    python: `def rewrite(path):
    original = read_file(path)
    changed = 0
    end = ut_scalar_length(original)
    result = ""
    pos = 0
    while pos < end:
        if pos + 15 <= end and ut_scalar_slice(original, pos, pos + 15) == "Goodbye London!":
            result += "Hello New York!"
            changed += 1
            pos += 15
        else:
            result += ut_scalar_at(original, pos)
            pos += 1
    write_file(path, result)
    return changed`,
    go: `func rewrite(path string) int {
    source := utReadFile(path)
    changed := 0
    needle := "Goodbye London!"
    width := ut_scalar_length(needle)
    n := ut_scalar_length(source)
    result := ""
    start := 0
    for end := width; end <= n; end++ {
        if end - width >= start && ut_scalar_slice(source, end - width, end) == needle {
            result += ut_scalar_slice(source, start, end - width)
            result += "Hello New York!"
            changed++
            start = end
        }
    }
    result += ut_scalar_slice(source, start, n)
    utWriteFile(path, result)
    return changed
}`,
    rust: `fn rewrite(path: &str) -> i64 {
    let text = read_file(path);
    let mut changed = 0;
    let mut buffer = String::new();
    let mut pos = 0;
    let size = ut_scalar_length(&text);
    while pos < size {
        if size - pos >= 15 && ut_scalar_slice(&text, pos, pos + 15) == "Goodbye London!" {
            buffer.push_str("Hello New York!");
            changed += 1;
            pos += 15;
        } else {
            buffer.push_str(&ut_scalar_at(&text, pos));
            pos += 1;
        }
    }
    write_file(path, &buffer);
    changed
}`,
  }),
  calls: ['rewrite("a.txt")', 'rewrite("b.txt")', 'rewrite("c.txt")'],
  runs: messages.map(([a, b, c]) => {
    const files = { 'a.txt': a, 'b.txt': b, 'c.txt': c };
    return {
      files,
      stdout: Object.values(files)
        .map((text) => `${text.split(goodbye).length - 1}\n`)
        .join(''),
      written: Object.fromEntries(
        Object.entries(files).map(([path, text]) => [
          path,
          text.replaceAll(goodbye, hello),
        ])
      ),
    };
  }),
};

const remove = {
  pageid: 7424,
  revision: 417583,
  ...withText({
    javascript: `function removeLines(path, first, count) {
  const text = readFile(path);
  const n = ut_scalar_length(text);
  let line = 1;
  let start = 0;
  let result = "";
  for (let i = 0; i < n; i++) {
    if (ut_scalar_at(text, i) === "\\n" || i + 1 === n) {
      if (line < first || line >= first + count) {
        result += ut_scalar_slice(text, start, i + 1);
      }
      line++;
      start = i + 1;
    }
  }
  if (line < first + count) {
    return "beyond end of file";
  }
  writeFile(path, result);
  return "removed";
}`,
    python: `def removeLines(path, first, count):
    text = read_file(path)
    n = ut_scalar_length(text)
    pos = 0
    start = 0
    for line in range(1, first + count):
        if line == first:
            start = pos
        if pos == n:
            return "beyond end of file"
        while pos < n and ut_scalar_at(text, pos) != "\\n":
            pos += 1
        if pos < n:
            pos += 1
    output = ut_scalar_slice(text, 0, start)
    output += ut_scalar_slice(text, pos, n)
    write_file(path, output)
    return "removed"`,
    go: `func removeLines(path string, first int, count int) string {
    input := utReadFile(path)
    n := ut_scalar_length(input)
    line := 1
    kept := ""
    for i := 0; i < n; i++ {
        ch := ut_scalar_at(input, i)
        if line < first || line > first + count - 1 {
            kept += ch
        }
        if ch == "\\n" || i + 1 == n {
            line++
        }
    }
    if line >= first + count {
        utWriteFile(path, kept)
        return "removed"
    }
    return "beyond end of file"
}`,
    rust: `fn removeLines(path: &str, first: i64, count: i64) -> String {
    let contents = read_file(path);
    let n = ut_scalar_length(&contents);
    let mut pos = 0;
    let mut line = 1;
    let mut output = String::new();
    while pos < n {
        let begin = pos;
        while pos < n && ut_scalar_at(&contents, pos) != "\\n" {
            pos += 1;
        }
        if pos < n {
            pos += 1;
        }
        if line < first || line >= first + count {
            output.push_str(&ut_scalar_slice(&contents, begin, pos));
        }
        line += 1;
    }
    if line < first + count {
        return String::from("beyond end of file");
    }
    write_file(path, &output);
    String::from("removed")
}`,
  }),
  calls: [
    'removeLines("foobar.txt", 1, 2)',
    'removeLines("middle.txt", 2, 1)',
    'removeLines("last.txt", 3, 2)',
  ],
  runs: [
    ['one\ntwo\n🍏', 'a\n\nb\n', 'x\r\ny\r\nz\r\nw'],
    ['', 'first\n', 'one\ntwo\nthree\n'],
    ['\n\n', 'α\r\nβ', 'x\n\n\n\nend'],
  ].map(([a, b, c]) => {
    const files = { 'foobar.txt': a, 'middle.txt': b, 'last.txt': c };
    const written = { ...files };
    let stdout = '';
    for (const [file, first, count] of [
      ['foobar.txt', 1, 2],
      ['middle.txt', 2, 1],
      ['last.txt', 3, 2],
    ]) {
      const records = files[file].match(/[^\n]*\n|[^\n]+$/gu) ?? [];
      if (records.length < first + count - 1) {
        stdout += 'beyond end of file\n';
      } else {
        records.splice(first - 1, count);
        written[file] = records.join('');
        stdout += 'removed\n';
      }
    }
    return { files, written, stdout };
  }),
};

export const fileEdits = [
  wordFrequency,
  records,
  invertedIndex,
  replace,
  remove,
  reverse,
  licenseLog,
  titleSearch,
  chronologicalOrder,
  config,
  updateConfig,
  appendRecord,
  floatColumns,
  ...filesystem,
  csv,
  ...readings,
  hq9,
  traceback,
  fileInclusion,
];

export function editFixture(task) {
  const { revision, runs, calls } = task;
  const base = { revision, scope: 'priority', runs };
  if (!calls) {
    return { ...base, source: task.source, sources: task.sources };
  }
  const main = (print) => calls.map(print).join('\n');
  return {
    ...base,
    source: `import { readFile, writeFile } from './common-library.mjs';

${task.javascript}

${main((call) => `console.log(${call});`)}
`,
    sources: {
      python: `from common_library import read_file, write_file

${task.python}

${main((call) => `print(${call})`)}
`,
      go: `package main

import "fmt"

${task.go}

func main() {
${main((call) => `    fmt.Println(${call})`)}
}
`,
      rust: `mod common_library;
use common_library::{read_file, write_file};

${task.rust}

fn main() {
${main((call) => `    println!("{}", ${call});`)}
}
`,
    },
  };
}
