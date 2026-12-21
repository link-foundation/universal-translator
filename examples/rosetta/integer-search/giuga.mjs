// Exhaustively check the definition by marking every violating multiple
// of each prime. Primes themselves have to be discarded separately.
const limit = 70000;
function reference() {
  const composite = new Uint8Array(limit + 1);
  const rejected = new Uint8Array(limit + 1);
  for (let p = 2; p <= limit; p++) {
    if (!composite[p]) {
      for (let n = p + p; n <= limit; n += p) {
        composite[n] = 1;
        if ((n / p - 1) % p !== 0) {
          rejected[n] = 1;
        }
      }
    }
  }
  const numbers = [];
  for (let n = 2; n <= limit; n++) {
    if (composite[n] && !rejected[n]) {
      numbers.push(n);
    }
  }
  return numbers;
}
export const giuga = {
  pageid: 14316,
  revision: 419718,
  expected: reference(),
  js: `let product = 1;
let q = 2;
while (q * q <= ${limit}) {
  let prime = 1;
  for (let k = 2; k * k <= q; k++) {
    if (q % k === 0) {
      prime = 0;
    }
  }
  if (prime === 1) {
    let bound = Math.trunc(${limit} / q);
    if (product < bound) {
      bound = product;
    }
    for (let x = q + 1; x <= bound; x = x + q) {
      const n = x * q;
      let rest = x;
      let d = 2;
      while (d * d <= rest) {
        if (rest % d === 0) {
          rest = Math.trunc(rest / d);
          if (Math.trunc(n / d) % d !== 1) {
            rest = 0;
          }
        }
        d++;
      }
      if (d > q) { rest = 0; }
      if (rest > 1) {
        if (rest < q) {
          if (Math.trunc(n / rest) % rest === 1) {
            console.log(n);
          }
        }
      }
    }
    if (product < ${limit}) {
      product = product * q;
    }
  }
  q++;
}`,
  python: `prime = 2
square = 4
product = 1
while square <= ${limit}:
    valid = 1
    d = 2
    while d < prime:
        residue = prime % d
        if residue == 0:
            valid = 0
            d = prime
        d = d + 1
    if valid == 1:
        cap = ${limit}
        if product < cap:
            possible = product * prime
            if possible < cap:
                cap = possible
            product = possible
        number = prime + square
        while number <= cap:
            value = number // prime
            factor = 2
            while factor < prime:
                rem = value % factor
                if rem == 0:
                    quotient = number // factor
                    part = quotient % factor
                    if part != 1:
                        factor = prime
                    if part == 1:
                        value = value // factor
                if value == 1:
                    factor = prime
                factor = factor + 1
            if value == 1:
                print(number)
            number = number + square
    prime = prime + 1
    square = prime * prime`,
};
