import { withText } from './strings.mjs';

// The task excludes quotes and embedded delimiters. Keep the original
// spelling of signed fields, including leading zeroes, and append the sum.
const programs = withText({
  javascript: `const lines = readFileLines("table.csv");
let result = "";
if (lines.length > 0) {
  result = lines[0] + ",SUM\\n";
}
for (let i = 1; i < lines.length; i++) {
  const row = lines[i];
  const n = ut_scalar_length(row);
  let total = 0;
  let value = 0;
  let sign = 1;
  for (let j = 0; j <= n; j++) {
    const ch = ut_scalar_at(row, j);
    if (j === n || ch === ",") {
      total += sign * value;
      sign = 1;
      value = 0;
    } else {
      if (ch === "-") {
        sign = -1;
      }
      for (let d = 0; d < 10; d++) {
        if (ut_scalar_at("0123456789", d) === ch) {
          value = value * 10 + d;
        }
      }
    }
  }
  result = \`\${result}\${row},\${total}\\n\`;
}
writeFile("table.csv", result);
console.log(lines.length);`,
  python: `rows = read_file_lines("table.csv")
output = ""
for index in range(len(rows)):
    line = rows[index]
    output += line
    if index == 0:
        output += ",SUM\\n"
    else:
        pos = ut_scalar_length(line)
        place = 1
        subtotal = 0
        amount = 0
        while pos > 0:
            pos -= 1
            ch = ut_scalar_at(line, pos)
            if ch == ",":
                amount += subtotal
                subtotal = 0
                place = 1
            else:
                if ch == "-":
                    subtotal = 0 - subtotal
                digit = 0
                while digit < 10 and ut_scalar_at("0123456789", digit) != ch:
                    digit += 1
                if digit < 10:
                    subtotal += place * digit
                    place *= 10
        amount += subtotal
        output = f"{output},{amount}\\n"
write_file("table.csv", output)
print(len(rows))`,
  go: `func main() {
    input := utReadFileLines("table.csv")
    updated := ""
    if len(input) > 0 {
        updated += input[0]
        updated += ",SUM\\n"
    }
    for i := 1; i < len(input); i++ {
        record := input[i]
        n := ut_scalar_length(record)
        sum := 0
        start := 0
        for end := 0; end <= n; end++ {
            if end == n || ut_scalar_at(record, end) == "," {
                number := 0
                factor := 1
                for pos := start; pos < end; pos++ {
                    symbol := ut_scalar_at(record, pos)
                    if symbol == "-" {
                        factor = -1
                    }
                    d := 0
                    for d < 10 && symbol != ut_scalar_at("0123456789", d) {
                        d++
                    }
                    if d < 10 {
                        number = number * 10 + factor * d
                    }
                }
                sum += number
                start = end + 1
            }
        }
        updated = fmt.Sprintf("%v%v,%v\\n", updated, record, sum)
    }
    utWriteFile("table.csv", updated)
    fmt.Println(len(input))
}`,
  rust: `fn main() {
    let rows = read_file_lines("table.csv");
    let mut output = String::new();
    let count = rows.len() as i64;
    for k in 0..count {
        let row = &rows[k as usize];
        output.push_str(row);
        if k == 0 {
            output.push_str(",SUM\\n");
        } else {
            let mut total: i64 = 0;
            let mut cell: i64 = 0;
            let mut negative = 0;
            for ch in ut_scalar_characters(row) {
                if ch == "," {
                    total += cell;
                    cell = 0;
                    negative = 0;
                } else {
                    if ch == "-" {
                        negative = 1;
                    }
                    for d in 0..10 {
                        if ch == ut_scalar_at("0123456789", d) {
                            cell *= 10;
                            if negative == 1 {
                                cell -= d;
                            } else {
                                cell += d;
                            }
                        }
                    }
                }
            }
            total += cell;
            output = format!("{},{}\\n", output, total);
        }
    }
    write_file("table.csv", &output);
    println!("{}", count);
}`,
});

export const csv = {
  pageid: 9630,
  revision: 420332,
  source: `import { readFileLines, writeFile } from './common-library.mjs';\n\n${programs.javascript}\n`,
  sources: {
    python: `from common_library import read_file_lines, write_file\n\n${programs.python}\n`,
    go: `package main\n\nimport "fmt"\n\n${programs.go}\n`,
    rust: `mod common_library;\nuse common_library::{read_file_lines, write_file};\n\n${programs.rust}\n`,
  },
  runs: [
    [
      'C1,C2,C3,C4,C5',
      '1,5,9,13,17',
      '2,6,10,14,18',
      '3,7,11,15,19',
      '4,8,12,16,20',
    ],
    ['α,β,🍏', '-12,9,0', '003,+9, -12', '10,30,-1'],
    ['one', '-123'],
    ['heading'],
    [],
  ].map((lines, i) => {
    const contents =
      lines.join(i === 1 ? '\r\n' : '\n') + (i === 0 ? '\n' : '');
    const written = lines
      .map((row, index) => {
        const sum =
          index === 0
            ? 'SUM'
            : row.split(',').reduce((n, cell) => n + Number(cell), 0);
        return `${row},${sum}\n`;
      })
      .join('');
    return {
      files: { 'table.csv': contents },
      written: { 'table.csv': written },
      stdout: `${lines.length}\n`,
    };
  }),
};
