// The first successful candidate must be prime since its prime divisors
// would themselves have occurred earlier among the candidates.
export const mersenneFactor = {
  pageid: 1579,
  revision: 416342,
  expected: [13007],
  js: `const exponent = 929;
let candidate = 1;
let residue = 0;
while (residue !== 1) {
  candidate = candidate + 2 * exponent;
  let bits = exponent;
  let power = 2;
  residue = 1;
  while (bits > 0) {
    if (bits % 2 === 1) {
      residue = residue * power % candidate;
    }
    power = power * power % candidate;
    bits = Math.trunc(bits / 2);
  }
}
console.log(candidate);`,
  python: `exponent = 929
stride = exponent * 2
factor = 1
residue = 0
while residue != 1:
    factor = factor + stride
    tail = factor % 8
    allowed = 0
    if tail == 1:
        allowed = 1
    if tail == 7:
        allowed = 1
    if allowed == 1:
        mask = 1
        while mask < exponent:
            mask = mask * 2
        residue = 1
        while mask > 0:
            square = residue * residue
            residue = square % factor
            prefix = exponent // mask
            digit = prefix % 2
            if digit == 1:
                twice = residue * 2
                residue = twice % factor
            mask = mask // 2
print(factor)`,
};

// Print each numerator followed by its primality flag. The next numerator
// is 40799043101, beyond signed 32-bit targets.
export const wolstenholme = {
  pageid: 18599,
  revision: 419156,
  expected: [
    1, 0, 5, 1, 49, 0, 205, 0, 5269, 0, 5369, 0, 266681, 1, 1077749, 0, 9778141,
    0, 1968329, 0, 239437889, 0, 240505109, 0,
  ],
  js: `function gcd(a, b) {
  while (b > 0) {
    let r = a % b;
    a = b;
    b = r;
  }
  return a;
}
let top = 0;
let bottom = 1;
for (let n = 1; n <= 12; n++) {
  let square = n * n;
  let common = gcd(bottom, square);
  let scale = Math.trunc(square / common);
  top = top * scale + Math.trunc(bottom / common);
  bottom = bottom * scale;
  let divisor = gcd(top, bottom);
  top = Math.trunc(top / divisor);
  bottom = Math.trunc(bottom / divisor);
  console.log(top);
  let prime = 1;
  if (top === 1) {
    prime = 0;
  }
  let trial = 2;
  while (trial * trial <= top && prime === 1) {
    if (top % trial === 0) {
      prime = 0;
    }
    trial++;
  }
  console.log(prime);
}`,
  python: `multiple = 1
k = 1
while k <= 12:
    a = multiple
    b = k
    while b > 0:
        remnant = a % b
        a = b
        b = remnant
    unit = multiple // a
    multiple = unit * k
    k = k + 1
base = multiple * multiple
total = 0
k = 1
while k <= 12:
    unit = multiple // k
    term = unit * unit
    total = total + term
    a = base
    b = total
    while b > 0:
        remnant = a % b
        a = b
        b = remnant
    numerator = total // a
    print(numerator)
    flag = 0
    if numerator > 1:
        flag = 1
        trial = 3
        square = trial * trial
        while square <= numerator:
            residue = numerator % trial
            if residue == 0:
                flag = 0
                trial = multiple
            trial = trial + 2
            square = trial * trial
    print(flag)
    k = k + 1`,
};
