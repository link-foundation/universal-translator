// The cycle's run count is itself read from the growing sequence.
// The last observed run may be incomplete, so exclude it from the test.
const samples = [
  [[1, 2], 20],
  [[2, 1], 20],
  [[1, 3, 1, 2], 30],
  [[1, 3, 2, 1], 30],
  [[1, 2], 1],
];
function sequence(cycle, n) {
  const terms = [];
  for (let i = 0; terms.length < n; i++) {
    const symbol = cycle[i % cycle.length];
    terms.push(symbol);
    for (let j = 1; j < terms[i]; j++) {
      terms.push(symbol);
    }
  }
  const prefix = terms.slice(0, n);
  const runs = [];
  for (const [i, t] of prefix.entries()) {
    if (i === 0 || prefix[i - 1] !== t) {
      runs.push(0);
    }
    runs[runs.length - 1] += 1;
  }
  return `${prefix.join('')} ${Number(
    runs.slice(0, -1).every((count, i) => prefix[i] === count)
  )}`;
}
const kolakoski = {
  pageid: 11965,
  revision: 419733,
  name: 'kolakoski',
  inputs: samples,
  expected: samples.map(([items, n]) => sequence(items, n)),
  javascript: `function cyclic(items, i) {
  return items[i % items.length];
}

function matches(values) {
  let index = 0;
  let start = 0;
  for (let j = 1; j < values.length; j++) {
    if (values[j] !== values[j - 1]) {
      if (j - start !== values[index]) {
        return 0;
      }
      start = j;
      index++;
    }
  }
  return 1;
}

function kolakoski(items, n) {
  const values = new Array(n).fill(0);
  let length = 0;
  let run = 0;
  let output = "";
  while (length < n) {
    const symbol = cyclic(items, run);
    values[length] = symbol;
    output = \`\${output}\${symbol}\`;
    length++;
    let count = 1;
    while (count < values[run] && length < n) {
      values[length] = symbol;
      output = \`\${output}\${symbol}\`;
      count++;
      length++;
    }
    run++;
  }
  const check = matches(values);
  return \`\${output} \${check}\`;
}`,
  python: `def cyclic(items, i):
    return items[i % len(items)]

def matches(values):
    run = 0
    count = 1
    for pos in range(1, len(values)):
        if values[pos] == values[pos - 1]:
            count += 1
        else:
            if count != values[run]:
                return 0
            run += 1
            count = 1
    return 1

def kolakoski(items, n):
    values = [0] * n
    i = 0
    written = 0
    output = ""
    while written < n:
        letter = cyclic(items, i)
        values[written] = letter
        amount = values[i]
        for j in range(amount):
            if written < n:
                values[written] = letter
                output = f"{output}{letter}"
                written += 1
        i += 1
    valid = matches(values)
    return f"{output} {valid}"`,
  go: `func cyclic(items []int, i int) int {
    return items[i % len(items)]
}

func matches(values []int) int {
    start := 0
    run := 0
    for i := 1; i < len(values); i++ {
        if values[i] != values[start] {
            if values[run] != i - start {
                return 0
            }
            start = i
            run++
        }
    }
    return 1
}

func kolakoski(items []int, n int) string {
    values := make([]int, n)
    output := ""
    pos := 0
    index := 0
    for pos < n {
        item := cyclic(items, index)
        values[pos] = item
        limit := pos + values[index]
        for pos < limit && pos < n {
            values[pos] = item
            output = fmt.Sprintf("%v%v", output, item)
            pos++
        }
        index++
    }
    result := matches(values)
    return fmt.Sprintf("%v %v", output, result)
}`,
  rust: `fn cyclic(items: Vec<i64>, i: i64) -> i64 {
    let count = items.len() as i64;
    return items[(i % count) as usize];
}

fn matches(values: Vec<i64>) -> i64 {
    let n = values.len() as i64;
    let mut run = 0;
    let mut count = 1;
    for i in 1..n {
        if values[i as usize] == values[(i - 1) as usize] {
            count += 1;
        } else {
            if count != values[run as usize] {
                return 0;
            }
            run += 1;
            count = 1;
        }
    }
    return 1;
}

fn kolakoski(items: Vec<i64>, n: i64) -> String {
    let mut values = vec![0; n as usize];
    let mut output = String::new();
    let mut run = 0;
    let mut pos = 0;
    while pos < n {
        let item = cyclic(items.clone(), run);
        values[pos as usize] = item;
        let mut left = values[run as usize];
        while left > 0 && pos < n {
            output = format!("{}{}", output, item);
            values[pos as usize] = item;
            pos += 1;
            left -= 1;
        }
        run += 1;
    }
    let result = matches(values);
    return format!("{} {}", output, result);
}`,
};

