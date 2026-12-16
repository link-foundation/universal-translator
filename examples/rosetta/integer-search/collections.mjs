import { composite, indent, prime, trialDivision } from './primes.mjs';

const matrix = [
  [1, 3, 7, 8, 10],
  [2, 4, 16, 14, 4],
  [3, 1, 9, 18, 11],
  [12, 14, 17, 18, 20],
  [7, 1, 3, 9, 5],
];
const lists = [
  [3, 4, 34, 25, 9, 12, 36, 56, 36],
  [2, 8, 81, 169, 34, 55, 76, 49, 7],
  [75, 121, 75, 144, 35, 16, 46, 35],
];
const numbers = [2, 43, 81, 122, 63, 13, 7, 95, 103];

// Pack the supplied inputs, including duplicates, in small integers so
// even a target with only signed 32-bit locals can read the entire list.
function pack(values, base) {
  return values.reduceRight((rest, n) => rest * base + n, 0);
}

function chunks(values, count, base) {
  const groups = [];
  for (let i = 0; i < values.length; i += count) {
    groups.push(pack(values.slice(i, i + count), base));
  }
  return groups;
}

const select = (name, values) =>
  values
    .map(
      (value, i) => `if (${name} === ${i}) {
  packed = ${value};
}`
    )
    .join('\n');

const lookup = (name, values) =>
  values
    .map(
      (value, i) => `if ${name} == ${i}:
    packed = ${value}`
    )
    .join('\n');

// Scan for each admissible value in order. The independent program
// instead removes successive minima from consideration, counts their
// occurrences and tests each minimum for membership once.
function sorted(values, squares) {
  const bound = Math.max(...values);
  const input = chunks(values, 3, 256);
  const other = chunks([...values].reverse(), 4, 200);
  const candidates = squares
    ? `for (let root = 1; root * root <= ${bound}; root++) {
  const target = root * root;`
    : `${trialDivision}for (let target = 2; target <= ${bound}; target++) {
  if (isPrime(target) === 1) {`;
  const scan = `for (let group = 0; group < ${input.length}; group++) {
  let packed = 0;
${select('group', input)
  .split('\n')
  .map((line) => `  ${line}`)
  .join('\n')}
  while (packed > 0) {
    if (packed % 256 === target) {
      console.log(target);
    }
    packed = Math.trunc(packed / 256);
  }
}`;
  const test = squares
    ? `root = 1
square = 1
while square < candidate:
    root = root + 1
    square = root * root
marked = 1
if candidate == square:
    marked = 0`
    : composite;
  return {
    expected: values
      .filter((n) => (squares ? Number.isInteger(Math.sqrt(n)) : prime(n)))
      .sort((a, b) => a - b),
    js: `${candidates}
${scan
  .split('\n')
  .map((line) => (squares ? '  ' : '    ') + line)
  .join('\n')}
${squares ? '' : '  }\n'}}`,
    python: `previous = 0
while previous < ${bound}:
    candidate = ${bound + 1}
    copies = 0
    group = 0
    while group < ${other.length}:
        packed = 0
${indent(lookup('group', other), 2)}
        while packed > 0:
            current = packed % 200
            if current > previous:
                if current < candidate:
                    candidate = current
                    copies = 0
                if current == candidate:
                    copies = copies + 1
            packed = packed // 200
        group = group + 1
${indent(test)}
    if marked == 0:
        while copies > 0:
            print(candidate)
            copies = copies - 1
    previous = candidate`,
  };
}

