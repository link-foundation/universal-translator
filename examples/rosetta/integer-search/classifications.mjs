import {
  composite,
  indent,
  prime,
  sequence,
  trialDivision,
} from './primes.mjs';

const pernicious = (n) => prime(n.toString(2).replaceAll('0', '').length);
export const populationPrimes = {
  pageid: 10002,
  revision: 419085,
  expected: [
    ...sequence(100).filter(pernicious).slice(0, 25),
    ...sequence(12, 888888877).filter(pernicious),
  ],
  js: `${trialDivision}let found = 0;
let n = 1;
while (n <= 888888888) {
  let total = 0;
  let rest = n;
  while (rest > 0) {
    total += rest % 2;
    rest = Math.trunc(rest / 2);
  }
  if (isPrime(total) === 1) {
    console.log(n);
    found++;
  }
  n++;
  if (found === 25) {
    n = 888888877;
    found++;
  }
}`,
  // Scan from the most significant bit, removing each power at most once.
  python: `value = 1
left = 25
while value <= 888888888:
    power = 1
    while power <= value:
        power = power * 2
    tail = value
    candidate = 0
    while tail > 0:
        power = power // 2
        if power <= tail:
            tail = tail - power
            candidate = candidate + 1
    if candidate > 1:
${indent(composite, 2)}
        if marked == 0:
            print(value)
            left = left - 1
    value = value + 1
    if left == 0:
        value = 888888877
        left = 26`,
};

const vile = (n) => n.toString(2).match(/0*$/u)[0].length % 2 === 0;
const values = sequence(1024);
export const parity = {
  pageid: 21324,
  revision: 420912,
  expected: [
    ...values.filter(vile).slice(0, 25),
    ...values.filter((n) => !vile(n)).slice(0, 25),
    ...sequence(10).flatMap((exponent) => {
      const bound = 2 ** exponent;
      const count = values.slice(0, bound).filter(vile).length;
      return [count, bound - count];
    }),
  ],
  js: `for (let kind = 0; kind < 2; kind++) {
  let found = 0;
  let n = 1;
  while (found < 25) {
    let rest = n;
    let odd = 0;
    while (rest % 2 === 0) {
      odd = 1 - odd;
      rest = Math.trunc(rest / 2);
    }
    if (odd === kind) {
      console.log(n);
      found++;
    }
    n++;
  }
}
let bound = 2;
let total = 0;
for (let value = 1; value <= 1024; value++) {
  let part = value;
  let bit = 0;
  while (part % 2 === 0) {
    bit = 1 - bit;
    part = Math.trunc(part / 2);
  }
  total += bit;
  if (value === bound) {
    console.log(value - total);
    console.log(total);
    bound *= 2;
  }
}`,
  // Doubling the Vile list gives Dopey. The same bijection gives
  // D(2n) = V(n) for inclusive counts.
  python: `scale = 1
while scale <= 2:
    left = 25
    value = 1
    while left > 0:
        rest = value
        residue = rest % 4
        while residue == 0:
            rest = rest // 4
            residue = rest % 4
        if residue != 2:
            term = scale * value
            print(term)
            left = left - 1
        value = value + 1
    scale = scale + 1
bound = 2
vile = 1
while bound <= 1024:
    dopey = vile
    vile = bound - dopey
    print(vile)
    print(dopey)
    bound = bound * 2`,
};

export const kempner = {
  pageid: 21318,
  revision: 420842,
  expected: sequence(50).map((value) => {
    let factorial = 1n;
    let k = 1;
    while (factorial % BigInt(value)) {
      factorial *= BigInt(++k);
    }
    return k;
  }),
  js: `for (let n = 1; n <= 50; n++) {
  let k = 1;
  let residue = 1 % n;
  while (residue !== 0) {
    k++;
    residue = residue * k % n;
  }
  console.log(k);
}`,
  // Cancel gcd(rest, k) until the unreduced part of n is one.
  python: `value = 1
while value <= 50:
    rest = value
    term = 1
    while rest > 1:
        term = term + 1
        a = rest
        b = term
        while b > 0:
            residue = a % b
            a = b
            b = residue
        rest = rest // a
    print(term)
    value = value + 1`,
};
