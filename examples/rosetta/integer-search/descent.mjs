// Track b = -y, so the two positive terms in the objective are
// (1-x)² exp(-b²) and b(2-b) exp(-2x²), with the latter subtracted.
const x = 0.10762684355;
const y = -1.22325966384;
const value =
  (x - 1) ** 2 * Math.exp(-y * y) + y * (y + 2) * Math.exp(-2 * x * x);

export const descent = {
  pageid: 12427,
  revision: 420834,
  expected: [x, y, value].map((n) => Math.round(n * 100)),
  js: `let x = 1000;
let b = 10000;
let score = 0;
for (let step = 0; step < 20; step++) {
  let first = 0;
  let second = 0;
  for (let side = 0; side < 2; side++) {
    let exponent = Math.trunc(b * b / 10000);
    if (side === 1) {
      exponent = Math.trunc(2 * x * x / 10000);
    }
    let sign = 1;
    let term = 10000;
    let sum = term;
    for (let k = 1; k <= 12; k++) {
      sign = 0 - sign;
      term = Math.trunc(term * exponent / (10000 * k));
      sum += sign * term;
    }
    first = second;
    second = sum;
  }
  const u = 10000 - x;
  const left = Math.trunc(u * u / 10000);
  const right = Math.trunc(b * (20000 - b) / 10000);
  const a = Math.trunc(left * first / 10000);
  const c = Math.trunc(right * second / 10000);
  score = a - c;
  const dx = 2 * u * first - 4 * x * c;
  const db = 2 * b * a - 2 * (b - 10000) * second;
  if (step < 19) {
    x += Math.trunc(dx / 50000);
    b += Math.trunc(db / 50000);
  }
}
console.log(Math.trunc((x + 50) / 100));
console.log(0 - Math.trunc((b + 50) / 100));
console.log(0 - Math.trunc((50 - score) / 100));`,
  python: `x = 1000
b = 10000
loss = 0
steps = 0
while steps < 24:
    eb = 0
    ex = 0
    phase = 0
    while phase < 2:
        square = b * b
        if phase == 1:
            half = x * x
            square = half * 2
        t = square // 10000
        term = 10000
        series = term
        level = 10000
        while term > 0:
            numerator = term * t
            term = numerator // level
            series = series + term
            level = level + 10000
        eb = ex
        ex = 100000000 // series
        phase = phase + 1
    gap = 10000 - x
    product = gap * eb
    partial = product // 10000
    area = partial * gap
    left = area // 10000
    factor = 20000 - b
    product = factor * ex
    partial = product // 10000
    area = partial * b
    right = area // 10000
    loss = right - left
    if steps < 23:
        gain = eb * gap
        velocity = x * right
        cost = velocity * 2
        balance = gain - cost
        shifted = balance + 250000000
        offset = shifted // 25000
        delta = offset - 10000
        x = x + delta
        gain = b * left
        diff = b - 10000
        cost = diff * ex
        balance = gain - cost
        shifted = balance + 250000000
        offset = shifted // 25000
        delta = offset - 10000
        b = b + delta
    steps = steps + 1
a = x + 50
x = a // 100
a = b + 50
b = a // 100
y = 0 - b
a = loss + 50
loss = a // 100
loss = 0 - loss
print(x)
print(y)
print(loss)`,
};
