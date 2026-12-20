// A square-free integer has 2^r divisors, where r is its number
// of distinct prime divisors. Check the divisor sieve by direct
// enumeration of prime triples and multiplicative divisor sums.
import { table } from './odd-sieve.mjs';
function sphenics(limit) {
  const { primes } = table(limit);
  const accepted = new Set();
  for (const [i, p] of primes.entries()) {
    if (p ** 3 >= limit) {
      break;
    }
    for (let j = i + 1; p * primes[j] ** 2 < limit; j++) {
      for (let k = j + 1; p * primes[j] * primes[k] < limit; k++) {
        accepted.add(p * primes[j] * primes[k]);
      }
    }
  }
  return [...accepted].sort((a, b) => a - b);
}
function duffinians(limit) {
  const values = [];
  for (let n = 4; n < limit; n++) {
    let x = n,
      sigma = 1;
    const divisors = [];
    for (let d = 2; d * d <= x; d++) {
      if (x % d) {
        continue;
      }
      divisors.push(d);
      let subtotal = 1;
      while (x % d === 0) {
        x /= d;
        subtotal = 1 + d * subtotal;
      }
      sigma *= subtotal;
    }
    if (!divisors.length) {
      continue;
    }
    if (x > 1) {
      sigma *= 1 + x;
      divisors.push(x);
    }
    if (divisors.every((d) => sigma % d !== 0)) {
      values.push(n);
    }
  }
  return values;
}
function expected([limit, mode, width, size]) {
  const values = mode === 0 ? sphenics(limit) : duffinians(limit);
  const groups = values.filter(
    (x, i) => values[i + width - 1] === x + width - 1
  );
  if (groups.length < size) {
    throw Error('Insufficient groups');
  }
  return groups
    .slice(0, size || undefined)
    .flatMap((x) => Array.from({ length: width }, (_, j) => x + j))
    .join(' ');
}
const sources = {
  name: `consecutive`,
  javascript: `function consecutive(limit, mode, width, size) {
  const counts = new Array(limit).fill(0);
  const sums = new Array(limit).fill(0);
  const repeated = new Array(limit).fill(0);
  for (let d = 1; d < limit; d++) {
    let x = d;
    while (x < limit) {
      counts[x] += 1;
      sums[x] += d;
      x += d;
    }
    if (d > 1 && d <= Math.floor(limit / d)) {
      const square = d * d;
      let multiple = square;
      while (multiple < limit) {
        repeated[multiple] = 1;
        multiple += square;
      }
    }
  }
  let out = "";
  let run = 0;
  let count = 0;
  let n = 4;
  while (n < limit && (size === 0 || count < size)) {
    let take = 0;
    if (mode === 0) {
      if (counts[n] === 8 && repeated[n] === 0) {
        take = 1;
      }
    } else {
      let a = sums[n];
      let b = n;
      while (b > 0) {
        const rem = a % b;
        a = b;
        b = rem;
      }
      if (counts[n] > 2 && a === 1) {
        take = 1;
      }
    }
    if (take === 0) {
      run = 0;
    } else {
      run += 1;
    }
    if (run >= width) {
      for (let k = 0; k < width; k++) {
        const term = n + 1 - width + k;
        if (out !== "") {
          out += " ";
        }
        out = \`\${out}\${term}\`;
      }
      count += 1;
    }
    n += 1;
  }
  return out;
}`,
  python: `def consecutive(limit, mode, width, size):
    counts = [0] * (limit)
    sums = [0] * (limit)
    repeated = [0] * (limit)
    for d in range(1, limit):
        x = d
        while x < limit:
            counts[x] += 1
            sums[x] += d
            x += d
        if d > 1 and d <= limit // d:
            square = d * d
            multiple = square
            while multiple < limit:
                repeated[multiple] = 1
                multiple += square
    out = ""
    run = 0
    count = 0
    n = 4
    while n < limit and (size == 0 or count < size):
        take = 0
        if mode == 0:
            if counts[n] == 8 and repeated[n] == 0:
                take = 1
        else:
            a = sums[n]
            b = n
            while b > 0:
                rem = a % b
                a = b
                b = rem
            if counts[n] > 2 and a == 1:
                take = 1
        if take == 0:
            run = 0
        else:
            run += 1
        if run >= width:
            for k in range(0, width):
                term = n + 1 - width + k
                if out != "":
                    out += " "
                out = f"{out}{term}"
            count += 1
        n += 1
    return out`,
  go: `func consecutive(limit int, mode int, width int, size int) string {
  counts := make([]int, limit)
  sums := make([]int, limit)
  repeated := make([]int, limit)
  for d := 1; d < limit; d++ {
    x := d
    for x < limit {
      counts[x] += 1
      sums[x] += d
      x += d
    }
    if d > 1 && d <= limit / d {
      square := d * d
      multiple := square
      for multiple < limit {
        repeated[multiple] = 1
        multiple += square
      }
    }
  }
  out := ""
  run := 0
  count := 0
  n := 4
  for n < limit && (size == 0 || count < size) {
    take := 0
    if mode == 0 {
      if counts[n] == 8 && repeated[n] == 0 {
        take = 1
      }
    } else {
      a := sums[n]
      b := n
      for b > 0 {
        rem := a % b
        a = b
        b = rem
      }
      if counts[n] > 2 && a == 1 {
        take = 1
      }
    }
    if take == 0 {
      run = 0
    } else {
      run += 1
    }
    if run >= width {
      for k := 0; k < width; k++ {
        term := n + 1 - width + k
        if out != "" {
          out += " "
        }
        out = fmt.Sprintf("%v%v", out, term)
      }
      count += 1
    }
    n += 1
  }
  return out
}`,
  rust: `fn consecutive(limit: i64, mode: i64, width: i64, size: i64) -> String {
  let mut counts = vec![0; (limit) as usize];
  let mut sums = vec![0; (limit) as usize];
  let mut repeated = vec![0; (limit) as usize];
  for d in 1..limit {
    let mut x = d;
    while x < limit {
      counts[(x) as usize] += 1;
      sums[(x) as usize] += d;
      x += d;
    }
    if d > 1 && d <= limit / d {
      let square = d * d;
      let mut multiple = square;
      while multiple < limit {
        repeated[(multiple) as usize] = 1;
        multiple += square;
      }
    }
  }
  let mut out = String::new();
  let mut run = 0;
  let mut count = 0;
  let mut n = 4;
  while n < limit && (size == 0 || count < size) {
    let mut take = 0;
    if mode == 0 {
      if counts[(n) as usize] == 8 && repeated[(n) as usize] == 0 {
        take = 1;
      }
    } else {
      let mut a = sums[(n) as usize];
      let mut b = n;
      while b > 0 {
        let rem = a % b;
        a = b;
        b = rem;
      }
      if counts[(n) as usize] > 2 && a == 1 {
        take = 1;
      }
    }
    if take == 0 {
      run = 0;
    } else {
      run += 1;
    }
    if run >= width {
      for k in 0..width {
        let term = n + 1 - width + k;
        if out != "" {
          out.push_str(" ");
        }
        out = format!("{}{}", out, term);
      }
      count += 1;
    }
    n += 1;
  }
  return out;
}`,
};
const triples = [
  [1000, 0, 1, 0],
  [10000, 0, 3, 0],
];
const coprime = [
  [1024, 1, 1, 50],
  [32768, 1, 3, 15],
];
const sphenic = {
  pageid: 18388,
  revision: 419908,
  ...sources,
  inputs: triples,
  expected: triples.map(expected),
};
const duffinian = {
  pageid: 14182,
  revision: 417256,
  ...sources,
  inputs: coprime,
  expected: coprime.map(expected),
};
export const divisorRuns = [sphenic, duffinian];
