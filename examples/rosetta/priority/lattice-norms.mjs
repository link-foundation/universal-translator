import { withSieve } from './odd-sieve.mjs';
// Report exact complex numbers in the basis 1, ω, where
// ω = (-1 + i√3)/2. Break equal norms by a, then b.
// Verify the norm test independently by enumerating products of
// two nonunits. Norms multiply, and 4N >= 3 max(a²,b²).
function reference([limit, size, n]) {
  if (3 * size * size < 4 * limit) {
    throw Error('Insufficient lattice box');
  }
  const points = [];
  for (let a = -size; a <= size; a++) {
    for (let b = -size; b <= size; b++) {
      const norm = a * a - a * b + b * b;
      if (norm > 1 && norm < limit) {
        points.push({ a, b, norm });
      }
    }
  }
  const products = new Set();
  for (const x of points) {
    for (const y of points) {
      if (x.norm * y.norm >= limit) {
        continue;
      }
      const a = x.a * y.a - x.b * y.b;
      const b = x.a * y.b + x.b * y.a - x.b * y.b;
      products.add(`${a},${b}`);
    }
  }
  const entries = points
    .filter(({ a, b }) => !products.has(`${a},${b}`))
    .sort((x, y) => x.norm - y.norm || x.a - y.a || x.b - y.b);
  if (entries.length < n) {
    throw Error('Insufficient norms');
  }
  return entries
    .slice(0, n)
    .map(({ a, b }) => `${a + (b < 0 ? '' : '+') + b}ω`)
    .join(' ');
}
const cases = [
  [16, 5, 6],
  [128, 14, 100],
];
const eisenstein = {
  pageid: 18653,
  revision: 414175,
  inputs: cases,
  expected: cases.map(reference),
  ...withSieve({
    name: `eisenstein`,
    javascript: `function eisenstein(limit, size, n) {
  let out = "";
  let count = 0;
  let norm = 2;
  while (norm < limit && count < n) {
    const pos = Math.floor(norm / 2);
    for (let i = 0; i < 2 * size + 1; i++) {
      const a = i - size;
      for (let j = 0; j < 2 * size + 1; j++) {
        const b = j - size;
        if (a * a - a * b + b * b === norm && count < n) {
          let prime = 0;
          if (norm === 2 || (norm % 2 === 1 && marked[pos] === 0)) {
            prime = 1;
          }
          if (a === 0 || b === 0 || a === b) {
            let x = a;
            if (a === 0) {
              x = b;
            }
            if (x < 0) {
              x = 0 - x;
            }
            const index = Math.floor(x / 2);
            if (x % 3 === 2 && (x === 2 || (x % 2 === 1 && marked[index] === 0))) {
              prime = 1;
            }
          }
          if (prime === 1) {
            if (count > 0) {
              out += " ";
            }
            out = \`\${out}\${a}\`;
            if (b >= 0) {
              out += "+";
            }
            out = \`\${out}\${b}\`;
            out += "ω";
            count += 1;
          }
        }
      }
    }
    norm += 1;
  }
  return out;
}`,
    python: `def eisenstein(limit, size, n):
    out = ""
    count = 0
    norm = 2
    while norm < limit and count < n:
        pos = norm // 2
        for i in range(0, 2 * size + 1):
            a = i - size
            for j in range(0, 2 * size + 1):
                b = j - size
                if a * a - a * b + b * b == norm and count < n:
                    prime = 0
                    if norm == 2 or (norm % 2 == 1 and marked[pos] == 0):
                        prime = 1
                    if a == 0 or b == 0 or a == b:
                        x = a
                        if a == 0:
                            x = b
                        if x < 0:
                            x = 0 - x
                        index = x // 2
                        if x % 3 == 2 and (x == 2 or (x % 2 == 1 and marked[index] == 0)):
                            prime = 1
                    if prime == 1:
                        if count > 0:
                            out += " "
                        out = f"{out}{a}"
                        if b >= 0:
                            out += "+"
                        out = f"{out}{b}"
                        out += "ω"
                        count += 1
        norm += 1
    return out`,
    go: `func eisenstein(limit int, size int, n int) string {
  out := ""
  count := 0
  norm := 2
  for norm < limit && count < n {
    pos := norm / 2
    for i := 0; i < 2 * size + 1; i++ {
      a := i - size
      for j := 0; j < 2 * size + 1; j++ {
        b := j - size
        if a * a - a * b + b * b == norm && count < n {
          prime := 0
          if norm == 2 || (norm % 2 == 1 && marked[pos] == 0) {
            prime = 1
          }
          if a == 0 || b == 0 || a == b {
            x := a
            if a == 0 {
              x = b
            }
            if x < 0 {
              x = 0 - x
            }
            index := x / 2
            if x % 3 == 2 && (x == 2 || (x % 2 == 1 && marked[index] == 0)) {
              prime = 1
            }
          }
          if prime == 1 {
            if count > 0 {
              out += " "
            }
            out = fmt.Sprintf("%v%v", out, a)
            if b >= 0 {
              out += "+"
            }
            out = fmt.Sprintf("%v%v", out, b)
            out += "ω"
            count += 1
          }
        }
      }
    }
    norm += 1
  }
  return out
}`,
    rust: `fn eisenstein(limit: i64, size: i64, n: i64) -> String {
  let mut out = String::new();
  let mut count = 0;
  let mut norm = 2;
  while norm < limit && count < n {
    let pos = norm / 2;
    for i in 0..2 * size + 1 {
      let a = i - size;
      for j in 0..2 * size + 1 {
        let b = j - size;
        if a * a - a * b + b * b == norm && count < n {
          let mut prime = 0;
          if norm == 2 || (norm % 2 == 1 && marked[(pos) as usize] == 0) {
            prime = 1;
          }
          if a == 0 || b == 0 || a == b {
            let mut x = a;
            if a == 0 {
              x = b;
            }
            if x < 0 {
              x = 0 - x;
            }
            let index = x / 2;
            if x % 3 == 2 && (x == 2 || (x % 2 == 1 && marked[(index) as usize] == 0)) {
              prime = 1;
            }
          }
          if prime == 1 {
            if count > 0 {
              out.push_str(" ");
            }
            out = format!("{}{}", out, a);
            if b >= 0 {
              out.push_str("+");
            }
            out = format!("{}{}", out, b);
            out.push_str("ω");
            count += 1;
          }
        }
      }
    }
    norm += 1;
  }
  return out;
}`,
  }),
};
export const latticeNorms = [eisenstein];
