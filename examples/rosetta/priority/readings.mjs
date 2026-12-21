// Read the station's decimal values in thousandths. Each program scans the
// input once, and only the second task keeps the dates of earlier records.
function javascript(stats) {
  return `import { readFileBytes } from "./common-library.mjs";

const data = readFileBytes("readings.txt");
let cursor = 0;
${
  stats
    ? `let total = 0;
let samples = 0;
let gap = 0;
let longest = 0;`
    : `const dates = [];
let errors = 0;
let complete = 0;`
}
while (cursor < data.length) {
  let column = 0;
  let date = 0;
  let valid = 0;
  let good = 1;
  ${stats ? 'let value = 0;\n  let sum = 0;\n  const previous = gap;\n  const peak = longest;' : ''}
  while (cursor < data.length && data[cursor] !== 10) {
    const start = cursor;
    let number = 0;
    let sign = 1;
    let digits = 0;
    let fraction = 0;
    let scale = 1;
    while (cursor < data.length && data[cursor] !== 9 && data[cursor] !== 10 && data[cursor] !== 13 && data[cursor] !== 32) {
      const c = data[cursor];
      const offset = cursor - start;
      if (column === 0 && (offset === 4 || offset === 7)) {
        if (c !== 45) good = 0;
      } else {
        if (c >= 48 && c <= 57) {
          digits++;
          number = number * 10 + c - 48;
          if (fraction === 1) scale *= 10;
        } else {
          if (column > 0 && offset === 0 && (c === 43 || c === 45)) {
            if (c === 45) sign = -1;
          } else {
            if (c === 46 && column % 2 === 1 && fraction === 0 && digits > 0) {
              fraction = 1;
            } else {
              good = 0;
            }
          }
        }
      }
      cursor++;
    }
    if (cursor > start) {
      if (digits === 0 || (fraction === 1 && scale === 1)) good = 0;
      if (column === 0) {
        if (cursor - start !== 10) good = 0;
        date = number;
      } else {
        if (column % 2 === 1) {
          ${
            stats
              ? `if (scale > 1000) good = 0;
          while (scale < 1000) {
            number *= 10;
            scale *= 10;
          }
          value = sign * number;`
              : 'if (scale > 1000) good = 0;'
          }
        } else {
          if (number * sign > 0) {
            valid++;
            ${
              stats
                ? `sum += value;
            gap = 0;
          } else {
            gap++;
            if (gap > longest) longest = gap;`
                : ''
            }
          }
        }
      }
      column++;
    }
    if (cursor < data.length && data[cursor] !== 10) cursor++;
  }
  cursor++;
  if (column !== 49 || good === 0) {
    ${stats ? 'gap = previous;\n    longest = peak;\n    console.log("invalid");' : 'errors++;'}
  } else {
    ${
      stats
        ? `total += sum;
    samples += valid;
    let mean = "NA";
    if (valid > 0) mean = \`\${sum}/\${valid}\`;
    console.log(\`\${date} \${valid} \${sum} \${mean}\`);`
        : `if (valid === 24) complete++;
    let matches = 0;
    for (let k = 0; k < dates.length; k++) {
      if (dates[k] === date) matches++;
    }
    if (matches === 1) console.log(\`duplicate \${date}\`);
    dates.push(date);`
    }
  }
}
${
  stats
    ? `let average = "NA";
if (samples > 0) average = \`\${total}/\${samples}\`;
console.log(\`total \${samples} \${total} \${average} gap \${longest}\`);`
    : 'console.log(`invalid ${errors} complete ${complete}`);'
}
`;
}

function python(stats) {
  return `from common_library import read_file_bytes

