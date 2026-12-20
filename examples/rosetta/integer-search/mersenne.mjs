// Lucas–Lehmer through the largest signed 32-bit Mersenne number.
// If a+b would reach the modulus, compute a-(m-b) instead.
export const mersenne = {
  pageid: 950,
  revision: 416693,
  expected: [3, 7, 31, 127, 8191, 131071, 524287, 2147483647],
  js: `let modulus = 3;
console.log(modulus);
for (let exponent = 3; exponent <= 31; exponent++) {
  modulus = modulus * 2 + 1;
  let prime = 1;
  for (let d = 2; d * d <= exponent; d++) {
    if (exponent % d === 0) {
      prime = 0;
    }
  }
  if (prime === 1) {
    let value = 4;
    for (let i = 2; i < exponent; i++) {
      let bits = value;
      let addend = value;
      let total = 0;
      while (bits > 0) {
        const gap = modulus - addend;
        if (bits % 2 === 1) {
          if (total < gap) {
            total += addend;
          } else {
            total -= gap;
          }
        }
        if (addend < gap) {
          addend *= 2;
        } else {
          addend -= gap;
        }
        bits = Math.trunc(bits / 2);
      }
      value = total - 2;
      if (value < 0) {
        value += modulus;
      }
    }
    if (value === 0) {
      console.log(modulus);
    }
  }
}`,
  // Evaluate the square from the highest bit by Horner's rule.
  python: `modulus = 3
print(modulus)
exponent = 3
while exponent <= 31:
    high = modulus + 1
    modulus = modulus + high
    divisor = 3
    prime = 1
    while divisor < exponent:
        residue = exponent % divisor
        if residue == 0:
            prime = 0
        divisor = divisor + 2
    if prime == 1:
        term = 4
        steps = exponent - 2
        while steps > 0:
            total = 0
            place = high
            gap = modulus - term
            while place > 0:
                room = modulus - total
                doubled = total - room
                if total < room:
                    doubled = total + total
                total = doubled
                prefix = term // place
                bit = prefix % 2
                if bit == 1:
                    total = total - gap
                    if total < 0:
                        total = total + modulus
                place = place // 2
            term = total - 2
            if term < 0:
                term = term + modulus
            steps = steps - 1
        if term == 0:
            print(modulus)
    if exponent < 31:
        modulus = modulus * 2
        modulus = modulus + 1
    exponent = exponent + 2`,
};
