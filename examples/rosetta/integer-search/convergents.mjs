import { sequence } from './primes.mjs';

// Check the known continued fractions by evaluating each prefix
// backwards. Periodic inputs use seven terms apiece.
function prefixes(terms) {
  return terms.flatMap((_, end) => {
    let a = 1;
    let b = 0;
    for (let i = end; i >= 0; i--) {
      [a, b] = [terms[i] * a + b, a];
    }
    return [a, b];
  });
}
export const convergents = {
  pageid: 20279,
  revision: 420443,
  expected: [
    [4, 2, 6, 7],
    [3, 4, 12, 4],
    [1, ...sequence(6).map(() => 2)],
    [2, ...sequence(6).map(() => 4)],
    Array(7).fill(1),
  ].flatMap(prefixes),
  // Compute integer parts using floor(sqrt(radical)). Rationalize
  // the reciprocal of the fractional part before taking the next term.
  js: `for (let sample = 0; sample < 5; sample++) {
  let radical = 0;
  let m = 415;
  let n = 93;
  if (sample === 1) {
    m = 649;
    n = 200;
  }
  if (sample >= 2) {
    radical = 2;
    m = 0;
    n = 1;
  }
  if (sample >= 3) {
    radical = 5;
  }
  if (sample === 4) {
    m = 1;
    n = 2;
  }
  let root = 0;
  while ((root + 1) * (root + 1) <= radical) {
    root++;
  }
  let p = 1;
  let q = 0;
  let previous = 0;
  let denominator = 1;
  let count = 0;
  while (n > 0 && count < 7) {
    const term = Math.trunc((root + m) / n);
    const top = term * p + previous;
    const bottom = term * q + denominator;
    console.log(top);
    console.log(bottom);
    previous = p;
    denominator = q;
    p = top;
    q = bottom;
    if (radical === 0) {
      const remainder = m % n;
      m = n;
      n = remainder;
    } else {
      m = n * term - m;
      n = Math.trunc((radical - m * m) / n);
    }
    count++;
  }
}`,
  // Maintain the exact ratio (a + b sqrt(d))/(c + e sqrt(d)).
  // The coefficient of sqrt(d) in each remainder can be signed.
  python: `sample = 0
while sample < 5:
    a = 415
    b = 0
    c = 93
    e = 0
    d = 0
    if sample == 1:
        a = 649
        c = 200
    if sample > 1:
        a = 0
        b = 1
        c = 1
        d = 2
    if sample > 2:
        d = 5
    if sample == 4:
        a = 1
        c = 2
    left = 7
    top = 0
    bottom = 1
    p = 1
    q = 0
    while left > 0:
        term = 0
        searching = 1
        while searching == 1:
            x = a - c
            y = b - e
            square = x * x
            other = y * y
            other = other * d
            if y < 0:
                if x < 0:
                    searching = 0
                if square < other:
                    searching = 0
            if x < 0:
                if square > other:
                    searching = 0
            if searching == 1:
                term = term + 1
                a = x
                b = y
        value = p * term
        value = value + top
        print(value)
        top = p
        p = value
        value = q * term
        value = value + bottom
        print(value)
        bottom = q
        q = value
        old = c
        c = a
        a = old
        old = e
        e = b
        b = old
        left = left - 1
        if c == 0:
            if e == 0:
                left = 0
    sample = sample + 1`,
};
