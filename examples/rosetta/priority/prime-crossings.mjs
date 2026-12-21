import { table, withSieve } from './odd-sieve.mjs';
// At each event p the count in (x/2, x] increases, and at 2p
// it decreases. Take the last upward crossing for each level.
// The standard R_n < p_(3n) bound (Laishram) guarantees that the
// finite scan includes each final crossing for n >= 2. R_1 = 2.
function events([limit, first, last]) {
  const { primes } = table(limit);
  if (primes.length < 3 * last) {
    throw Error('Insufficient primes');
  }
  const changes = [];
  for (const p of primes) {
    changes.push(p);
    if (2 * p < limit) {
      changes.push(-2 * p);
    }
  }
  changes.sort((a, b) => Math.abs(a) - Math.abs(b));
  let count = 0;
  const levels = [];
  for (const x of changes) {
    if (x > 0) {
      levels[++count] = x;
    } else {
      count--;
    }
  }
  return levels.slice(first, last + 1).join(' ');
}
const cases = [
  [4096, 1, 100],
  [32768, 1000, 1000],
  [400000, 10000, 10000],
];
const ramanujan = {
  pageid: 13844,
  revision: 420882,
  inputs: cases,
  expected: cases.map(events),
  ...withSieve({
    name: `ramanujan`,
    javascript: `function ramanujan(limit, first, last) {
  const values = new Array(last + 1).fill(0);
  values[1] = 2;
  let count = 0;
  for (let x = 2; x < limit; x++) {
    const h = Math.floor(x / 2);
    if (x === 2 || (x % 2 === 1 && marked[h] === 0)) {
      count += 1;
    }
    if (x % 2 === 0) {
      const q = Math.floor(h / 2);
      if (h === 2 || (h % 2 === 1 && marked[q] === 0)) {
        count -= 1;
      }
    }
    if (count < last) {
      values[count + 1] = x + 1;
    }
  }
  let out = "";
  for (let i = first; i < last + 1; i++) {
    if (i > first) {
      out += " ";
    }
    const term = values[i];
    out = \`\${out}\${term}\`;
  }
  return out;
}`,
    python: `def ramanujan(limit, first, last):
    values = [0] * (last + 1)
    values[1] = 2
    count = 0
    for x in range(2, limit):
        h = x // 2
        if x == 2 or (x % 2 == 1 and marked[h] == 0):
            count += 1
        if x % 2 == 0:
            q = h // 2
            if h == 2 or (h % 2 == 1 and marked[q] == 0):
                count -= 1
        if count < last:
            values[count + 1] = x + 1
    out = ""
    for i in range(first, last + 1):
        if i > first:
            out += " "
        term = values[i]
        out = f"{out}{term}"
    return out`,
    go: `func ramanujan(limit int, first int, last int) string {
  values := make([]int, last + 1)
  values[1] = 2
  count := 0
  for x := 2; x < limit; x++ {
    h := x / 2
    if x == 2 || (x % 2 == 1 && marked[h] == 0) {
      count += 1
    }
    if x % 2 == 0 {
      q := h / 2
      if h == 2 || (h % 2 == 1 && marked[q] == 0) {
        count -= 1
      }
    }
    if count < last {
      values[count + 1] = x + 1
    }
  }
  out := ""
  for i := first; i < last + 1; i++ {
    if i > first {
      out += " "
    }
    term := values[i]
    out = fmt.Sprintf("%v%v", out, term)
  }
  return out
}`,
    rust: `fn ramanujan(limit: i64, first: i64, last: i64) -> String {
  let mut values = vec![0; (last + 1) as usize];
  values[(1) as usize] = 2;
  let mut count = 0;
  for x in 2..limit {
    let h = x / 2;
    if x == 2 || (x % 2 == 1 && marked[(h) as usize] == 0) {
      count += 1;
    }
    if x % 2 == 0 {
      let q = h / 2;
      if h == 2 || (h % 2 == 1 && marked[(q) as usize] == 0) {
        count -= 1;
      }
    }
    if count < last {
      values[(count + 1) as usize] = x + 1;
    }
  }
  let mut out = String::new();
  for i in first..last + 1 {
    if i > first {
      out.push_str(" ");
    }
    let term = values[(i) as usize];
    out = format!("{}{}", out, term);
  }
  return out;
}`,
  }),
};
export const primeCrossings = [ramanujan];