stream = read_file_bytes("readings.txt")
${
  stats
    ? `grand = 0
count = 0
best = 0
streak = 0`
    : `seen = []
bad = 0
full = 0`
}
position = 0
while position < len(stream):
    fields = []
    ok = 1
    while position < len(stream) and stream[position] != 10:
        if stream[position] == 32 or stream[position] == 9 or stream[position] == 13:
            position += 1
        else:
            field = len(fields)
            negative = 0
            power = 0
            integer = 0
            digits = 0
            first = position
            if field > 0:
                if stream[position] == 45:
                    negative = 1
                    position += 1
                else:
                    if stream[position] == 43:
                        position += 1
            while position < len(stream) and stream[position] > 32:
                byte = stream[position]
                if field == 0 and (position == first + 4 or position == first + 7):
                    if byte != 45:
                        ok = 0
                else:
                    if byte == 46 and field % 2 == 1 and power == 0 and digits > 0:
                        power = 1
                    else:
                        if byte < 48 or byte > 57:
                            ok = 0
                        else:
                            digits += 1
                            integer = integer * 10 + byte - 48
                            if power > 0:
                                power += 1
                position += 1
            if digits == 0 or power == 1 or power > 4:
                ok = 0
            if field == 0 and position - first != 10:
                ok = 0
            if field % 2 == 1:
                if power == 0:
                    power = 1
                while power < 4:
                    integer *= 10
                    power += 1
            if negative == 1:
                integer = 0 - integer
            fields.append(integer)
            if position < len(stream) and stream[position] < 32 and stream[position] != 10 and stream[position] != 9 and stream[position] != 13:
                ok = 0
                position += 1
    position += 1
    if ok == 0 or len(fields) != 49:
        ${stats ? 'print("invalid")' : 'bad += 1'}
    else:
        stamp = fields[0]
        working = 0
        ${stats ? 'subtotal = 0' : ''}
        for meter in range(24):
            if fields[2 * meter + 2] >= 1:
                working += 1
                ${
                  stats
                    ? `subtotal += fields[2 * meter + 1]
                streak = 0
            else:
                streak += 1
                if streak > best:
                    best = streak
        grand += subtotal
        count += working
        mean = "NA"
        if working > 0:
            mean = f"{subtotal}/{working}"
        print(f"{stamp} {working} {subtotal} {mean}")`
                    : `
        if working == 24:
            full += 1
        copies = 0
        for other in seen:
            if other == stamp:
                copies += 1
        if copies == 1:
            print(f"duplicate {stamp}")
        seen.append(stamp)`
                }
${
  stats
    ? `average = "NA"
if count > 0:
    average = f"{grand}/{count}"
print(f"total {count} {grand} {average} gap {best}")`
    : 'print(f"invalid {bad} complete {full}")'
}
`;
}

function go(stats) {
  return `package main

import "fmt"

func main() {
    input := utReadFileBytes("readings.txt")
    ${
      stats
        ? `total := 0
    pairs := 0
    run := 0
    maximum := 0`
        : `history := []int{}
    invalid := 0
    complete := 0`
    }
    pos := 0
    for pos < len(input) {
        end := pos
        for end < len(input) && input[end] != 10 {
            end++
        }
        row := []int{}
        errorFlag := 0
        for pos < end {
            for pos < end && (input[pos] == 32 || input[pos] == 9 || input[pos] == 13) {
                pos++
            }
            if pos < end {
                start := pos
                for pos < end && input[pos] != 32 && input[pos] != 9 && input[pos] != 13 {
                    pos++
                }
                field := len(row)
                sign := 1
                mantissa := 0
                point := 0
                digitCount := 0
                for k := start; k < pos; k++ {
                    ch := input[k]
                    if field == 0 && (k - start == 4 || k - start == 7) {
                        if ch != 45 {
                            errorFlag = 1
                        }
                    } else {
                        if ch >= 48 && ch <= 57 {
                            mantissa = mantissa * 10 + ch - 48
                            digitCount++
                        } else {
                            if k == start && field > 0 && (ch == 45 || ch == 43) {
                                if ch == 45 {
                                    sign = -1
                                }
                            } else {
                                if ch == 46 && field % 2 == 1 && point == 0 && digitCount > 0 {
                                    point = k + 1
                                } else {
                                    errorFlag = 1
                                }
                            }
                        }
                    }
                }
                if digitCount == 0 || (field == 0 && pos - start != 10) {
                    errorFlag = 1
                }
                if field % 2 == 1 {
                    if point == pos || (point > 0 && pos - point > 3) {
                        errorFlag = 1
                    }
                    if point == 0 {
                        point = pos
                    }
                    for pos - point < 3 {
                        mantissa *= 10
                        point--
                    }
                }
                row = append(row, sign * mantissa)
            }
        }
        pos = end + 1
        if errorFlag == 1 || len(row) != 49 {
            ${stats ? 'fmt.Println("invalid")' : 'invalid++'}
        } else {
            date := row[0]
            faults := 0
            ${stats ? 'amount := 0' : ''}
            for flag := 2; flag <= 48; flag += 2 {
                if row[flag] <= 0 {
                    faults++
                    ${
                      stats
                        ? `run++
                    if run > maximum {
                        maximum = run
                    }
                } else {
                    run = 0
                    amount += row[flag - 1]`
                        : ''
                    }
                }
            }
            ${
              stats
                ? `n := 24 - faults
            total += amount
            pairs += n
            ratio := "NA"
            if n > 0 {
                ratio = fmt.Sprintf("%v/%v", amount, n)
            }
            fmt.Println(fmt.Sprintf("%v %v %v %v", date, n, amount, ratio))`
                : `if faults == 0 {
                complete++
            }
            found := 0
            for index := 0; index < len(history); index++ {
                if history[index] == date {
                    found++
                }
            }
            if found == 1 {
                fmt.Println(fmt.Sprintf("duplicate %v", date))
            }
            history = append(history, date)`
            }
        }
    }
    ${
      stats
        ? `mean := "NA"
    if pairs > 0 {
        mean = fmt.Sprintf("%v/%v", total, pairs)
    }
    fmt.Println(fmt.Sprintf("total %v %v %v gap %v", pairs, total, mean, maximum))`
        : 'fmt.Println(fmt.Sprintf("invalid %v complete %v", invalid, complete))'
    }
}
`;
}

function rust(stats) {
  return `mod common_library;