export const collections = [
  {
    pageid: 13603,
    revision: 420649,
    expected: [
      1, 2, 3, 5, 4, 7, 9, 8, 11, 13, 6, 17, 19, 10, 21, 23, 16, 15, 29, 14, 25,
      27, 22, 31, 35, 12, 37, 41, 18, 43, 47, 20, 33, 49, 26, 45,
    ],
    // A number is coprime to both predecessors iff it is coprime
    // to their product. A pair of bit sets records membership.
    js: `let earlier = 1;
let last = 2;
console.log(earlier);
console.log(last);
let low = 0;
let high = 0;
let n = 3;
let place = 1;
while (n < 50) {
  let mask = low;
  if (n >= 27) {
    mask = high;
  }
  let a = earlier * last;
  let b = n;
  while (b !== 0) {
    const rest = a % b;
    a = b;
    b = rest;
  }
  if (Math.trunc(mask / place) % 2 === 0 && a === 1) {
    console.log(n);
    earlier = last;
    last = n;
    if (n < 27) {
      low += place;
    }
    if (n >= 27) {
      high += place;
    }
    n = 2;
    place = 1;
  }
  if (n > 2) {
    place *= 2;
  }
  n++;
  if (n === 27) {
    place = 1;
  }
}`,
    // Use separate odd and even sets. Test every divisor of the
    // candidate against the two preceding values separately.
    python: `first = 1
second = 2
print(first)
print(second)
odd = 0
even = 0
searching = 1
while searching == 1:
    searching = 0
    candidate = 3
    bit = 1
    while candidate < 50:
        parity = candidate % 2
        bits = odd
        if parity == 0:
            bits = even
        used = bits // bit
        used = used % 2
        factor = 2
        while factor <= candidate:
            residue = candidate % factor
            if residue == 0:
                left = first % factor
                right = second % factor
                product = left * right
                if product == 0:
                    used = 1
            factor = factor + 1
        if used == 0:
            print(candidate)
            first = second
            second = candidate
            if parity == 0:
                even = even + bit
            if parity == 1:
                odd = odd + bit
            searching = 1
            candidate = 50
        if parity == 0:
            bit = bit * 2
        candidate = candidate + 1`,
  },
  {
    pageid: 13729,
    revision: 419001,
    expected: [
      matrix
        .flatMap((row, y) => row.slice(0, y))
        .reduce((sum, n) => sum + n, 0),
    ],
    js: `let total = 0;
for (let row = 0; row < 5; row++) {
  let packed = 0;
${select(
  'row',
  matrix.map((row) => pack(row, 32))
)
  .split('\n')
  .map((line) => `  ${line}`)
  .join('\n')}
  for (let col = 0; col < row; col++) {
    total += packed % 32;
    packed = Math.trunc(packed / 32);
  }
}
console.log(total);`,
    python: `total = 0
column = 0
while column < 5:
    packed = 0
${indent(
  lookup(
    'column',
    matrix.map((_, x) => pack(matrix.map((row) => row[x]).reverse(), 32))
  )
)}
    row = 4
    while row > column:
        cell = packed % 32
        total = total + cell
        packed = packed // 32
        row = row - 1
    column = column + 1
print(total)`,
  },
  { pageid: 14056, revision: 420643, ...sorted(lists.flat(), true) },
  {
    pageid: 14097,
    revision: 418994,
    expected: [1, 2, 3, 4, 5].reduce((rows) => {
      const value = rows.at(-1) ?? 675248;
      return [
        ...rows,
        Number(
          String(value * value)
            .padStart(12, '0')
            .slice(3, 9)
        ),
      ];
    }, []),
    js: `function middle(seed) {
  const high = Math.trunc(seed / 1000);
  const low = seed % 1000;
  return (seed * high + Math.trunc(seed * low / 1000)) % 1000000;
}
let state = 675248;
for (let i = 0; i < 5; i++) {
  state = middle(state);
  console.log(state);
}`,
    python: `seed = 675248
remaining = 5
while remaining > 0:
    upper = seed // 1000
    lower = seed % 1000
    carry = lower * lower
    carry = carry // 1000
    cross = upper * lower
    cross = cross * 2
    square = upper * upper
    square = square % 1000
    square = square * 1000
    square = square + cross
    square = square + carry
    seed = square % 1000000
    print(seed)
    remaining = remaining - 1`,
  },
  { pageid: 14125, revision: 420767, ...sorted(numbers, false) },
];
