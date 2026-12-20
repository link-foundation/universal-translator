import { pack, lookup, select } from './packed.mjs';
import { indent } from './primes.mjs';

const decimals = ['12.345', '12.3450', '0.0040', '17', '0.0'];
const words = decimals.map((value) =>
  [...value].map((c) => (c === '.' ? 10 : Number(c)))
);
const forward = words.map((digits) => pack([...digits, 1], 11));
const reverse = words.map((digits) => pack([...digits].reverse(), 11));
export const decimalPlaces = {
  pageid: 13001,
  revision: 420984,
  expected: decimals.map((value) => (value.split('.')[1] ?? '').length),
  js: `function places(number) {
  let rest = number;
  let after = 0;
  let result = 0;
  while (rest > 1) {
    const digit = rest % 11;
    rest = Math.trunc(rest / 11);
    result += after;
    if (digit === 10) {
      after = 1;
    }
  }
  return result;
}
for (let index = 0; index < ${forward.length}; index++) {
  let packed = 0;
${indent(select('index', forward))}
  console.log(places(packed));
}`,
  python: `index = 0
while index < ${reverse.length}:
${indent(lookup('index', reverse))}
    count = 0
    answer = 0
    while packed > 0:
        digit = packed % 11
        if digit == 10:
            answer = count
        count = count + 1
        packed = packed // 11
    print(answer)
    index = index + 1`,
};

const bases = [2, 3];
export const vanDerCorput = {
  pageid: 6773,
  revision: 417714,
  expected: bases.flatMap((base) =>
    Array.from({ length: 10 }, (_, i) => {
      const digits = i.toString(base);
      return [
        Number.parseInt([...digits].reverse().join(''), base),
        base ** digits.length,
      ];
    }).flat()
  ),
  js: `function reflect(number, base) {
  let rest = number;
  let result = 0;
  while (rest > 0) {
    result = result * base + rest % base;
    rest = Math.trunc(rest / base);
  }
  return result;
}
for (let radix = 2; radix <= 3; radix++) {
  for (let index = 0; index < 10; index++) {
    let denominator = radix;
    while (denominator <= index) {
      denominator *= radix;
    }
    console.log(reflect(index, radix));
    console.log(denominator);
  }
}`,
  // Position the reflected digits with decreasing weights.
  python: `base = 2
while base <= 3:
    index = 0
    scale = base
    while index < 10:
        if index == scale:
            scale = scale * base
        weight = scale
        value = index
        numerator = 0
        while value > 0:
            digit = value % base
            value = value // base
            weight = weight // base
            term = digit * weight
            numerator = numerator + term
        print(numerator)
        print(scale)
        index = index + 1
    base = base + 1`,
};
