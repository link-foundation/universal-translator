import { indent } from './primes.mjs';
import { lookup, select } from './packed.mjs';

// Each triple is (degree, radicand, decimal scale). Scaling by
// S before root extraction means multiplying A by S^n.
const cases = [
  [2, 2, 10000],
  [3, 2, 1000],
  [4, 81, 10],
  [5, 32, 10],
  [3, 15.625, 100],
  [4, 2, 100],
];
const degrees = cases.map(([n]) => n);
const values = cases.map(([n, a, scale]) => a * scale ** n);
const scales = cases.map(([, , scale]) => scale);
export const nthRoot = {
  pageid: 2446,
  revision: 412941,
  expected: [14142, 10000, 1259, 1000, 30, 10, 20, 10, 250, 100, 118, 100],
  // Apply integer Newton iteration from an upper bound. Repeated
  // division avoids forming a high power of the current bound.
  js: `for (let sample = 0; sample < ${cases.length}; sample++) {
  let packed = 0;
${indent(select('sample', degrees))}
  const degree = packed;
${indent(select('sample', values))}
  let root = 40000;
  let previous = 40001;
  while (root < previous) {
    previous = root;
    let ratio = packed;
    for (let i = 1; i < degree; i++) {
      ratio = Math.trunc(ratio / previous);
    }
    root = Math.trunc(((degree - 1) * previous + ratio) / degree);
  }
  console.log(previous);
${indent(select('sample', scales))}
  console.log(packed);
}`,
  // Bracket the root by bisection. Reject oversize powers before
  // multiplying so all intermediates fit the integer domain.
  python: `sample = 0
while sample < ${cases.length}:
${indent(lookup('sample', degrees))}
    degree = packed
${indent(lookup('sample', values))}
    lower = 0
    upper = 40000
    gap = upper - lower
    while gap > 1:
        total = upper + lower
        middle = total // 2
        bound = packed // middle
        power = 1
        left = degree
        while left > 0:
            if power > bound:
                power = packed + 1
                left = 0
            if left > 0:
                power = power * middle
                left = left - 1
        if power <= packed:
            lower = middle
        if power > packed:
            upper = middle
        gap = upper - lower
    print(lower)
${indent(lookup('sample', scales))}
    print(packed)
    sample = sample + 1`,
};
