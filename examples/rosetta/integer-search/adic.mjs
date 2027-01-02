// Five base-5 digits per number, least significant first as computed.
// The residues of 1/2, 1/3 and 5/6 modulo 3125 are 1563, 1042 and 2605.
function digits(value) {
  return value.toString(5).padStart(5, '0').split('').reverse().map(Number);
}

export const adic = {
  pageid: 13383,
  revision: 414375,
  expected: [...digits(1563), ...digits(1042), ...digits(2605), 5, 6],
  // Starting from the units digit, extend each quotient one digit at a time.
  js: `let sum = 0;
for (let divisor = 2; divisor <= 3; divisor++) {
  let quotient = 0;
  let place = 1;
  for (let index = 0; index < 5; index++) {
    let digit = 0;
    while (quotient * divisor % (place * 5) !== 1) {
      quotient += place;
      digit++;
    }
    console.log(digit);
    place *= 5;
  }
  sum += quotient;
}
let scan = sum;
for (let k = 0; k < 5; k++) {
  console.log(scan % 5);
  scan = Math.trunc(scan / 5);
}
let denominator = 1;
while (sum * denominator % 3125 > 39) {
  denominator++;
}
console.log(sum * denominator % 3125);
console.log(denominator);`,
  // Long division of the rational inputs, then digit addition with carry.
  python: `left = 0
right = 0
divisor = 2
while divisor <= 3:
    remainder = 1
    place = 1
    packed = 0
    while place < 3125:
        digit = 0
        shifted = remainder + 15
        residue = shifted % 5
        while residue != 0:
            digit = digit + 1
            shifted = shifted - divisor
            residue = shifted % 5
        print(digit)
        contribution = digit * place
        packed = packed + contribution
        place = place * 5
        remainder = shifted // 5
        remainder = remainder - 3
    if divisor == 2:
        left = packed
    if divisor == 3:
        right = packed
    divisor = divisor + 1
carry = 0
total = 0
place = 1
while place < 3125:
    a = left % 5
    b = right % 5
    combined = a + b
    combined = combined + carry
    digit = combined % 5
    print(digit)
    carry = combined // 5
    left = left // 5
    right = right // 5
    part = digit * place
    total = total + part
    place = place * 5
numerator = total
denominator = 1
while numerator > 39:
    numerator = numerator + total
    numerator = numerator % 3125
    denominator = denominator + 1
print(numerator)
print(denominator)`,
};
