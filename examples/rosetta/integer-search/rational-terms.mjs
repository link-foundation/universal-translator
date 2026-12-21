import { indent } from './primes.mjs';
import { lookup, select } from './packed.mjs';

const examples = [
  [1, 2],
  [3, 1],
  [23, 8],
  [13, 11],
  [22, 7],
  [-151, 77],
  [14142, 10000],
  [141421, 100000],
  [1414214, 1000000],
  [14142136, 10000000],
  [31, 10],
  [314, 100],
  [3142, 1000],
  [31428, 10000],
  [314285, 100000],
  [3142857, 1000000],
  [31428571, 10000000],
  [314285714, 100000000],
];
// Express the oracle recursively. A final -1 separates finite
// fractions. The only negative first coefficient is -2.
function fraction(a, b) {
  if (b === 0) {
    return [-1];
  }
  const integer = Math.floor(a / b);
  return [integer, ...fraction(b, a - integer * b)];
}
const magnitudes = examples.map(([n]) => Math.abs(n));
const denominators = examples.slice(0, 10).map(([, d]) => d);
export const rationalTerms = {
  pageid: 9231,
  revision: 418428,
  expected: examples.flatMap(([n, d]) => fraction(n, d)),
  // Each call computes only the next term. The caller retains the
  // numerator and denominator for the following invocation.
  js: `function r2cf(numerator, denominator) {
  if (numerator < 0) {
    return 0 - Math.trunc((denominator - 1 - numerator) / denominator);
  }
  return Math.trunc(numerator / denominator);
}
let scale = 1;
for (let sample = 0; sample < ${examples.length}; sample++) {
  let packed = 0;
${indent(select('sample', magnitudes))}
  let top = packed;
  if (sample === 5) {
    top = 0 - top;
  }
${indent(select('sample', denominators))}
  if (sample > 9) {
    scale *= 10;
    packed = scale;
  }
  let bottom = packed;
  while (bottom > 0) {
    const term = r2cf(top, bottom);
    const rest = top - bottom * term;
    console.log(term);
    top = bottom;
    bottom = rest;
  }
  console.log(0 - 1);
}`,
  // Use the ordinary positive remainder and reflect it when
  // expanding a negative fraction.
  python: `sample = 0
scale = 1
while sample < ${examples.length}:
${indent(lookup('sample', magnitudes))}
    top = packed
${indent(lookup('sample', denominators))}
    if sample > 9:
        scale = scale * 10
        packed = scale
    bottom = packed
    negative = 0
    if sample == 5:
        negative = 1
    while bottom > 0:
        term = top // bottom
        residue = top % bottom
        if negative == 1:
            negative = 0
            term = 0 - term
            if residue != 0:
                term = term - 1
                residue = bottom - residue
        print(term)
        top = bottom
        bottom = residue
    separator = 0 - 1
    print(separator)
    sample = sample + 1`,
};
