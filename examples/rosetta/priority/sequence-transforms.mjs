// Pascal weights give independent reference sums. The boustrophedon
// transform is a binomial convolution with the alternating permutation counts.
function convolve(values, weights) {
  return values
    .map((_, n) => {
      let choose = 1;
      let sum = 0;
      for (let k = 0; k <= n; k++) {
        sum += values[k] * weights[n - k] * choose;
        choose = (choose * (n - k)) / (k + 1);
      }
      return sum;
    })
    .join(' ');
}
const zigzag = [
  1, 1, 1, 2, 5, 16, 61, 272, 1385, 7936, 50521, 353792, 2702765, 22368256,
  199360981,
];
const fibonacci = [1, 1, 2, 3, 5, 8, 13, 21, 34, 55, 89, 144, 233, 377, 610];
const rows = [
  [1, ...Array(14).fill(0)],
  Array(15).fill(1),
  Array.from({ length: 15 }, (_, i) => (-1) ** i),
  [2, 3, 5, 7, 11, 13, 17, 19, 23, 29, 31, 37, 41, 43, 47],
  fibonacci,
  [
    1, 1, 2, 6, 24, 120, 720, 5040, 40320, 362880, 3628800, 39916800, 479001600,
    6227020800, 87178291200,
  ],
];
const triangle = {
  pageid: 18171,
  revision: 417890,
  name: 'transform',
  inputs: rows.map((row) => [row]),
  expected: rows.map((row) => convolve(row, zigzag)),
  javascript: `function transform(items) {
  const size = items.length;
  const grid = new Array(size * size).fill(0);
  let out = "";
  for (let k = 0; k < size; k++) {
    const row = k * size;
    grid[row] = items[k];
    for (let j = 1; j <= k; j++) {
      grid[row + j] = grid[row + j - 1] + grid[row - size + k - j];
    }
    const last = grid[row + k];
    if (k > 0) {
      out += " ";
    }
    out = \`\${out}\${last}\`;
  }
  return out;
}`,
  python: `def transform(items):
    size = len(items)
    grid = [0] * (size * size)
    out = ""
    for k in range(size):
        row = k * size
        grid[row] = items[k]
        for j in range(1, k + 1):
            grid[row + j] = grid[row + j - 1] + grid[row - size + k - j]
        last = grid[row + k]
        if k > 0:
            out += " "
        out = f"{out}{last}"
    return out`,
  go: `func transform(items []int) string {
  size := len(items)
  grid := make([]int, size * size)
  out := ""
  for k := 0; k < size; k++ {
    row := k * size
    grid[row] = items[k]
    for j := 1; j <= k; j++ {
      grid[row + j] = grid[row + j - 1] + grid[row - size + k - j]
    }
    last := grid[row + k]
    if k > 0 {
      out += " "
    }
    out = fmt.Sprintf("%v%v", out, last)
  }
  return out
}`,
  rust: `fn transform(items: Vec<i64>) -> String {
  let size = items.len() as i64;
  let mut grid = vec![0; (size * size) as usize];
  let mut out = String::new();
  for k in 0..size {
    let row = k * size;
    grid[row as usize] = items[k as usize];
    for j in 1..k + 1 {
      grid[(row + j) as usize] = grid[(row + j - 1) as usize] + grid[(row - size + k - j) as usize];
    }
    let last = grid[(row + k) as usize];
    if k > 0 {
      out.push_str(" ");
    }
    out = format!("{}{}", out, last);
  }
  return out;
}`,
};