// Compare the next two grid intersections without evaluating a square
// root. For b = 0 the ray ends at a lattice point. For irrational slopes
// the last argument limits the prefix. Keep products within safe integers.
const slopes = [
  [0, 0, 1, 1, 0],
  [0, 0, 2, 3, 0],
  [0, 0, 3, 2, 0],
  [0, 0, 4, 10, 0],
  [0, 0, 9, 1, 0],
  [5, 1, -1, 2, 48],
  [5, 1, 1, 2, 48],
  [2, -1, 2, 1, 50],
  [2, 1, -2, -1, 50],
  [3, 2, 1, 7, 31],
  [7, 1, 0, 1, 1],
];
// Independent floor-based construction from the pinned task. The
// irrational prefixes here are short and avoid near-integer products.
function cutting(a, b, m, n, k) {
  const slope = (b * Math.sqrt(a) + m) / n;
  const x = Math.min(slope, 1 / slope);
  let word = '';
  for (let i = 1; !b || word.length < k; i++) {
    if (!b && (i * Math.min(m, n)) % Math.max(m, n) === 0) {
      break;
    }
    if (b && Math.abs(i * x - Math.round(i * x)) < 1e-10) {
      throw new Error('Unstable reference slope');
    }
    if (Math.floor(i * x) !== Math.floor((i - 1) * x)) {
      word += '1';
    }
    word += '0';
  }
  if (b) {
    word = word.slice(0, k);
  }
  return slope <= 1
    ? word
    : word.replace(/[01]/gu, (c) => (c === '0' ? '1' : '0'));
}
const sturmian = {
  pageid: 20278,
  revision: 420900,
  name: 'sturmian',
  inputs: slopes,
  expected: slopes.map((args) => cutting(...args)),
  javascript: `function sturmian(a, b, m, n, k) {
  let x = 1;
  let y = 1;
  let word = "";
  while (b === 0 || x + y - 2 < k) {
    const p = b * x;
    const q = n * y - m * x;
    let diff = p * p * a - q * q;
    if (p < 0 && q < 0) {
      diff = -diff;
    } else if (p < 0) {
      diff = -1;
    } else if (q < 0) {
      diff = 1;
    }
    if (n < 0) {
      diff = -diff;
    }
    if (diff === 0) {
      return word;
    }
    if (diff > 0) {
      word += "1";
      y++;
    } else {
      word += "0";
      x++;
    }
  }
  return word;
}`,
  python: `def sturmian(a, b, m, n, k):
    out = ""
    x = 1
    y = 1
    sign = 1
    if n < 0:
        sign = -1
    while b == 0 or x + y < k + 2:
        u = sign * x * b
        v = sign * (n * y - m * x)
        delta = a * u * u - v * v
        if u < 0:
            if v < 0:
                delta = -delta
            else:
                delta = -1
        elif v < 0:
            delta = 1
        if delta == 0:
            return out
        if delta < 0:
            out += "0"
            x += 1
        else:
            out += "1"
            y += 1
    return out`,
  go: `func sturmian(a int, b int, m int, n int, k int) string {
    x := 1
    y := 1
    out := ""
    for b == 0 || x + y - 2 < k {
        left := x * b
        right := y * n - x * m
        if n < 0 {
            left = -left
            right = -right
        }
        diff := left * left * a - right * right
        if left >= 0 && right < 0 {
            diff = 1
        }
        if left < 0 && right >= 0 {
            diff = -1
        }
        if left < 0 && right < 0 {
            diff = -diff
        }
        if diff == 0 {
            return out
        }
        if diff > 0 {
            y++
            out += "1"
        } else {
            x++
            out += "0"
        }
    }
    return out
}`,
  rust: `fn sturmian(a: i64, b: i64, m: i64, n: i64, k: i64) -> String {
    let mut x = 1;
    let mut y = 1;
    let mut output = String::new();
    while b == 0 || x + y < k + 2 {
        let p = x * b;
        let q = y * n - x * m;
        let mut order = p * p * a - q * q;
        if p >= 0 && q < 0 {
            order = 1;
        } else if p < 0 && q >= 0 {
            order = -1;
        } else if p < 0 {
            order = -order;
        }
        if order == 0 {
            return output;
        }
        if (order > 0 && n > 0) || (order < 0 && n < 0) {
            output.push_str("1");
            y += 1;
        } else {
            output.push_str("0");
            x += 1;
        }
    }
    return output;
}`,
};

