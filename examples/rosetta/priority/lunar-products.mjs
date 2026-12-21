// Decimal-place convolution provides an oracle independent of the
// native routines' digit extraction, shifting and column addition.
function sum(a, b) {
  const width = Math.max(String(a).length, String(b).length);
  const left = String(a).padStart(width, '0'),
    right = String(b).padStart(width, '0');
  return Number([...left].map((c, i) => Math.max(c, right[i])).join(''));
}
function product(a, b) {
  const left = [...String(a)].reverse(),
    right = [...String(b)].reverse();
  const digits = Array.from(
    { length: left.length + right.length - 1 },
    (_, k) => Math.max(...left.map((d, i) => Math.min(d, right[k - i] ?? 0)))
  );
  return Number(digits.reverse().join(''));
}
function series(limit) {
  const even = new Set(),
    squares = [],
    factorials = [];
  let fact = 9;
  for (let i = 0; even.size < limit; i++) {
    even.add(product(2, i));
  }
  for (let i = 1; i <= limit; i++) {
    squares.push(product(i - 1, i - 1));
    fact = product(fact, i);
    factorials.push(fact);
  }
  let drop = 1;
  while (product(drop, drop) >= product(drop - 1, drop - 1)) {
    drop++;
  }
  return [Array.from(even), squares, factorials, [drop]]
    .map((row) => row.join(' '))
    .join('\n');
}

