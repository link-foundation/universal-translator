// Build the minimum decimal multiple from right to left, retaining
// the smallest suffix per remainder for each new place. The programs
// search from left to right with one parent per distinct remainder.
function minimum(n) {
  const m = BigInt(n);
  const suffixes = new Map([[0n, 0n]]);
  for (let place = 1n; ; place *= 10n) {
    for (const x of [...suffixes.values()]) {
      const y = place + x,
        r = y % m;
      if (!r) {
        return String(y);
      }
      if (!suffixes.has(r)) {
        suffixes.set(r, y);
      }
    }
  }
}
const samples = [
  ...Array.from({ length: 10 }, (_, i) => i + 1),
  ...Array.from({ length: 11 }, (_, i) => i + 95),
  297,
  576,
  594,
  891,
  909,
  999,
  1998,
  2079,
  2251,
  2277,
  2439,
  2997,
  4878,
];
const multiples = {
  pageid: 12756,
  revision: 418667,
  inputs: samples.map((n) => [n]),
  expected: samples.map(minimum),
  name: `minimum`,
  javascript: `function minimum(n) {
  const queue = new Array(n).fill(0);
  const seen = new Array(n).fill(0);
  const parent = new Array(n).fill(0);
  const digits = new Array(n).fill(0);
  const start = 1 % n;
  queue[0] = start;
  seen[start] = 1;
  digits[start] = 1;
  let head = 0;
  let tail = 1;
  while (seen[0] === 0) {
    const value = queue[head];
    head += 1;
    for (let d = 0; d < 2; d++) {
      const x = (10 * value + d) % n;
      if (seen[x] === 0) {
        queue[tail] = x;
        tail += 1;
        seen[x] = 1;
        parent[x] = value;
        digits[x] = d;
      }
    }
  }
  const path = new Array(n + 1).fill(0);
  let length = 0;
  let k = 0;
  while (k !== start) {
    path[length] = digits[k];
    length += 1;
    k = parent[k];
  }
  let out = "";
  out = \`\${out}\${1}\`;
  while (length > 0) {
    length -= 1;
    const bit = path[length];
    out = \`\${out}\${bit}\`;
  }
  return out;
}`,
  python: `def minimum(n):
    queue = [0] * (n)
    seen = [0] * (n)
    parent = [0] * (n)
    digits = [0] * (n)
    start = 1 % n
    queue[0] = start
    seen[start] = 1
    digits[start] = 1
    head = 0
    tail = 1
    while seen[0] == 0:
        value = queue[head]
        head += 1
        for d in range(0, 2):
            x = (10 * value + d) % n
            if seen[x] == 0:
                queue[tail] = x
                tail += 1
                seen[x] = 1
                parent[x] = value
                digits[x] = d
    path = [0] * (n + 1)
    length = 0
    k = 0
    while k != start:
        path[length] = digits[k]
        length += 1
        k = parent[k]
    out = ""
    out = f"{out}{1}"
    while length > 0:
        length -= 1
        bit = path[length]
        out = f"{out}{bit}"
    return out`,
  go: `func minimum(n int) string {
  queue := make([]int, n)
  seen := make([]int, n)
  parent := make([]int, n)
  digits := make([]int, n)
  start := 1 % n
  queue[0] = start
  seen[start] = 1
  digits[start] = 1
  head := 0
  tail := 1
  for seen[0] == 0 {
    value := queue[head]
    head += 1
    for d := 0; d < 2; d++ {
      x := (10 * value + d) % n
      if seen[x] == 0 {
        queue[tail] = x
        tail += 1
        seen[x] = 1
        parent[x] = value
        digits[x] = d
      }
    }
  }
  path := make([]int, n + 1)
  length := 0
  k := 0
  for k != start {
    path[length] = digits[k]
    length += 1
    k = parent[k]
  }
  out := ""
  out = fmt.Sprintf("%v%v", out, 1)
  for length > 0 {
    length -= 1
    bit := path[length]
    out = fmt.Sprintf("%v%v", out, bit)
  }
  return out
}`,
  rust: `fn minimum(n: i64) -> String {
  let mut queue = vec![0; (n) as usize];
  let mut seen = vec![0; (n) as usize];
  let mut parent = vec![0; (n) as usize];
  let mut digits = vec![0; (n) as usize];
  let start = 1 % n;
  queue[(0) as usize] = start;
  seen[(start) as usize] = 1;
  digits[(start) as usize] = 1;
  let mut head = 0;
  let mut tail = 1;
  while seen[(0) as usize] == 0 {
    let value = queue[(head) as usize];
    head += 1;
    for d in 0..2 {
      let x = (10 * value + d) % n;
      if seen[(x) as usize] == 0 {
        queue[(tail) as usize] = x;
        tail += 1;
        seen[(x) as usize] = 1;
        parent[(x) as usize] = value;
        digits[(x) as usize] = d;
      }
    }
  }
  let mut path = vec![0; (n + 1) as usize];
  let mut length = 0;
  let mut k = 0;
  while k != start {
    path[(length) as usize] = digits[(k) as usize];
    length += 1;
    k = parent[(k) as usize];
  }
  let mut out = String::new();
  out = format!("{}{}", out, 1);
  while length > 0 {
    length -= 1;
    let bit = path[(length) as usize];
    out = format!("{}{}", out, bit);
  }
  return out;
}`,
};
// Count each sorted digit multiset by its multinomial coefficient.
// This independently checks the programs' convolution by digit.
function chains(n) {
  function visit(left, low, sum, ways, run) {
    if (!left) {
      while (sum > 1 && sum !== 89) {
        sum = [...String(sum)].reduce((a, d) => a + d * d, 0);
      }
      return sum === 89 ? ways : 0;
    }
    let count = 0;
    for (let d = low; d <= 9; d++) {
      const next = d === low ? run + 1 : 1;
      count += visit(
        left - 1,
        d,
        sum + d * d,
        (ways * (n - left + 1)) / next,
        next
      );
    }
    return count;
  }
  return String(visit(n, 0, 0, 1, 0));
}
const lengths = [1, 2, 6, 8];
const squares = {
  pageid: 10285,
  revision: 417394,
  inputs: lengths.map((n) => [n]),
  expected: lengths.map(chains),
  name: `chains`,
  javascript: `function chains(n) {
  const limit = 81 * n;
  const ways = new Array(limit + 1).fill(0);
  ways[0] = 1;
  let width = 0;
  while (width < n) {
    width += 1;
    let index = width * 81;
    while (index > 0) {
      for (let d = 1; d < 10; d++) {
        const prior = index - d * d;
        if (prior >= 0) {
          ways[index] += ways[prior];
        }
      }
      index -= 1;
    }
  }
  let count = 0;
  for (let i = 1; i < limit + 1; i++) {
    let x = i;
    while (x !== 1 && x !== 89) {
      let sum = 0;
      while (x > 0) {
        const digit = x % 10;
        sum += digit * digit;
        x = Math.floor(x / 10);
      }
      x = sum;
    }
    if (x === 89) {
      count += ways[i];
    }
  }
  let out = "";
  out = \`\${out}\${count}\`;
  return out;
}`,
  python: `def chains(n):
    limit = 81 * n
    ways = [0] * (limit + 1)
    ways[0] = 1
    width = 0
    while width < n:
        width += 1
        index = width * 81
        while index > 0:
            for d in range(1, 10):
                prior = index - d * d
                if prior >= 0:
                    ways[index] += ways[prior]
            index -= 1
    count = 0
    for i in range(1, limit + 1):
        x = i
        while x != 1 and x != 89:
            sum = 0
            while x > 0:
                digit = x % 10
                sum += digit * digit
                x = x // 10
            x = sum
        if x == 89:
            count += ways[i]
    out = ""
    out = f"{out}{count}"
    return out`,
  go: `func chains(n int) string {
  limit := 81 * n
  ways := make([]int, limit + 1)
  ways[0] = 1
  width := 0
  for width < n {
    width += 1
    index := width * 81
    for index > 0 {
      for d := 1; d < 10; d++ {
        prior := index - d * d
        if prior >= 0 {
          ways[index] += ways[prior]
        }
      }
      index -= 1
    }
  }
  count := 0
  for i := 1; i < limit + 1; i++ {
    x := i
    for x != 1 && x != 89 {
      sum := 0
      for x > 0 {
        digit := x % 10
        sum += digit * digit
        x = x / 10
      }
      x = sum
    }
    if x == 89 {
      count += ways[i]
    }
  }
  out := ""
  out = fmt.Sprintf("%v%v", out, count)
  return out
}`,
  rust: `fn chains(n: i64) -> String {
  let limit = 81 * n;
  let mut ways = vec![0; (limit + 1) as usize];
  ways[(0) as usize] = 1;
  let mut width = 0;
  while width < n {
    width += 1;
    let mut index = width * 81;
    while index > 0 {
      for d in 1..10 {
        let prior = index - d * d;
        if prior >= 0 {
          ways[(index) as usize] += ways[(prior) as usize];
        }
      }
      index -= 1;
    }
  }
  let mut count = 0;
  for i in 1..limit + 1 {
    let mut x = i;
    while x != 1 && x != 89 {
      let mut sum = 0;
      while x > 0 {
        let digit = x % 10;
        sum += digit * digit;
        x = x / 10;
      }
      x = sum;
    }
    if x == 89 {
      count += ways[(i) as usize];
    }
  }
  let mut out = String::new();
  out = format!("{}{}", out, count);
  return out;
}`,
};
export const digitPaths = [multiples, squares];
