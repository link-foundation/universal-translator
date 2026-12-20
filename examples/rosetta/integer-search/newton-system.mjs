// Newton's method on x² + y² = 25 and x - y = 1. Both solvers
// stop at a fixed point on the grid, with an iteration cap.
export const newtonSystem = {
  pageid: 11887,
  revision: 420857,
  expected: [4000, 3000],
  js: `let x = 6000;
let y = 2000;
let steps = 0;
while (steps < 12) {
  const diagonal = 2 * x + 2 * y;
  const rhs = 25000000 + x * x + y * y;
  const next = Math.trunc((rhs + 2000 * y + x + y) / diagonal);
  if (next === x) {
    if (x - y === 1000) {
      steps = 12;
    }
  }
  x = next;
  y = next - 1000;
  steps++;
}
console.log(x);
console.log(y);`,
  python: `total = 8000
difference = 4000
steps = 0
while steps < 12:
    square = total * total
    tail = difference * difference
    sum = square + tail
    term = difference * 2000
    rest = sum - term
    base = 50000000 + rest
    right = total * 2000
    numerator = base - right
    rounding = total * 2
    adjusted = numerator + rounding
    denominator = total * 4
    next = adjusted // denominator
    twice = next * 2
    candidate = twice + 1000
    if candidate == total:
        if difference == 1000:
            steps = 12
    total = candidate
    difference = 1000
    steps = steps + 1
pair = total + difference
x = pair // 2
y = x - difference
print(x)
print(y)`,
};
