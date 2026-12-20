// Compare divisor sieves with direct factor pairs. The product of
// proper divisors is n^(d(n)/2-1), so d(n)=8 suffices above unity.
// Verify that identity independently using the actual BigInt products.
const sources = {
  name: `divisors`,
  javascript: `function divisors(mode, first, last, limit) {
  const counts = new Array(limit + 1).fill(0);
  const sums = new Array(limit + 1).fill(0);
  for (let d = 1; d < limit + 1; d++) {
    let k = d;
    while (k <= limit) {
      counts[k] += 1;
      sums[k] += d;
      k += d;
    }
  }
  let out = "";
  let rank = 0;
  let composites = 0;
  let n = 1;
  while (n <= limit && rank < last) {
    if ((mode === 0 && sums[n] % counts[n] === 0) || (mode === 1 && (n === 1 || counts[n] === 8))) {
      rank += 1;
      if (counts[n] > 2) {
        composites += 1;
      }
      if (rank >= first) {
        if (rank > first) {
          out += " ";
        }
        out = \`\${out}\${n}\`;
      }
    }
    n += 1;
  }
  if (mode === 0) {
    out += " / ";
    out = \`\${out}\${composites}\`;
  }
  return out;
}`,
  python: `def divisors(mode, first, last, limit):
    counts = [0] * (limit + 1)
    sums = [0] * (limit + 1)
    for d in range(1, limit + 1):
        k = d
        while k <= limit:
            counts[k] += 1
            sums[k] += d
            k += d
    out = ""
    rank = 0
    composites = 0
    n = 1
    while n <= limit and rank < last:
        if (mode == 0 and sums[n] % counts[n] == 0) or (mode == 1 and (n == 1 or counts[n] == 8)):
            rank += 1
            if counts[n] > 2:
                composites += 1
            if rank >= first:
                if rank > first:
                    out += " "
                out = f"{out}{n}"
        n += 1
    if mode == 0:
        out += " / "
        out = f"{out}{composites}"
    return out`,
  go: `func divisors(mode int, first int, last int, limit int) string {
  counts := make([]int, limit + 1)
  sums := make([]int, limit + 1)
  for d := 1; d < limit + 1; d++ {
    k := d
    for k <= limit {
      counts[k] += 1
      sums[k] += d
      k += d
    }
  }
  out := ""
  rank := 0
  composites := 0
  n := 1
  for n <= limit && rank < last {
    if (mode == 0 && sums[n] % counts[n] == 0) || (mode == 1 && (n == 1 || counts[n] == 8)) {
      rank += 1
      if counts[n] > 2 {
        composites += 1
      }
      if rank >= first {
        if rank > first {
          out += " "
        }
        out = fmt.Sprintf("%v%v", out, n)
      }
    }
    n += 1
  }
  if mode == 0 {
    out += " / "
    out = fmt.Sprintf("%v%v", out, composites)
  }
  return out
}`,
  rust: `fn divisors(mode: i64, first: i64, last: i64, limit: i64) -> String {
  let mut counts = vec![0; (limit + 1) as usize];
  let mut sums = vec![0; (limit + 1) as usize];
  for d in 1..limit + 1 {
    let mut k = d;
    while k <= limit {
      counts[(k) as usize] += 1;
      sums[(k) as usize] += d;
      k += d;
    }
  }
  let mut out = String::new();
  let mut rank = 0;
  let mut composites = 0;
  let mut n = 1;
  while n <= limit && rank < last {
    if (mode == 0 && sums[(n) as usize] % counts[(n) as usize] == 0) || (mode == 1 && (n == 1 || counts[(n) as usize] == 8)) {
      rank += 1;
      if counts[(n) as usize] > 2 {
        composites += 1;
      }
      if rank >= first {
        if rank > first {
          out.push_str(" ");
        }
        out = format!("{}{}", out, n);
      }
    }
    n += 1;
  }
  if mode == 0 {
    out.push_str(" / ");
    out = format!("{}{}", out, composites);
  }
  return out;
}`,
};
function reference([mode, first, last, limit]) {
  const matches = [];
  let composites = 0;
  for (let n = 1; n <= limit && matches.length < last; n++) {
    const factors = [];
    for (let d = 1; d * d <= n; d++) {
      if (n % d !== 0) {
        continue;
      }
      factors.push(d);
      if (d * d !== n) {
        factors.push(n / d);
      }
    }
    const ok = mode
      ? factors.reduce((a, b) => a * BigInt(b), 1n) === BigInt(n) ** 4n
      : factors.reduce((a, b) => a + b) % factors.length === 0;
    if (ok) {
      matches.push(n);
      if (factors.length > 2) {
        composites++;
      }
    }
  }
  if (matches.length < last) {
    throw Error('Insufficient range');
  }
  return matches.slice(first - 1).join(' ') + (mode ? '' : ` / ${composites}`);
}
const rows = [
  [0, 1, 100, 256],
  [0, 1000, 1000, 4096],
  [0, 10000, 10000, 32768],
];
const roots = [
  [1, 1, 50, 512],
  [1, 500, 500, 4096],
  [1, 5000, 5000, 32768],
  [1, 50000, 50000, 262144],
];
const arithmetic = {
  pageid: 14289,
  revision: 420684,
  ...sources,
  inputs: rows,
  expected: rows.map(reference),
};
const cubes = {
  pageid: 18201,
  revision: 417491,
  ...sources,
  inputs: roots,
  expected: roots.map(reference),
};
// For each term, factor out the distinct primes and accumulate
// the chain sum using already computed smaller values.
function perfect(n) {
  const sums = [0, 0],
    values = [];
  for (let i = 2; values.length < n; i++) {
    let phi = i,
      x = i;
    for (let d = 2; d <= x; d++) {
      if (x % d) {
        continue;
      }
      phi -= phi / d;
      while (x % d === 0) {
        x /= d;
      }
    }
    sums.push(phi + sums[phi]);
    if (sums[i] === i) {
      values.push(i);
    }
  }
  return values.join(' ');
}
const totients = {
  pageid: 12164,
  revision: 419089,
  inputs: [
    [1, 10],
    [20, 8192],
  ],
  expected: [perfect(1), perfect(20)],
  name: `perfect`,
  javascript: `function perfect(n, limit) {
  const phi = new Array(limit + 1).fill(0);
  for (let i = 1; i < limit + 1; i++) {
    phi[i] = i;
  }
  for (let p = 2; p < limit + 1; p++) {
    if (phi[p] === p) {
      let k = p;
      while (k <= limit) {
        const drop = Math.floor(phi[k] / p);
        phi[k] -= drop;
        k += p;
      }
    }
  }
  let out = "";
  let rank = 0;
  let x = 2;
  while (x <= limit && rank < n) {
    let sum = 0;
    let j = x;
    while (j > 1) {
      j = phi[j];
      sum += j;
    }
    if (sum === x) {
      if (rank > 0) {
        out += " ";
      }
      out = \`\${out}\${x}\`;
      rank += 1;
    }
    x += 1;
  }
  return out;
}`,
  python: `def perfect(n, limit):
    phi = [0] * (limit + 1)
    for i in range(1, limit + 1):
        phi[i] = i
    for p in range(2, limit + 1):
        if phi[p] == p:
            k = p
            while k <= limit:
                drop = phi[k] // p
                phi[k] -= drop
                k += p
    out = ""
    rank = 0
    x = 2
    while x <= limit and rank < n:
        sum = 0
        j = x
        while j > 1:
            j = phi[j]
            sum += j
        if sum == x:
            if rank > 0:
                out += " "
            out = f"{out}{x}"
            rank += 1
        x += 1
    return out`,
  go: `func perfect(n int, limit int) string {
  phi := make([]int, limit + 1)
  for i := 1; i < limit + 1; i++ {
    phi[i] = i
  }
  for p := 2; p < limit + 1; p++ {
    if phi[p] == p {
      k := p
      for k <= limit {
        drop := phi[k] / p
        phi[k] -= drop
        k += p
      }
    }
  }
  out := ""
  rank := 0
  x := 2
  for x <= limit && rank < n {
    sum := 0
    j := x
    for j > 1 {
      j = phi[j]
      sum += j
    }
    if sum == x {
      if rank > 0 {
        out += " "
      }
      out = fmt.Sprintf("%v%v", out, x)
      rank += 1
    }
    x += 1
  }
  return out
}`,
  rust: `fn perfect(n: i64, limit: i64) -> String {
  let mut phi = vec![0; (limit + 1) as usize];
  for i in 1..limit + 1 {
    phi[(i) as usize] = i;
  }
  for p in 2..limit + 1 {
    if phi[(p) as usize] == p {
      let mut k = p;
      while k <= limit {
        let drop = phi[(k) as usize] / p;
        phi[(k) as usize] -= drop;
        k += p;
      }
    }
  }
  let mut out = String::new();
  let mut rank = 0;
  let mut x = 2;
  while x <= limit && rank < n {
    let mut sum = 0;
    let mut j = x;
    while j > 1 {
      j = phi[(j) as usize];
      sum += j;
    }
    if sum == x {
      if rank > 0 {
        out.push_str(" ");
      }
      out = format!("{}{}", out, x);
      rank += 1;
    }
    x += 1;
  }
  return out;
}`,
};
export const divisorSieves = [arithmetic, cubes, totients];
