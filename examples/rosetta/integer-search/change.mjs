// Count combinations directly using bigint for the independent expectation.
// Every other coin is a multiple of five cents. The remaining pennies
// provide one starting solution for every amount on this grid.
function combinations(cents, coins) {
  const ways = Array(cents / 5 + 1).fill(1n);
  for (const coin of coins) {
    const step = coin / 5;
    for (let amount = step; amount < ways.length; amount++) {
      ways[amount] += ways[amount - step];
    }
  }
  return ways.at(-1);
}

// Form the numerator for whole-dollar amounts. Each coin count has a
// remainder after taking out as many full dollar rolls as possible.
function residues() {
  let poly = [1];
  for (const coin of [1, 5, 10, 25, 50, 100]) {
    const next = new Array(poly.length + 100 - coin).fill(0);
    for (let r = 0; r < 100; r += coin) {
      poly.forEach((value, k) => {
        next[k + r] += value;
      });
    }
    poly = next;
  }
  return poly.filter((_, i) => i % 100 === 0);
}

const coefficients = residues();
const first = [];
let counts = Array.from({ length: 6 }, (_, i) =>
  combinations(100 * i, [5, 10, 25, 50, 100])
);
while (counts.length) {
  first.push(counts[0]);
  counts = counts.slice(1).map((count, i) => count - counts[i]);
}
const dollars = combinations(100000, [5, 10, 25, 50, 100]);
const radix = 1000000000n;

export const change = {
  pageid: 7977,
  revision: 419839,
  expected: [
    Number(combinations(100, [5, 10, 25])),
    Number(dollars / radix),
    Number(dollars % radix),
  ],
  // Enumerate the largest two coins. Then recover the six-coin series by
  // taking six cumulative sums of the bounded remainder counts.
  js: `let ways = 0;
for (let quarters = 0; quarters <= 100; quarters += 25) {
  for (let dimes = 0; dimes <= 100 - quarters; dimes += 10) {
    ways += Math.trunc((100 - quarters - dimes) / 5) + 1;
  }
}
console.log(ways);
let a = 0;
let b = 0;
let c = 0;
let d = 0;
let e = 0;
let f = 0;
let dh = 0;
let eh = 0;
let fh = 0;
for (let i = 0; i <= 1000; i++) {
${coefficients
  .map(
    (value, i) => `  if (i === ${i}) {
    a += ${value};
  }`
  )
  .join('\n')}
  b += a;
  c += b;
  d += c;
  dh += Math.trunc(d / 1000000000);
  d = d % 1000000000;
  e += d;
  eh += dh + Math.trunc(e / 1000000000);
  e = e % 1000000000;
  f += e;
  fh += eh + Math.trunc(f / 1000000000);
  f = f % 1000000000;
}
console.log(fh);
console.log(f);`,
  // Enumerate nickels and dimes. For whole dollars the coefficient is a
  // polynomial of degree five. Advance by its successive differences.
  python: `total = 0
nickels = 100
while 0 <= nickels:
    rest = nickels
    while 0 <= rest:
        choices = rest // 25
        total = total + choices
        total = total + 1
        rest = rest - 10
    nickels = nickels - 5
print(total)
value = ${first[0]}
slope = ${first[1]}
second = ${first[2]}
third = ${first[3]}
fourth = ${first[4]}
top = 0
upper = 0
extra = 0
index = 0
while index < 1000:
    value = value + slope
    top = top + upper
    if 1000000000 <= value:
        value = value - 1000000000
        top = top + 1
    slope = slope + second
    upper = upper + extra
    if 1000000000 <= slope:
        slope = slope - 1000000000
        upper = upper + 1
    second = second + third
    if 1000000000 <= second:
        second = second - 1000000000
        extra = extra + 1
    third = third + fourth
    fourth = fourth + ${first[5]}
    index = index + 1
print(top)
print(value)`,
};
