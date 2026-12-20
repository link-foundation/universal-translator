import { lookup, select, pack } from './packed.mjs';
import { indent } from './primes.mjs';

// Each adjacent pair is a Gaussian integer. The last three
// entries classify the input as Hermitian, normal and unitary.
const examples = [
  [
    [1, 0, 2, 1, 2, -1, 3, 0],
    [1, 1, 0],
  ],
  [
    [0, 0, 0, 1, 0, 1, 0, 0],
    [0, 1, 1],
  ],
  [
    [0, 0, 0, 1, 0, -1, 0, 0],
    [1, 1, 1],
  ],
  [
    [1, 1, 2, 1, 0, 0, 1, 1],
    [0, 0, 0],
  ],
  [
    [1, 1, 2, 1, 2, 1, 2, 1],
    [0, 0, 0],
  ],
  [
    [1, 1, 2, 1, 2, 1, 1, 1],
    [0, 1, 0],
  ],
];
const words = examples.map(([cells]) =>
  pack(
    cells.map((n) => n + 1),
    5
  )
);
// In this input set only the sixth component can be negative.
const alternate = examples.map(([cells]) =>
  pack(
    cells.map((n, i) => (i === 5 ? n + 1 : n)),
    4
  )
);
const names = [...'abcdefgh'];
export const adjoint = {
  pageid: 8460,
  revision: 419250,
  expected: examples.flatMap(([[a, b, c, d, e, f, g, h], flags]) => [
    a,
    0 - b,
    e,
    0 - f,
    c,
    0 - d,
    g,
    0 - h,
    ...flags,
  ]),
  // Form the upper triangles of the two Gram matrices. Their lower
  // triangles are determined by conjugate symmetry.
  js: `for (let sample = 0; sample < ${examples.length}; sample++) {
  let packed = 0;
${indent(select('sample', words))}
${names
  .map(
    (name) => `  const ${name} = packed % 5 - 1;
  packed = Math.trunc(packed / 5);`
  )
  .join('\n')}
  console.log(a);
  console.log(0 - b);
  console.log(e);
  console.log(0 - f);
  console.log(c);
  console.log(0 - d);
  console.log(g);
  console.log(0 - h);
  let hermitian = 0;
  if (b === 0 && h === 0 && c === e && d + f === 0) {
    hermitian = 1;
  }
  const first = a * a + b * b + e * e + f * f;
  const second = c * c + d * d + g * g + h * h;
  const real = a * c + b * d + e * g + f * h;
  const imaginary = a * d - b * c + e * h - f * g;
  const row = a * a + b * b + c * c + d * d;
  const horizontal = a * e + b * f + c * g + d * h;
  const vertical = b * e - a * f + d * g - c * h;
  let normal = 0;
  if (first === row && real === horizontal && imaginary === vertical) {
    normal = 1;
  }
  let unitary = 0;
  if (first === 1 && second === 1 && real === 0 && imaginary === 0) {
    unitary = 1;
  }
  console.log(hermitian);
  console.log(normal);
  console.log(unitary);
}`,
  // Compare the commutator with zero using diagonal differences.
  // For Gaussian integers a unit column has exactly one nonzero
  // entry. Equal off-diagonal norms then ensure distinct rows.
  python: `sample = 0
while sample < ${examples.length}:
${indent(lookup('sample', alternate))}
${indent(names.map((name, i) => `${name} = packed % 4${i === 5 ? '\nf = f - 1' : ''}${i === 7 ? '' : '\npacked = packed // 4'}`).join('\n'))}
${indent(
  [...'abefcdgh']
    .map((name, i) =>
      i % 2 === 0
        ? `print(${name})`
        : `value = 0 - ${name}
print(value)`
    )
    .join('\n')
)}
    difference = c - e
    combined = d + f
    hermitian = 0
    if b == 0:
        if h == 0:
            if difference == 0:
                if combined == 0:
                    hermitian = 1
    print(hermitian)
    x = a - g
    y = b - h
    real = x * difference
    delta = d - f
    term = y * delta
    real = real + term
    imag = x * combined
    total = c + e
    term = y * total
    imag = imag - term
${indent(
  [
    ['left', 'c', 'd'],
    ['right', 'e', 'f'],
    ['first', 'a', 'b'],
    ['last', 'g', 'h'],
  ]
    .map(
      ([name, re, im]) => `u = ${re} * ${re}
v = ${im} * ${im}
${name} = u + v`
    )
    .join('\n')
)}
    normal = 0
    if left == right:
        if real == 0:
            if imag == 0:
                normal = 1
    print(normal)
    first = first + right
    last = last + left
    unitary = 0
    if normal == 1:
        if first == 1:
            if last == 1:
                unitary = 1
    print(unitary)
    sample = sample + 1`,
};
