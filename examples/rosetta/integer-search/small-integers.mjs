import { prime, sequence } from './primes.mjs';

export const wilson = {
  pageid: 12679,
  revision: 413853,
  expected: sequence(55, -4).map((n) => Number(prime(n))),
  js: `function wilson(n) {
  if (n < 2) {
    return 0;
  }
  let residue = 1;
  for (let k = 2; k < n; k++) {
    residue = residue * k % n;
  }
  if (residue === n - 1) {
    return 1;
  }
  return 0;
}
for (let value = 0 - 4; value <= 50; value++) {
  console.log(wilson(value));
}`,
  // Descend from n-1. A zero residue stays zero for every further
  // factor, so it ends the test immediately.
  python: `n = 0 - 4
while n <= 50:
    result = 0
    if n > 1:
        factor = n - 1
        residue = 1
        while factor > 1:
            product = residue * factor
            residue = product % n
            factor = factor - 1
            if residue == 0:
                factor = 1
        nextvalue = residue + 1
        if nextvalue == n:
            result = 1
    print(result)
    n = n + 1`,
};

export const hamming = {
  pageid: 2820,
  revision: 419918,
  expected: [
    1, 2, 3, 4, 5, 6, 8, 9, 10, 12, 15, 16, 18, 20, 24, 25, 27, 30, 32, 36,
    2125764000,
  ],
  // Rank selection. Each successive division counts one additional
  // admissible exponent in the unique 2^i 3^j 5^k representation.
  js: `let rank = 1;
let low = 1;
while (rank <= 1691) {
  let high = 2147483647;
  if (rank <= 20) {
    high = 64;
  }
  while (low < high) {
    const mid = low + Math.trunc((high - low) / 2);
    let count = 0;
    let fifths = mid;
    while (fifths > 0) {
      let thirds = fifths;
      while (thirds > 0) {
        let halves = thirds;
        while (halves > 0) {
          count++;
          halves = Math.trunc(halves / 2);
        }
        thirds = Math.trunc(thirds / 3);
      }
      fifths = Math.trunc(fifths / 5);
    }
    if (count < rank) {
      low = mid + 1;
    } else {
      high = mid;
    }
  }
  console.log(low);
  low++;
  rank++;
  if (rank === 21) {
    rank = 1691;
  }
}`,
  // Strip factors from small candidates. Enumerate every admissible
  // product to verify that the final representable term has rank 1691.
  python: `left = 20
value = 1
while left > 0:
    rest = value
    factor = 2
    while factor <= 5:
        residue = rest % factor
        while residue == 0:
            rest = rest // factor
            residue = rest % factor
        factor = factor + 1
    if rest == 1:
        print(value)
        left = left - 1
    value = value + 1
maximum = 0
count = 0
twos = 1
while twos > 0:
    threes = twos
    while threes > 0:
        item = threes
        while item > 0:
            count = count + 1
            if item > maximum:
                maximum = item
            if item > 429496729:
                item = 0
            item = item * 5
        if threes > 715827882:
            threes = 0
        threes = threes * 3
    if twos > 1073741823:
        twos = 0
    twos = twos * 2
if count == 1691:
    print(maximum)`,
};

export const ranges = {
  pageid: 12074,
  revision: 419262,
  expected: [348173, -793618560],
  js: `let sum = 0;
let product = 1;
for (let group = 0; group < 7; group++) {
  let value = 0 - 3;
  let end = 27;
  let step = 3;
  if (group === 1) {
    value = 0 - 7;
    end = 7;
    step = 5;
  }
  if (group === 2) {
    value = 555;
    end = 555;
    step = 1;
  }
  if (group === 3) {
    value = 22;
    end = 0 - 28;
    step = 0 - 3;
  }
  if (group === 4) {
    value = 1927;
    end = 1939;
    step = 1;
  }
  if (group === 5) {
    value = 5;
    end = 0 - 5;
    step = 0 - 2;
  }
  if (group === 6) {
    value = 161051;
    end = 161052;
    step = 1;
  }
  while ((end - value) * step >= 0) {
    if (value < 0) {
      sum -= value;
    } else {
      sum += value;
    }
    if (product < 134217728 && product > 0 - 134217728 && value !== 0) {
      product *= value;
    }
    value += step;
  }
}
console.log(sum);
console.log(product);`,
  // Index a single sequence by successive offsets and strides.
  python: `sum = 0
product = 1
index = 0
while index < 53:
    term = index * 3
    term = term - 3
    if index > 10:
        offset = index - 11
        term = offset * 5
        term = term - 7
    if index == 14:
        term = 555
    if index > 14:
        offset = index - 15
        delta = offset * 3
        term = 22 - delta
    if index > 31:
        offset = index - 32
        term = 1927 + offset
    if index > 44:
        offset = index - 45
        delta = offset * 2
        term = 5 - delta
    if index > 50:
        offset = index - 51
        term = 161051 + offset
    magnitude = term
    if term < 0:
        magnitude = 0 - term
    sum = sum + magnitude
    bound = product
    if product < 0:
        bound = 0 - product
    if bound < 134217728:
        if term != 0:
            product = product * term
    index = index + 1
print(sum)
print(product)`,
};
