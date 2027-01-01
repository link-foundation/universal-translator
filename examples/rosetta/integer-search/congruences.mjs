// The required system, an inconsistent pair and a compatible non-coprime
// pair. Each row prints the least nonnegative solution or -1 on failure.
export const congruences = {
  pageid: 9892,
  revision: 417187,
  expected: [23, -1, 10],
  js: `for (let problem = 0; problem < 3; problem++) {
  let value = 0;
  let period = 1;
  for (let index = 0; index < 3; index++) {
    let modulus = 3 + index * 2;
    let residue = 2 + index % 2;
    if (problem > 0) {
      modulus = 4 + index * 2;
      if (index === 1) {
        residue = problem + 2;
      }
    }
    if (period > 0) {
      const limit = period * modulus;
      while (value % modulus !== residue) {
        value += period;
        if (value >= limit) {
          break;
        }
      }
      if (value >= limit) {
        value = 0 - 1;
        period = 0;
      }
      if (period > 0) {
        let step = period;
        while (step % modulus !== 0) {
          step += period;
        }
        period = step;
      }
    }
  }
  console.log(value);
}`,
  // Intersect the three periodic sets by scanning only the first class.
  python: `problem = 0
while problem < 3:
    stride = 3
    middle = 3
    if problem > 0:
        stride = 4
        middle = problem + 2
    second = stride + 2
    third = stride + 4
    bound = stride * second
    bound = bound * third
    answer = 0 - 1
    candidate = 2
    while candidate < bound:
        rem = candidate % second
        if rem == middle:
            rem = candidate % third
            if rem == 2:
                answer = candidate
                candidate = bound
        candidate = candidate + stride
    print(answer)
    problem = problem + 1`,
};

// Tabulate every residue for odd moduli through 15. The oracle uses the
// sets of nonzero squares directly, with repeated factors for 9.
const factors = [[], [3], [5], [7], [3, 3], [11], [13], [3, 5]];
function legendre(a, p) {
  if (a % p === 0) {
    return 0;
  }
  for (let i = 1; i < p; i++) {
    if ((i * i) % p === a % p) {
      return 1;
    }
  }
  return -1;
}

export const jacobi = {
  pageid: 12690,
  revision: 417395,
  expected: factors.flatMap((row, i) =>
    Array.from(
      { length: 2 * i + 1 },
      (_, a) => row.reduce((sign, p) => sign * legendre(a, p), 1) || 0
    )
  ),
  js: `for (let modulus = 1; modulus <= 15; modulus += 2) {
  for (let a = 0; a < modulus; a++) {
    let rest = modulus;
    let sign = 1;
    for (let p = 3; p <= rest; p += 2) {
      while (rest % p === 0) {
        let value = 1;
        for (let i = 1; i < p; i += 2) {
          value = value * a % p;
        }
        if (value === 0) {
          sign = 0;
        }
        if (value > 1) {
          sign = 0 - sign;
        }
        rest = Math.trunc(rest / p);
      }
    }
    console.log(sign);
  }
}`,
  // Strip powers of two and exchange odd arguments by reciprocity.
  python: `modulus = 1
while modulus <= 15:
    a = 0
    while a < modulus:
        top = a
        bottom = modulus
        sign = 1
        while top > 0:
            parity = top % 2
            while parity == 0:
                top = top // 2
                part = bottom % 8
                if part == 3:
                    sign = 0 - sign
                if part == 5:
                    sign = 0 - sign
                parity = top % 2
            part = top % 4
            if part == 3:
                part = bottom % 4
                if part == 3:
                    sign = 0 - sign
            residue = bottom % top
            bottom = top
            top = residue
        if bottom > 1:
            sign = 0
        print(sign)
        a = a + 1
    modulus = modulus + 2`,
};

// The Python solution enumerates numbers one above a multiple of the
// modulus. The JavaScript solution checks multiples of the operand.
export const modularInverse = {
  pageid: 9114,
  revision: 419933,
  expected: [1969],
  js: `const modulus = 2017;
const operand = 42;
for (let candidate = 1; candidate < modulus; candidate++) {
  if (candidate * operand % modulus === 1) {
    console.log(candidate);
  }
}`,
  python: `operand = 42
modulus = 2017
multiple = 1
step = 0
while step < operand:
    residue = multiple % operand
    if residue == 0:
        result = multiple // operand
        print(result)
    multiple = multiple + modulus
    step = step + 1`,
};