use common_library::read_file_bytes;

fn main() {
    let bytes = read_file_bytes("readings.txt");
    ${
      stats
        ? `let mut sum: i64 = 0;
    let mut count: i64 = 0;
    let mut missing: i64 = 0;
    let mut longest: i64 = 0;`
        : `let mut stamps: Vec<i64> = Vec::new();
    let mut malformed: i64 = 0;
    let mut perfect: i64 = 0;`
    }
    let mut i: i64 = 0;
    while i < bytes.len() as i64 {
        let mut values: Vec<i64> = Vec::new();
        let mut valid: i64 = 1;
        let mut length: i64 = 0;
        let mut factor: i64 = 1;
        let mut value: i64 = 0;
        let mut divisor: i64 = 0;
        let mut numbers: i64 = 0;
        let mut done: i64 = 0;
        while done == 0 {
            let mut c: i64 = 10;
            if i < bytes.len() as i64 {
                c = bytes[i as usize];
            }
            i += 1;
            let col = values.len() as i64;
            if c == 10 || c == 9 || c == 32 || c == 13 {
                if c == 10 {
                    done = 1;
                }
                if length > 0 {
                    if numbers == 0 || divisor == 1 || divisor > 1000 || (col == 0 && length != 10) {
                        valid = 0;
                    }
                    if col % 2 == 1 {
                        if divisor == 0 {
                            divisor = 1;
                        }
                        while divisor < 1000 {
                            value *= 10;
                            divisor *= 10;
                        }
                    }
                    values.push(value * factor);
                    length = 0;
                    value = 0;
                    factor = 1;
                    divisor = 0;
                    numbers = 0;
                }
            } else {
                if col == 0 && (length == 4 || length == 7) {
                    if c != 45 {
                        valid = 0;
                    }
                } else {
                    if col > 0 && length == 0 && (c == 43 || c == 45) {
                        if c == 45 {
                            factor = -1;
                        }
                    } else {
                        if c == 46 && col % 2 == 1 && divisor == 0 && numbers > 0 {
                            divisor = 1;
                        } else {
                            if c >= 48 && c <= 57 {
                                value = 10 * value + c - 48;
                                numbers += 1;
                                divisor *= 10;
                            } else {
                                valid = 0;
                            }
                        }
                    }
                }
                length += 1;
            }
        }
        if valid == 1 && values.len() as i64 == 49 {
            let day = values[0];
            let mut hits: i64 = 0;
            ${stats ? 'let mut daily: i64 = 0;' : ''}
            for j in 1..25 {
                let idx = j * 2;
                if values[idx as usize] > 0 {
                    hits += 1;
                    ${
                      stats
                        ? `daily += values[(idx - 1) as usize];
                    missing = 0;
                } else {
                    missing += 1;
                    if longest < missing {
                        longest = missing;
                    }`
                        : ''
                    }
                }
            }
            ${
              stats
                ? `sum += daily;
            count += hits;
            let mut ratio = String::from("NA");
            if hits > 0 {
                ratio = format!("{}/{}", daily, hits);
            }
            println!("{} {} {} {}", day, hits, daily, ratio);`
                : `if hits == 24 {
                perfect += 1;
            }
            let mut duplicates: i64 = 0;
            for k in 0..stamps.len() as i64 {
                if stamps[k as usize] == day {
                    duplicates += 1;
                }
            }
            if duplicates == 1 {
                println!("duplicate {}", day);
            }
            stamps.push(day);`
            }
        } else {
            ${stats ? 'println!("invalid");' : 'malformed += 1;'}
        }
    }
    ${
      stats
        ? `let mut mean = String::from("NA");
    if count > 0 {
        mean = format!("{}/{}", sum, count);
    }
    println!("total {} {} {} gap {}", count, sum, mean, longest);`
        : 'println!("invalid {} complete {}", malformed, perfect);'
    }
}
`;
}

// Independent line and field oracle. Only the outputs of the station's
// record format (three or fewer decimal places) need exact comparison.
function report(label, count, sum) {
  const ratio = count ? `${sum}/${count}` : 'NA';
  return `${label} ${count} ${sum} ${ratio}`;
}

export function readingsRun(pageid, contents) {
  const lines = contents.split(/\r?\n/u);
  if (lines.at(-1) === '') {
    lines.pop();
  }
  const output = [];
  const dates = new Map();
  let errors = 0;
  let perfect = 0;
  let gap = 0;
  let longest = 0;
  let total = 0;
  let samples = 0;
  for (const line of lines) {
    const [stamp, ...pairs] = line.trim().split(/[ \t]+/u);
    const matches = pairs.every((field, i) =>
      (i % 2 ? /^[+-]?\d+$/u : /^[+-]?\d+(?:\.\d{1,3})?$/u).test(field)
    );
    if (
      !/^\d{4}-\d{2}-\d{2}$/u.test(stamp) ||
      pairs.length !== 48 ||
      !matches
    ) {
      errors++;
      if (pageid === 1440) {
        output.push('invalid');
      }
      continue;
    }
    const date = Number(stamp.replaceAll('-', ''));
    dates.set(date, (dates.get(date) ?? 0) + 1);
    let sum = 0;
    let valid = 0;
    for (let i = 0; i < pairs.length; i += 2) {
      if (Number(pairs[i + 1]) > 0) {
        gap = 0;
        valid++;
        sum += Math.round(Number(pairs[i]) * 1000);
      } else {
        longest = Math.max(longest, ++gap);
      }
    }
    if (valid === 24) {
      perfect++;
    }
    total += sum;
    samples += valid;
    if (pageid === 1440) {
      output.push(report(date, valid, sum));
    } else if (dates.get(date) === 2) {
      output.push(`duplicate ${date}`);
    }
  }
  output.push(
    pageid === 1440
      ? `${report('total', samples, total)} gap ${longest}`
      : `invalid ${errors} complete ${perfect}`
  );
  return {
    files: { 'readings.txt': contents },
    stdout: `${output.join('\n')}\n`,
  };
}

function record(date, values, unavailable = []) {
  const pairs = values.map((value, i) =>
    unavailable.includes(i) ? '0.000\t-2' : `${value}.000\t1`
  );
  return [date, ...pairs].join('\t');
}

const stamp = (day) => `1991-${day}`;
const clean = record(stamp('03-30'), Array(24).fill(10));
const sample = `${[
  clean,
  record(
    stamp('03-31'),
    [
      10, 10, 10, 10, 10, 10, 10, 20, 20, 20, 35, 50, 60, 40, 30, 30, 30, 25,
      20, 20, 20, 20, 20, 35,
    ]
  ),
  record(
    stamp('03-31'),
    Array(24).fill(40),
    Array.from({ length: 23 }, (_, i) => i + 1)
  ),
  record(
    stamp('04-01'),
    [
      0, 13, 16, 21, 24, 22, 20, 18, 29, 44, 50, 43, 38, 27, 27, 24, 23, 18, 12,
      13, 14, 15, 13, 10,
    ],
    [0]
  ),
  record(
    stamp('04-02'),
    [
      8, 9, 11, 12, 12, 12, 27, 26, 27, 33, 32, 31, 29, 31, 25, 25, 24, 21, 17,
      14, 15, 12, 12, 10,
    ]
  ),
  record(
    stamp('04-03'),
    [
      10, 9, 10, 10, 9, 10, 15, 24, 28, 24, 18, 14, 12, 13, 14, 15, 14, 15, 13,
      13, 13, 12, 10, 10,
    ]
  ),
].join('\n')}\n`;
const mixed = `  ${stamp('01-01')}\t-4.1 +2  +1.501 1  2.15 3${'  123 0'.repeat(21)}`;
const offline = stamp('01-02') + '  -7.215  -1'.repeat(24);
const malformed = [
  clean.replace('-03-', '/03-'),
  clean.slice(0, -2),
  offline.slice(0, -3),
  clean.replace('10.000', '1.0001'),
  `${clean} 1`,
  clean.replace('10.000', '1.2.3'),
  clean.replace('10.000', '-'),
  clean.replace('1\t10.', '1.0\t10.'),
  clean,
].join('\n');

export const readings = [1440, 1447].map((pageid) => {
  const stats = pageid === 1440;
  const inputs = [
    sample,
    [mixed, offline, clean, offline, offline].join('\r\n'),
    offline,
    '',
  ];
  inputs.push(malformed);
  return {
    pageid,
    revision: stats ? 420964 : 420567,
    source: javascript(stats),
    sources: { python: python(stats), go: go(stats), rust: rust(stats) },
    runs: inputs.map((contents) => readingsRun(pageid, contents)),
  };
});
