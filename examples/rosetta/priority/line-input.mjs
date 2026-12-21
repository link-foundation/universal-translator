import { arithmetic } from './arithmetic.mjs';
import { withText } from './strings.mjs';

// Each scanner accepts a count on its own or a space-separated pair of
// signed decimal integers. The inputs are valid as specified by the tasks.
const scanners = withText({
  javascript: `function lineTotal(line) {
  let total = 0;
  let value = 0;
  let sign = 1;
  for (let i = 0; i < ut_scalar_length(line); i++) {
    const ch = ut_scalar_at(line, i);
    if (ch === " ") {
      total += sign * value;
      value = 0;
      sign = 1;
    } else if (ch === "-") {
      sign = -1;
    } else if (ch !== "+") {
      let digit = 0;
      while (digit < 10 && ut_scalar_at("0123456789", digit) !== ch) {
        digit++;
      }
      value = 10 * value + digit;
    }
  }
  return total + sign * value;
}`,
  python: `def line_total(text):
    result = 0
    part = 0
    place = 1
    pos = ut_scalar_length(text)
    while pos > 0:
        pos -= 1
        symbol = ut_scalar_at(text, pos)
        if symbol == "-":
            part = -part
        elif symbol == " ":
            result += part
            part = 0
            place = 1
        elif symbol != "+":
            digit = 9
            while digit > 0 and ut_scalar_at("0123456789", digit) != symbol:
                digit -= 1
            part += place * digit
            place *= 10
    return result + part`,
  go: `func lineTotal(line string) int {
    sum := 0
    current := 0
    factor := 1
    width := ut_scalar_length(line)
    for index := 0; index < width; index++ {
        token := ut_scalar_at(line, index)
        if token == "-" {
            factor = -1
        } else if token == " " {
            sum += current
            current = 0
            factor = 1
        } else if token != "+" {
            current *= 10
            for n := 0; n < 10; n++ {
                if token == ut_scalar_at("0123456789", n) {
                    current += n * factor
                }
            }
        }
    }
    return sum + current
}`,
  rust: `fn line_total(line: &str) -> i64 {
    let mut result: i64 = 0;
    let mut value: i64 = 0;
    let mut negative: i64 = 0;
    let mut pos: i64 = 0;
    while pos < ut_scalar_length(line) {
        let c = ut_scalar_at(line, pos);
        if c == "-" {
            negative = 1;
        } else if c == " " {
            result += value;
            value = 0;
            negative = 0;
        } else if c != "+" {
            let mut digit: i64 = 0;
            while digit < 10 && ut_scalar_at("0123456789", digit) != c {
                digit += 1;
            }
            value *= 10;
            if negative == 1 {
                value -= digit;
            } else {
                value += digit;
            }
        }
        pos += 1;
    }
    return result + value;
}`,
});

const single = {
  pageid: 4486,
  revision: 420236,
  javascript: 'console.log(lineTotal(readLine()));',
  python: 'print(line_total(read_line()))',
  go: `func main() {
    fmt.Println(lineTotal(utReadLine()))
}`,
  rust: `fn main() {
    let line = read_line();
    println!("{}", line_total(&line));
}`,
  runs: [
    { input: '2 2\n', stdout: '4\n' },
    { input: '3 2\n', stdout: '5\n' },
    { input: '  +1000    -1000  \r\n', stdout: '0\n' },
    { input: '-1000 -1000', stdout: '-2000\n' },
    { input: '1000 +1000\n', stdout: '2000\n' },
  ],
};

const pairs = {
  pageid: 9809,
  revision: 420709,
  javascript: `const count = lineTotal(readLine());
for (let i = 0; i < count; i++) {
  console.log(lineTotal(readLine()));
}`,
  python: `remaining = line_total(read_line())
while remaining > 0:
    print(line_total(read_line()))
    remaining -= 1`,
  go: `func main() {
    rows := lineTotal(utReadLine())
    for i := 0; i < rows; i++ {
        fmt.Println(lineTotal(utReadLine()))
    }
}`,
  rust: `fn main() {
    let header = read_line();
    let mut count = line_total(&header);
    while count > 0 {
        let pair = read_line();
        println!("{}", line_total(&pair));
        count -= 1;
    }
}`,
  runs: [
    { input: '5\n1 2\n10 20\n-3 5\n100 2\n5 5', stdout: '3\n30\n2\n102\n10\n' },
    { input: '3\r\n+3  -6\r\n-14 -7\r\n12 -12\r\n', stdout: '-3\n-21\n0\n' },
    { input: '0\n', stdout: '' },
  ],
};

