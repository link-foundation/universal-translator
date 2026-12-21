// Decimal units of 10^-5. All nonzero partial sums are five digits
// before the decimal point, so one ulp in the sum is 10,000 units.
export const compensated = {
  pageid: 10459,
  revision: 420841,
  expected: [100058, 100059],
  js: `function accumulate(mode) {
  let total = 0;
  let error = 0;
  for (let index = 0; index < 3; index++) {
    let item = 1000000000;
    if (index === 1) { item = 314159; }
    if (index === 2) { item = 271828; }
    let corrected = item - error;
    let next = Math.trunc((total + corrected + 5000) / 10000) * 10000;
    if (mode === 1) { error = next - total - corrected; }
    total = next;
  }
  return Math.trunc(total / 10000);
}
for (let mode = 0; mode <= 1; mode++) {
  let value = accumulate(mode);
  console.log(value);
}`,
  python: `simple = 100000
accurate = simple
carry = 0
index = 1
while index <= 2:
    x = 314159
    if index == 2:
        x = 271828
    rounded = x + 5000
    simplepart = rounded // 10000
    simple = simple + simplepart
    adjusted = x + carry
    units = adjusted // 10000
    tail = adjusted % 10000
    if tail > 4999:
        units = units + 1
    paid = units * 10000
    carry = adjusted - paid
    accurate = accurate + units
    index = index + 1
print(simple)
print(accurate)`,
};
