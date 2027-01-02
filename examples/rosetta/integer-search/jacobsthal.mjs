import { jacobsthalNumbers } from '../jacobsthal-numbers.mjs';

const { numbers, lucas, oblong, primes } = jacobsthalNumbers();

// Emit an oblong in base 1000 as two rows. The high row can contain
// multiple digits. Only one factor needs splitting to keep products small.
// JavaScript uses J(n+1) = 2 J(n) + (-1)^n. Python uses both previous terms.
export const jacobsthal = {
  pageid: 14186,
  revision: 419338,
  expected: [
    ...numbers,
    ...lucas,
    ...oblong.flatMap((x) => [x / 1000n, x % 1000n]),
    ...primes,
  ].map(Number),
  stdoutFormat: 'decimal-lines',
  js: `let value = 0;
let sign = 1;
for (let i = 0; i < 30; i++) {
  console.log(value);
  value = 2 * value + sign;
  sign = 0 - sign;
}
value = 0;
sign = 1;
for (let i = 0; i < 30; i++) {
  console.log(3 * value + 2 * sign);
  value = 2 * value + sign;
  sign = 0 - sign;
}
value = 0;
sign = 1;
for (let i = 0; i < 20; i++) {
  let next = 2 * value + sign;
  let tail = value % 1000 * next;
  console.log(Math.trunc(value / 1000) * next + Math.trunc(tail / 1000));
  console.log(tail % 1000);
  value = next;
  sign = 0 - sign;
}
value = 1;
sign = 1;
let count = 0;
while (count < 10) {
  value = 2 * value + sign;
  sign = 0 - sign;
  let divisor = 2;
  while (divisor * divisor <= value && value % divisor !== 0) {
    divisor++;
  }
  if (divisor * divisor > value) {
    console.log(value);
    count++;
  }
}`,
  python: `kind = 0
while kind < 2:
    a = kind * 2
    b = 1
    print(a)
    print(b)
    i = 2
    while i < 30:
        c = a * 2
        c = b + c
        print(c)
        a = b
        b = c
        i = i + 1
    kind = kind + 1
a = 0
b = 1
i = 0
while i < 20:
    top = b // 1000
    top = top * a
    part = b % 1000
    part = part * a
    carry = part // 1000
    top = top + carry
    low = part % 1000
    print(top)
    print(low)
    c = a * 2
    c = c + b
    a = b
    b = c
    i = i + 1
a = 1
b = 1
found = 0
while found < 10:
    c = a * 2
    c = c + b
    a = b
    b = c
    d = 3
    square = 9
    prime = 1
    while square <= b:
        rest = b % d
        if rest == 0:
            prime = 0
        d = d + 2
        square = d * d
    if prime == 1:
        print(b)
        found = found + 1`,
};
