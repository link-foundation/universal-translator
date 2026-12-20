// Compare integer bisection and Newton iteration. Work in millionths
// before taking the square root to obtain thousandths afterwards.
export const rms = {
  pageid: 3839,
  revision: 419878,
  expected: [Math.round(1000 * Math.sqrt(385 / 10))],
  js: `let total = 0;
for (let value = 1; value <= 10; value++) {
  total += value * value;
}
const mean = Math.trunc(total * 1000000 / 10);
let low = 0;
let high = 10000;
while (high - low > 1) {
  const middle = Math.trunc((low + high) / 2);
  if (middle * middle <= mean) {
    low = middle;
  } else {
    high = middle;
  }
}
if (mean - low * low > low) {
  low++;
}
console.log(low);`,
  python: `remaining = 10
scaled = 0
while remaining > 0:
    square = remaining * remaining
    term = square * 100000
    scaled = scaled + term
    remaining = remaining - 1
estimate = 10000
previous = 10001
while estimate < previous:
    previous = estimate
    quotient = scaled // estimate
    total = estimate + quotient
    estimate = total // 2
threshold = previous * 2
threshold = threshold + 1
threshold = threshold * threshold
bound = scaled * 4
if bound > threshold:
    previous = previous + 1
print(previous)`,
};
