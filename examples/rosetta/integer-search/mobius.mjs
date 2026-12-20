// The sum of mu(d) over all divisors of n vanishes except at n = 1.
// Each completed value therefore contributes its negative to later multiples.
const terms = Array(1001).fill(0);
terms[1] = 1;
for (let d = 1; d <= 1000; d++) {
  for (let n = d + d; n <= 1000; n += d) {
    terms[n] -= terms[d];
  }
}
let running = 0;
const totals = terms.slice(1).map((term) => {
  running += term;
  return running;
});

const contribution = `let remaining = n;
let sign = 1;
let divisor = 2;
while (divisor <= Math.trunc(remaining / divisor)) {
  if (remaining % divisor === 0) {
    remaining = Math.trunc(remaining / divisor);
    sign = 0 - sign;
    if (remaining % divisor === 0) {
      sign = 0;
      remaining = 1;
    }
  }
  divisor++;
}
if (remaining > 1) {
  sign = 0 - sign;
}`;

const trial = `    rest = n
    value = 1
    candidate = 2
    square = 4
    while square <= rest:
        repeated = rest % square
        if repeated == 0:
            rest = 1
            value = 0
        residue = rest % candidate
        if residue == 0:
            rest = rest // candidate
            value = 0 - value
        candidate = candidate + 2
        if candidate == 4:
            candidate = 3
        square = candidate * candidate
    if rest > 1:
        value = 0 - value`;

export const mobius = {
  pageid: 12708,
  revision: 420490,
  expected: terms.slice(1, 100),
  js: `function mobius(n) {
  ${contribution.replaceAll('\n', '\n  ')}
  return sign;
}
for (let index = 1; index <= 99; index++) {
  const term = mobius(index);
  console.log(term);
}`,
  python: `n = 1
while n <= 99:
${trial}
    print(value)
    n = n + 1`,
};

export const mertens = {
  pageid: 12707,
  revision: 414339,
  expected: [
    ...totals.slice(0, 99),
    totals.filter((x) => x === 0).length,
    totals.filter((x, i) => x === 0 && totals[i - 1] !== 0).length,
    totals.at(-1),
  ],
  js: `function mertens(x) {
  let total = 0;
  let zeros = 0;
  let crossings = 0;
  for (let n = 1; n <= x; n++) {
    ${contribution.replaceAll('\n', '\n    ')}
    const previous = total;
    total = total + sign;
    if (n <= 99) {
      console.log(total);
    }
    if (total === 0) {
      zeros++;
      if (previous !== 0) {
        crossings++;
      }
    }
  }
  console.log(zeros);
  console.log(crossings);
  return total;
}
const last = mertens(1000);
console.log(last);`,
  python: `n = 1
even = 0
odd = 0
zeros = 0
crossings = 0
total = 0
while n <= 1000:
${trial}
    if value > 0:
        even = even + 1
    if value < 0:
        odd = odd + 1
    before = total
    total = even - odd
    if n <= 99:
        print(total)
    if total == 0:
        zeros = zeros + 1
        if before != 0:
            crossings = crossings + 1
    n = n + 1
print(zeros)
print(crossings)
print(total)`,
};
