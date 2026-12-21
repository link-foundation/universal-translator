import { lookup, select } from './packed.mjs';
import { indent } from './primes.mjs';

// At each positive abscissa store the sum of the samples at ±x. The
// center contributes only once. The endpoint pair initializes T(1).
const samples = Array.from({ length: 17 }, (_, i) => {
  const x = (3 * i) / 16;
  return Math.round(3000000 * (i === 0 ? 1 : Math.exp(x) + Math.exp(-x)));
});
const levels = ['a', 'b', 'c', 'd', 'e'];

function diagonal() {
  let previous = [];
  const output = [];
  for (let i = 0; i <= 5; i++) {
    const n = 2 ** i;
    let sum = (Math.exp(-3) + Math.exp(3)) / 2;
    for (let j = 1; j < n; j++) {
      sum += Math.exp(-3 + (6 * j) / n);
    }
    const row = [(sum * 6) / n];
    for (let j = 1; j <= i; j++) {
      const factor = 4 ** j;
      row.push((factor * row[j - 1] - previous[j - 1]) / (factor - 1));
    }
    previous = row;
    if (i > 0) {
      output.push(Math.round(row[i] * 100000));
    }
  }
  return output;
}

export const romberg = {
  pageid: 21257,
  revision: 418576,
  expected: diagonal(),
  js: `let n = 1;
let step = 32;
${levels.map((name) => `let ${name} = 0;`).join('\n')}
for (let row = 0; row <= 5; row++) {
  let total = ${samples[16]};
  if (row > 0) {
    total += 6000000;
  }
  for (let index = step; index < 16; index += step) {
    let packed = 0;
${indent(indent(select('index', samples.slice(0, 16))))}
    total += 2 * packed;
  }
  let value = Math.trunc((total * 3 + Math.trunc(n / 2)) / n);
${levels
  .map(
    (name, i) => `  const difference${i} = ${name} - value;
  ${name} = value;
  if (row > ${i}) {
    value -= Math.trunc((difference${i} + ${(4 ** (i + 1) - 2) / 2}) / ${4 ** (i + 1) - 1});
  }`
  )
  .join('\n')}
  if (row > 0) {
    console.log(Math.trunc((value + 15) / 30));
  }
  step = Math.trunc(step / 2);
  n *= 2;
}`,
  // Add only the newly inserted midpoints to the previous trapezoid.
  python: `trap = 3 * ${samples[16]}
a = trap
b = 0
c = 0
d = 0
e = 0
level = 1
stride = 16
count = 2
while level <= 5:
    index = stride
    if level == 1:
        index = 0
    total = 0
    while index < 16:
${indent(indent(lookup('index', samples.slice(0, 16))))}
        total = total + packed
        index = index + stride
        index = index + stride
    half = trap // 2
    scaled = total * 6
    area = scaled // count
    trap = half + area
    value = trap
${levels
  .map(
    (name, i) => `    delta = ${name} - value
    ${name} = value
    if level > ${i}:
        correction = delta // ${4 ** (i + 1) - 1}
        value = value - correction`
  )
  .join('\n')}
    rounded = value + 15
    output = rounded // 30
    print(output)
    level = level + 1
    stride = stride // 2
    count = count * 2`,
};
