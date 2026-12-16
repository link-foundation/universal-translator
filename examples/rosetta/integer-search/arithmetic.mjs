import { sequence } from './primes.mjs';

const fib = [0, 1];
while (fib.length <= 25) {
  fib.push(fib.at(-2) + fib.at(-1));
}
const departments = sequence(7);
const digits = sequence(10, 0);
const adjacent = (a, b) => [2, 3, 5, 7].includes(Math.abs(a - b));
const strange = sequence(399, 101).filter((value) => {
  const [a, b, c] = [...String(value)].map(Number);
  return adjacent(a, b) && adjacent(b, c);
});
// Count by final digit without using the reflection symmetry of the programs.
let endings = digits.map((n) => Number(n === 1));
for (let i = 1; i < 10; i++) {
  endings = digits.map((next) =>
    endings.reduce(
      (sum, count, previous) => sum + (adjacent(previous, next) ? count : 0),
      0
    )
  );
}

export const arithmetic = [
  {
    pageid: 1341,
    revision: 419255,
    expected: [...sequence(40).map((n) => Number([6, 28].includes(n))), 1, 1],
    js: `function perfect(value) {
  let total = 0;
  for (let factor = 1; factor * factor <= value; factor++) {
    if (value % factor === 0) {
      total += factor;
      if (factor * factor !== value) {
        total += Math.trunc(value / factor);
      }
    }
  }
  if (total === value * 2) {
    return 1;
  }
  return 0;
}

let n = 1;
while (n <= 8128) {
  console.log(perfect(n));
  n++;
  if (n === 41) {
    n = 496;
  }
  if (n === 497) {
    n = 8128;
  }
}`,
    python: `number = 1
while number <= 8128:
    total = 0
    divisor = 1
    while divisor < number:
        remainder = number % divisor
        if remainder == 0:
            total = total + divisor
        divisor = divisor + 1
    yes = 0
    if number == total:
        yes = 1
    print(yes)
    number = number + 1
    if number == 41:
        number = 496
    if number == 497:
        number = 8128`,
  },
  {
    pageid: 2407,
    revision: 419978,
    expected: sequence(35, 0).map((n) => n * 34),
    js: `function halve(value) {
  return Math.trunc(value / 2);
}

function twice(value) {
  return value + value;
}

function even(value) {
  return 1 - value % 2 * (value % 2);
}

function ethiopian(left, right) {
  let product = 0;
  while (left > 0) {
    if (even(left) === 0) {
      product += right;
    }
    left = halve(left);
    right = twice(right);
  }
  return product;
}

for (let n = 0; n <= 34; n++) {
  console.log(ethiopian(n, 34));
}`,
    python: `value = 0
while value <= 34:
    left = 34
    right = value
    total = 0
    while left > 0:
        half = left // 2
        doubled = half + half
        if left != doubled:
            total = total + right
        left = half
        right = right + right
    print(total)
    value = value + 1`,
  },
  {
    pageid: 11638,
    revision: 419950,
    expected: [...fib.slice(1).map((n) => 2 * n - 1), ...fib.slice(0, 25)],
    js: `function leonardo(index, first, second, extra) {
  let a = first;
  let b = second;
  let i = 0;
  while (i < index) {
    let next = a + b + extra;
    a = b;
    b = next;
    i++;
  }
  return a;
}

let addend = 1;
while (addend >= 0) {
  for (let n = 0; n < 25; n++) {
    console.log(leonardo(n, addend, 1, addend));
  }
  addend--;
}`,
    python: `extra = 2
while extra > 0:
    first = extra - 1
    second = 1
    addend = first
    count = 0
    while count < 25:
        print(first)
        newterm = first + second
        newterm = newterm + addend
        first = second
        second = newterm
        count = count + 1
    extra = extra - 1`,
  },
  {
    pageid: 11641,
    revision: 419220,
    expected: departments.flatMap((p) =>
      departments.flatMap((s) =>
        departments
          .filter(
            (f) => !(p % 2) && p + s + f === 12 && new Set([p, s, f]).size === 3
          )
          .flatMap((f) => [p, s, f])
      )
    ),
    js: `for (let police = 2; police <= 6; police += 2) {
  for (let sanitation = 1; sanitation <= 7; sanitation++) {
    let fire = 12 - police - sanitation;
    if (fire > 0 && fire <= 7 && police !== sanitation && fire !== police && fire !== sanitation) {
      console.log(police);
      console.log(sanitation);
      console.log(fire);
    }
  }
}`,
    python: `police = 1
while police <= 7:
    parity = police % 2
    sanitation = 1
    while sanitation <= 7:
        fire = 1
        while fire <= 7:
            total = police + sanitation
            total = total + fire
            if total == 12:
                if parity == 0:
                    if fire != police:
                        if fire != sanitation:
                            if police != sanitation:
                                print(police)
                                print(sanitation)
                                print(fire)
            fire = fire + 1
        sanitation = sanitation + 1
    police = police + 1`,
  },
  {
    pageid: 12659,
    revision: 420001,
    expected: [1, 0, 1, 0],
    js: `function valid(prefix, suffix) {
  let total = 0;
  let weight = 1;
  let digits = suffix;
  let i = 0;
  while (i < 13) {
    if (i === 9) {
      digits = prefix;
    }
    total += digits % 10 * weight;
    weight = 4 - weight;
    digits = Math.trunc(digits / 10);
    i++;
  }
  if (total % 10 === 0) {
    return 1;
  }
  return 0;
}

for (let index = 0; index < 4; index++) {
  let head = 9780;
  let tail = 596528126;
  if (index === 1) {
    tail = 596528120;
  }
  if (index > 1) {
    head = 9781;
    tail = 788399081;
  }
  if (index === 3) {
    tail = 788399083;
  }
  console.log(valid(head, tail));
}`,
    python: `index = 0
while index < 4:
    head = 978059
    tail = 6528126
    if index == 1:
        tail = 6528120
    if index > 1:
        head = 978178
        tail = 8399081
    if index == 3:
        tail = 8399083
    total = tail % 10
    pairs = tail // 10
    count = 0
    while count < 6:
        if count == 3:
            pairs = head
        pair = pairs % 100
        unit = pair % 10
        triple = unit * 3
        tens = pair // 10
        total = total + tens
        total = total + triple
        pairs = pairs // 100
        count = count + 1
    check = total % 10
    result = 0
    if check == 0:
        result = 1
    print(result)
    index = index + 1`,
  },
  {
    pageid: 13424,
    revision: 420771,
    expected: [...strange, endings.reduce((sum, n) => sum + n)],
    js: `for (let n = 101; n < 500; n++) {
  let middle = Math.trunc(n / 10) % 10;
  let first = Math.trunc(n / 100) - middle;
  let last = n % 10 - middle;
  first = first * first;
  last = last * last;
  if (first === 4 || first === 9 || first === 25 || first === 49) {
    if (last === 4 || last === 9 || last === 25 || last === 49) {
      console.log(n);
    }
  }
}
let a = 1;
let b = 1;
let c = 1;
let d = 1;
let e = 1;
for (let step = 1; step <= 9; step++) {
  let u = c + d + e + c;
  let v = d + e + d + b;
  let w = a + e + e + c + a;
  let x = a + b + e + d + b;
  let y = b + c + d + c + a;
  a = u;
  b = v;
  c = w;
  d = x;
  e = y;
}
console.log(b);`,
    python: `number = 101
while number < 500:
    value = number
    passed = 0
    while value > 9:
        right = value % 10
        value = value // 10
        left = value % 10
        gap = right - left
        if gap < 0:
            gap = left - right
        if gap == 2:
            passed = passed + 1
        if gap == 3:
            passed = passed + 1
        if gap == 5:
            passed = passed + 1
        if gap == 7:
            passed = passed + 1
    if passed == 2:
        print(number)
    number = number + 1
a = 0
b = 1
c = 0
d = 0
e = 0
number = 1
while number < 10:
    right = c + c
    right = right + d
    right = right + e
    v = d + d
    v = v + e
    v = v + b
    w = a + e
    w = w * 2
    w = w + c
    x = b + b
    x = x + a
    x = x + d
    x = x + e
    y = right - e
    y = y + a
    y = y + b
    a = right
    b = v
    c = w
    d = x
    e = y
    number = number + 1
value = a + b
value = value + c
value = value + d
value = value + e
print(value)`,
  },
  {
    pageid: 13963,
    revision: 420715,
    expected: [6857],
    js: `let high = 600851;
let low = 475143;
let factor = 2;
let largest = 1;
while (high > 0 || factor * factor <= low) {
  let partial = high % factor * 1000000 + low;
  let remainder = partial % factor;
  if (remainder === 0) {
    high = Math.trunc(high / factor);
    low = Math.trunc(partial / factor);
    largest = factor;
  }
  if (remainder !== 0) {
    factor++;
  }
}
if (low > 1) {
  largest = low;
}
console.log(largest);`,
    python: `upper = 6008514
lower = 75143
trial = 3
while upper > 0:
    carry = upper % trial
    carry = carry * 100000
    column = carry + lower
    extra = column % trial
    if extra == 0:
        upper = upper // trial
        lower = column // trial
    if extra != 0:
        trial = trial + 2
while lower > 1:
    extra = lower % trial
    if extra == 0:
        lower = lower // trial
    if extra != 0:
        trial = trial + 2
print(trial)`,
  },
  {
    pageid: 13972,
    revision: 420894,
    expected: [-2, 5],
    js: `let x = Math.trunc((0 - 19 - 3) / (2 + 3 * 3));
let y = 0 - 1 - 3 * x;
console.log(x);
console.log(y);`,
    python: `constant = 0 - 19
constant = constant * 3
constant = constant + 2
coefficient = 3 * 3
coefficient = 0 - coefficient
coefficient = coefficient - 2
y = constant // coefficient
top = 0 - 1
top = top - y
x = top // 3
print(x)
print(y)`,
  },
];
