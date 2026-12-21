// The fixed-width portable profile covers the two 50-term lists.
// The oracle independently visits the exponent grid and sorts the results.
const inputs = [
  [1, 5],
  [-1, 5],
  [1, 50],
  [-1, 50],
];
function expected([offset, limit]) {
  const primes = [];
  for (let two = 1; two <= 1e9; two *= 2) {
    for (let product = two; product <= 1e9; product *= 3) {
      const n = product + offset;
      if (n === 2) {
        primes.push(n);
        continue;
      }
      if (n < 2 || n % 2 === 0) {
        continue;
      }
      let d = 3;
      while (d * d <= n && n % d !== 0) {
        d += 2;
      }
      if (d * d > n) {
        primes.push(n);
      }
    }
  }
  if (primes.length < limit) {
    throw new Error('Insufficient exponent grid');
  }
  return primes
    .sort((a, b) => a - b)
    .slice(0, limit)
    .join(' ');
}
// Merge the doubled and tripled streams, consuming ties from both.
// Fewer than 30 × 19 products occur up to the oracle bound.
const task = {
  pageid: 12495,
  revision: 418678,
  inputs,
  expected: inputs.map(expected),
  name: `pierpont`,
  javascript: `function pierpont(offset, limit) {
  let out = "";
  let count = 0;
  const values = new Array(600).fill(0);
  values[0] = 1;
  let i = 0;
  let a = 0;
  let b = 0;
  while (count < limit) {
    const n = values[i] + offset;
    if (n > 1) {
      let p = 2;
      while (p * p <= n && n % p !== 0) {
        p += 1;
      }
      if (p * p > n) {
        if (count > 0) {
          out += " ";
        }
        out = \`\${out}\${n}\`;
        count += 1;
      }
    }
    const twice = values[a] * 2;
    const thrice = values[b] * 3;
    i += 1;
    if (twice <= thrice) {
      values[i] = twice;
      a += 1;
    }
    if (thrice <= twice) {
      values[i] = thrice;
      b += 1;
    }
  }
  return out;
}`,
  python: `def pierpont(offset, limit):
    out = ""
    count = 0
    values = [0] * (600)
    values[0] = 1
    i = 0
    a = 0
    b = 0
    while count < limit:
        n = values[i] + offset
        if n > 1:
            p = 2
            while p * p <= n and n % p != 0:
                p += 1
            if p * p > n:
                if count > 0:
                    out += " "
                out = f"{out}{n}"
                count += 1
        twice = values[a] * 2
        thrice = values[b] * 3
        i += 1
        if twice <= thrice:
            values[i] = twice
            a += 1
        if thrice <= twice:
            values[i] = thrice
            b += 1
    return out`,
  go: `func pierpont(offset int, limit int) string {
  out := ""
  count := 0
  values := make([]int, 600)
  values[0] = 1
  i := 0
  a := 0
  b := 0
  for count < limit {
    n := values[i] + offset
    if n > 1 {
      p := 2
      for p * p <= n && n % p != 0 {
        p += 1
      }
      if p * p > n {
        if count > 0 {
          out += " "
        }
        out = fmt.Sprintf("%v%v", out, n)
        count += 1
      }
    }
    twice := values[a] * 2
    thrice := values[b] * 3
    i += 1
    if twice <= thrice {
      values[i] = twice
      a += 1
    }
    if thrice <= twice {
      values[i] = thrice
      b += 1
    }
  }
  return out
}`,
  rust: `fn pierpont(offset: i64, limit: i64) -> String {
  let mut out = String::new();
  let mut count = 0;
  let mut values = vec![0; (600) as usize];
  values[(0) as usize] = 1;
  let mut i = 0;
  let mut a = 0;
  let mut b = 0;
  while count < limit {
    let n = values[(i) as usize] + offset;
    if n > 1 {
      let mut p = 2;
      while p * p <= n && n % p != 0 {
        p += 1;
      }
      if p * p > n {
        if count > 0 {
          out.push_str(" ");
        }
        out = format!("{}{}", out, n);
        count += 1;
      }
    }
    let twice = values[(a) as usize] * 2;
    let thrice = values[(b) as usize] * 3;
    i += 1;
    if twice <= thrice {
      values[(i) as usize] = twice;
      a += 1;
    }
    if thrice <= twice {
      values[(i) as usize] = thrice;
      b += 1;
    }
  }
  return out;
}`,
};
export const pierpontValues = [task];
