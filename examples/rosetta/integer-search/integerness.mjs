// The portable examples use unsigned magnitudes. Negating either component
// leaves distance from the nearest integer unchanged. A sample stores
// numerator / denominator times 10^exponent and an imaginary integer.
// A zero denominator represents NaN (0/0) or infinity (1/0).
const samples = [
  [25000000, 1000000, 0, 0],
  [24999999, 1000000, 0, 0],
  [25000100, 1000000, 0, 0],
  [21, 1, 119, 0],
  [5, 100, 0, 0],
  [0, 0, 0, 0],
  [1, 0, 0, 0],
  [5, 1, 0, 0],
  [5, 1, 0, 5],
  [8, 4, 0, 0],
  [3, 7, 0, 0],
  [100001, 100000, 0, 0],
  [0, 1, 0, 0],
];

const javascript = samples
  .map(
    ([n, d, power, imag], i) =>
      `  if (sample === ${i}) {
    num = ${n};
    den = ${d};
    exponent = ${power};
    imaginary = ${imag};
  }`
  )
  .join('\n');
const python = samples
  .map(
    ([n, d, power, imag], i) =>
      `    if sample == ${i}:
        num = ${n}
        den = ${d}
        power = ${power}
        imag = ${imag}`
  )
  .join('\n');

export const integerness = {
  pageid: 10218,
  revision: 417679,
  // Exact and within one hundred-thousandth. See ../integerness.py
  // for a separate check using native numeric types.
  expected: [
    1, 1, 0, 1, 0, 0, 1, 1, 0, 0, 0, 0, 0, 0, 1, 1, 0, 0, 1, 1, 0, 0, 0, 1, 1,
    1,
  ],
  js: `for (let sample = 0; sample < ${samples.length}; sample++) {
  let num = 0;
  let den = 1;
  let imaginary = 0;
  let exponent = 0;
${javascript}
  let exact = 0;
  let nearby = 0;
  if (den > 0 && imaginary === 0) {
    let remainder = num % den;
    while (exponent > 0) {
      remainder = (remainder * 10) % den;
      exponent--;
    }
    if (remainder === 0) {
      exact = 1;
    }
    if (den - remainder < remainder) {
      remainder = den - remainder;
    }
    if (remainder <= Math.trunc(den / 100000)) {
      nearby = 1;
    }
  }
  console.log(exact);
  console.log(nearby);
}`,
  // Round the fraction to its nearest whole quotient, then compare the
  // residual with the largest permitted whole numerator difference.
  python: `sample = 0
while sample < ${samples.length}:
    num = 0
    den = 1
    imag = 0
    power = 0
${python}
    exact = 0
    close = 0
    if den > 0:
        if imag == 0:
            while power > 0:
                num = num % den
                num = num * 10
                power = power - 1
            half = den // 2
            rounded = num + half
            rounded = rounded // den
            whole = rounded * den
            delta = num - whole
            if num < whole:
                delta = whole - num
            if delta == 0:
                exact = 1
            allowed = den // 100000
            if delta <= allowed:
                close = 1
    print(exact)
    print(close)
    sample = sample + 1`,
};
