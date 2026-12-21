import { indent } from './primes.mjs';
import { lookup, pack, select } from './packed.mjs';

// The dyadic inputs are exactly representable. Store each as a
// biased count of halves. The leading hexadecimal one is a sentinel.
const vectors = [
  [0.5],
  [-3.5, 2],
  [-1.5, 0.5, 3.5, 1.5, 2],
  [-4, -3.5, -1, -1.5],
  [2, 0.5, -2, 2, 2, 0],
  [1.5, 1.5, 1.5],
  [-2, 3.5, 0, 2.5, -4, 0, 3],
];
const words = vectors.map((row) => pack([...row.map((n) => 2 * n + 8), 1], 16));
export const median = {
  pageid: 2242,
  revision: 420375,
  expected: vectors.map((row) => {
    const sorted = row.slice().sort((a, b) => a - b);
    return (
      2 *
      (sorted[Math.floor(row.length / 2)] +
        sorted[Math.floor((row.length - 1) / 2)])
    );
  }),
  // Advance through the possible values, counting duplicates in
  // each bucket. Read both central ranks, even when they coincide.
  js: `for (let sample = 0; sample < ${vectors.length}; sample++) {
  let packed = 0;
${indent(select('sample', words))}
  let count = 0;
  let rest = packed;
  while (rest > 1) {
    count++;
    rest = Math.trunc(rest / 16);
  }
  const lower = Math.trunc((count - 1) / 2);
  const upper = Math.trunc(count / 2);
  let below = 0;
  let result = 0;
  for (let digit = 0; digit < 16; digit++) {
    let list = packed;
    let end = below;
    while (list > 1) {
      if (list % 16 === digit) {
        end++;
      }
      list = Math.trunc(list / 16);
    }
    if (below <= lower && lower < end) {
      result += digit - 8;
    }
    if (below <= upper && upper < end) {
      result += digit - 8;
    }
    below = end;
  }
  console.log(result);
}`,
  // Insertion sort into a second packed list, followed by direct
  // selection of the central pair from that list.
  python: `sample = 0
while sample < ${vectors.length}:
${indent(lookup('sample', words))}
    size = 0
    ordered = 1
    while packed > 1:
        digit = packed % 16
        packed = packed // 16
        rest = ordered
        prefix = 0
        place = 1
        searching = 1
        while searching == 1:
            searching = 0
            if rest > 1:
                item = rest % 16
                if item < digit:
                    term = item * place
                    prefix = prefix + term
                    place = place * 16
                    rest = rest // 16
                    searching = 1
        rest = rest * 16
        rest = rest + digit
        tail = rest * place
        ordered = prefix + tail
        size = size + 1
    while size > 2:
        ordered = ordered // 16
        size = size - 2
    left = ordered % 16
    right = left
    if size == 2:
        ordered = ordered // 16
        right = ordered % 16
    result = left + right
    result = result - 16
    print(result)
    sample = sample + 1`,
};