// Even numbers and squares start at 0. Factorials start at 1! with
// multiplicative identity 9. Return the first square decrease as well.
const groups = [
  [976, 348],
  [23, 321],
  [232, 35],
  [123, 32192, 415, 8],
  [0, 62],
  [9, 138],
];
const lunar = {
  pageid: 21012,
  revision: 420449,
  name: 'lunar',
  inputs: [...groups.map((group) => [group, 0]), [[], 20]],
  expected: [
    ...groups.map(
      (values) => `${values.reduce(sum)} ${values.reduce(product)}`
    ),
    series(20),
  ],
  javascript: `function add(a, b) {
  let x = a;
  let y = b;
  let place = 1;
  let out = 0;
  while (x > 0 || y > 0) {
    let d = x % 10;
    if (y % 10 > d) {
      d = y % 10;
    }
    out += d * place;
    place *= 10;
    x = Math.floor(x / 10);
    y = Math.floor(y / 10);
  }
  return out;
}

function multiply(a, b) {
  let y = b;
  let shift = 1;
  let out = 0;
  while (y > 0) {
    let x = a;
    let place = shift;
    let part = 0;
    while (x > 0) {
      let d = x % 10;
      if (y % 10 < d) {
        d = y % 10;
      }
      part += d * place;
      place *= 10;
      x = Math.floor(x / 10);
    }
    out = add(out, part);
    shift *= 10;
    y = Math.floor(y / 10);
  }
  return out;
}

function lunar(values, limit) {
  let total = 0;
  let fact = 9;
  for (let i = 0; i < values.length; i++) {
    total = add(total, values[i]);
    fact = multiply(fact, values[i]);
  }
  if (limit === 0) {
    return \`\${total} \${fact}\`;
  }
  const seen = new Array(limit).fill(0);
  let candidate = 0;
  let even = "";
  let squares = "";
  let factorials = "";
  for (let k = 0; k < limit; k++) {
    let pos = 0;
    let item = 0;
    while (pos < k || candidate === 0) {
      item = multiply(2, candidate);
      candidate++;
      pos = 0;
      while (pos < k && seen[pos] !== item) {
        pos++;
      }
    }
    seen[k] = item;
    if (k > 0) {
      even += " ";
      squares += " ";
      factorials += " ";
    }
    fact = multiply(fact, k + 1);
    const square = multiply(k, k);
    even = \`\${even}\${item}\`;
    squares = \`\${squares}\${square}\`;
    factorials = \`\${factorials}\${fact}\`;
  }
  let n = 1;
  let previous = 0;
  let current = multiply(n, n);
  while (current >= previous) {
    previous = current;
    n++;
    current = multiply(n, n);
  }
  return \`\${even}\\n\${squares}\\n\${factorials}\\n\${n}\`;
}`,
  python: `def add(a, b):
    x = a
    y = b
    place = 1
    out = 0
    while x > 0 or y > 0:
        d = x % 10
        if y % 10 > d:
            d = y % 10
        out += d * place
        place *= 10
        x = x // 10
        y = y // 10
    return out

def multiply(a, b):
    y = b
    shift = 1
    out = 0
    while y > 0:
        x = a
        place = shift
        part = 0
        while x > 0:
            d = x % 10
            if y % 10 < d:
                d = y % 10
            part += d * place
            place *= 10
            x = x // 10
        out = add(out, part)
        shift *= 10
        y = y // 10
    return out

def lunar(values, limit):
    total = 0
    fact = 9
    for i in range(len(values)):
        total = add(total, values[i])
        fact = multiply(fact, values[i])
    if limit == 0:
        return f"{total} {fact}"
    seen = [0] * limit
    candidate = 0
    even = ""
    squares = ""
    factorials = ""
    for k in range(limit):
        pos = 0
        item = 0
        while pos < k or candidate == 0:
            item = multiply(2, candidate)
            candidate += 1
            pos = 0
            while pos < k and seen[pos] != item:
                pos += 1
        seen[k] = item
        if k > 0:
            even += " "
            squares += " "
            factorials += " "
        fact = multiply(fact, k + 1)
        square = multiply(k, k)
        even = f"{even}{item}"
        squares = f"{squares}{square}"
        factorials = f"{factorials}{fact}"
    n = 1
    previous = 0
    current = multiply(n, n)
    while current >= previous:
        previous = current
        n += 1
        current = multiply(n, n)
    return f"{even}\\n{squares}\\n{factorials}\\n{n}"`,
  go: `func add(a int, b int) int {
  x := a
  y := b
  place := 1
  out := 0
  for x > 0 || y > 0 {
    d := x % 10
    if y % 10 > d {
      d = y % 10
    }
    out += d * place
    place *= 10
    x = x / 10
    y = y / 10
  }
  return out
}

func multiply(a int, b int) int {
  y := b
  shift := 1
  out := 0
  for y > 0 {
    x := a
    place := shift
    part := 0
    for x > 0 {
      d := x % 10
      if y % 10 < d {
        d = y % 10
      }
      part += d * place
      place *= 10
      x = x / 10
    }
    out = add(out, part)
    shift *= 10
    y = y / 10
  }
  return out
}

func lunar(values []int, limit int) string {
  total := 0
  fact := 9
  for i := 0; i < len(values); i++ {
    total = add(total, values[i])
    fact = multiply(fact, values[i])
  }
  if limit == 0 {
    return fmt.Sprintf("%v %v", total, fact)
  }
  seen := make([]int, limit)
  candidate := 0
  even := ""
  squares := ""
  factorials := ""
  for k := 0; k < limit; k++ {
    pos := 0
    item := 0
    for pos < k || candidate == 0 {
      item = multiply(2, candidate)
      candidate++
      pos = 0
      for pos < k && seen[pos] != item {
        pos++
      }
    }
    seen[k] = item
    if k > 0 {
      even += " "
      squares += " "
      factorials += " "
    }
    fact = multiply(fact, k + 1)
    square := multiply(k, k)
    even = fmt.Sprintf("%v%v", even, item)
    squares = fmt.Sprintf("%v%v", squares, square)
    factorials = fmt.Sprintf("%v%v", factorials, fact)
  }
  n := 1
  previous := 0
  current := multiply(n, n)
  for current >= previous {
    previous = current
    n++
    current = multiply(n, n)
  }
  return fmt.Sprintf("%v\\n%v\\n%v\\n%v", even, squares, factorials, n)
}`,
  rust: `fn add(a: i64, b: i64) -> i64 {
  let mut x = a;
  let mut y = b;
  let mut place = 1;
  let mut out = 0;
  while x > 0 || y > 0 {
    let mut d = x % 10;
    if y % 10 > d {
      d = y % 10;
    }
    out += d * place;
    place *= 10;
    x = x / 10;
    y = y / 10;
  }
  return out;
}

fn multiply(a: i64, b: i64) -> i64 {
  let mut y = b;
  let mut shift = 1;
  let mut out = 0;
  while y > 0 {
    let mut x = a;
    let mut place = shift;
    let mut part = 0;
    while x > 0 {
      let mut d = x % 10;
      if y % 10 < d {
        d = y % 10;
      }
      part += d * place;
      place *= 10;
      x = x / 10;
    }
    out = add(out, part);
    shift *= 10;
    y = y / 10;
  }
  return out;
}

fn lunar(values: Vec<i64>, limit: i64) -> String {
  let mut total = 0;
  let mut fact = 9;
  for i in 0..values.len() as i64 {
    total = add(total, values[i as usize]);
    fact = multiply(fact, values[i as usize]);
  }
  if limit == 0 {
    return format!("{} {}", total, fact);
  }
  let mut seen = vec![0; limit as usize];
  let mut candidate = 0;
  let mut even = String::new();
  let mut squares = String::new();
  let mut factorials = String::new();
  for k in 0..limit {
    let mut pos = 0;
    let mut item = 0;
    while pos < k || candidate == 0 {
      item = multiply(2, candidate);
      candidate += 1;
      pos = 0;
      while pos < k && seen[pos as usize] != item {
        pos += 1;
      }
    }
    seen[k as usize] = item;
    if k > 0 {
      even.push_str(" ");
      squares.push_str(" ");
      factorials.push_str(" ");
    }
    fact = multiply(fact, k + 1);
    let square = multiply(k, k);
    even = format!("{}{}", even, item);
    squares = format!("{}{}", squares, square);
    factorials = format!("{}{}", factorials, fact);
  }
  let mut n = 1;
  let mut previous = 0;
  let mut current = multiply(n, n);
  while current >= previous {
    previous = current;
    n += 1;
    current = multiply(n, n);
  }
  return format!("{}\\n{}\\n{}\\n{}", even, squares, factorials, n);
}`,
};
export const lunarProducts = [lunar];
