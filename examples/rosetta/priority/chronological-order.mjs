import { withText } from './strings.mjs';

// Page 21766. A title can contain numbers. Read the year beside the era,
// then sort row indices so spacing and punctuation survive unchanged.
const programs = withText({
  javascript: `function year(row) {
  const chars = ut_scalar_characters(row);
  const digits = ut_scalar_characters("0123456789");
  let last = chars.length - 3;
  let sign = 1;
  if (chars[last] === "B") {
    sign = -1;
    last--;
  }
  while (chars[last] === " " || chars[last] === "\\t") last--;
  let start = last;
  while (start > 0 && chars[start - 1] !== " " && chars[start - 1] !== "\\t") start--;
  let number = 0;
  for (let i = start; i < last + 1; i++) {
    let digit = 0;
    while (digit < 10 && chars[i] !== digits[digit]) digit++;
    number = number * 10 + digit;
  }
  return number * sign;
}

const rows = readFileLines("table.txt");
const years = new Array(rows.length).fill(0);
const order = new Array(rows.length).fill(0);
for (let i = 0; i < rows.length; i++) {
  years[i] = year(rows[i]);
  let pos = i;
  while (pos > 0 && years[order[pos - 1]] > years[i]) {
    order[pos] = order[pos - 1];
    pos--;
  }
  order[pos] = i;
}
for (let j = 0; j < rows.length; j++) {
  console.log(rows[order[j]]);
}`,
  python: `def signed_year(line):
    letters = ut_scalar_characters(line)
    decimal = ut_scalar_characters("0123456789")
    place = 1
    index = len(letters) - 3
    if letters[index] == "B":
        place = -1
        index -= 1
    while letters[index] == " " or letters[index] == "\\t":
        index -= 1
    total = 0
    while index >= 0 and letters[index] != " " and letters[index] != "\\t":
        for digit in range(10):
            if letters[index] == decimal[digit]:
                total += place * digit
        place *= 10
        index -= 1
    return total

lines = read_file_lines("table.txt")
keys = [0] * (len(lines))
used = [0] * (len(lines))
for i in range(len(lines)):
    keys[i] = signed_year(lines[i])
for step in range(len(lines)):
    first = -1
    for j in range(len(lines)):
        if used[j] == 0:
            if first < 0 or keys[j] < keys[first]:
                first = j
    print(lines[first])
    used[first] = 1`,
  go: `func dateKey(row string) int {
    symbols := ut_scalar_characters(row)
    digits := ut_scalar_characters("0123456789")
    end := len(symbols) - 3
    before := symbols[end] == "B"
    if before {
        end--
    }
    for symbols[end] == " " || symbols[end] == "\\t" {
        end--
    }
    start := end
    for start > 0 && symbols[start - 1] != " " && symbols[start - 1] != "\\t" {
        start--
    }
    value := 0
    for i := start; i < end + 1; i++ {
        for d := 0; d < 10; d++ {
            if symbols[i] == digits[d] {
                value = value * 10 + d
            }
        }
    }
    if before {
        return -value
    }
    return value
}

func main() {
    rows := utReadFileLines("table.txt")
    dates := make([]int, len(rows))
    indices := make([]int, len(rows))
    for i := 0; i < len(rows); i++ {
        dates[i] = dateKey(rows[i])
    }
    for j := 0; j < len(rows); j++ {
        rank := 0
        for k := 0; k < len(rows); k++ {
            if dates[k] < dates[j] || (dates[k] == dates[j] && k < j) {
                rank++
            }
        }
        indices[rank] = j
    }
    for n := 0; n < len(rows); n++ {
        fmt.Println(rows[indices[n]])
    }
}`,
  rust: `fn signed_date(row: &str) -> i64 {
    let data = ut_scalar_characters(row);
    let numbers = ut_scalar_characters("0123456789");
    let mut pos = data.len() as i64 - 3;
    let mut weight = 1;
    if data[pos as usize] == "B" {
        weight = -1;
        pos -= 1;
    }
    while data[pos as usize] == " " || data[pos as usize] == "\\t" {
        pos -= 1;
    }
    let mut result = 0;
    while pos >= 0 && data[pos as usize] != " " && data[pos as usize] != "\\t" {
        let mut d = 0;
        while d < 10 && numbers[d as usize] != data[pos as usize] {
            d += 1;
        }
        result += d * weight;
        weight *= 10;
        pos -= 1;
    }
    result
}

fn main() {
    let lines = read_file_lines("table.txt");
    let count = lines.len() as i64;
    let mut dates = vec![0; count as usize];
    let mut slots = vec![0; count as usize];
    for i in 0..count {
        dates[i as usize] = signed_date(&lines[i as usize]);
        slots[i as usize] = i;
    }
    let mut limit = count;
    while limit > 1 {
        for j in 1..limit {
            let left = slots[(j - 1) as usize];
            let right = slots[j as usize];
            if dates[left as usize] > dates[right as usize] {
                slots[(j - 1) as usize] = right;
                slots[j as usize] = left;
            }
        }
        limit -= 1;
    }
    for k in 0..count {
        println!("{}", lines[slots[k as usize] as usize]);
    }
}`,
});

const table = [
  'Pi                250  BCE',
  'Magic Squares     2200 BCE',
  'Kwarizmi          830  CE',
  'Dice              3000 BCE',
  'Liber Abaci       1202 CE',
  "Euclid's Elements 300  BCE",
  "Euler's Number    1727 CE",
  'The Abacus        1200 CE',
];
const narrow = table
  .filter((line) => !line.startsWith('Euclid'))
  .map((line) => line.slice(0, 15) + line.slice(18));
const numbered = [table[0], 'FTSE 100          1984 CE', ...table.slice(1)];

function yearKey(row) {
  const [, year, era] = /\s(\d+)\s+(BCE|CE)$/u.exec(row);
  return Number(year) * (era === 'BCE' ? -1 : 1);
}

function run(rows, end, separator = '\n') {
  const ordered = [...rows].sort((a, b) => yearKey(a) - yearKey(b));
  return {
    files: { 'table.txt': rows.join(separator) + end },
    stdout: ordered.map((line) => `${line}\n`).join(''),
  };
}

export const chronologicalOrder = {
  pageid: 21766,
  revision: 420800,
  source: `import { readFileLines } from './common-library.mjs';\n\n${programs.javascript}\n`,
  sources: {
    python: `from common_library import read_file_lines\n\n${programs.python}\n`,
    go: `package main\n\nimport "fmt"\n\n${programs.go}\n`,
    rust: `mod common_library;\nuse common_library::read_file_lines;\n\n${programs.rust}\n`,
  },
  runs: [
    ...[table, narrow, numbered].flatMap((rows) => [
      run(rows, ''),
      run(rows, '\n'),
    ]),
    run(
      ['π 2\t1 CE', 'A   1 BCE', 'B   1 BCE', 'C 200 BCE', 'D 10 CE'],
      '\r\n',
      '\r\n'
    ),
    run([], ''),
  ],
};
