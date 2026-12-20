import { select, lookup } from './packed.mjs';
import { indent } from './primes.mjs';

const tests = [
  [0, 0],
  [1, 1],
  [9, 5],
  [5, 10],
  [13, 7],
  [15, 1],
  [15, 15],
  [8, 8],
];
const binary = (n) => Number(n.toString(2));

// On inputs restricted to bits, multiplication implements AND and
// subtracting from one implements NOT. OR uses two conditional writes.
const halfAdder = (left, right, sum, carry) => `invleft = 1 - ${left}
invright = 1 - ${right}
first = invleft * ${right}
second = ${left} * invright
${sum} = 0
if first == 1:
    ${sum} = 1
if second == 1:
    ${sum} = 1
${carry} = ${left} * ${right}`;

export const adder = {
  pageid: 5099,
  revision: 419174,
  expected: tests.map(([a, b]) => binary(a + b)),
  // One iteration is one full adder, composed of two half adders.
  // The input wires are stored as decimal strings of binary digits.
  js: `for (let sample = 0; sample < ${tests.length}; sample++) {
  let packed = 0;
${indent(
  select(
    'sample',
    tests.map(([a, b]) => binary(a) * 10000 + binary(b))
  )
)}
  let left = Math.trunc(packed / 10000);
  let right = packed % 10000;
  let carry = 0;
  let result = 0;
  let place = 1;
  for (let bit = 0; bit < 4; bit++) {
    const a = left % 10;
    const b = right % 10;
    let partial = 0;
    let first = 0;
    if ((a === 0 && b === 1) || (a === 1 && b === 0)) {
      partial = 1;
    }
    if (a === 1 && b === 1) {
      first = 1;
    }
    let sum = 0;
    let second = 0;
    if ((partial === 0 && carry === 1) || (partial === 1 && carry === 0)) {
      sum = 1;
    }
    if (partial === 1 && carry === 1) {
      second = 1;
    }
    carry = 0;
    if (first === 1 || second === 1) {
      carry = 1;
    }
    result += sum * place;
    place *= 10;
    left = Math.trunc(left / 10);
    right = Math.trunc(right / 10);
  }
  console.log(result + carry * place);
}`,
  python: `sample = 0
while sample < ${tests.length}:
${indent(
  lookup(
    'sample',
    tests.map(([a, b]) => a + 16 * b)
  )
)}
    left = packed % 16
    right = packed // 16
    carry = 0
    result = 0
    place = 1
    while place < 10000:
        a = left % 2
        b = right % 2
${indent(halfAdder('a', 'b', 'partial', 'forward'), 2)}
${indent(halfAdder('partial', 'carry', 'digit', 'extra'), 2)}
        carry = forward
        if extra == 1:
            carry = 1
        term = digit * place
        result = result + term
        place = place * 10
        left = left // 2
        right = right // 2
    tail = carry * place
    result = result + tail
    print(result)
    sample = sample + 1`,
};