const sequences = [
  [
    1, 1, 2, 5, 14, 42, 132, 429, 1430, 4862, 16796, 58786, 208012, 742900,
    2674440,
  ],
  [0, 1, 1, 0, 1, 0, 1, 0, 0, 0, 1, 0, 1, 0, 0],
  [0, ...fibonacci.slice(0, 14)],
  [1, 0, 0, 1, 0, 1, 1, 1, 2, 2, 3, 4, 5, 7, 9],
];
const binomial = {
  pageid: 18610,
  revision: 417150,
  name: 'evaluate',
  inputs: sequences.flatMap((row) => [
    [row, 1],
    [row, -1],
    [row, 0],
  ]),
  expected: sequences.flatMap((row) => [
    convolve(row, rows[1]),
    convolve(row, rows[2]),
    row.join(' '),
  ]),
  // The sign controls forward (+) or inverse (-). Mode zero applies both.
  javascript: `function transform(items, sign) {
  const size = items.length;
  for (let i = 1; i < size; i++) {
    let j = size - 1;
    while (j >= i) {
      items[j] = items[j] + sign * items[j - 1];
      j--;
    }
  }
  return items;
}
function evaluate(data, mode) {
  let values = data;
  if (mode >= 0) {
    values = transform(values, 1);
  }
  if (mode <= 0) {
    values = transform(values, -1);
  }
  let out = "";
  for (let k = 0; k < values.length; k++) {
    const value = values[k];
    if (k > 0) {
      out += " ";
    }
    out = \`\${out}\${value}\`;
  }
  return out;
}`,
  python: `def transform(items, sign):
    size = len(items)
    for i in range(1, size):
        j = size - 1
        while j >= i:
            items[j] = items[j] + sign * items[j - 1]
            j -= 1
    return items

def evaluate(data, mode):
    values = data
    if mode >= 0:
        values = transform(values, 1)
    if mode <= 0:
        values = transform(values, -1)
    out = ""
    for k in range(len(values)):
        value = values[k]
        if k > 0:
            out += " "
        out = f"{out}{value}"
    return out`,
  go: `func transform(items []int, sign int) []int {
  size := len(items)
  for i := 1; i < size; i++ {
    j := size - 1
    for j >= i {
      items[j] = items[j] + sign * items[j - 1]
      j--
    }
  }
  return items
}
func evaluate(data []int, mode int) string {
  values := data
  if mode >= 0 {
    values = transform(values, 1)
  }
  if mode <= 0 {
    values = transform(values, -1)
  }
  out := ""
  for k := 0; k < len(values); k++ {
    value := values[k]
    if k > 0 {
      out += " "
    }
    out = fmt.Sprintf("%v%v", out, value)
  }
  return out
}`,
  rust: `fn transform(mut items: Vec<i64>, sign: i64) -> Vec<i64> {
  let size = items.len() as i64;
  for i in 1..size {
    let mut j = size - 1;
    while j >= i {
      items[j as usize] = items[j as usize] + sign * items[(j - 1) as usize];
      j -= 1;
    }
  }
  return items;
}
fn evaluate(data: Vec<i64>, mode: i64) -> String {
  let mut values = data;
  if mode >= 0 {
    values = transform(values, 1);
  }
  if mode <= 0 {
    values = transform(values, -1);
  }
  let mut out = String::new();
  for k in 0..values.len() as i64 {
    let value = values[k as usize];
    if k > 0 {
      out.push_str(" ");
    }
    out = format!("{}{}", out, value);
  }
  return out;
}`,
};

// Each step appends as many copies of the second group as will fit.
// Once a single unmatched group remains it can be printed as the suffix.
const rhythm = {
  pageid: 20284,
  revision: 420507,
  name: 'rhythm',
  inputs: [
    [5, 13],
    [3, 8],
    [5, 8],
    [4, 8],
    [0, 4],
    [4, 4],
    [1, 4],
    [3, 4],
    [0, 0],
  ],
  expected: [
    '1001010010100',
    '10010010',
    '10110110',
    '10101010',
    '0000',
    '1111',
    '1000',
    '1011',
    '',
  ],
  javascript: `function rhythm(beats, size) {
  let a = beats;
  let b = size - beats;
  let left = "1";
  let right = "0";
  let first = 1;
  while (a > 0 && b > 0 && (b > 1 || first === 1)) {
    first = 0;
    const previous = left;
    left += right;
    if (b >= a) {
      b -= a;
    } else {
      right = previous;
      const remain = a - b;
      a = b;
      b = remain;
    }
  }
  let out = "";
  for (let i = 0; i < a; i++) {
    out += left;
  }
  for (let j = 0; j < b; j++) {
    out += right;
  }
  return out;
}`,
  python: `def rhythm(beats, size):
    a = beats
    b = size - beats
    left = "1"
    right = "0"
    first = 1
    while a > 0 and b > 0 and (b > 1 or first == 1):
        first = 0
        previous = left
        left += right
        if b >= a:
            b -= a
        else:
            right = previous
            remain = a - b
            a = b
            b = remain
    out = ""
    for i in range(a):
        out += left
    for j in range(b):
        out += right
    return out`,
  go: `func rhythm(beats int, size int) string {
  a := beats
  b := size - beats
  left := "1"
  right := "0"
  first := 1
  for a > 0 && b > 0 && (b > 1 || first == 1) {
    first = 0
    previous := left
    left += right
    if b >= a {
      b -= a
    } else {
      right = previous
      remain := a - b
      a = b
      b = remain
    }
  }
  out := ""
  for i := 0; i < a; i++ {
    out += left
  }
  for j := 0; j < b; j++ {
    out += right
  }
  return out
}`,
  rust: `fn rhythm(beats: i64, size: i64) -> String {
  let mut a = beats;
  let mut b = size - beats;
  let mut left = String::from("1");
  let mut right = String::from("0");
  let mut first = 1;
  while a > 0 && b > 0 && (b > 1 || first == 1) {
    first = 0;
    let previous = left.clone();
    left.push_str(&right);
    if b >= a {
      b -= a;
    } else {
      right = previous;
      let remain = a - b;
      a = b;
      b = remain;
    }
  }
  let mut out = String::new();
  for i in 0..a {
    out.push_str(&left);
  }
  for j in 0..b {
    out.push_str(&right);
  }
  return out;
}`,
};
export const sequenceTransforms = [triangle, binomial, rhythm];
