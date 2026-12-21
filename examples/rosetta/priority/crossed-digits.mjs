// Group candidates by deleted digit and the exact ratio between
// original and shortened forms. Order solutions by numerator,
// position of the deletion from the right, and denominator. For
// each width print up to twelve, then total and per-digit counts.
// The references derive the allowed denominator step instead:
// n/m = a/b implies n/gcd(n,a) divides m.
function gcd(x, y) {
  return y ? gcd(y, x % y) : x;
}
function expected([width]) {
  const groups = new Map(),
    rows = [];
  const counts = Array(10).fill(0);
  for (let m = 10 ** (width - 1); m < 10 ** width; m++) {
    const s = String(m);
    if (s.includes('0') || new Set(s).size !== width) {
      continue;
    }
    for (let i = 0; i < width; i++) {
      const digit = s[i],
        b = Number(s.slice(0, i) + s.slice(i + 1));
      const g = gcd(m, b);
      const key = [digit, m / g, b / g].join(':');
      if (!groups.has(key)) {
        groups.set(key, []);
      }
      const prior = groups.get(key);
      for (const [n, a, pos] of prior) {
        rows.push([n, pos, m, `${n}/${m} = ${a}/${b} ${digit}`]);
        counts[digit]++;
      }
      prior.push([m, b, i]);
    }
  }
  rows.sort(([a, i, c], [b, j, d]) => a - b || j - i || c - d);
  return [
    ...rows.slice(0, 12).map((row) => row[3]),
    String(rows.length),
    ...counts.slice(1).map((count, i) => `${i + 1} ${count}`),
  ].join('\n');
}
const inputs = [[2], [3], [4]];
const task = {
  pageid: 12523,
  revision: 413727,
  inputs,
  expected: inputs.map(expected),
  name: `cancel`,
  javascript: `function cancel(width) {
  let out = "";
  let limit = 1;
  for (let step = 0; step < width; step++) {
    limit = limit * 10;
  }
  const valid = new Array(limit).fill(0);
  const seen = new Array(10).fill(0);
  const counts = new Array(10).fill(0);
  const start = Math.floor(limit / 10);
  for (let x = start; x < limit; x++) {
    let rest = x;
    valid[x] = 1;
    while (rest > 0) {
      const digit = rest % 10;
      if (digit === 0 || seen[digit] === x) {
        valid[x] = 0;
      }
      seen[digit] = x;
      rest = Math.floor(rest / 10);
    }
  }
  let total = 0;
  for (let n = start; n < limit; n++) {
    if (valid[n] === 1) {
      let place = 1;
      while (place < limit) {
        const erase = Math.floor(n / place) % 10;
        const head = Math.floor(n / (10 * place));
        const a = head * place + n % place;
        let u = n;
        let v = a;
        while (v > 0) {
          const r = u % v;
          u = v;
          v = r;
        }
        const skip = Math.floor(n / u);
        let m = n + skip;
        while (m < limit) {
          if (valid[m] === 1) {
            let position = 1;
            while (position < limit) {
              if (Math.floor(m / position) % 10 === erase) {
                const high = Math.floor(m / (10 * position));
                const b = high * position + m % position;
                if (n * b === m * a) {
                  total += 1;
                  counts[erase] += 1;
                  if (total <= 12) {
                    out = \`\${out}\${n}\`;
                    out += "/";
                    out = \`\${out}\${m}\`;
                    out += " = ";
                    out = \`\${out}\${a}\`;
                    out += "/";
                    out = \`\${out}\${b}\`;
                    out += " ";
                    out = \`\${out}\${erase}\`;
                    out += "\\n";
                  }
                }
              }
              position = position * 10;
            }
          }
          m += skip;
        }
        place = place * 10;
      }
    }
  }
  out = \`\${out}\${total}\`;
  for (let d = 1; d < 10; d++) {
    const amount = counts[d];
    out += "\\n";
    out = \`\${out}\${d}\`;
    out += " ";
    out = \`\${out}\${amount}\`;
  }
  return out;
}`,
  python: `def cancel(width):
    out = ""
    limit = 1
    for step in range(0, width):
        limit = limit * 10
    valid = [0] * (limit)
    seen = [0] * (10)
    counts = [0] * (10)
    start = limit // 10
    for x in range(start, limit):
        rest = x
        valid[x] = 1
        while rest > 0:
            digit = rest % 10
            if digit == 0 or seen[digit] == x:
                valid[x] = 0
            seen[digit] = x
            rest = rest // 10
    total = 0
    for n in range(start, limit):
        if valid[n] == 1:
            place = 1
            while place < limit:
                erase = n // place % 10
                head = n // (10 * place)
                a = head * place + n % place
                u = n
                v = a
                while v > 0:
                    r = u % v
                    u = v
                    v = r
                skip = n // u
                m = n + skip
                while m < limit:
                    if valid[m] == 1:
                        position = 1
                        while position < limit:
                            if m // position % 10 == erase:
                                high = m // (10 * position)
                                b = high * position + m % position
                                if n * b == m * a:
                                    total += 1
                                    counts[erase] += 1
                                    if total <= 12:
                                        out = f"{out}{n}"
                                        out += "/"
                                        out = f"{out}{m}"
                                        out += " = "
                                        out = f"{out}{a}"
                                        out += "/"
                                        out = f"{out}{b}"
                                        out += " "
                                        out = f"{out}{erase}"
                                        out += "\\n"
                            position = position * 10
                    m += skip
                place = place * 10
    out = f"{out}{total}"
    for d in range(1, 10):
        amount = counts[d]
        out += "\\n"
        out = f"{out}{d}"
        out += " "
        out = f"{out}{amount}"
    return out`,
  go: `func cancel(width int) string {
  out := ""
  limit := 1
  for step := 0; step < width; step++ {
    limit = limit * 10
  }
  valid := make([]int, limit)
  seen := make([]int, 10)
  counts := make([]int, 10)
  start := limit / 10
  for x := start; x < limit; x++ {
    rest := x
    valid[x] = 1
    for rest > 0 {
      digit := rest % 10
      if digit == 0 || seen[digit] == x {
        valid[x] = 0
      }
      seen[digit] = x
      rest = rest / 10
    }
  }
  total := 0
  for n := start; n < limit; n++ {
    if valid[n] == 1 {
      place := 1
      for place < limit {
        erase := n / place % 10
        head := n / (10 * place)
        a := head * place + n % place
        u := n
        v := a
        for v > 0 {
          r := u % v
          u = v
          v = r
        }
        skip := n / u
        m := n + skip
        for m < limit {
          if valid[m] == 1 {
            position := 1
            for position < limit {
              if m / position % 10 == erase {
                high := m / (10 * position)
                b := high * position + m % position
                if n * b == m * a {
                  total += 1
                  counts[erase] += 1
                  if total <= 12 {
                    out = fmt.Sprintf("%v%v", out, n)
                    out += "/"
                    out = fmt.Sprintf("%v%v", out, m)
                    out += " = "
                    out = fmt.Sprintf("%v%v", out, a)
                    out += "/"
                    out = fmt.Sprintf("%v%v", out, b)
                    out += " "
                    out = fmt.Sprintf("%v%v", out, erase)
                    out += "\\n"
                  }
                }
              }
              position = position * 10
            }
          }
          m += skip
        }
        place = place * 10
      }
    }
  }
  out = fmt.Sprintf("%v%v", out, total)
  for d := 1; d < 10; d++ {
    amount := counts[d]
    out += "\\n"
    out = fmt.Sprintf("%v%v", out, d)
    out += " "
    out = fmt.Sprintf("%v%v", out, amount)
  }
  return out
}`,
  rust: `fn cancel(width: i64) -> String {
  let mut out = String::new();
  let mut limit = 1;
  for _step in 0..width {
    limit = limit * 10;
  }
  let mut valid = vec![0; (limit) as usize];
  let mut seen = vec![0; (10) as usize];
  let mut counts = vec![0; (10) as usize];
  let start = limit / 10;
  for x in start..limit {
    let mut rest = x;
    valid[(x) as usize] = 1;
    while rest > 0 {
      let digit = rest % 10;
      if digit == 0 || seen[(digit) as usize] == x {
        valid[(x) as usize] = 0;
      }
      seen[(digit) as usize] = x;
      rest = rest / 10;
    }
  }
  let mut total = 0;
  for n in start..limit {
    if valid[(n) as usize] == 1 {
      let mut place = 1;
      while place < limit {
        let erase = n / place % 10;
        let head = n / (10 * place);
        let a = head * place + n % place;
        let mut u = n;
        let mut v = a;
        while v > 0 {
          let r = u % v;
          u = v;
          v = r;
        }
        let skip = n / u;
        let mut m = n + skip;
        while m < limit {
          if valid[(m) as usize] == 1 {
            let mut position = 1;
            while position < limit {
              if m / position % 10 == erase {
                let high = m / (10 * position);
                let b = high * position + m % position;
                if n * b == m * a {
                  total += 1;
                  counts[(erase) as usize] += 1;
                  if total <= 12 {
                    out = format!("{}{}", out, n);
                    out.push_str("/");
                    out = format!("{}{}", out, m);
                    out.push_str(" = ");
                    out = format!("{}{}", out, a);
                    out.push_str("/");
                    out = format!("{}{}", out, b);
                    out.push_str(" ");
                    out = format!("{}{}", out, erase);
                    out.push_str("\\n");
                  }
                }
              }
              position = position * 10;
            }
          }
          m += skip;
        }
        place = place * 10;
      }
    }
  }
  out = format!("{}{}", out, total);
  for d in 1..10 {
    let amount = counts[(d) as usize];
    out.push_str("\\n");
    out = format!("{}{}", out, d);
    out.push_str(" ");
    out = format!("{}{}", out, amount);
  }
  return out;
}`,
};
export const crossedDigits = [task];
