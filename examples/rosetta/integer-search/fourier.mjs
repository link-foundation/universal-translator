import { indent, sequence } from './primes.mjs';
import { lookup, pack, select } from './packed.mjs';

// The oracle uses the direct complex sum and rounds the tiny
// trigonometric errors at integer multiples of a quarter turn.
function spectrum(samples) {
  return sequence(4, 0).flatMap((k) => {
    let real = 0;
    let imaginary = 0;
    for (const [j, [x, y]] of samples.entries()) {
      const phase = (-Math.PI * j * k) / 2;
      real += x * Math.cos(phase) - y * Math.sin(phase);
      imaginary += x * Math.sin(phase) + y * Math.cos(phase);
    }
    return [Math.round(real) || 0, Math.round(imaginary) || 0];
  });
}

const complex = [
  [
    [1, 2],
    [-3, 1],
    [0, 2],
    [2, -1],
  ],
  [
    [2, -1],
    [0, 1],
    [3, 2],
    [0, 0],
  ],
  [
    [1, 0],
    [0, 0],
    [0, 0],
    [0, 0],
  ],
];
const words = complex.map((row) =>
  pack(
    row.flat().map((n) => n + 3),
    7
  )
);
const names = [...'abcdefgh'];
export const fft = {
  pageid: 6674,
  revision: 419999,
  expected: complex.flatMap(spectrum),
  // Radix two, decimation in time. Transform the even and odd
  // samples separately, then combine with twiddles 1 and −i.
  js: `for (let sample = 0; sample < ${words.length}; sample++) {
  let packed = 0;
${indent(select('sample', words))}
${names
  .map(
    (name) => `  const ${name} = packed % 7 - 3;
  packed = Math.trunc(packed / 7);`
  )
  .join('\n')}
  const even = a + e;
  const evenimag = b + f;
  const odd = c + g;
  const oddimag = d + h;
  const left = a - e;
  const leftimag = b - f;
  const right = d - h;
  const rightimag = g - c;
  console.log(even + odd);
  console.log(evenimag + oddimag);
  console.log(left + right);
  console.log(leftimag + rightimag);
  console.log(even - odd);
  console.log(evenimag - oddimag);
  console.log(left - right);
  console.log(leftimag - rightimag);
}`,
  // Radix two, decimation in frequency. Build the top and bottom
  // halves first, then interleave the two frequency pairs.
  python: `sample = 0
while sample < ${words.length}:
${indent(lookup('sample', words))}
${indent(
  names
    .map(
      (name) => `${name} = packed % 7
packed = packed // 7`
    )
    .join('\n')
)}
    p = a + e
    q = b + f
    r = c + g
    s = d + h
    u = a - e
    v = b - f
    w = d - h
    z = g - c
    evenreal = p + r
    evenreal = evenreal - 12
    evenimag = q + s
    evenimag = evenimag - 12
    otherreal = p - r
    otherimag = q - s
    oddreal = u + w
    oddimag = v + z
    lastreal = u - w
    lastimag = v - z
    print(evenreal)
    print(evenimag)
    print(oddreal)
    print(oddimag)
    print(otherreal)
    print(otherimag)
    print(lastreal)
    print(lastimag)
    sample = sample + 1`,
};

const integers = [2, 3, 5, 7];
export const dft = {
  pageid: 13601,
  revision: 420444,
  expected: [
    ...spectrum(integers.map((x) => [x, 0])),
    ...integers.flatMap((x) => [x, 0]),
  ],
  // Direct DFT, then change the sign of every phase and divide
  // through by the length for the inverse. Bias the packed pairs
  // by twenty to retain signed frequency coefficients.
  js: `let real = ${pack(
    integers.map((n) => n + 20),
    40
  )};
let imaginary = ${pack(Array(4).fill(20), 40)};
for (let pass = 0; pass < 2; pass++) {
  let result = 0;
  let component = 0;
  let place = 1;
  for (let k = 0; k < 4; k++) {
    let a = real;
    let b = imaginary;
    let x = 0;
    let y = 0;
    for (let n = 0; n < 4; n++) {
      const first = a % 40 - 20;
      const second = b % 40 - 20;
      let phase = n * k % 4;
      if (pass === 1) {
        phase = (4 - phase) % 4;
      }
      if (phase === 0) {
        x += first;
        y += second;
      }
      if (phase === 1) {
        x += second;
        y -= first;
      }
      if (phase === 2) {
        x -= first;
        y -= second;
      }
      if (phase === 3) {
        x -= second;
        y += first;
      }
      a = Math.trunc(a / 40);
      b = Math.trunc(b / 40);
    }
    if (pass === 1) {
      x = Math.trunc(x / 4);
      y = Math.trunc(y / 4);
    }
    console.log(x);
    console.log(y);
    result += (x + 20) * place;
    component += (y + 20) * place;
    place *= 40;
  }
  real = result;
  imaginary = component;
}`,
  // Exploit conjugate symmetry of a four-term real sequence.
  // Recover the even and odd samples by sums and differences.
  python: `${integers.map((n, i) => `${'abcd'[i]} = ${n}`).join('\n')}
zero = 0
even = a + c
odd = b + d
dc = even + odd
nyquist = even - odd
real = a - c
imaginary = d - b
conjugate = b - d
print(dc)
print(zero)
print(real)
print(imaginary)
print(nyquist)
print(zero)
print(real)
print(conjugate)
left = dc + nyquist
left = left // 2
right = dc - nyquist
right = right // 2
first = left + real
first = first // 2
second = right + conjugate
second = second // 2
third = left - real
third = third // 2
fourth = right + imaginary
fourth = fourth // 2
print(first)
print(zero)
print(second)
print(zero)
print(third)
print(zero)
print(fourth)
print(zero)`,
};
