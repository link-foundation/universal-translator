// The supplied squared side lengths and doubled determinant are
// divisible by 25. Cancel this common factor before multiplication.
export const circumcircle = {
  pageid: 20308,
  revision: 418411,
  expected: [1898, 1627, 1471],
  js: `function circlePart(index, start, middle, end) {
  const a = Math.trunc(start / 10000);
  const b = start % 10000;
  const c = Math.trunc(middle / 10000);
  const d = middle % 10000;
  const e = Math.trunc(end / 10000);
  const f = end % 10000;
  const x = e - a;
  const y = f - b;
  const u = c - a;
  const v = d - b;
  const first = Math.trunc((x * x + y * y) / 25);
  const second = Math.trunc((u * u + v * v) / 25);
  const scale = Math.trunc(2 * (x * v - y * u) / 25);
  const half = Math.trunc(scale / 2);
  const cx = Math.trunc((a * scale + first * v - second * y + half) / scale);
  const cy = Math.trunc((b * scale + second * x - first * u + half) / scale);
  let result = cx;
  if (index === 1) {
    result = cy;
  }
  if (index === 2) {
    const dx = cx - a;
    const dy = cy - b;
    const square = dx * dx + dy * dy;
    result = 0;
    while (result * result + result < square) {
      result++;
    }
  }
  return result;
}
for (let part = 0; part < 3; part++) {
  console.log(circlePart(part, 22830207, 14393024, 33651731));
}`,
  // Translate to the third point, construct the perpendicular bisectors
  // in reverse cyclic order, and bisect to obtain the rounded radius.
  python: `a = 3365
b = 1731
x = 1439 - a
y = 3024 - b
u = 2283 - a
v = 207 - b
one = x * x
two = y * y
length = one + two
first = length // 25
one = u * u
two = v * v
length = one + two
second = length // 25
left = x * v
right = y * u
det = left - right
scale = det * 2
scale = scale // 25
half = scale // 2
left = first * v
right = second * y
num = left - right
base = a * scale
num = num + base
num = num + half
horizontal = num // scale
left = second * x
right = first * u
num = left - right
base = b * scale
num = num + base
num = num + half
vertical = num // scale
print(horizontal)
print(vertical)
dx = horizontal - a
dy = vertical - b
xx = dx * dx
yy = dy * dy
square = xx + yy
low = 0
high = 4000
while low < high:
    sum = low + high
    mid = sum // 2
    test = mid * mid
    test = test + mid
    if test < square:
        low = mid + 1
    if square <= test:
        high = mid
print(low)`,
};
