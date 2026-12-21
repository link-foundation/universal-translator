import { table, withSieve } from './odd-sieve.mjs';
// Keep a sliding window for at most three consecutive differences.
// Independently match each requested pattern against slices of primes.
const { primes } = table(1000000);
const sources = withSieve({
  name: `groups`,
  javascript: `function groups(limit, a, b, c, details) {
  const terms = new Array(4).fill(0);
  terms[0] = 2;
  let width = 2;
  if (b > 0) {
    width = 3;
  }
  if (c > 0) {
    width = 4;
  }
  let size = 1;
  let count = 0;
  const last = new Array(4).fill(0);
  let out = "";
  for (let i = 1; i < half; i++) {
    if (marked[i] === 0) {
      terms[size] = 2 * i + 1;
      size += 1;
      if (size === width) {
        if (terms[1] - terms[0] === a && (b === 0 || terms[2] - terms[1] === b) && (c === 0 || terms[3] - terms[2] === c)) {
          count += 1;
          for (let j = 0; j < width; j++) {
            last[j] = terms[j];
            if (details === 1 && count === 1) {
              const value = terms[j];
              out = \`\${out}\${value}\`;
              out += " ";
            }
          }
        }
        for (let k = 1; k < width; k++) {
          terms[k - 1] = terms[k];
        }
        size -= 1;
      }
    }
  }
  if (details === 1 && count > 0) {
    for (let t = 0; t < width; t++) {
      const term = last[t];
      out = \`\${out}\${term}\`;
      out += " ";
    }
  }
  out = \`\${out}\${count}\`;
  return out;
}`,
  python: `def groups(limit, a, b, c, details):
    terms = [0] * (4)
    terms[0] = 2
    width = 2
    if b > 0:
        width = 3
    if c > 0:
        width = 4
    size = 1
    count = 0
    last = [0] * (4)
    out = ""
    for i in range(1, half):
        if marked[i] == 0:
            terms[size] = 2 * i + 1
            size += 1
            if size == width:
                if terms[1] - terms[0] == a and (b == 0 or terms[2] - terms[1] == b) and (c == 0 or terms[3] - terms[2] == c):
                    count += 1
                    for j in range(0, width):
                        last[j] = terms[j]
                        if details == 1 and count == 1:
                            value = terms[j]
                            out = f"{out}{value}"
                            out += " "
                for k in range(1, width):
                    terms[k - 1] = terms[k]
                size -= 1
    if details == 1 and count > 0:
        for t in range(0, width):
            term = last[t]
            out = f"{out}{term}"
            out += " "
    out = f"{out}{count}"
    return out`,
  go: `func groups(limit int, a int, b int, c int, details int) string {
  terms := make([]int, 4)
  terms[0] = 2
  width := 2
  if b > 0 {
    width = 3
  }
  if c > 0 {
    width = 4
  }
  size := 1
  count := 0
  last := make([]int, 4)
  out := ""
  for i := 1; i < half; i++ {
    if marked[i] == 0 {
      terms[size] = 2 * i + 1
      size += 1
      if size == width {
        if terms[1] - terms[0] == a && (b == 0 || terms[2] - terms[1] == b) && (c == 0 || terms[3] - terms[2] == c) {
          count += 1
          for j := 0; j < width; j++ {
            last[j] = terms[j]
            if details == 1 && count == 1 {
              value := terms[j]
              out = fmt.Sprintf("%v%v", out, value)
              out += " "
            }
          }
        }
        for k := 1; k < width; k++ {
          terms[k - 1] = terms[k]
        }
        size -= 1
      }
    }
  }
  if details == 1 && count > 0 {
    for t := 0; t < width; t++ {
      term := last[t]
      out = fmt.Sprintf("%v%v", out, term)
      out += " "
    }
  }
  out = fmt.Sprintf("%v%v", out, count)
  return out
}`,
  rust: `fn groups(limit: i64, a: i64, b: i64, c: i64, details: i64) -> String {
  let mut terms = vec![0; (4) as usize];
  terms[(0) as usize] = 2;
  let mut width = 2;
  if b > 0 {
    width = 3;
  }
  if c > 0 {
    width = 4;
  }
  let mut size = 1;
  let mut count = 0;
  let mut last = vec![0; (4) as usize];
  let mut out = String::new();
  for i in 1..half {
    if marked[(i) as usize] == 0 {
      terms[(size) as usize] = 2 * i + 1;
      size += 1;
      if size == width {
        if terms[(1) as usize] - terms[(0) as usize] == a && (b == 0 || terms[(2) as usize] - terms[(1) as usize] == b) && (c == 0 || terms[(3) as usize] - terms[(2) as usize] == c) {
          count += 1;
          for j in 0..width {
            last[(j) as usize] = terms[(j) as usize];
            if details == 1 && count == 1 {
              let value = terms[(j) as usize];
              out = format!("{}{}", out, value);
              out.push_str(" ");
            }
          }
        }
        for k in 1..width {
          terms[(k - 1) as usize] = terms[(k) as usize];
        }
        size -= 1;
      }
    }
  }
  if details == 1 && count > 0 {
    for t in 0..width {
      let term = last[(t) as usize];
      out = format!("{}{}", out, term);
      out.push_str(" ");
    }
  }
  out = format!("{}{}", out, count);
  return out;
}`,
});
const limits = [5, 6, 7, 8, 100, 1000, 100000];
const twins = {
  pageid: 12982,
  revision: 419116,
  ...sources,
  inputs: limits.map((n) => [n, 2, 0, 0, 0]),
  expected: limits.map((n) =>
    String(primes.filter((p, i) => p < n && p - primes[i - 1] === 2).length)
  ),
};
const patterns = [[2], [1], [2, 2], [2, 4], [4, 2], [6, 4, 2]];
const successive = {
  pageid: 12339,
  revision: 416786,
  ...sources,
  inputs: patterns.map(([a, b = 0, c = 0]) => [1000000, a, b, c, 1]),
  expected: patterns.map((gaps) => {
    const windows = [];
    for (let i = 0; i < primes.length - gaps.length; i++) {
      if (gaps.every((d, j) => primes[i + j + 1] - primes[i + j] === d)) {
        windows.push(primes.slice(i, i + gaps.length + 1));
      }
    }
    return [...windows[0], ...windows.at(-1), windows.length].join(' ');
  }),
};
export const gapPatterns = [twins, successive];
