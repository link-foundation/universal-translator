import { prime, sequence, composite, indent } from './primes.mjs';

function cases(pageid, revision, inputs, oracle, reference, independent) {
  const number = (x) => (x < 0 ? `0 - ${-x}` : x);
  return {
    pageid,
    revision,
    expected: inputs.map(oracle),
    js: `${reference}

for (let index = 0; index < ${inputs.length}; index++) {
  let input = ${number(inputs[0])};
${inputs
  .slice(1)
  .map(
    (value, i) => `  if (index === ${i + 1}) {
    input = ${number(value)};
  }`
  )
  .join('\n')}
  console.log(check(input));
}`,
    python: `index = 0
while index < ${inputs.length}:
    value = ${number(inputs[0])}
${inputs
  .slice(1)
  .map(
    (value, i) => `    if index == ${i + 1}:
        value = ${number(value)}`
  )
  .join('\n')}
${independent}
    print(answer)
    index = index + 1`,
  };
}

const primes = sequence(29).filter(prime);
const triples = primes.flatMap((a) =>
  primes.flatMap((b) =>
    primes
      .filter((c) => a < b && b < c && prime(a + b + c))
      .flatMap((c) => [a, b, c])
  )
);

export const validation = [
  cases(
    21058,
    417778,
    [-10, 42, 0, -1, 1],
    Math.sign,
    `function check(x) {
  if (x < 0) {
    return 0 - 1;
  }
  if (x > 0) {
    return 1;
  }
  return x;
}`,
    `    answer = value
    if value < 0:
        answer = 0 - 1
    if value > 0:
        answer = 1`
  ),
  cases(
    9224,
    419084,
    [
      123, 12345, 1234567, 987654321, 10001, -10001, -123, -100, 100, -12345, 1,
      2, -1, -10, 2002, -2002, 0,
    ],
    (x) => {
      const digits = String(Math.abs(x));
      const start = (digits.length - 3) / 2;
      return start >= 0 && Number.isInteger(start)
        ? Number(digits.slice(start, start + 3))
        : -1;
    },
    `function check(x) {
  let digits = x;
  if (digits < 0) {
    digits = 0 - digits;
  }
  let rest = digits;
  while (rest > 999) {
    rest = Math.trunc(rest / 100);
    digits = Math.trunc(digits / 10);
  }
  if (rest < 100) {
    return 0 - 1;
  }
  return digits % 1000;
}`,
    `    if value < 0:
        value = 0 - value
    power = 1
    while power <= value:
        power = power * 10
    while power > 1000:
        power = power // 100
        value = value // 10
        value = value % power
    answer = 0 - 1
    if power == 1000:
        answer = value`
  ),
  cases(
    6970,
    419101,
    [1210, 2020, 21200, 3211000, 42101000, 1211, 2200, 1, 2021],
    (x) => {
      const digits = Array.from(String(x), Number);
      return Number(
        digits.every((n, i) => digits.filter((d) => d === i).length === n)
      );
    },
    `function check(x) {
  let place = 1;
  while (place * 10 <= x) {
    place *= 10;
  }
  let indexkey = 0;
  let valid = 1;
  while (place > 0) {
    let count = 0;
    let rest = x;
    while (rest > 0) {
      if (rest % 10 === indexkey) {
        count++;
      }
      rest = Math.trunc(rest / 10);
    }
    if (count !== Math.trunc(x / place) % 10) {
      valid = 0;
    }
    place = Math.trunc(place / 10);
    indexkey++;
  }
  return valid;
}`,
    `    power = 1
    while power <= value:
        power = power * 10
    answer = 1
    digits = value
    tally = 0
    while digits > 0:
        digit = digits % 10
        weight = power // 10
        while digit > 0:
            weight = weight // 10
            digit = digit - 1
        if weight == 0:
            answer = 0
        tally = tally + weight
        digits = digits // 10
    if tally != value:
        answer = 0`
  ),
  {
    pageid: 3941,
    revision: 419881,
    expected: [1, 0, 0, 1],
    js: `function valid(prefix, suffix) {
  let total = 0;
  let digits = suffix;
  let weight = 1;
  for (let i = 0; i < 16; i++) {
    if (i === 8) {
      digits = prefix;
    }
    let addend = digits % 10 * weight;
    if (addend > 9) {
      addend -= 9;
    }
    total += addend;
    digits = Math.trunc(digits / 10);
    weight = 3 - weight;
  }
  if (total % 10 === 0) {
    return 1;
  }
  return 0;
}

for (let index = 0; index < 4; index++) {
  let head = 499;
  let tail = 27398716;
  if (index === 1) {
    tail = 27398717;
  }
  if (index > 1) {
    head = 12345678;
    tail = 12345678;
  }
  if (index === 3) {
    tail = 12345670;
  }
  console.log(valid(head, tail));
}`,
    python: `index = 0
while index < 4:
    first = 49927
    second = 398716
    if index == 1:
        second = 398717
    if index > 1:
        first = 12345678
        second = 12345678
    if index == 3:
        second = 12345670
    pairs = second
    count = 0
    total = 0
    while count < 8:
        if index < 2:
            if count == 3:
                pairs = first
        if index > 1:
            if count == 4:
                pairs = first
        unit = pairs % 10
        pairs = pairs // 10
        tens = pairs % 10
        pairs = pairs // 10
        twice = tens * 2
        high = twice // 10
        low = twice % 10
        total = total + unit
        total = total + high
        total = total + low
        count = count + 1
    residue = total % 10
    answer = 0
    if residue == 0:
        answer = 1
    print(answer)
    index = index + 1`,
  },
  {
    pageid: 18546,
    revision: 420858,
    expected: sequence(498, 2).filter(
      (n) =>
        sequence(n - 1)
          .filter((d) => n % d === 0)
          .reduce((p, d) => p * BigInt(d), 1n) === BigInt(n)
    ),
    js: `for (let n = 2; n < 500; n++) {
  let pairs = 0;
  let d = 2;
  while (d * d < n) {
    if (n % d === 0) {
      pairs++;
    }
    d++;
  }
  if (d * d !== n) {
    if (pairs === 1) {
      console.log(n);
    }
  }
}`,
    python: `value = 2
while value < 500:
    rest = value
    factor = 2
    count = 1
    square = 4
    while square <= rest:
        multiplicity = 1
        residue = rest % factor
        while residue == 0:
            multiplicity = multiplicity + 1
            rest = rest // factor
            residue = rest % factor
        count = count * multiplicity
        factor = factor + 1
        square = factor * factor
    if rest > 1:
        count = count * 2
    if count == 4:
        print(value)
    value = value + 1`,
  },
];

