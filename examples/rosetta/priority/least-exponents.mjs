// The required 45 terms fit below 8192. The optional 50-term run
// already needs a 589-bit prime at n = 47, beyond this profile.
// Sieve in value order. For each prime, every factorization p-1 = n*2^m
// is a candidate. The first occurrence for each n has the least exponent.
const inputs = [[1], [7], [45]];
function expected([limit]) {
  const composite = new Uint8Array(8192);
  const rows = new Map();
  for (let p = 2; p < composite.length; p++) {
    if (composite[p]) {
      continue;
    }
    for (let k = p * p; k < composite.length; k += p) {
      composite[k] = 1;
    }
    for (let n = p - 1, m = 0; Number.isInteger(n); n /= 2, m++) {
      if (n <= limit && !rows.has(n)) {
        rows.set(n, [n, m, p].join(' '));
      }
    }
  }
  if (rows.size !== limit) {
    throw new Error('Sieve too small');
  }
  return Array.from({ length: limit }, (_, i) => rows.get(i + 1)).join('\n');
}
const task = {
  pageid: 18181,
  revision: 417557,
  inputs,
  expected: inputs.map(expected),
  name: `least_exponents`,
  javascript: `function least_exponents(limit) {
  let out = "";
  for (let n = 1; n < limit + 1; n++) {
    let m = 0;
    let p = n + 1;
    let d = 2;
    while (d * d <= p) {
      if (p % d === 0) {
        m += 1;
        p = 2 * p - 1;
        d = 2;
      } else {
        d += 1;
      }
    }
    if (n > 1) {
      out += "\\n";
    }
    out = \`\${out}\${n}\`;
    out += " ";
    out = \`\${out}\${m}\`;
    out += " ";
    out = \`\${out}\${p}\`;
  }
  return out;
}`,
  python: `def least_exponents(limit):
    out = ""
    for n in range(1, limit + 1):
        m = 0
        p = n + 1
        d = 2
        while d * d <= p:
            if p % d == 0:
                m += 1
                p = 2 * p - 1
                d = 2
            else:
                d += 1
        if n > 1:
            out += "\\n"
        out = f"{out}{n}"
        out += " "
        out = f"{out}{m}"
        out += " "
        out = f"{out}{p}"
    return out`,
  go: `func least_exponents(limit int) string {
  out := ""
  for n := 1; n < limit + 1; n++ {
    m := 0
    p := n + 1
    d := 2
    for d * d <= p {
      if p % d == 0 {
        m += 1
        p = 2 * p - 1
        d = 2
      } else {
        d += 1
      }
    }
    if n > 1 {
      out += "\\n"
    }
    out = fmt.Sprintf("%v%v", out, n)
    out += " "
    out = fmt.Sprintf("%v%v", out, m)
    out += " "
    out = fmt.Sprintf("%v%v", out, p)
  }
  return out
}`,
  rust: `fn least_exponents(limit: i64) -> String {
  let mut out = String::new();
  for n in 1..limit + 1 {
    let mut m = 0;
    let mut p = n + 1;
    let mut d = 2;
    while d * d <= p {
      if p % d == 0 {
        m += 1;
        p = 2 * p - 1;
        d = 2;
      } else {
        d += 1;
      }
    }
    if n > 1 {
      out.push_str("\\n");
    }
    out = format!("{}{}", out, n);
    out.push_str(" ");
    out = format!("{}{}", out, m);
    out.push_str(" ");
    out = format!("{}{}", out, p);
  }
  return out;
}`,
};
export const leastExponents = [task];
