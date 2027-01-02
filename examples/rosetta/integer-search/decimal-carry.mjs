// Digits stream from the least significant end. Each sample consists
// of copies of 012345679 at exponent 63, 54, ... , -189. Report the
// resulting significant digit, its exponent, and how many lower decimal
// positions were removed. Emit any nonzero lower cells before that triple.
export const decimalCarry = {
  pageid: 7978,
  revision: 420926,
  expected: Array.from({ length: 29 }, (_, i) => [1, 72, 9 * (i + 1)]).flat(),
  js: `function column(digit, copies, carry, radix) {
  let total = digit * copies + carry;
  let unit = total % radix;
  if (unit !== 0) {
    console.log(unit);
  }
  return Math.trunc(total / radix);
}
let exponent = 63;
for (let blocks = 1; blocks <= 29; blocks++) {
  let carry = 1;
  let places = 0;
  for (let block = 0; block < blocks; block++) {
    let digits = 12345679;
    for (let i = 0; i < 9; i++) {
      carry = column(digits % 10, 81, carry, 10);
      digits = Math.trunc(digits / 10);
      places++;
    }
  }
  console.log(carry);
  console.log(exponent + places);
  console.log(places);
  exponent -= 9;
}`,
  // Add repeated blocks in base 1000. Keep the incoming addend and
  // the carry distinct. No single integer contains the full mantissa.
  python: `radix = 1000
width = 3
exponent = 63
cells = 3
while cells <= 87:
    carry = 0
    addend = 1
    mantissa = 0
    count = 0
    power = exponent
    while count < cells:
        part = count % 3
        if part == 0:
            mantissa = 12345679
        digit = mantissa % radix
        mantissa = mantissa // radix
        product = digit * 81
        total = product + addend
        total = total + carry
        unit = total % radix
        if unit != 0:
            print(unit)
        carry = total // radix
        addend = 0
        power = power + width
        count = count + 1
    print(carry)
    print(power)
    positions = power - exponent
    print(positions)
    exponent = exponent - 9
    cells = cells + 3`,
};