// Two cannot occur because the other two primes are odd. Below thirty,
// an odd integer greater than five is composite iff divisible by 3 or 5.
function oddPrime(name, start, body) {
  return `${name} = ${start}
while ${name} < 30:
    valid = 1
    if ${name} > 5:
        third = ${name} % 3
        fifth = ${name} % 5
        product = third * fifth
        if product == 0:
            valid = 0
    if valid == 1:
${indent(body, 2)}
    ${name} = ${name} + 2`;
}
function trial(name, spaces) {
  const d = `factor${name}`;
  const value = name === 'sum' ? 'a + b + c' : name;
  return `let ${name}prime = 1;
for (let ${d} = 2; ${d} * ${d} <= ${value}; ${d}++) {
  if ((${value}) % ${d} === 0) {
    ${name}prime = 0;
  }
}`.replaceAll('\n', `\n${' '.repeat(spaces)}`);
}
validation.push({
  pageid: 13476,
  revision: 420773,
  expected: triples,
  js: `for (let a = 2; a < 30; a++) {
  ${trial('a', 2)}
  if (aprime === 1) {
    for (let b = a + 1; b < 30; b++) {
      ${trial('b', 6)}
      if (bprime === 1) {
        for (let c = b + 1; c < 30; c++) {
          ${trial('c', 10)}
          if (cprime === 1) {
            ${trial('sum', 12)}
            if (sumprime === 1) {
              console.log(a);
              console.log(b);
              console.log(c);
            }
          }
        }
      }
    }
  }
}`,
  python: oddPrime(
    'small',
    '3',
    oddPrime(
      'middle',
      'small + 2',
      oddPrime(
        'large',
        'middle + 2',
        `partial = small + middle
candidate = partial + large
${composite}
if marked == 0:
    print(small)
    print(middle)
    print(large)`
      )
    )
  ),
});
