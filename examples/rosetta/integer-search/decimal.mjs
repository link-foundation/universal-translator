// Each independent search stays within signed 32-bit intermediates.
import { sequence } from './primes.mjs';

const subunits = sequence(360)
  .map((n) => n * n)
  .filter((n) => {
    const digits = String(n);
    const smaller = Number(
      Array.from(digits, (digit) => Number(digit) - 1).join('')
    );
    return !digits.includes('0') && Number.isInteger(Math.sqrt(smaller));
  });

// The reference scans squares and subtracts a repunit. The independent
// program adds a repunit to smaller squares within each width instead.
const subunit = {
  pageid: 18177,
  revision: 417655,
  expected: subunits.slice(0, 5),
  js: `let count = 0;
let root = 1;
let ones = 1;
let bound = 10;
while (count < 5) {
  const square = root * root;
  if (square >= bound) {
    ones = ones * 10 + 1;
    bound *= 10;
  }
  let digits = square;
  let valid = 1;
  while (digits > 0) {
    if (digits % 10 === 0) {
      valid = 0;
    }
    digits = Math.trunc(digits / 10);
  }
  if (valid === 1) {
    let smaller = 0;
    while (smaller * smaller < square - ones) {
      smaller++;
    }
    if (smaller * smaller === square - ones) {
      console.log(square);
      count++;
    }
  }
  root++;
}`,
  python: `needed = 5
scale = 1
ones = 0
while needed > 0:
    ones = ones * 10
    ones = ones + 1
    scale = scale * 10
    smaller = 0
    candidate = ones
    root = 1
    larger = 1
    while candidate < scale:
        while larger < candidate:
            root = root + 1
            larger = root * root
        if larger == candidate:
            digits = larger
            usable = 1
            while digits > 0:
                unit = digits % 10
                if unit == 0:
                    usable = 0
                digits = digits // 10
            if usable == 1:
                if needed > 0:
                    print(larger)
                    needed = needed - 1
        smaller = smaller + 1
        candidate = smaller * smaller
        candidate = candidate + ones`,
};

// If [a,b] is attainable from 1² through n² and its length is at least
// (n+1)², the translated interval touches it and ends at b+(n+1)².
// For n >= 3, 2(n+1)² >= (n+2)², so induction gives the whole tail.
// Check independently by adding one square to a set of reachable sums.
function missingSquares() {
  const sums = new Set([0]);
  let maximum = 0;
  for (let root = 1; ; root++) {
    const square = root * root;
    maximum += square;
    for (const sum of [...sums]) {
      sums.add(sum + square);
    }
    let run = 0;
    for (let n = 0; n <= maximum; n++) {
      run = sums.has(n) ? run + 1 : 0;
      if (root >= 3 && run >= (root + 1) ** 2) {
        return sequence(n).filter((k) => !sums.has(k));
      }
    }
  }
}

// JavaScript increments a subset counter. Python tests higher squares
// separately from the eight sums of the first three. The lower squares
// 1,4,9 yield exactly the sums with remainder 0 or 1 modulo 4 below 6,
// plus a second copy shifted by 9.
const gaps = {
  pageid: 14026,
  revision: 420554,
  expected: missingSquares(),
  js: `let width = 8;
let next = 4;
let run = 0;
let target = 1;
while (run < next * next) {
  let bits = 0;
  let sum = 0;
  let found = 0;
  while (bits < width && found === 0) {
    if (sum === target) {
      found = 1;
    }
    let carry = bits;
    let place = 1;
    while (carry % 2 === 1) {
      sum -= place * place;
      carry = Math.trunc(carry / 2);
      place++;
    }
    sum += place * place;
    bits++;
  }
  if (found === 1) {
    run++;
    target++;
  }
  if (found === 0) {
    if (next * next > target) {
      console.log(target);
      run = 0;
      target++;
      found = 1;
    }
    if (found === 0) {
      next++;
      width *= 2;
    }
  }
}`,
  python: `width = 1
root = 4
bound = 16
run = 0
number = 1
while run < bound:
    found = 0
    mask = 0
    while mask < width:
        bits = mask
        total = 0
        base = 4
        while bits > 0:
            odd = bits % 2
            square = base * base
            term = odd * square
            total = total + term
            base = base + 1
            bits = bits // 2
        if total <= number:
            rest = number - total
            if rest > 8:
                rest = rest - 9
            if rest < 6:
                remnant = rest % 4
                if remnant < 2:
                    found = 1
                    mask = width
        mask = mask + 1
    if found == 1:
        number = number + 1
        run = run + 1
    if found == 0:
        if number < bound:
            print(number)
            run = 0
            number = number + 1
            found = 1
        if found == 0:
            root = root + 1
            bound = root * root
            width = width * 2`,
};

