// Check the published data and generate extra systems by direct
// convolution, independently of the triangular solvers below.
import assert from 'node:assert/strict';

function convolve(f, h) {
  const sums = Array(f.length + h.length - 1).fill(0);
  for (const [i, x] of f.entries()) {
    for (const [j, y] of h.entries()) {
      sums[i + j] += x * y;
    }
  }
  return sums;
}
const f = [-3, -6, -1, 8, -6, 3, -1, -9, -9, 3, -2, 5, 2, -2, -7, -1];
const h = [-8, -9, -3, -1, -6, 7];
const g = [
  24, 75, 71, -34, 3, 22, -45, 23, 245, 25, 52, 25, -67, -96, 96, 31, 55, 36,
  29, -43, -7,
];
assert.deepEqual(convolve(f, h), g);
const cases = [
  [g, f, h],
  [g, h, f],
];
for (const [a, b] of [
  [
    [0, 0, 1, -3, 0],
    [0, 2, 1, 0],
  ],
  [[-5], [-3, 0, 9]],
  [
    [-4, 8, 0],
    [0.5, -0.25, 1.5, 0],
  ],
  [
    [0, 4, 0],
    [0.5, -0.25, 1.5, 0],
  ],
  [
    [1, 2, -1],
    [0, 0],
  ],
]) {
  const product = convolve(a, b);
  assert.ok(product.every(Number.isSafeInteger));
  cases.push([product, a, b]);
  if (b.every(Number.isInteger) && b.some(Boolean)) {
    cases.push([product, b, a]);
  }
}

// The test coefficients are multiples of a quarter. Try denominators
// from smallest to largest, with no dependency on the solvers' GCD.
function show(value) {
  const den = [1, 2, 4].find((d) => Number.isInteger(value * d));
  assert.ok(den);
  return den === 1 ? String(value) : `${value * den}/${den}`;
}

