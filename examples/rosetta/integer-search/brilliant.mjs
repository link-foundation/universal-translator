// Expand the same primality test at each use in the closed-integer
// programs. Variables for p and q remain independent of the test.
function check(name, indent) {
  return `valid = 1;
if (${name} > 2 && ${name} % 2 === 0) { valid = 0; }
d = 3;
while (d * d <= ${name} && valid === 1) {
  if (${name} % d === 0) { valid = 0; }
  d = d + 2;
}`.replaceAll('\n', `\n${' '.repeat(indent)}`);
}

function test(name, indent) {
  return `candidate = ${name}
trial = 2
stride = 1
square = 4
while square <= candidate:
    residue = candidate % trial
    if residue == 0:
        candidate = 0
    trial = trial + stride
    stride = 2
    square = trial * trial`.replaceAll('\n', `\n${' '.repeat(indent)}`);
}

export const brilliant = {
  pageid: 14181,
  revision: 420384,
  expected: [
    4, 6, 9, 10, 14, 15, 21, 25, 35, 49, 121, 143, 169, 187, 209, 221, 247, 253,
    289, 299, 319, 323, 341, 361, 377, 391, 403, 407, 437, 451, 473, 481, 493,
    517, 527, 529, 533, 551, 559, 583, 589, 611, 629, 649, 667, 671, 689, 697,
    703, 713, 731, 737, 767, 779, 781, 793, 799, 803, 817, 841, 851, 869, 871,
    893, 899, 901, 913, 923, 943, 949, 961, 979, 989, 1003, 1007, 1027, 1037,
    1067, 1073, 1079, 1081, 1121, 1139, 1147, 1157, 1159, 1189, 1207, 1219,
    1241, 1247, 1261, 1271, 1273, 1333, 1343, 1349, 1357, 1363, 1369, 10, 10, 4,
    100, 121, 11, 1000, 1003, 74, 10000, 10201, 242, 100000, 100013, 2505,
    1000000, 1018081, 10538, 10000000, 10000043, 124364, 100000000, 100140049,
    573929,
  ],
  js: `let valid = 0;
let d = 0;
let printed = 0;
let value = 4;
while (printed < 100) {
  let factor = 2;
  while (factor * factor <= value && value % factor !== 0) {
    factor++;
  }
  if (factor * factor <= value) {
    const other = Math.trunc(value / factor);
    ${check('other', 4)}
    if (valid === 1 && ((factor > 9 && other < 100) || other < 10)) {
      console.log(value);
      printed++;
    }
  }
  value++;
}
let lower = 1;
let earlier = 0;
while (lower <= 1000) {
  const power = lower * lower * 10;
  const upper = lower * 10;
  let p = lower;
  if (p === 1) { p++; }
  let q = upper;
  let nearest = upper * upper;
  let primes = 0;
  let above = 0;
  let large = 0;
  while (p < upper) {
    ${check('p', 4)}
    if (valid === 1) {
      primes++;
      while (q > p && p * (q - 1) >= power) {
        q--;
        ${check('q', 8)}
        if (valid === 1) {
          large++;
          if (p * q < nearest) { nearest = p * q; }
        }
      }
      above = above + large;
      if (p * p >= power) { large--; }
    }
    p++;
  }
  earlier = earlier + Math.trunc(primes * (primes + 1) / 2);
  console.log(power);
  console.log(nearest);
  console.log(earlier - above + 1);
  let searching = 1;
  while (searching === 1) {
    ${check('p', 4)}
    searching = 1 - valid;
    p = p + searching;
  }
  console.log(power * 10);
  console.log(p * p);
  console.log(earlier + 1);
  lower = upper;
}`,
  sqlTemporaries: ['offset', 'below'],
  python: `number = 3
needed = 100
while needed > 0:
    number = number + 1
    left = 2
    bound = 4
    while bound <= number:
        residue = number % left
        if residue == 0:
            right = number // left
            ceiling = 10
            if left > 9:
                ceiling = 100
            if right < ceiling:
                ${test('right', 16)}
                if candidate > 0:
                    print(number)
                    needed = needed - 1
            left = number
        left = left + 1
        bound = left * left
basevalue = 1
rank = 1
while basevalue <= 1000:
    stop = basevalue * 10
    threshold = basevalue * stop
    cutoff = threshold - 1
    power = stop * stop
    best = power
    first = basevalue + 1
    prefix = 0
    second = stop - 1
    previous = rank
    count = 0
    excluded = 0
    while first < stop:
        ${test('first', 8)}
        if candidate > 0:
            count = count + 1
            rank = rank + count
            product = first * second
            while product > cutoff:
                ${test('second', 16)}
                if candidate > 0:
                    excluded = excluded + 1
                    if product < best:
                        best = product
                second = second - 1
                product = first * second
            square = first * first
            if square < threshold:
                previous = previous - excluded
                offset = count - 1
                previous = previous - offset
                prefix = count
            if square > threshold:
                if square < best:
                    best = square
        first = first + 1
    below = count * prefix
    position = previous + below
    print(threshold)
    print(best)
    print(position)
    candidate = 0
    while candidate == 0:
        first = first + 1
        ${test('first', 8)}
    print(power)
    product = first * first
    print(product)
    print(rank)
    basevalue = stop`,
};