// A decimal permutation preserves the residue mod 9. Thus n and 2n
// can only agree for multiples of 9. For every power of ten p, p+8
// is the first such multiple, and 6n must still have the same width.
// Remove one matched digit at a time, keeping a leading sentinel so
// that removing the most significant digit preserves any following zeros.
const multiples = {
  pageid: 13806,
  revision: 420744,
  expected: [142857],
  js: `let power = 1;
let found = 0;
while (found === 0) {
  let n = power + 8;
  while (6 * n < 10 * power && found === 0) {
    let factor = 2;
    let valid = 1;
    while (factor <= 6 && valid === 1) {
      let digits = n + 10 * power;
      let copy = n * factor;
      while (copy > 0 && valid === 1) {
        let place = 1;
        let rest = digits;
        while (rest > 1 && rest % 10 !== copy % 10) {
          place *= 10;
          rest = Math.trunc(rest / 10);
        }
        if (rest === 1) {
          valid = 0;
        }
        digits = Math.trunc(rest / 10) * place + digits % place;
        copy = Math.trunc(copy / 10);
      }
      factor++;
    }
    if (valid === 1) {
      console.log(n);
      found = 1;
    }
    n += 9;
  }
  power *= 10;
}`,
  // For inputs through six digits, no base-seven histogram column can
  // carry. The independent search compares all products to the original.
  python: `bound = 10
answer = 0
while answer == 0:
    number = bound // 10
    number = number + 8
    largest = number * 6
    while largest < bound:
        factor = 1
        original = 0
        while factor <= 6:
            digits = factor * number
            histogram = 0
            while digits > 0:
                unit = digits % 10
                weight = 1
                if unit > 5:
                    weight = 117649
                    unit = unit - 6
                if unit > 2:
                    weight = weight * 343
                    unit = unit - 3
                if unit == 2:
                    weight = weight * 49
                if unit == 1:
                    weight = weight * 7
                histogram = histogram + weight
                digits = digits // 10
            if factor == 1:
                original = histogram
            if histogram != original:
                factor = 7
            factor = factor + 1
        if factor == 7:
            answer = number
            number = bound
        number = number + 9
        largest = number * 6
    bound = bound * 10
print(answer)`,
};

// Seven or more digits are impossible since 7·9^5 < 10^6 and the
// right-hand side grows faster thereafter. Generate all multisets of
// six digits, including leading zeros, and verify the digits of the sum.
const digits = ['a', 'b', 'c', 'd', 'e', 'f'];
const fifth = digits.map((d) => Array(5).fill(d).join(' * ')).join(' + ');
const number = digits.reduce((prefix, d) => `(${prefix} * 10 + ${d})`);
function multisets(body) {
  return digits.reduceRight((inner, d, i) => {
    const start = i === 0 ? '0' : digits[i - 1];
    const contents = inner
      .split('\n')
      .map((line) => `  ${line}`)
      .join('\n');
    return `for (let ${d} = ${start}; ${d} <= 9; ${d}++) {
${contents}
}`;
  }, body);
}

const fifthPowers = {
  pageid: 13965,
  revision: 420688,
  expected: [4150 + 4151 + 54748 + 92727 + 93084 + 194979],
  js: `let total = 0;
${multisets(
  `const sum = ${fifth};
let terms = ${number};
let rest = sum + 1000000;
let left = 6;
while (left > 0 && rest > 1) {
  let prefix = rest;
  let unit = 1;
  while (prefix > 1 && prefix % 10 !== terms % 10) {
    prefix = Math.trunc(prefix / 10);
    unit *= 10;
  }
  rest = Math.trunc(prefix / 10) * unit + rest % unit;
  if (prefix === 1) {
    rest = 0;
  }
  left--;
  terms = Math.trunc(terms / 10);
}
if (rest === 1 && sum > 1) {
  total += sum;
}`
)}
console.log(total);`,
  // Advance a nondecreasing digit string by dropping the trailing nines,
  // incrementing its last remaining digit and filling the suffix with it.
  // Compare to an insertion sort of the sum, ignoring leading zeros.
  python: `total = 0
expected = 1
while expected < 1000000:
    rest = expected
    sumdigits = 0
    while rest > 0:
        digit = rest % 10
        power = digit * digit
        power = power * power
        power = power * digit
        sumdigits = sumdigits + power
        rest = rest // 10
    rest = sumdigits
    ordered = 0
    while rest > 0:
        digit = rest % 10
        prefix = ordered
        place = 1
        suffix = prefix % 10
        while suffix > digit:
            place = place * 10
            prefix = prefix // 10
            suffix = prefix % 10
        suffix = ordered % place
        ordered = prefix * 10
        ordered = ordered + digit
        ordered = ordered * place
        ordered = ordered + suffix
        rest = rest // 10
    if ordered == expected:
        if sumdigits > 1:
            total = total + sumdigits
    suffix = 0
    digit = expected % 10
    while digit == 9:
        expected = expected // 10
        suffix = suffix + 1
        digit = expected % 10
    expected = expected + 1
    digit = digit + 1
    while suffix > 0:
        expected = expected * 10
        expected = expected + digit
        suffix = suffix - 1
print(total)`,
};

export const decimal = [subunit, gaps, multiples, fifthPowers];
