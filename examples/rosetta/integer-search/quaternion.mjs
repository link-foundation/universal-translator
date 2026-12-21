export const quaternion = {
  pageid: 5397,
  revision: 419847,
  expected: [
    5477, -1, -2, -3, -4, 1, -2, -3, -4, 8, 2, 3, 4, 5, 7, 9, 11, 7, 14, 21, 28,
    -56, 16, 24, 26, -56, 18, 20, 28,
  ],
  js: `function normSquared(a, b, c, d) {
  return a * a + b * b + c * c + d * d;
}
function negative(x) {
  return 0 - x;
}
function plus(a, b) {
  return a + b;
}
function scale(a, b) {
  return a * b;
}
function pair(a, b, c, d) {
  return a * b + c * d;
}
function cross(a, b, c, d) {
  return a * b - c * d;
}
const square = normSquared(1, 2, 3, 4);
let root = 1;
let upper = 10000;
while (root + 1 < upper) {
  const mid = Math.trunc((root + upper) / 2);
  if (mid * mid <= 1000000 * square) {
    root = mid;
  }
  if (mid * mid > 1000000 * square) {
    upper = mid;
  }
}
console.log(root);
for (let x = 1; x <= 4; x++) {
  console.log(negative(x));
}
console.log(1);
for (let y = 2; y <= 4; y++) {
  console.log(negative(y));
}
console.log(plus(1, 7));
console.log(2);
console.log(3);
console.log(4);
for (let i = 2; i <= 5; i++) {
  const other = i + 1;
  console.log(plus(i, other));
}
for (let j = 1; j <= 4; j++) {
  console.log(scale(7, j));
}
for (let order = 0; order < 2; order++) {
  const a = 2 + order;
  const b = a + 1;
  const c = a + 2;
  const d = a + 3;
  const e = 3 - order;
  const f = e + 1;
  const g = e + 2;
  const h = e + 3;
  console.log(cross(a, e, b, f) - pair(c, g, d, h));
  console.log(pair(a, f, b, e) + cross(c, h, d, g));
  console.log(pair(a, g, c, e) + cross(d, f, b, h));
  console.log(pair(a, h, d, e) + cross(b, g, c, f));
}`,
  python: `index = 1
square = 0
while index <= 4:
    term = index * index
    square = square + term
    index = index + 1
target = square * 1000000
root = 10000
next = 6000
while next < root:
    root = next
    quotient = target // root
    total = root + quotient
    next = total // 2
print(root)
op = 0
while op < 5:
    x = 1
    while x <= 4:
        value = 0 - x
        if op == 1:
            if x == 1:
                value = x
        if op == 2:
            value = x
            if x == 1:
                value = x + 7
        if op == 3:
            twice = x * 2
            value = twice + 3
        if op == 4:
            value = x * 7
        print(value)
        x = x + 1
    op = op + 1
order = 0
while order < 2:
    a = 2 + order
    b = 3 - order
    real = a * b
    axis = 1
    while axis <= 3:
        u = a + axis
        v = b + axis
        product = u * v
        real = real - product
        axis = axis + 1
    print(real)
    axis = 1
    while axis <= 3:
        u = a + axis
        v = b + axis
        left = a * v
        right = b * u
        sum = left + right
        turn = axis % 3
        j = turn + 1
        turn = j % 3
        k = turn + 1
        difference = k - j
        offset = a - b
        area = difference * offset
        imaginary = sum + area
        print(imaginary)
        axis = axis + 1
    order = order + 1`,
};
