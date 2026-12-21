// The four square sums are a+b, b+c+d, d+e+f and f+g.
// Enumerate complete permutations for the two distinct-digit cases.
function solutions(low) {
  const found = [];
  function visit(digits) {
    if (digits.length < 7) {
      for (let n = low; n < low + 7; n++) {
        if (!digits.includes(n)) {
          visit([...digits, n]);
        }
      }
      return;
    }
    const [a, b, c, d, e, f, g] = digits;
    const sum = a + b;
    if (b + c + d === sum && d + e + f === sum && f + g === sum) {
      found.push(digits);
    }
  }
  visit([]);
  const key = ([, b, c, d, , f]) => 1000 * b + 100 * c + 10 * d + f;
  return found
    .sort((x, y) => key(x) - key(y))
    .map((row) => Number(row.join('')));
}

// For fixed sum and central digit d, the left and right halves are
// independent mirror images. Count pairs of halves, allowing repetition.
function unrestricted() {
  let total = 0;
  for (let sum = 0; sum <= 18; sum++) {
    for (let d = 0; d <= 9; d++) {
      let halves = 0;
      for (let b = 0; b <= 9; b++) {
        const a = sum - b;
        const c = a - d;
        if (a <= 9 && c >= 0) {
          halves++;
        }
      }
      total += halves * halves;
    }
  }
  return total;
}

export const fourSquares = {
  pageid: 11548,
  revision: 419283,
  expected: [...solutions(1), ...solutions(3), unrestricted()],
  // Choose the shared digits and c, then solve each remaining equation.
  js: `let low = 1;
let high = 7;
let tally = 0;
while (low <= 3) {
  for (let b = low; b <= high; b++) {
    for (let c = low; c <= high; c++) {
      for (let d = low; d <= high; d++) {
        const sum = b + c + d;
        const a = sum - b;
        if (a <= high) {
          for (let f = low; f <= high; f++) {
            const g = sum - f;
            const e = g - d;
            if (e >= low && g <= high) {
              if (low === 0) {
                tally++;
              }
              if (low > 0) {
                const code = a * 1000000 + b * 100000 + c * 10000 + d * 1000 + e * 100 + f * 10 + g;
                let unique = 1;
                for (let digit = low; digit <= high; digit++) {
                  let rest = code;
                  let hits = 0;
                  while (rest > 0) {
                    if (rest % 10 === digit) {
                      hits++;
                    }
                    rest = Math.trunc(rest / 10);
                  }
                  if (hits !== 1) {
                    unique = 0;
                  }
                }
                if (unique === 1) {
                  console.log(code);
                }
              }
            }
          }
        }
      }
    }
  }
  if (low === 0) {
    low = 5;
  }
  if (low === 3) {
    low = 0;
  }
  if (low === 1) {
    low = 3;
    high = 9;
  }
}
console.log(tally);`,
  // Restrict d before choosing f, then compare each digit to its suffix.
  python: `low = 1
high = 7
tally = 0
while low <= 3:
    b = low
    while b <= high:
        c = low
        while c <= high:
            d = low
            a = c + d
            while a <= high:
                f = low
                while f <= high:
                    e = b + c
                    e = e - f
                    g = d + e
                    if low <= e:
                        if g <= high:
                            if low == 0:
                                tally = tally + 1
                            if low > 0:
                                code = a * 10
                                code = code + b
                                code = code * 10
                                code = code + c
                                code = code * 10
                                code = code + d
                                code = code * 10
                                code = code + e
                                code = code * 10
                                code = code + f
                                code = code * 10
                                code = code + g
                                tail = code
                                valid = 1
                                while tail > 9:
                                    digit = tail % 10
                                    tail = tail // 10
                                    scan = tail
                                    while scan > 0:
                                        residue = scan % 10
                                        if digit == residue:
                                            valid = 0
                                        scan = scan // 10
                                if valid == 1:
                                    print(code)
                    f = f + 1
                d = d + 1
                a = a + 1
            c = c + 1
        b = b + 1
    if low == 0:
        low = 5
    if low == 3:
        low = 0
    if low == 1:
        low = 3
        high = 9
print(tally)`,
};
