// Compare the second-order Jury inequalities to roots of 4z² + bz + c.
// For complex conjugates their squared magnitude is c/4.
export const jury = {
  pageid: 21200,
  revision: 419403,
  expected: Array.from({ length: 117 }, (_, i) => {
    const b = Math.floor(i / 9) - 6;
    const c = (i % 9) - 4;
    const d = b * b - 16 * c;
    return Number(d < 0 ? c < 4 : Math.abs(b) + Math.sqrt(d) < 8);
  }),
  js: `for (let row = 0; row < 13; row++) {
  for (let column = 0; column < 9; column++) {
    const b = row - 6;
    const c = column - 4;
    let stable = 0;
    if (4 + b + c > 0 && 4 - b + c > 0 && c * c < 16) {
      stable = 1;
    }
    console.log(stable);
  }
}`,
  python: `index = 0
while index < 117:
    row = index // 9
    column = index % 9
    b = row - 6
    c = column - 4
    squared = c * c
    first = 16 - squared
    delta = 4 - c
    last = b * delta
    if last < 0:
        last = 0 - last
    stable = 0
    if first > last:
        stable = 1
    print(stable)
    index = index + 1`,
};

// (s+p)(s²+qs+r), p,r positive. The quadratic's roots are strictly
// in the left half-plane iff q is positive. Both programs instead
// classify the expanded polynomial using the Routh/Hurwitz tests.
export const routh = {
  pageid: 21201,
  revision: 417596,
  expected: Array.from({ length: 72 }, (_, i) => Number(i % 6 > 2)),
  js: `for (let p = 2; p < 5; p++) {
  for (let r = 1; r < 5; r++) {
    for (let column = 0; column < 6; column++) {
      const q = column - 2;
      const a = p + q;
      const b = p * q + r;
      const c = p * r;
      const numerator = a * b - c;
      let stable = 0;
      if (a > 0 && numerator > 0 && c > 0) {
        stable = 1;
      }
      console.log(stable);
    }
  }
}`,
  python: `index = 0
while index < 72:
    group = index // 24
    p = group + 2
    slot = index // 6
    row = slot % 4
    r = row + 1
    column = index % 6
    q = column - 2
    first = p + q
    middle = p * q
    linear = middle + r
    constant = p * r
    product = first * linear
    second = product - constant
    third = second * constant
    stable = 0
    if first > 0:
        if second > 0:
            if third > 0:
                stable = 1
    print(stable)
    index = index + 1`,
};
