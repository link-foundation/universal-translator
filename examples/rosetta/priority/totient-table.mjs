// Count coprime pairs directly for the table. The independent sieve
// of Eratosthenes supplies prime flags and cumulative counts.
const inputs = [[25], [100], [1000], [10000], [100000]];
function expected([limit]) {
  const composite = new Uint8Array(limit + 1);
  const rows = [];
  let count = 0;
  for (let i = 1; i <= limit; i++) {
    const prime = i > 1 && !composite[i];
    if (prime) {
      count++;
      for (let k = i * i; k <= limit; k += i) {
        composite[k] = 1;
      }
    }
    if (limit === 25) {
      let phi = 0;
      for (let j = 1; j <= i; j++) {
        let a = i,
          b = j;
        while (b) {
          [a, b] = [b, a % b];
        }
        if (a === 1) {
          phi++;
        }
      }
      rows.push([i, phi, prime ? 'prime' : '-'].join(' '));
    }
  }
  return limit === 25 ? rows.join('\n') : String(count);
}
const task = {
  pageid: 12163,
  revision: 415248,
  inputs,
  expected: inputs.map(expected),
  name: `totients`,
  javascript: `function totients(limit) {
  let out = "";
  const phi = new Array(limit + 1).fill(0);
  for (let n = 0; n < limit + 1; n++) {
    phi[n] = n;
  }
  let count = 0;
  for (let n = 1; n < limit + 1; n++) {
    if (n > 1 && phi[n] === n) {
      let k = n;
      while (k <= limit) {
        phi[k] -= Math.floor(phi[k] / n);
        k += n;
      }
    }
    if (phi[n] === n - 1) {
      count += 1;
    }
    if (limit === 25) {
      if (n > 1) {
        out += "\\n";
      }
      out = \`\${out}\${n}\`;
      out += " ";
      out = \`\${out}\${phi[n]}\`;
      if (phi[n] === n - 1) {
        out += " prime";
      } else {
        out += " -";
      }
    }
  }
  if (limit !== 25) {
    out = \`\${out}\${count}\`;
  }
  return out;
}`,
  python: `def totients(limit):
    out = ""
    phi = [0] * (limit + 1)
    for n in range(0, limit + 1):
        phi[n] = n
    count = 0
    for n in range(1, limit + 1):
        if n > 1 and phi[n] == n:
            k = n
            while k <= limit:
                phi[k] -= phi[k] // n
                k += n
        if phi[n] == n - 1:
            count += 1
        if limit == 25:
            if n > 1:
                out += "\\n"
            out = f"{out}{n}"
            out += " "
            out = f"{out}{phi[n]}"
            if phi[n] == n - 1:
                out += " prime"
            else:
                out += " -"
    if limit != 25:
        out = f"{out}{count}"
    return out`,
  go: `func totients(limit int) string {
  out := ""
  phi := make([]int, limit + 1)
  for n := 0; n < limit + 1; n++ {
    phi[n] = n
  }
  count := 0
  for n := 1; n < limit + 1; n++ {
    if n > 1 && phi[n] == n {
      k := n
      for k <= limit {
        phi[k] -= phi[k] / n
        k += n
      }
    }
    if phi[n] == n - 1 {
      count += 1
    }
    if limit == 25 {
      if n > 1 {
        out += "\\n"
      }
      out = fmt.Sprintf("%v%v", out, n)
      out += " "
      out = fmt.Sprintf("%v%v", out, phi[n])
      if phi[n] == n - 1 {
        out += " prime"
      } else {
        out += " -"
      }
    }
  }
  if limit != 25 {
    out = fmt.Sprintf("%v%v", out, count)
  }
  return out
}`,
  rust: `fn totients(limit: i64) -> String {
  let mut out = String::new();
  let mut phi = vec![0; (limit + 1) as usize];
  for n in 0..limit + 1 {
    phi[(n) as usize] = n;
  }
  let mut count = 0;
  for n in 1..limit + 1 {
    if n > 1 && phi[(n) as usize] == n {
      let mut k = n;
      while k <= limit {
        phi[(k) as usize] -= phi[(k) as usize] / n;
        k += n;
      }
    }
    if phi[(n) as usize] == n - 1 {
      count += 1;
    }
    if limit == 25 {
      if n > 1 {
        out.push_str("\\n");
      }
      out = format!("{}{}", out, n);
      out.push_str(" ");
      out = format!("{}{}", out, phi[(n) as usize]);
      if phi[(n) as usize] == n - 1 {
        out.push_str(" prime");
      } else {
        out.push_str(" -");
      }
    }
  }
  if limit != 25 {
    out = format!("{}{}", out, count);
  }
  return out;
}`,
};
export const totientTable = [task];
