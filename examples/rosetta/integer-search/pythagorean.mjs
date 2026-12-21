// Enumerate the sides directly for a small oracle, without Euclid's formula.
function countBySides(bound) {
  let total = 0;
  let primitive = 0;
  for (let a = 1; 3 * a < bound; a++) {
    for (let b = a + 1; a + 2 * b < bound; b++) {
      const c = Math.sqrt(a * a + b * b);
      if (Number.isInteger(c) && a + b + c <= bound) {
        total++;
        let factor = 2;
        while (factor <= a && (a % factor || b % factor)) {
          factor++;
        }
        if (factor > a) {
          primitive++;
        }
      }
    }
  }
  return [total, primitive];
}

// Iterate m and n directly in JS. In Python the second factor q = m+n
// ranges over odd values between m and 2m. gcd(m,q) = gcd(m,n).
export function triplePrograms(bound) {
  return {
    js: `let cap = ${bound};
let total = 0;
let primitive = 0;
let m = 2;
while (2 * m * (m + 1) <= cap) {
  let n = 1 + m % 2;
  while (n < m) {
    let a = m;
    let b = n;
    while (b > 0) {
      let r = a % b;
      a = b;
      b = r;
    }
    let perimeter = 2 * m * (m + n);
    if (a === 1 && perimeter <= cap) {
      primitive++;
      total += Math.trunc(cap / perimeter);
    }
    n += 2;
  }
  m++;
}
console.log(total);
console.log(primitive);`,
    python: `half = ${bound} // 2
amount = 0
basic = 0
odd = 3
while odd <= half:
    low = odd // 2
    low = low + 1
    quotient = half // odd
    high = odd - 1
    if quotient < high:
        high = quotient
    if high < low:
        odd = half + 1
    while low <= high:
        x = odd
        y = low
        while y > 0:
            remnant = x % y
            x = y
            y = remnant
        if x == 1:
            basic = basic + 1
            copies = quotient // low
            amount = amount + copies
        low = low + 1
    odd = odd + 2
print(amount)
print(basic)`,
  };
}

export const rightTriangles = {
  pageid: 7335,
  revision: 417566,
  expected: countBySides(100),
  ...triplePrograms(100),
};
