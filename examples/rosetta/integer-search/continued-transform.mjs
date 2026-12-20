export const transform = {
  pageid: 9237,
  revision: 417210,
  // Expansions of 37/22, 51/14, 11/14 and the first ten terms of
  // 1/sqrt(2) and (1+1/sqrt(2))/2.
  expected: [
    1, 1, 2, 7, 3, 1, 1, 1, 4, 0, 1, 3, 1, 2, 0, 1, 2, 2, 2, 2, 2, 2, 2, 2, 0,
    1, 5, 1, 4, 1, 4, 1, 4, 1,
  ],
  // Consume the next term only if the two endpoint quotients disagree.
  js: `for (let sample = 0; sample < 5; sample++) {
  let a = 2;
  let b = 1;
  let c = 0;
  let d = 2;
  let source = 73;
  if (sample === 0) {
    source = 251;
  }
  if (sample === 2) {
    a = 1;
    b = 0;
    d = 4;
  }
  if (sample >= 3) {
    a = sample - 3;
    c = sample - 2;
    d = 0;
    source = 1;
  }
  let count = 0;
  while (c + d > 0 && count < 10) {
    let ready = 0;
    let term = 0;
    if (c > 0 && d > 0) {
      term = Math.trunc(a / c);
      if (term === Math.trunc(b / d)) {
        ready = 1;
      }
    }
    if (ready === 1) {
      console.log(term);
      count++;
      const first = a - term * c;
      const second = b - term * d;
      a = c;
      b = d;
      c = first;
      d = second;
    } else if (source === 0) {
      b = a;
      d = c;
    } else {
      const digit = source % 10;
      source = Math.trunc(source / 10);
      if (sample >= 3) {
        source = 2;
      }
      const top = b + digit * a;
      const bottom = d + digit * c;
      b = a;
      d = c;
      a = top;
      c = bottom;
    }
  }
}`,
  // Build adjacent convergents from the input, then apply the rational
  // map to both. Advance the pair together until the next term differs.
  // Finite inputs collapse to one endpoint. Twenty terms of sqrt(2)
  // suffice for both ten-term prefixes, verified by endpoint agreement.
  python: `sample = 0
while sample < 5:
    p = 1
    q = 0
    r = 0
    s = 1
    digits = 73
    length = 2
    if sample == 0:
        digits = 251
        length = 3
    if sample > 2:
        length = 20
        digits = 1
    while length > 0:
        digit = digits % 10
        digits = digits // 10
        if sample > 2:
            digits = 2
        top = p * digit
        top = top + r
        bottom = q * digit
        bottom = bottom + s
        r = p
        s = q
        p = top
        q = bottom
        length = length - 1
    if sample < 2:
        p = p * 2
        p = p + q
        q = q * 2
    if sample == 2:
        q = q * 4
    if sample < 3:
        r = p
        s = q
    if sample > 2:
        temp = q
        q = p
        p = temp
        temp = s
        s = r
        r = temp
    if sample == 4:
        p = p + q
        q = q * 2
        r = r + s
        s = s * 2
    left = 10
    while left > 0:
        term = p // q
        other = r // s
        if term == other:
            print(term)
        x = p % q
        y = r % s
        p = q
        q = x
        r = s
        s = y
        left = left - 1
        if q == 0:
            left = 0
        if s == 0:
            left = 0
    sample = sample + 1`,
};