// A binary block h of length w, repeated twice, is h * (2^w + 1).
// Control the enumeration by an independent scan of decimal values.
const limits = [1000, 3, 4, 10, 11, 16, 64, 100];
function twinLines(limit) {
  const lines = [];
  for (let n = 1; n < limit; n++) {
    const bits = n.toString(2);
    if (
      bits.length % 2 === 0 &&
      bits.slice(0, bits.length / 2) === bits.slice(bits.length / 2)
    ) {
      lines.push([n, bits].join(' '));
    }
  }
  return lines.join('\n');
}
const twins = {
  pageid: 13556,
  revision: 417699,
  name: 'twins',
  inputs: limits.map((n) => [n]),
  expected: limits.map(twinLines),
  javascript: `function twins(limit) {
  let half = 1;
  let power = 2;
  let output = "";
  while (half * (power + 1) < limit) {
    const value = half * (power + 1);
    let place = Math.floor(power / 2);
    let bits = "";
    while (place > 0) {
      const digit = Math.floor(half / place) % 2;
      bits = \`\${bits}\${digit}\`;
      place = Math.floor(place / 2);
    }
    if (half > 1) {
      output += "\\n";
    }
    output = \`\${output}\${value} \${bits}\${bits}\`;
    half++;
    if (half === power) {
      power *= 2;
    }
  }
  return output;
}`,
  python: `def twins(limit):
    output = ""
    start = 1
    while start * (2 * start + 1) < limit:
        for h in range(start, 2 * start):
            value = h * (2 * start + 1)
            if value < limit:
                bits = ""
                v = h
                while v > 0:
                    digit = v % 2
                    bits = f"{digit}{bits}"
                    v = v // 2
                if output != "":
                    output += "\\n"
                output = f"{output}{value} {bits}{bits}"
        start *= 2
    return output`,
  go: `func twins(limit int) string {
    line := ""
    for h := 1; h * h < limit; h++ {
        p := 1
        bits := ""
        v := h
        for v > 0 {
            digit := v % 2
            bits = fmt.Sprintf("%v%v", digit, bits)
            v = v / 2
            p *= 2
        }
        value := h * p + h
        if value < limit {
            if h > 1 {
                line += "\\n"
            }
            line = fmt.Sprintf("%v%v %v%v", line, value, bits, bits)
        }
    }
    return line
}`,
  rust: `fn twins(limit: i64) -> String {
    let mut output = String::new();
    let mut scale = 2;
    let mut h = 1;
    while h * (scale + 1) < limit {
        let value = h * (scale + 1);
        let mut bits = String::new();
        let mut place = scale;
        while place > 1 {
            place = place / 2;
            if h / place % 2 == 0 {
                bits.push_str("0");
            } else {
                bits.push_str("1");
            }
        }
        if h > 1 {
            output.push_str("\\n");
        }
        output = format!("{}{} {}{}", output, value, bits, bits);
        h += 1;
        if h == scale {
            scale *= 2;
        }
    }
    return output;
}`,
};
export const runCycles = [kolakoski, sturmian, twins];
