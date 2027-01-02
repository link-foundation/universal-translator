// Lift the smaller root of 9x² = 2 mod 7 through four powers of 7.
// Then recover the original rational from the square alone.
export const adicRoot = {
  pageid: 13398,
  revision: 414376,
  expected: [1, 36, 36, 722, 267, 2, 9],
  js: `let root = 0;
let modulus = 1;
while (modulus < 2401) {
  let next = modulus * 7;
  while (9 * root * root % next !== 2) {
    root += modulus;
  }
  console.log(root);
  modulus = next;
}
let x = root * root % modulus;
console.log(x);
let y = 1;
let u = modulus;
let v = 0;
while (u * u + v * v > x * x + y * y) {
  let dot = u * x + v * y;
  let norm = x * x + y * y;
  let q = Math.trunc((2 * dot + norm) / (2 * norm));
  if (dot < 0) {
    q = Math.trunc((2 * dot - norm) / (2 * norm));
  }
  let a = u - q * x;
  let b = v - q * y;
  u = x;
  v = y;
  x = a;
  y = b;
}
if (v < 0) {
  u = 0 - u;
  v = 0 - v;
}
console.log(u);
console.log(v);`,
  python: `root = 0
residue = 0
while residue != 2:
    root = root + 1
    square = root * root
    product = square * 9
    residue = product % 7
print(root)
slope = root * 18
inverse = 0
residue = 0
while residue != 1:
    inverse = inverse + 1
    product = inverse * slope
    residue = product % 7
modulus = 7
while modulus < 2401:
    square = root * root
    product = square * 9
    difference = product - 2
    quotient = difference // modulus
    product = inverse * quotient
    residue = product % 7
    complement = 7 - residue
    digit = complement % 7
    shift = digit * modulus
    root = root + shift
    print(root)
    modulus = modulus * 7
square = root * root
x = square % modulus
print(x)
y = 1
u = modulus
v = 0
while x > 34:
    quotient = u // x
    remainder = u % x
    product = quotient * y
    coefficient = v - product
    u = x
    v = y
    x = remainder
    y = coefficient
print(x)
print(y)`,
};

// The task example uses 1000 = 8 * 125. Reduce each prime-power
// totient by trial factors, then take the least common multiple.
export const multiplicativeOrder = {
  pageid: 770,
  revision: 418668,
  expected: [100],
  js: `function order(base, modulus) {
  let period = 1;
  let prime = 2;
  while (modulus > 1) {
    let power = 1;
    while (modulus % prime === 0) {
      power *= prime;
      modulus = Math.trunc(modulus / prime);
    }
    if (power > 1) {
      let size = power - Math.trunc(power / prime);
      let factor = 2;
      while (factor <= size) {
        if (size % factor === 0) {
          let test = Math.trunc(size / factor);
          let residue = 1;
          for (let i = 0; i < test; i++) {
            residue = residue * base % power;
          }
          if (residue === 1) {
            size = test;
          } else {
            factor++;
          }
        } else {
          factor++;
        }
      }
      let step = period;
      while (period % size !== 0) {
        period += step;
      }
    }
    prime++;
  }
  return period;
}
console.log(order(37, 1000));`,
  python: `base = 37
modulus = 1000
residue = base % modulus
period = 1
while residue != 1:
    product = residue * base
    residue = product % modulus
    period = period + 1
print(period)`,
};