const lines = {
  pageid: 9863,
  revision: 420708,
  javascript: `function show(text) {
  console.log(text);
}

let remaining = lineTotal(readLine());
while (remaining > 0) {
  show(readLine());
  remaining--;
}`,
  python: `def display(line: str):
    print(line)


count = line_total(read_line())
for i in range(count):
    display(read_line())`,
  go: `func display(text string) {
    fmt.Println(text)
}

func main() {
    count := lineTotal(utReadLine())
    for count > 0 {
        display(utReadLine())
        count--
    }
}`,
  rust: `fn show(text: &str) {
    println!("{}", text);
}

fn main() {
    let header = read_line();
    let mut left = line_total(&header);
    while left > 0 {
        let text = read_line();
        show(&text);
        left -= 1;
    }
}`,
  runs: [
    {
      input: '3\nhello\nhello world\nPack my Box with 5 dozen liquor jugs\n',
      stdout: 'hello\nhello world\nPack my Box with 5 dozen liquor jugs\n',
    },
    {
      input: '4\r\n  a  \r\n\r\n🍏 e\u0301\r\nlast',
      stdout: '  a  \n\n🍏 e\u0301\nlast\n',
    },
    { input: '0\n', stdout: '' },
  ],
};

const consoleText = {
  pageid: 2323,
  revision: 419450,
  javascript: `const label = readLine();
const number = lineTotal(readLine());
console.log(label);
console.log(number);`,
  python: `message = read_line()
value = line_total(read_line())
print(message)
print(value)`,
  go: `func main() {
    name := utReadLine()
    line := utReadLine()
    amount := lineTotal(line)
    fmt.Println(name)
    fmt.Println(amount)
}`,
  rust: `fn main() {
    let text = read_line();
    let digits = read_line();
    let n = line_total(&digits);
    println!("{}", text);
    println!("{}", n);
}`,
  runs: [
    { input: 'hello world\n75000\n', stdout: 'hello world\n75000\n' },
    { input: '🦊 café\r\n+075000\r\n', stdout: '🦊 café\n75000\n' },
    { input: '\n-17', stdout: '\n-17\n' },
  ],
};

const rectangle = {
  pageid: 439,
  revision: 419580,
  javascript: `const rows = lineTotal(readLine());
const cols = lineTotal(readLine());
const cells = Array.from({ length: rows }, () => new Array(cols).fill(0));
const bottom = rows - 1;
const right = cols - 1;
cells[bottom][right] = rows + cols;
console.log(cells[bottom][right]);
console.log(cells[0][right]);`,
  python: `height = line_total(read_line())
width = line_total(read_line())
table = [[0] * width for _ in range(height)]
y = height - 1
x = width - 1
table[y][x] = height + width
print(table[y][x])
print(table[0][x])`,
  go: `func main() {
    rows := lineTotal(utReadLine())
    columns := lineTotal(utReadLine())
    grid := make([][]int, rows)
    for i := 0; i < rows; i++ {
        grid[i] = make([]int, columns)
    }
    lastRow := rows - 1
    lastColumn := columns - 1
    grid[lastRow][lastColumn] = rows + columns
    fmt.Println(grid[lastRow][lastColumn])
    fmt.Println(grid[0][lastColumn])
}`,
  rust: `fn main() {
    let first = read_line();
    let second = read_line();
    let height = line_total(&first);
    let width = line_total(&second);
    let mut board = vec![vec![0; width as usize]; height as usize];
    let row = height - 1;
    let col = width - 1;
    board[row as usize][col as usize] = height + width;
    println!("{}", board[row as usize][col as usize]);
    println!("{}", board[0 as usize][col as usize]);
}`,
  runs: [
    { input: '2\n3\n', stdout: '5\n0\n' },
    { input: '1\n1\n', stdout: '2\n2\n' },
    { input: '4\n1', stdout: '5\n0\n' },
    { input: '1\r\n12\r\n', stdout: '13\n13\n' },
  ],
};

export const lineTasks = [
  single,
  pairs,
  lines,
  consoleText,
  arithmetic,
  rectangle,
];

export function lineFixture(task) {
  const { revision, runs } = task;
  return {
    revision,
    scope: 'priority',
    source: `import { readLine } from './common-library.mjs';\n\n${scanners.javascript}\n\n${task.javascript}\n`,
    sources: {
      python: `from common_library import read_line\n\n${scanners.python}\n\n${task.python}\n`,
      go: `package main\n\nimport "fmt"\n\n${scanners.go}\n\n${task.go}\n`,
      rust: `mod common_library;\nuse common_library::read_line;\n\n${scanners.rust}\n\n${task.rust}\n`,
    },
    runs,
  };
}
