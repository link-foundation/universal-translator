import { lookup, select } from './packed.mjs';
import { indent } from './primes.mjs';

const samples = [
  -0.917843918645, 0.141984778794, 1.20536903482, 0.190286794412,
  -0.662370894973, -1.00700480494, -0.404707073677, 0.800482325044,
  0.743500089861, 1.01090520172, 0.741527555207, 0.277841675195, 0.400833448236,
  -0.2085993586, -0.172842103641, -0.134316096293, 0.0259303398477,
  0.490105989562, 0.549391221511, 0.9047198589,
];

// Full published coefficients, zero initial state. Compare with the
// integer realizations only after rounding the final output to 1e-5.
function filter() {
  const a = [1, -2.77555756e-16, 3.33333333e-1, -1.85037171e-17];
  const b = [0.16666667, 0.5, 0.5, 0.16666667];
  const outputs = [];
  for (let i = 0; i < samples.length; i++) {
    let y = b[0] * samples[i];
    for (let j = 1; j <= 3 && j <= i; j++) {
      y += b[j] * samples[i - j] - a[j] * outputs[i - j];
    }
    outputs.push(y);
  }
  return outputs.map((y) => Math.round(y * 100000));
}

const data = samples.map((x) => Math.round(x * 10000000) + 20000000);
export const butterworth = {
  pageid: 11521,
  revision: 418394,
  expected: filter(),
  js: `let first = 0;
let second = 0;
let third = 0;
for (let index = 0; index < 20; index++) {
  let packed = 0;
${indent(select('index', data))}
  const x = packed - 20000000;
  const output = first + x;
  const feedback = Math.trunc((output + 180000001) / 3) - 60000000;
  first = second + 3 * x;
  second = third + 3 * x - feedback;
  third = x;
  console.log(Math.trunc((output + 180000300) / 600) - 300000);
}`,
  python: `one = 0
two = 0
three = 0
last = 0
prior = 0
index = 0
while index < 20:
${indent(lookup('index', data))}
    x = packed - 20000000
    outer = x + three
    inner = one + two
    middle = 3 * inner
    drive = outer + middle
    feedback = 2 * prior
    total = drive - feedback
    biased = total + 180000003
    scaled = biased // 6
    current = scaled - 30000000
    shifted = total + 180000300
    rounded = shifted // 600
    sample = rounded - 300000
    print(sample)
    three = two
    two = one
    one = x
    prior = last
    last = current
    index = index + 1`,
};
