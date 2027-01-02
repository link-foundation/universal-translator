// The three decimal strings are exact ratios. Each list ends with a zero
// delimiter, outside the range of an Engel digit. See ../engel.py for the
// inverse mapping and the three longer inputs.
export const engel = {
  pageid: 14393,
  revision: 418652,
  expected: [
    [
      1, 1, 1, 8, 8, 17, 19, 300, 1991, 2768, 4442, 4830, 10560, 37132, 107315,
      244141, 651042, 1953125, 0,
    ],
    [
      1, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 17, 82, 144, 321,
      2289, 9041, 21083, 474060, 887785, 976563, 1953125, 0,
    ],
    [
      1, 3, 5, 5, 16, 18, 78, 102, 120, 144, 260, 968, 18531, 46065, 63005,
      65105, 78125, 0,
    ],
  ].flat(),
  stdoutFormat: 'decimal-lines',
  js: `function expand(numerator, denominator) {
  let rest = numerator;
  while (rest > 0) {
    const digit = Math.trunc((denominator - 1) / rest) + 1;
    console.log(digit);
    rest = digit * rest - denominator;
  }
  console.log(0);
}
expand(314159265358979, 100000000000000);
expand(271828182845904, 100000000000000);
expand(1414213562373095, 1000000000000000);`,
  // In 32-bit programs split the numerator into two limbs. Find the
  // largest multiple strictly below the denominator by doubling and
  // halving, then add the last copy to get the ceiling and the remainder.
  python: `sample = 0
while sample < 3:
    high = 314159265
    low = 358979
    bound = 100000000
    if sample == 1:
        high = 271828182
        low = 845904
    if sample == 2:
        high = 1414213562
        low = 373095
        bound = 1000000000
    more = high + low
    while more > 0:
        upper = high
        lower = low
        weight = 1
        while upper < bound:
            lower = lower * 2
            carry = lower // 1000000
            lower = lower % 1000000
            upper = upper * 2
            upper = upper + carry
            weight = weight * 2
        digit = 1
        whole = 0
        fraction = 0
        while weight > 1:
            weight = weight // 2
            carry = upper % 2
            carry = carry * 1000000
            lower = lower + carry
            lower = lower // 2
            upper = upper // 2
            tail = fraction + lower
            carry = tail // 1000000
            trial = whole + upper
            trial = trial + carry
            if trial < bound:
                digit = digit + weight
                whole = trial
                fraction = tail % 1000000
        print(digit)
        low = low + fraction
        carry = low // 1000000
        low = low % 1000000
        high = high + whole
        high = high + carry
        high = high - bound
        more = high + low
    print(more)
    sample = sample + 1`,
};
