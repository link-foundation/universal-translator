// The first ten values for n = 0..7 include the diagonal. Append the
// other three diagonal entries as quotient and remainder by one million.
// See ../goodstein.py for arbitrary hereditary exponents and both offsets.
export const goodstein = {
  pageid: 20290,
  revision: 420446,
  expected: [
    [0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
    [1, 0, 0, 0, 0, 0, 0, 0, 0, 0],
    [2, 2, 1, 0, 0, 0, 0, 0, 0, 0],
    [3, 3, 3, 2, 1, 0, 0, 0, 0, 0],
    [4, 26, 41, 60, 83, 109, 139, 173, 211, 253],
    [5, 27, 255, 467, 775, 1197, 1751, 2454, 3325, 4382],
    [6, 29, 257, 3125, 46655, 98039, 187243, 332147, 555551, 885775],
    [7, 30, 259, 3127, 46657, 823543, 16777215, 37665879, 77777775, 150051213],
    [20000, 211, 855935, 16215, 44580503, 598539],
  ].flat(),
  stdoutFormat: 'decimal-lines',
  // Up to n=10 the exponent never exceeds base+1, so only one
  // exponent digit can itself depend on the base.
  js: `for (let seed = 0; seed <= 10; seed++) {
  let value = seed;
  let stop = 9;
  if (seed > 7) {
    stop = seed;
  }
  for (let step = 0; step <= stop; step++) {
    if (seed < 8) {
      console.log(value);
    }
    if (seed > 7 && step === stop) {
      console.log(Math.trunc(value / 1000000));
      console.log(value % 1000000);
    }
    if (step < stop && value > 0) {
      const base = step + 2;
      let index = 0;
      let factor = 1;
      let total = 0;
      while (value > 0) {
        if (index === base) {
          factor *= base + 1;
        }
        total += value % base * factor;
        value = Math.trunc(value / base);
        factor *= base + 1;
        index++;
      }
      value = total - 1;
    }
  }
}`,
  // Independently hold the coefficients of b^(b+1), b^b, the block
  // of equal lower digits created by borrowing, b and 1. Evaluate at
  // each requested base using Horner's rule with two 32-bit limbs.
  python: `seed = 0
while seed <= 10:
    stop = 9
    first = 0
    if seed > 7:
        stop = seed
        first = seed
    peak = seed // 8
    middle = seed // 4
    middle = middle % 2
    linear = seed // 2
    linear = linear % 2
    unit = seed % 2
    block = 0
    width = 0
    base = 2
    step = 0
    while step <= stop:
        if first <= step:
            upper = 0
            lower = peak
            degree = base + 1
            while degree > 0:
                degree = degree - 1
                digit = 0
                if degree <= width:
                    digit = block
                if degree == base:
                    digit = middle
                if degree == 1:
                    digit = linear
                if degree == 0:
                    digit = unit
                lower = lower * base
                lower = lower + digit
                carry = lower // 1000000
                lower = lower % 1000000
                upper = upper * base
                upper = upper + carry
            if seed < 8:
                value = upper * 1000000
                value = value + lower
                print(value)
            if seed > 7:
                print(upper)
                print(lower)
        base = base + 1
        active = peak + middle
        active = active + linear
        active = active + unit
        if active > 0:
            if unit == 0:
                if linear == 0:
                    if middle == 0:
                        peak = peak - 1
                        middle = base
                    middle = middle - 1
                    block = base - 1
                    width = block
                    linear = block
                    unit = base
                if unit == 0:
                    linear = linear - 1
                    unit = base
            unit = unit - 1
        step = step + 1
    seed = seed + 1`,
};
