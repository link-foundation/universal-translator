// Evaluate backwards. Split a division into decimal chunks to avoid
// multiplying the largest odd square by the square of the scale.
export const continuedConstants = {
  pageid: 8526,
  revision: 419150,
  expected: [Math.SQRT2, Math.E, Math.PI].map((n) => Math.round(10000 * n)),
  js: `for (let sample = 0; sample < 3; sample++) {
  let tail = 0;
  let index = 50;
  while (index > 0) {
    let a = 2;
    let b = 1;
    if (sample === 1) {
      a = index;
      if (index > 1) {
        b = index - 1;
      }
    }
    if (sample === 2) {
      a = 6;
      const odd = 2 * index - 1;
      b = odd * odd;
    }
    const denominator = 100000 * a + tail;
    let rest = 100000 * b;
    tail = Math.trunc(rest / denominator);
    rest = rest % denominator;
    for (let digit = 0; digit < 5; digit++) {
      rest *= 10;
      tail = 10 * tail + Math.trunc(rest / denominator);
      rest = rest % denominator;
    }
    index--;
  }
  console.log(10000 * (sample + 1) + Math.trunc((tail + 5) / 10));
}`,
  python: `kind = 1
while kind <= 3:
    value = 0
    n = 48
    while n > 0:
        a = 200000
        b = 100000
        if kind == 2:
            a = 100000 * n
            if n > 1:
                b = a - 100000
        if kind == 3:
            a = 600000
            twice = n * 2
            odd = twice - 1
            term = 100000 * odd
            b = term * odd
        divisor = value + a
        high = b // divisor
        remainder = b % divisor
        value = high
        digits = 5
        while digits > 0:
            factor = 10
            if digits > 1:
                if divisor < 20000000:
                    factor = 100
                    digits = digits - 1
            shifted = remainder * factor
            part = shifted // divisor
            leading = value * factor
            value = leading + part
            remainder = shifted % divisor
            digits = digits - 1
        n = n - 1
    rounded = value + 5
    fraction = rounded // 10
    base = kind * 10000
    result = base + fraction
    print(result)
    kind = kind + 1`,
};
