import { withText } from './strings.mjs';

const marker = 'Traceback (most recent call last):';
const divider = '----------------';
const programs = withText({
  javascript: `const lines = readFileLines("Traceback.txt");
let block = "";
let matched = 0;
for (let i = 0; i <= lines.length; i++) {
  let line = "";
  if (i < lines.length) {
    line = lines[i];
  }
  if (line === "") {
    if (matched === 1) {
      console.log(block + "----------------");
    }
    block = "";
    matched = 0;
  } else {
    const n = ut_scalar_length(line);
    let pos = 0;
    while (block === "" && pos + 34 <= n && ut_scalar_slice(line, pos, pos + 34) !== "Traceback (most recent call last):") {
      pos++;
    }
    if (block !== "" || pos + 34 <= n) {
      block += ut_scalar_slice(line, pos, n);
      block += "\\n";
      for (let j = pos; j + 11 <= n; j++) {
        if (ut_scalar_slice(line, j, j + 11) === "SystemError") {
          matched = 1;
        }
      }
    }
  }
}`,
  python: `lines = read_file_lines("Traceback.txt")
current = 0
while current < len(lines):
    first = current
    while current < len(lines) and lines[current] != "":
        current += 1
    selected = 0
    captured = ""
    for i in range(first, current):
        text = lines[i]
        n = ut_scalar_length(text)
        start = 0
        if captured == "":
            start = n
            for j in range(n - 33):
                if start == n and ut_scalar_slice(text, j, j + 34) == "Traceback (most recent call last):":
                    start = j
        if start < n:
            for k in range(start, n - 10):
                if ut_scalar_slice(text, k, k + 11) == "SystemError":
                    selected = 1
            captured += ut_scalar_slice(text, start, n)
            captured += "\\n"
    if selected == 1:
        print(captured + "----------------")
    current += 1`,
  go: `func main() {
    lines := utReadFileLines("Traceback.txt")
    found := 0
    text := ""
    for _, row := range lines {
        if row == "" {
            if found == 1 {
                fmt.Println(text + "----------------")
            }
            text = ""
            found = 0
        } else {
            n := ut_scalar_length(row)
            start := 0
            active := 0
            if text != "" {
                active = 1
            }
            for i := 0; i < n; i++ {
                if active == 0 && i + 34 <= n && ut_scalar_slice(row, i, i + 34) == "Traceback (most recent call last):" {
                    start = i
                    active = 1
                }
                if active == 1 && i + 11 <= n && ut_scalar_slice(row, i, i + 11) == "SystemError" {
                    found = 1
                }
            }
            if active == 1 {
                text += ut_scalar_slice(row, start, n)
                text += "\\n"
            }
        }
    }
    if found == 1 {
        fmt.Println(text + "----------------")
    }
}`,
  rust: `fn main() {
    let rows = read_file_lines("Traceback.txt");
    let count = rows.len() as i64;
    let mut i = 0;
    while i < count {
        let mut block = String::new();
        let mut hit = 0;
        while i < count && rows[i as usize] != "" {
            let line = &rows[i as usize];
            let mut start = 0;
            let n = ut_scalar_length(line);
            if block == "" {
                while start < n && (start + 34 > n || ut_scalar_slice(line, start, start + 34) != "Traceback (most recent call last):") {
                    start += 1;
                }
            }
            if start < n {
                let mut end = n;
                while end >= start + 11 && hit == 0 {
                    if ut_scalar_slice(line, end - 11, end) == "SystemError" {
                        hit = 1;
                    }
                    end -= 1;
                }
                block.push_str(&ut_scalar_slice(line, start, n));
                block.push_str("\\n");
            }
            i += 1;
        }
        if hit == 1 {
            println!("{}----------------", block);
        }
        i += 1;
    }
}`,
});

export const traceback = {
  pageid: 14165,
  revision: 417606,
  source: `import { readFileLines } from './common-library.mjs';\n\n${programs.javascript}\n`,
  sources: {
    python: `from common_library import read_file_lines\n\n${programs.python}\n`,
    go: `package main\n\nimport "fmt"\n\n${programs.go}\n`,
    rust: `mod common_library;\nuse common_library::read_file_lines;\n\n${programs.rust}\n`,
  },
  runs: [
    [
      `SystemError\n${marker}\nValueError\n\n${marker}\n  SystemError: failed\n  details\n\n[log] ${marker} SystemError: offline`,
      `${marker}\n  SystemError: failed\n  details\n${divider}\n${marker} SystemError: offline\n${divider}\n`,
    ],
    [
      `\r\n🍏${marker}\r\nα\r\n[log] SystemError\r\n\r\n\r\nSystemError\r\n`,
      `${marker}\nα\n[log] SystemError\n${divider}\n`,
    ],
    [
      `SystemError ${marker}\nerror\n\nSystemError\n\n${marker}\nsystemerror\n`,
      '',
    ],
    ['', ''],
  ].map(([contents, stdout]) => ({
    files: { 'Traceback.txt': contents },
    stdout,
  })),
};
