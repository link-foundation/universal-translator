import { indent } from './primes.mjs';

// Enumerate in lexical order. The empty combination has one possible
// selection, while no strictly increasing selection can be longer than n.
function choose(n, k, repeats, minimum = 0) {
  if (k === 0) {
    return [[]];
  }
  const rows = [];
  for (let i = minimum; i < n; i++) {
    for (const tail of choose(n, k - 1, repeats, repeats ? i : i + 1)) {
      rows.push([i, ...tail]);
    }
  }
  return rows;
}

function combinations(repeats) {
  const cases = repeats
    ? [
        [3, 2],
        [10, 3],
      ]
    : [
        [5, 3],
        [0, 0],
        [2, 3],
        [5, 1],
        [4, 4],
      ];
  const setup = cases
    .map(
      ([n, k], i) => `if (sample === ${i}) {
    count = ${n};
    size = ${k};
  }`
    )
    .join('\n  ');
  const parameters = cases
    .map(
      ([n, k], i) => `if sample == ${i}:
    choices = ${n}
    length = ${k}`
    )
    .join('\n');
  return {
    ...(repeats
      ? { pageid: 6224, revision: 417918 }
      : { pageid: 774, revision: 415712 }),
    expected: cases.flatMap(([n, k], i) => {
      const rows = choose(n, k, repeats);
      return [...(repeats && i > 0 ? [] : rows.flat()), rows.length];
    }),
    // Enumerate all fixed-width radix-n numbers, including leading zeroes.
    js: `let sample = 0;
while (sample < ${cases.length}) {
  let count = 0;
  let size = 0;
  ${setup}
  let limit = 1;
  let width = 0;
  while (width < size) {
    limit *= count;
    width++;
  }
  let matches = 0;
  let code = 0;
  while (code < limit) {
    let digits = code;
    let previous = count;
    let valid = 1;
    let index = 0;
    while (index < size) {
      const current = digits % count;
      if (current ${repeats ? '>' : '>='} previous) {
        valid = 0;
      }
      previous = current;
      digits = Math.trunc(digits / count);
      index++;
    }
    if (valid === 1) {
      matches++;
      if (sample < ${repeats ? 1 : cases.length}) {
        let place = limit;
        while (index > 0) {
          index--;
          place = Math.trunc(place / count);
          console.log(Math.trunc(code / place) % count);
        }
      }
    }
    code++;
  }
  console.log(matches);
  sample++;
}`,
    // For multisets subtract each selected position's rank from its index
    // in the expanded set. High bits represent the earliest choices.
    python: `sample = 0
while sample < ${cases.length}:
    choices = 0
    length = 0
${indent(parameters)}
    slots = choices${repeats ? ' + length\n    slots = slots - 1' : ''}
    ceiling = 1
    while slots > 0:
        ceiling = ceiling * 2
        slots = slots - 1
    ways = 0
    mask = ceiling
    while mask > 0:
        mask = mask - 1
        rest = mask
        selected = 0
        while rest > 0:
            bit = rest % 2
            selected = selected + bit
            rest = rest // 2
        if selected == length:
            ways = ways + 1
            if sample < ${repeats ? 1 : cases.length}:
                weight = ceiling
                position = 0
                rank = 0
                while weight > 1:
                    weight = weight // 2
                    bit = mask // weight
                    bit = bit % 2
                    if bit == 1:
                        item = position${repeats ? ' - rank' : ''}
                        print(item)
                        rank = rank + 1
                    position = position + 1
    print(ways)
    sample = sample + 1`,
  };
}

export const selections = [combinations(false), combinations(true)];
