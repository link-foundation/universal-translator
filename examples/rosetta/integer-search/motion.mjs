// Small-angle pendulum with g/L=1 and timestep 0.1. The centered
// difference of the displacement is -x/100, rounded to the closest unit.
function oscillation() {
  const values = [20000, 19900];
  while (values.length < 63) {
    values.push(Math.round((199 * values.at(-1)) / 100) - values.at(-2));
  }
  return values;
}
export const pendulum = {
  pageid: 2491,
  revision: 420344,
  plot: { kind: 'pendulum' },
  expected: oscillation(),
  js: `let previous = 19900;
let x = 20000;
for (let frame = 0; frame < 63; frame++) {
  console.log(x);
  const next = Math.trunc((199 * x + 5000050) / 100) - 50000 - previous;
  previous = x;
  x = next;
}`,
  python: `x = 20000
velocity = 100
frame = 0
while frame < 63:
    print(x)
    shifted = x + 50049
    correction = shifted // 100
    acceleration = 500 - correction
    velocity = velocity + acceleration
    x = x + velocity
    frame = frame + 1`,
};

export const vibratingRectangles = {
  pageid: 12012,
  revision: 414574,
  plot: { kind: 'rectangles' },
  expected: Array.from({ length: 24 }, (_, i) => [
    4 * (24 - i),
    3 * (24 - i),
    i * 80,
  ]).flat(),
  js: `for (let ring = 24; ring > 0; ring--) {
  console.log(4 * ring);
  console.log(3 * ring);
  console.log(80 * (24 - ring));
}`,
  python: `width = 96
height = 72
delay = 0
while width > 0:
    print(width)
    print(height)
    print(delay)
    width = width - 4
    height = height - 3
    delay = delay + 80`,
};
