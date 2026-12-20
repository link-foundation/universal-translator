import { sequence } from './primes.mjs';

export const gapped = {
  pageid: 1130,
  revision: 418346,
  expected: [13, 14, 24, 124, 134],
  // Detect two separate runs of selected indices.
  js: `for (let mask = 1; mask < 16; mask++) {
  let bits = mask;
  let runs = 0;
  let previous = 0;
  let result = 0;
  for (let index = 1; index <= 4; index++) {
    const bit = bits % 2;
    if (bit === 1) {
      result = result * 10 + index;
      if (previous === 0) {
        runs++;
      }
    }
    previous = bit;
    bits = Math.trunc(bits / 2);
  }
  if (runs > 1) {
    console.log(result);
  }
}`,
  // Work backwards and compare size with the span of selected indices.
  python: `mask = 1
while mask < 16:
    rest = mask
    place = 8
    index = 4
    first = 0
    last = 0
    digits = 0
    factor = 1
    count = 0
    while index > 0:
        if place <= rest:
            rest = rest - place
            if count == 0:
                last = index
            first = index
            count = count + 1
            term = factor * index
            digits = digits + term
            factor = factor * 10
        index = index - 1
        place = place // 2
    span = last - first
    if count > 0:
        if count <= span:
            print(digits)
    mask = mask + 1`,
};

export const cantor = {
  pageid: 11912,
  revision: 417173,
  expected: sequence(5, 0).flatMap((level) =>
    sequence(81, 0).map((x) =>
      x.toString(3).padStart(4, '0').slice(0, level).includes('1') ? 32 : 42
    )
  ),
  // A point survives when every subdivision falls in an outer third.
  js: `for (let level = 0; level <= 4; level++) {
  for (let x = 0; x < 81; x++) {
    let width = 81;
    let offset = x;
    let mark = 42;
    for (let depth = 0; depth < level; depth++) {
      width = Math.trunc(width / 3);
      if (offset >= width && offset < width * 2) {
        mark = 32;
      }
      offset = offset % width;
    }
    console.log(mark);
  }
}`,
  // Emit whole blocks, checking ternary digits from right to left.
  python: `size = 81
while size > 0:
    block = 0
    emitted = 0
    while emitted < 81:
        mark = 42
        value = block
        while value > 0:
            digit = value % 3
            if digit == 1:
                mark = 32
            value = value // 3
        count = size
        while count > 0:
            print(mark)
            count = count - 1
        emitted = emitted + size
        block = block + 1
    size = size // 3`,
};
