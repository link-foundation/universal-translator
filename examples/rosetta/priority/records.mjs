import { withText } from './strings.mjs';

// Store ISO date, category and description in TSV order. A later
// insertion wins a date tie. Output is always in stable date order.
const programs = withText({
  javascript: `function category(row) {
  let end = 11;
  while (end < ut_scalar_length(row) && ut_scalar_at(row, end) !== "\\t") {
    end++;
  }
  return ut_scalar_slice(row, 11, end);
}

const args = process.argv.slice(2);
if (args.length === 4 && args[0] === "add") {
  const item = args[1] + "\\t" + args[2] + "\\t" + args[3] + "\\n";
  appendFile("books.tsv", item);
} else if (args.length === 1 && isFile("books.tsv")) {
  const rows = readFileLines("books.tsv");
  const order = new Array(rows.length).fill(0);
  for (let i = 0; i < rows.length; i++) {
    let pos = i;
    const date = ut_scalar_slice(rows[i], 0, 10);
    while (pos > 0 && ut_scalar_compare(ut_scalar_slice(rows[order[pos - 1]], 0, 10), date) > 0) {
      order[pos] = order[pos - 1];
      pos--;
    }
    order[pos] = i;
  }
  for (let j = 0; j < rows.length; j++) {
    const row = rows[order[j]];
    if (args[0] === "categories") {
      let k = j + 1;
      while (k < rows.length && category(rows[order[k]]) !== category(row)) {
        k++;
      }
      if (k === rows.length) {
        console.log(row);
      }
    } else if (args[0] === "all" || (args[0] === "latest" && j === rows.length - 1)) {
      console.log(row);
    }
  }
}`,
  python: `def tag(text):
    result = ""
    pos = 11
    while pos < ut_scalar_length(text) and ut_scalar_at(text, pos) != "\\t":
        result += ut_scalar_at(text, pos)
        pos += 1
    return result

params = sys.argv[1:]
if len(params) == 4 and params[0] == "add":
    record = params[1] + "\\t" + params[2] + "\\t" + params[3] + "\\n"
    append_file("books.tsv", record)
elif len(params) == 1 and is_file("books.tsv"):
    records = read_file_lines("books.tsv")
    n = len(records)
    by_rank = [0] * n
    latest = [1] * n
    for i in range(n):
        date = ut_scalar_slice(records[i], 0, 10)
        before = 0
        for j in range(n):
            other = ut_scalar_slice(records[j], 0, 10)
            if ut_scalar_compare(other, date) < 0 or (other == date and j < i):
                before += 1
            elif i != j and tag(records[i]) == tag(records[j]):
                latest[i] = 0
        by_rank[before] = i
    for rank in range(n):
        k = by_rank[rank]
        if params[0] == "all" or (params[0] == "latest" and rank + 1 == n) or (params[0] == "categories" and latest[k] == 1):
            print(records[k])`,
  go: `func group(line string) string {
    end := 11
    for end < ut_scalar_length(line) && ut_scalar_at(line, end) != "\\t" {
        end++
    }
    return ut_scalar_slice(line, 11, end)
}

func main() {
    args := os.Args[1:]
    if len(args) == 4 && args[0] == "add" {
        line := fmt.Sprintf("%s\\t%s\\t%s\\n", args[1], args[2], args[3])
        utAppendFile("books.tsv", line)
    } else if len(args) == 1 && utIsFile("books.tsv") {
        items := utReadFileLines("books.tsv")
        size := len(items)
        order := make([]int, size)
        for i := 0; i < size; i++ {
            order[i] = i
        }
        for limit := size; limit > 1; limit-- {
            for j := 1; j < limit; j++ {
                left := order[j - 1]
                right := order[j]
                if ut_scalar_compare(ut_scalar_slice(items[left], 0, 10), ut_scalar_slice(items[right], 0, 10)) > 0 {
                    order[j] = left
                    order[j - 1] = right
                }
            }
        }
        for k := 0; k < size; k++ {
            row := items[order[k]]
            if args[0] == "all" || (args[0] == "latest" && k + 1 == size) {
                fmt.Println(row)
            } else if args[0] == "categories" {
                last := k
                for m := k + 1; m < size; m++ {
                    if group(items[order[m]]) == group(row) {
                        last = m
                    }
                }
                if last == k {
                    fmt.Println(row)
                }
            }
        }
    }
}`,
  rust: `fn label(row: &str) -> String {
    let mut at = 11;
    while at < ut_scalar_length(row) && ut_scalar_at(row, at) != "\\t" {
        at += 1;
    }
    ut_scalar_slice(row, 11, at)
}

fn main() {
    let args = std::env::args().skip(1).collect::<Vec<String>>();
    if args.len() == 4 && args[0] == "add" {
        let entry = format!("{}\\t{}\\t{}\\n", args[1], args[2], args[3]);
        append_file("books.tsv", &entry);
    } else if args.len() == 1 && is_file("books.tsv") {
        let entries = read_file_lines("books.tsv");
        let n = entries.len() as i64;
        let mut used = vec![0; n as usize];
        for rank in 0..n {
            let mut selected: i64 = -1;
            for k in 0..n {
                if used[k as usize] == 0 {
                    let date = ut_scalar_slice(&entries[k as usize], 0, 10);
                    if selected == -1 || ut_scalar_compare(&date, &ut_scalar_slice(&entries[selected as usize], 0, 10)) < 0 {
                        selected = k;
                    }
                }
            }
            used[selected as usize] = 1;
            let row = &entries[selected as usize];
            if args[0] == "categories" {
                let mut newer = 0;
                for i in 0..n {
                    if used[i as usize] == 0 && label(&entries[i as usize]) == label(row) {
                        newer += 1;
                    }
                }
                if newer == 0 {
                    println!("{}", row);
                }
            } else if args[0] == "all" || (args[0] == "latest" && rank == n - 1) {
                println!("{}", row);
            }
        }
    }
}`,
});

