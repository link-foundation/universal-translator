// Thousandths keep the required decimal inputs exact. The reserved value
// -1000000 represents negative infinity, outside the finite sample range.
export const tropical = {
  pageid: 13784,
  revision: 417694,
  expected: [0, -1, -1000000, 1500, -500, 35000, 13000, 13000],
  js: `function tropicalAdd(left, right) {
  if (left > right) {
    return left;
  }
  return right;
}
function tropicalMul(left, right) {
  if (left === 0 - 1000000 || right === 0 - 1000000) {
    return 0 - 1000000;
  }
  return left + right;
}
function tropicalPower(base, degree) {
  let value = 0;
  for (let i = 0; i < degree; i++) {
    value = tropicalMul(value, base);
  }
  return value;
}
let infinity = 0 - 1000000;
console.log(tropicalMul(2000, 0 - 2000));
console.log(tropicalAdd(0 - 1, infinity));
console.log(tropicalMul(0, infinity));
console.log(tropicalAdd(1500, 0 - 1000));
console.log(tropicalMul(0 - 500, 0));
console.log(tropicalPower(5000, 7));
console.log(tropicalMul(5000, tropicalAdd(8000, 7000)));
console.log(tropicalAdd(tropicalMul(5000, 8000), tropicalMul(5000, 7000)));`,
  // Alternate products and sums for the first five expressions, then
  // use the closed power rule and compute both sides of distributivity.
  python: `infinity = 0 - 1000000
sample = 0
while sample < 5:
    left = 2000
    right = 0 - 2000
    if sample == 1:
        left = 0 - 1
        right = infinity
    if sample == 2:
        left = 0
        right = infinity
    if sample == 3:
        left = 1500
        right = 0 - 1000
    if sample == 4:
        left = 0 - 500
        right = 0
    operation = sample % 2
    value = infinity
    if operation == 0:
        if left != infinity:
            if right != infinity:
                value = left + right
    if operation == 1:
        value = left
        if right > left:
            value = right
    print(value)
    sample = sample + 1
a = 5000
b = 8000
c = 7000
power = a * 7
print(power)
maximum = c
if b > c:
    maximum = b
first = a + maximum
print(first)
second = a + b
other = a + c
if other > second:
    second = other
print(second)`,
};
