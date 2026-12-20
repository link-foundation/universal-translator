import { pack } from './packed.mjs';

function enumerate(counts, prefix = 0) {
  if (!counts.some(Boolean)) {
    return [prefix];
  }
  return counts.flatMap((n, i) => {
    if (!n) {
      return [];
    }
    const next = [...counts];
    next[i]--;
    return enumerate(next, prefix * 10 + i + 1);
  });
}

function permutations(counts) {
  const size = counts.reduce((total, x) => total + x, 0);
  const alphabet = counts.length;
  const initial = counts.flatMap((n, i) => Array(n).fill(i + 1));
  return {
    expected: enumerate(counts),
    // Find the maximal non-increasing suffix. Swap the pivot with
    // its next larger digit and reverse the suffix.
    js: `let value = ${Number(initial.join(''))};
while (value > 0) {
  console.log(value);
  let prefix = value;
  let previous = 0;
  let place = 1;
  while (prefix > 0 && prefix % 10 >= previous) {
    previous = prefix % 10;
    prefix = Math.trunc(prefix / 10);
    place *= 10;
  }
  if (prefix === 0) {
    value = 0;
  } else {
    const pivot = prefix % 10;
    let suffix = value % place;
    let digit = 1;
    while (Math.trunc(suffix / digit) % 10 <= pivot) {
      digit *= 10;
    }
    const larger = Math.trunc(suffix / digit) % 10;
    suffix -= (larger - pivot) * digit;
    value = prefix + larger - pivot;
    while (suffix > 0) {
      value = value * 10 + suffix % 10;
      suffix = Math.trunc(suffix / 10);
    }
  }
}`,
    // Enumerate words in radix k. Compare their complete histograms,
    // preserving leading copies of the first letter.
    python: `index = 0
while index < ${alphabet ** size}:
    code = index
    histogram = 0
    value = 0
    place = 1
    length = ${size}
    while length > 0:
        item = code % ${alphabet}
        code = code // ${alphabet}
        digit = item + 1
        term = digit * place
        value = value + term
        place = place * 10
        unit = 1
        while item > 0:
            unit = unit * 10
            item = item - 1
        histogram = histogram + unit
        length = length - 1
    if histogram == ${pack(counts, 10)}:
        print(value)
    index = index + 1`,
  };
}

export const arrangements = [
  { pageid: 5877, revision: 420535, ...permutations([1, 1, 1, 1]) },
  { pageid: 12458, revision: 420867, ...permutations([2, 3, 1]) },
  {
    pageid: 8857,
    revision: 417539,
    expected: [123, 213, 231, 321, 312, 132].flatMap((word) => {
      const digits = [...String(word)];
      const inversions = digits.reduce(
        (sum, d, i) => sum + digits.slice(i + 1).filter((x) => x < d).length,
        0
      );
      return [word, (-1) ** inversions];
    }),
    // Alternate adjacent transpositions to traverse the six-cycle.
    js: `let first = 1;
let middle = 2;
let last = 3;
let sign = 1;
for (let index = 0; index < 6; index++) {
  console.log(100 * first + 10 * middle + last);
  console.log(sign);
  const saved = middle;
  if (sign === 1) {
    middle = first;
    first = saved;
  } else {
    middle = last;
    last = saved;
  }
  sign = 0 - sign;
}`,
    // The even permutations are cyclic rotations. Emit each one
    // followed by the permutation swapping its first two entries.
    python: `word = 123
positive = 1
negative = 0 - 1
count = 0
while count < 3:
    print(word)
    print(positive)
    first = word // 100
    tail = word % 100
    second = tail // 10
    change = second - first
    change = change * 90
    odd = word + change
    print(odd)
    print(negative)
    word = tail * 10
    word = word + first
    count = count + 1`,
  },
];