/* eslint-disable local/no-changelog-comments -- The dates are literal database fields. */
const rows = [
  ['2024-06-02', 'story', 'The second day'],
  ['2021-01-03', 'poésie', 'Café'],
  ['2024-06-02', 'story', 'Moonrise'],
  ['2024-06-01', 'story', 'Before dawn'],
  ['2019-10-10', 'poésie', 'Été'],
  ['2023-08-12', 'art', 'Posters'],
];
/* eslint-enable local/no-changelog-comments */
const file = (items) => items.map((item) => `${item.join('\t')}\n`).join('');
const files = { 'books.tsv': file(rows) };

export const records = {
  pageid: 7993,
  revision: 420397,
  source: `import { appendFile, readFileLines, isFile } from './common-library.mjs';\n\n${programs.javascript}\n`,
  sources: {
    python: `import sys\nfrom common_library import append_file, read_file_lines, is_file\n\n${programs.python}\n`,
    go: `package main\n\nimport (\n    "fmt"\n    "os"\n)\n\n${programs.go}\n`,
    rust: `mod common_library;\nuse common_library::{append_file, read_file_lines, is_file};\n\n${programs.rust}\n`,
  },
  runs: [
    {
      args: ['add', ...rows[0]],
      written: { 'books.tsv': file([rows[0]]) },
      stdout: '',
    },
    {
      args: ['add', ...rows[1]],
      files: { 'books.tsv': file([rows[0]]) },
      written: { 'books.tsv': file(rows.slice(0, 2)) },
      stdout: '',
    },
    { args: ['latest'], stdout: '' },
    { args: ['categories'], files: { 'books.tsv': '' }, stdout: '' },
    { args: ['latest'], files, stdout: file([rows[2]]) },
    {
      args: ['all'],
      files,
      stdout: file([4, 1, 5, 3, 0, 2].map((i) => rows[i])),
    },
    {
      args: ['categories'],
      files,
      stdout: file([1, 5, 2].map((i) => rows[i])),
    },
  ],
};
