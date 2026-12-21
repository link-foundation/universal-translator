import { lookup, select, pack } from './packed.mjs';
import { indent } from './primes.mjs';

const examples = [
  [1, 2, 3, 4, 5, 6, 7, 8, 9],
  [2, 3, 1, 1, 2, 1, 3, 1, 4],
  [0, 1, 0, 1, 0, 0, 0, 0, 1],
  [0, 1, 0, 0, 0, 1, 1, 0, 0],
];
const matrices = examples.map((row) => pack(row, 10));
const letters = [...'abcdefghi'];
const extract = letters
  .map(
    (name) => `  const ${name} = packed % 10;
  packed = Math.trunc(packed / 10);`
  )
  .join('\n');

export const detPerm = {
  pageid: 8801,
  revision: 417874,
  expected: examples.flatMap((row) => {
    let det = 0;
    let perm = 0;
    for (let i = 0; i < 3; i++) {
      for (let j = 0; j < 3; j++) {
        if (i !== j) {
          const k = 3 - i - j;
          const value = row[i] * row[j + 3] * row[k + 6];
          perm += value;
          det += (value * (j - i) * (k - i) * (k - j)) / 2;
        }
      }
    }
    return [det, perm];
  }),
  // Sarrus' diagonals. The last two examples are basis permutations,
  // whose determinant equals the Levi-Civita symbol.
  js: `for (let sample = 0; sample < ${matrices.length}; sample++) {
  let packed = 0;
${indent(select('sample', matrices))}
${extract}
  const positive = a * e * i + b * f * g + c * d * h;
  const negative = c * e * g + b * d * i + a * f * h;
  console.log(positive - negative);
  console.log(positive + negative);
}`,
  // Expansion down the first column with signed and unsigned minors.
  python: `sample = 0
while sample < ${matrices.length}:
${indent(lookup('sample', matrices))}
${letters
  .map(
    (name) => `    ${name} = packed % 10
    packed = packed // 10`
  )
  .join('\n')}
    left = e * i
    right = f * h
    minus = left - right
    plus = left + right
    determinant = minus * a
    permanent = plus * a
    left = b * i
    right = c * h
    minus = right - left
    plus = left + right
    signed = minus * d
    unsigned = plus * d
    determinant = determinant + signed
    permanent = permanent + unsigned
    left = b * f
    right = c * e
    minus = left - right
    plus = left + right
    signed = minus * g
    unsigned = plus * g
    determinant = determinant + signed
    permanent = permanent + unsigned
    print(determinant)
    print(permanent)
    sample = sample + 1`,
};

// Nonnegative coefficient rows. Both systems have exact integral
// solutions. The first pivots even though a is larger than c.
const systems = [
  [3, 9, 2, 1, 33, 7],
  [4, 2, 1, 5, 24, 15],
];
const columns = systems.map(
  ([a, b, c, d, e, f]) => pack([a, b, c, d], 10) + 10000 * (e + 100 * f)
);
const entries = [...'abcdef'];
export const gaussian = {
  pageid: 8493,
  revision: 418334,
  expected: [2, 3, 5, 2],
  js: `for (let index = 0; index < ${columns.length}; index++) {
  let packed = 0;
${indent(select('index', columns))}
${entries
  .map(
    (name, i) => `  let ${name} = packed % ${i < 4 ? 10 : 100};
  packed = Math.trunc(packed / ${i < 4 ? 10 : 100});`
  )
  .join('\n')}
  let first = a;
  if (b > first) {
    first = b;
  }
  let second = c;
  if (d > second) {
    second = d;
  }
  if (a * second < c * first) {
    const left = a;
    const right = b;
    const value = e;
    a = c;
    b = d;
    e = f;
    c = left;
    d = right;
    f = value;
  }
  d = d * a - b * c;
  f = f * a - e * c;
  const y = Math.trunc(f / d);
  const x = Math.trunc((e - b * y) / a);
  console.log(x);
  console.log(y);
}`,
  // Use row sums as scales. Eliminate by subtracting a multiple
  // from the scaled nonpivot equation without physically swapping rows.
  python: `index = 0
while index < ${columns.length}:
${indent(lookup('index', columns))}
${entries
  .map(
    (name, i) => `    ${name} = packed % ${i < 4 ? 10 : 100}
    packed = packed // ${i < 4 ? 10 : 100}`
  )
  .join('\n')}
    top = a + b
    bottom = c + d
    upper = a * bottom
    lower = c * top
    diagonal = a * d
    product = b * c
    coefficient = diagonal - product
    target = a * f
    offset = c * e
    rhs = target - offset
    pivot = a
    value = e
    other = b
    if lower > upper:
        coefficient = product - diagonal
        rhs = offset - target
        pivot = c
        value = f
        other = d
    y = rhs // coefficient
    known = y * other
    remainder = value - known
    x = remainder // pivot
    print(x)
    print(y)
    index = index + 1`,
};
