// P5 = x(63x⁴-70x²+15)/8. Pair opposite nodes to cancel
// odd terms before summation. The interval contributes a factor of three.
const nodes = [0];
const weights = [128 / 225];
for (const s of [-1, 1]) {
  const root = Math.sqrt((35 + s * 2 * Math.sqrt(70)) / 63);
  nodes.push(-root, root);
  const weight = (322 - s * 13 * Math.sqrt(70)) / 900;
  weights.push(weight, weight);
}
const estimate = nodes.reduce(
  (sum, node, i) => sum + 3 * weights[i] * Math.exp(3 * node),
  0
);
export const quadratureFive = {
  pageid: 7186,
  revision: 414365,
  expected: [
    ...nodes.flatMap((x, i) => [
      Math.round(x * 10000),
      Math.round(weights[i] * 10000),
    ]),
    Math.round(estimate * 100),
  ],
  js: `let total = 0;
const center = Math.trunc((1280000 + 112) / 225);
console.log(total);
console.log(center);
total = center * 10000;
for (let branch = 0; branch < 2; branch++) {
 const sign = 2 * branch - 1;
 const square = Math.trunc((350000 + sign * 167332) * 1000 / 63) * 10;
 let low = 0;
 let high = 10000;
 while (high - low > 1) {
  const mid = Math.trunc((low + high) / 2);
  if (mid * mid <= square) { low = mid; }
  if (mid * mid > square) { high = mid; }
 }
 if (square > low * high) { low++; }
 const weight = Math.trunc((3220000 - sign * 13 * 83666 + 450) / 900);
 console.log(0 - low);
 console.log(weight);
 console.log(low);
 console.log(weight);
 let term = 10000;
 let sum = term;
 for (let k = 1; k <= 16; k++) {
  term = Math.trunc((term * low * 3 + 5000 * k) / (10000 * k));
  if (k % 2 === 0) { sum += term; }
 }
 total += 2 * weight * sum;
}
console.log(Math.trunc((3 * total + 500000) / 1000000));`,
  python: `zero = 0
weight = 1280112 // 225
print(zero)
print(weight)
total = weight * 10000
sign = 0 - 1
while sign < 2:
    shift = sign * 23904
    factor = 50000 + shift
    target = factor * 10000
    square = target // 9
    x = 10000
    step = 0
    while step < 6:
        quotient = square // x
        pair = x + quotient
        x = pair // 2
        step = step + 1
    product = x * x
    threshold = product + x
    if square > threshold:
        x = x + 1
    negative = 0 - x
    change = sign * 1087658
    numerator = 3220450 - change
    weight = numerator // 900
    print(negative)
    print(weight)
    print(x)
    print(weight)
    argument = x * 3
    term = 10000
    positive = term
    negative = term
    flip = 1
    level = 10000
    while term > 0:
        product = term * argument
        half = level // 2
        numerator = product + half
        term = numerator // level
        positive = positive + term
        flip = 0 - flip
        change = flip * term
        negative = negative + change
        level = level + 10000
    pair = positive + negative
    area = pair * weight
    total = total + area
    sign = sign + 2
scaled = total * 3
rounded = scaled + 500000
result = rounded // 1000000
print(result)`,
};
