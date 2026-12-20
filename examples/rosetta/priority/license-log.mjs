import { withText } from './strings.mjs';

// Each event takes effect in file order. Keep distinct checkouts even
// when the daemon records both at the same second.
const date = (second) => `2008/10/03_08:39:${second}`;
const event = (out, time, job) =>
  `License ${out ? 'OUT' : 'IN '} @ ${date(time)} for job ${job}`;
const log = (rows, end = '\n') => rows.map((row) => event(...row)).join(end);

const programs = withText({
  javascript: `const lines = readFileLines("mlijobs.txt");
let active = 0;
let peak = 0;
let times = "";
for (let i = 0; i < lines.length; i++) {
  if (ut_scalar_at(lines[i], 8) === "O") {
    active++;
    if (active > peak) {
      peak = active;
      times = "";
    }
    if (active === peak) {
      const stamp = ut_scalar_slice(lines[i], 14, 33);
      times += "\\n" + stamp;
    }
  } else {
    active--;
  }
}
console.log(\`\${peak}\${times}\`);`,
  python: `records = read_file_lines("mlijobs.txt")
high = 0
count = 0
for row in records:
    if ut_scalar_slice(row, 8, 11) == "OUT":
        count += 1
        if high < count:
            high = count
    else:
        count -= 1
print(high)
count = 0
for item in records:
    if ut_scalar_at(item, 8) == "I":
        count -= 1
    else:
        count += 1
        if count == high:
            print(ut_scalar_slice(item, 14, 33))`,
  go: `func main() {
    entries := utReadFileLines("mlijobs.txt")
    used := 0
    maximum := 0
    stamps := ""
    for _, entry := range entries {
        if ut_scalar_at(entry, 8) == "I" {
            used--
        } else {
            used++
            if used >= maximum {
                moment := ut_scalar_slice(entry, 14, 33)
                if used > maximum {
                    maximum = used
                    stamps = ""
                }
                stamps += "\\n"
                stamps += moment
            }
        }
    }
    fmt.Println(fmt.Sprintf("%v%v", maximum, stamps))
}`,
  rust: `fn main() {
    let events = read_file_lines("mlijobs.txt");
    let n = events.len() as i64;
    let mut best: i64 = 0;
    let mut running: i64 = 0;
    let mut first: i64 = 0;
    for i in 0..n {
        if ut_scalar_at(&events[i as usize], 8) == "I" {
            running -= 1;
        } else {
            running += 1;
            if running > best {
                first = i;
                best = running;
            }
        }
    }
    println!("{}", best);
    let mut free: i64 = 1;
    for j in first..n {
        if ut_scalar_at(&events[j as usize], 8) == "O" {
            free -= 1;
            if free == 0 {
                println!("{}", ut_scalar_slice(&events[j as usize], 14, 33));
            }
        } else {
            free += 1;
        }
    }
}`,
});

export const licenseLog = {
  pageid: 1404,
  revision: 420487,
  source: `import { readFileLines } from './common-library.mjs';\n\n${programs.javascript}\n`,
  sources: {
    python: `from common_library import read_file_lines\n\n${programs.python}\n`,
    go: `package main\n\nimport "fmt"\n\n${programs.go}\n`,
    rust: `mod common_library;\nuse common_library::read_file_lines;\n\n${programs.rust}\n`,
  },
  runs: [
    ['', '0\n'],
    [event(true, 12, 12), `1\n${date(12)}\n`],
    [
      `${log([
        [true, 20, 1],
        [false, 21, 1],
        [true, 22, 2],
        [true, 23, 3],
        [false, 25, 2],
        [true, 29, 4],
        [false, 30, 3],
        [false, 31, 4],
      ])}\n`,
      `2\n${date(23)}\n${date(29)}\n`,
    ],
    [
      log(
        [
          [true, 57, 0],
          [false, 57, 0],
          [true, 57, 10],
          [false, 58, 10],
        ],
        '\r\n'
      ),
      `1\n${date(57)}\n${date(57)}\n`,
    ],
  ].map(([contents, stdout]) => ({
    files: { 'mlijobs.txt': contents },
    stdout,
  })),
};
