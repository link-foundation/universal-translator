// Compare repeated multiplication with direct arbitrary-precision powers.
const inputs = [2, 4, 6, 8, 10].map((base) => [base, 50]);
function expected([base, limit]) {
  const values = [];
  for (let n = 1; values.length < limit; n++) {
    if ((BigInt(base) ** BigInt(n) + 1n) % BigInt(base * n + 1) === 0n) {
      values.push(n);
    }
  }
  return values.join(' ');
}
const task = {
  pageid: 14143,
  revision: 417221,
  inputs,
  expected: inputs.map(expected),
  name: `curzon`,
  javascript: `function curzon(base, limit) {
  let out = "";
  let count = 0;
  let n = 1;
  while (count < limit) {
    const modulus = base * n + 1;
    let power = 1;
    for (let step = 0; step < n; step++) {
      power = power * base % modulus;
    }
    if (power + 1 === modulus) {
      if (count > 0) {
        out += " ";
      }
      out = \`\${out}\${n}\`;
      count += 1;
    }
    n += 1;
  }
  return out;
}`,
  python: `def curzon(base, limit):
    out = ""
    count = 0
    n = 1
    while count < limit:
        modulus = base * n + 1
        power = 1
        for step in range(0, n):
            power = power * base % modulus
        if power + 1 == modulus:
            if count > 0:
                out += " "
            out = f"{out}{n}"
            count += 1
        n += 1
    return out`,
  go: `func curzon(base int, limit int) string {
  out := ""
  count := 0
  n := 1
  for count < limit {
    modulus := base * n + 1
    power := 1
    for step := 0; step < n; step++ {
      power = power * base % modulus
    }
    if power + 1 == modulus {
      if count > 0 {
        out += " "
      }
      out = fmt.Sprintf("%v%v", out, n)
      count += 1
    }
    n += 1
  }
  return out
}`,
  rust: `fn curzon(base: i64, limit: i64) -> String {
  let mut out = String::new();
  let mut count = 0;
  let mut n = 1;
  while count < limit {
    let modulus = base * n + 1;
    let mut power = 1;
    for step in 0..n {
      power = power * base % modulus;
    }
    if power + 1 == modulus {
      if count > 0 {
        out.push_str(" ");
      }
      out = format!("{}{}", out, n);
      count += 1;
    }
    n += 1;
  }
  return out;
}`,
};
export const curzonValues = [task];