// Keep a common denominator for the solution vector. Increase it only
// when a pivot division is inexact and reduce each output independently.
export const deconvolution = {
  pageid: 3847,
  revision: 412008,
  name: 'deconv',
  inputs: [...cases.map(([product, a]) => [product, a]), [[0, 0], [0]]],
  expected: [
    ...cases.map(([, , answer]) => answer.map(show).join(' ')),
    'singular',
  ],
  javascript: `function fraction(a, b) {
  let x = a;
  if (x < 0) x = -x;
  let y = b;
  while (y > 0) {
    const rest = x % y;
    x = y;
    y = rest;
  }
  const top = Math.trunc(a / x);
  const bottom = Math.trunc(b / x);
  if (bottom === 1) return \`\${top}\`;
  return \`\${top}/\${bottom}\`;
}

function deconv(g, f) {
  const n = g.length - f.length + 1;
  let p = 0;
  while (p < f.length && f[p] === 0) p++;
  if (p === f.length) return "singular";
  const values = new Array(n).fill(0);
  let scale = 1;
  for (let i = 0; i < n; i++) {
    let residual = g[i + p] * scale;
    let j = 1;
    while (j <= i && j + p < f.length) {
      residual -= f[j + p] * values[i - j];
      j++;
    }
    if (residual % f[p] !== 0) {
      let factor = f[p];
      if (factor < 0) factor = -factor;
      scale = scale * factor;
      residual = residual * factor;
      for (let k = 0; k < i; k++) {
        values[k] = values[k] * factor;
      }
    }
    values[i] = Math.trunc(residual / f[p]);
  }
  let out = "";
  for (let t = 0; t < n; t++) {
    if (t > 0) out += " ";
    out += fraction(values[t], scale);
  }
  return out;
}`,
  python: `def fraction(a, b):
    x = a
    if x < 0:
        x = -x
    y = b
    while y > 0:
        rem = x % y
        x = y
        y = rem
    num = a // x
    den = b // x
    if den == 1:
        return f"{num}"
    return f"{num}/{den}"

def deconv(g, f):
    pivot = len(f) - 1
    while pivot >= 0 and f[pivot] == 0:
        pivot -= 1
    if pivot < 0:
        return "singular"
    size = len(g) + 1 - len(f)
    h = [0] * size
    scale = 1
    i = size - 1
    while i >= 0:
        value = g[i + pivot] * scale
        k = pivot - 1
        while k >= 0 and i + pivot - k < size:
            value -= h[i + pivot - k] * f[k]
            k -= 1
        if value % f[pivot] != 0:
            factor = f[pivot]
            if factor < 0:
                factor = -factor
            for j in range(i + 1, size):
                h[j] = h[j] * factor
            value = value * factor
            scale = scale * factor
        h[i] = value // f[pivot]
        i -= 1
    out = ""
    for t in range(size):
        if t > 0:
            out += " "
        out += fraction(h[t], scale)
    return out`,
  go: `func fraction(a int, b int) string {
    x := a
    if x < 0 {
        x = -x
    }
    y := b
    for y != 0 {
        r := x % y
        x = y
        y = r
    }
    num := a / x
    den := b / x
    if den == 1 {
        return fmt.Sprintf("%v", num)
    }
    return fmt.Sprintf("%v/%v", num, den)
}

func deconv(g []int, f []int) string {
    n := len(g) - len(f) + 1
    p := 0
    for p < len(f) && f[p] == 0 {
        p++
    }
    if p == len(f) {
        return "singular"
    }
    work := make([]int, n)
    for k := 0; k < n; k++ {
        work[k] = g[k + p]
    }
    scale := 1
    for i := 0; i < n; i++ {
        if work[i] % f[p] != 0 {
            mult := f[p]
            if mult < 0 {
                mult = -mult
            }
            scale = scale * mult
            for k := 0; k < n; k++ {
                work[k] = work[k] * mult
            }
        }
        work[i] = work[i] / f[p]
        j := 1
        for j < len(f) - p && i + j < n {
            work[i + j] -= f[p + j] * work[i]
            j++
        }
    }
    out := ""
    for t := 0; t < n; t++ {
        if t > 0 {
            out += " "
        }
        out += fraction(work[t], scale)
    }
    return out
}`,
  rust: `fn fraction(a: i64, b: i64) -> String {
    let mut x = a;
    if x < 0 {
        x = -x;
    }
    let mut y = b;
    while y != 0 {
        let r = x % y;
        x = y;
        y = r;
    }
    let num = a / x;
    let den = b / x;
    if den == 1 {
        return format!("{}", num);
    }
    format!("{}/{}", num, den)
}

fn deconv(g: Vec<i64>, f: Vec<i64>) -> String {
    let n = g.len() as i64 - f.len() as i64 + 1;
    let mut p = f.len() as i64 - 1;
    while p >= 0 && f[p as usize] == 0 {
        p -= 1;
    }
    if p < 0 {
        return String::from("singular");
    }
    let pivot = f[p as usize];
    let mut work = vec![0; n as usize];
    for k in 0..n {
        work[k as usize] = g[(p + k) as usize];
    }
    let mut scale = 1;
    let mut i = n - 1;
    while i >= 0 {
        if work[i as usize] % pivot != 0 {
            let mut factor = pivot;
            if factor < 0 {
                factor = -factor;
            }
            scale = scale * factor;
            for k in 0..n {
                work[k as usize] = work[k as usize] * factor;
            }
        }
        let value = work[i as usize] / pivot;
        work[i as usize] = value;
        let mut j = 1;
        while j <= p && j <= i {
            work[(i - j) as usize] -= value * f[(p - j) as usize];
            j += 1;
        }
        i -= 1;
    }
    let mut out = String::new();
    for t in 0..n {
        if t > 0 {
            out.push_str(" ");
        }
        out.push_str(&fraction(work[t as usize], scale));
    }
    out
}`,
};
