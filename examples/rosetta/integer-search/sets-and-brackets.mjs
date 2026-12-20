import { pack, lookup, select } from './packed.mjs';
import { indent, sequence } from './primes.mjs';

const sets = [
  [],
  [1, 2, 3, 4, 5],
  [1, 3, 5, 7, 9],
  [2, 4, 6, 8, 10],
  [2, 3, 5, 7],
  [8],
];
const masks = sets.map((s) => s.reduce((value, i) => value + 2 ** (i - 1), 0));
const lists = sets.map((s) => pack(s, 11));

export const jaccard = {
  pageid: 13975,
  revision: 420710,
  expected: sets.flatMap((a) =>
    sets.flatMap((b) => {
      const union = new Set([...a, ...b]);
      const common = a.filter((n) => b.includes(n));
      return union.size ? [common.length, union.size] : [1, 1];
    })
  ),
  // Compare two membership vectors, counting both intersection and union.
  js: `for (let row = 0; row < 6; row++) {
  for (let col = 0; col < 6; col++) {
    let packed = 0;
${indent(select('row', masks), 2)}
    let left = packed;
${indent(select('col', masks), 2)}
    let right = packed;
    let common = 0;
    let total = 0;
    while (left + right > 0) {
      const flags = left % 2 + right % 2;
      if (flags === 2) {
        common++;
      }
      if (flags > 0) {
        total++;
      }
      left = Math.trunc(left / 2);
      right = Math.trunc(right / 2);
    }
    if (total === 0) {
      common = 1;
      total = 1;
    }
    console.log(common);
    console.log(total);
  }
}`,
  // Merge the increasing member lists, taking equal elements once.
  python: `pair = 0
while pair < 36:
    row = pair // 6
    col = pair % 6
${indent(lookup('row', lists))}
    left = packed
${indent(lookup('col', lists))}
    right = packed
    common = 0
    total = 0
    remaining = left + right
    while remaining > 0:
        a = left % 11
        b = right % 11
        if a == 0:
            a = 11
        if b == 0:
            b = 11
        if a <= b:
            left = left // 11
        if b <= a:
            right = right // 11
        if a == b:
            common = common + 1
        total = total + 1
        remaining = left + right
    if total == 0:
        total = 1
        common = 1
    print(common)
    print(total)
    pair = pair + 1`,
};

function bracketExamples() {
  const examples = [];
  for (let n = 0; n <= 3; n++) {
    for (const mask of sequence(4 ** n, 0)) {
      const symbols = sequence(2 * n, 0)
        .map((i) => ((mask >> i) % 2 ? '[' : ']'))
        .join('');
      if ([...symbols].filter((c) => c === '[').length !== n) {
        continue;
      }
      let rest = symbols;
      while (rest.includes('[]')) {
        rest = rest.replaceAll('[]', '');
      }
      examples.push(n, mask, Number(!rest));
    }
  }
  return examples;
}

export const brackets = {
  pageid: 6710,
  revision: 418039,
  expected: bracketExamples(),
  // Generate all strings, retain equal counts, and check every prefix.
  js: `let bound = 1;
for (let n = 0; n <= 3; n++) {
  for (let mask = 0; mask < bound; mask++) {
    let rest = mask;
    let depth = 0;
    let valid = 1;
    for (let index = 0; index < n * 2; index++) {
      depth += 2 * (rest % 2) - 1;
      if (depth < 0) {
        valid = 0;
      }
      rest = Math.trunc(rest / 2);
    }
    if (depth === 0) {
      console.log(n);
      console.log(mask);
      console.log(valid);
    }
  }
  bound *= 4;
}`,
  // Scan suffixes from right to left. An opening bracket must
  // consume an available closing bracket in the suffix.
  python: `length = 0
limit = 1
while length <= 6:
    n = length // 2
    mask = 0
    while mask < limit:
        place = limit // 2
        value = mask
        spare = 0
        opens = 0
        valid = 1
        while place > 0:
            bit = value // place
            value = value % place
            if bit == 0:
                spare = spare + 1
            if bit == 1:
                opens = opens + 1
                if spare == 0:
                    valid = 0
                if spare > 0:
                    spare = spare - 1
            place = place // 2
        if opens == n:
            print(n)
            print(mask)
            print(valid)
        mask = mask + 1
    limit = limit * 4
    length = length + 2`,
};
