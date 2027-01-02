import { pellExamples } from '../pell-numbers.mjs';

// Proper prime divisors for the finite sieve through P(89), from OEIS
// A364820 (https://oeis.org/A364820/b364820.txt). No prime term is in
// these groups. P(k) divides P(n) when k divides n, so Python tests only
// prime indices. JavaScript also needs 2, 5 and 29 at composite indices.
const groups = [
  [1873724873],
  [13, 11437, 4289],
  [61, 3761, 1993],
  [593, 853, 569],
  [137, 37, 229, 157],
];
const divisors = [2, 5, 29, ...groups.flat()];
const products = groups.map((group) => group.reduce((a, b) => a * b));

// Four base-500000000 limbs cover the 34 decimal digits of P(89).
// Doubling a limb, adding its predecessor and carrying still fits int32.
const base = 500000000n;
const { pell, lucas, ratios, primes, indices, nsw, triples } = pellExamples();
const limbs = ['a', 'b', 'c', 'd'];
const initial = limbs
  .map((s, i) => `old${s} = 0\nterm${s} = ${Number(i === 0)}`)
  .join('\n');
const advance = limbs
  .map(
    (s) => `    twice = term${s} * 2
    subtotal = twice + old${s}
    part = subtotal + carry
    old${s} = term${s}
    term${s} = part % ${base}
    carry = part // ${base}`
  )
  .join('\n');
const modulus = products
  .map(
    (p, i) => `        if group == ${i}:
            period = ${p}`
  )
  .join('\n');

export const pellNumbers = {
  pageid: 14192,
  revision: 419092,
  stdoutFormat: 'decimal-lines',
  sqlTemporaries: ['twice', 'subtotal'],
  narrowRocqState: true,
  expected: [
    ...pell.flatMap((value, i) => {
      const [p, q] = ratios[i];
      return [
        value,
        lucas[i],
        p,
        q,
        p / q,
        ((p % q) * 1000000n) / q,
        nsw[i],
        ...triples[i],
      ];
    }),
    ...primes.flatMap((prime, i) => [
      indices[i],
      ...[3n, 2n, 1n, 0n].map((level) => (prime / base ** level) % base),
    ]),
  ].map(Number),
  // Step two positions at once for the NSW and triangle sequences.
  // Maintain P(n) modulo each divisor in parallel with the exact value.
  js: `let a = 0;
let b = 1;
let x = 0;
let y = 1;
for (let i = 0; i < 10; i++) {
  console.log(a);
  console.log(2 * (b - a));
  const p = a + b;
  console.log(p);
  console.log(b);
  console.log(Math.trunc(p / b));
  let tail = p % b;
  let digits = 0;
  for (let j = 0; j < 6; j++) {
    tail *= 10;
    digits = 10 * digits + Math.trunc(tail / b);
    tail %= b;
  }
  console.log(digits);
  console.log(x + y);
  x += 2 * y;
  y += 2 * x;
  let leg = Math.trunc((x + y) / 2);
  console.log(leg);
  console.log(leg + 1);
  console.log(y);
  const next = a + 2 * b;
  a = b;
  b = next;
}
const old = [0, 0, 0, 0];
const term = [1, 0, 0, 0];
const factors = [${divisors.join(', ')}];
const left = new Array(${divisors.length}).fill(0);
const right = new Array(${divisors.length}).fill(1);
for (let n = 2; n <= 89; n++) {
  let carry = 0;
  for (let k = 0; k < 4; k++) {
    let total = old[k] + 2 * term[k] + carry;
    old[k] = term[k];
    term[k] = total % ${base};
    carry = Math.trunc(total / ${base});
  }
  let prime = 1;
  for (let d = 0; d < ${divisors.length}; d++) {
    const gap = factors[d] - right[d];
    let value = left[d] - gap;
    if (value < 0) {
      value += factors[d];
    }
    value -= gap;
    if (value < 0) {
      value += factors[d];
    }
    left[d] = right[d];
    right[d] = value;
    if (value === 0 && (n > 5 || term[0] !== factors[d])) {
      prime = 0;
    }
  }
  if (prime === 1) {
    console.log(n);
    for (let chunk = 3; chunk >= 0; chunk--) {
      console.log(term[chunk]);
    }
  }
}`,
  // Compute each residue afresh, using gcd to check a group at once.
  // Subtract the gap before adding the modulus to avoid overflow.
  python: `a = 0
b = 1
x = 0
y = 1
i = 0
while i < 10:
    print(a)
    part = b - a
    part = part * 2
    print(part)
    p = a + b
    print(p)
    print(b)
    part = p // b
    print(part)
    part = p % b
    digits = 0
    j = 0
    while j < 6:
        part = part * 10
        digit = part // b
        digits = digits * 10
        digits = digits + digit
        part = part % b
        j = j + 1
    print(digits)
    part = x + y
    print(part)
    x = part + y
    part = x * 2
    y = part + y
    part = x + y
    part = part // 2
    print(part)
    part = part + 1
    print(part)
    print(y)
    p = p + b
    a = b
    b = p
    i = i + 1
${initial}
i = 1
while i < 89:
    carry = 0
${advance}
    i = i + 1
    group = 0
    j = 2
    square = 4
    while square <= i:
        part = i % j
        if part == 0:
            group = 6
        j = j + 1
        square = j * j
    while group < 5:
${modulus}
        a = 0
        b = 1
        j = 1
        while j < i:
            gap = period - b
            a = a - gap
            if a < 0:
                a = a + period
            a = a - gap
            if a < 0:
                a = a + period
            part = b
            b = a
            a = part
            j = j + 1
        a = period
        while b > 0:
            part = a % b
            a = b
            b = part
        if a > 1:
            group = 6
        group = group + 1
    if group == 5:
        print(i)
        print(termd)
        print(termc)
        print(termb)
        print(terma)`,
};
