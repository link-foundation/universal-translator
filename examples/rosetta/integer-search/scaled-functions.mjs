export const rangeMap = {
  pageid: 6328,
  revision: 420310,
  expected: Array.from({ length: 21 }, (_, i) => 5 * i - 100),
  // All arguments and results are in hundredths. The half-step
  // input grid makes each division exact in the output scale.
  js: `function mapRange(value, lower, upper, start, end) {
  return start + Math.trunc((value - lower) * (end - start) / (upper - lower));
}
for (let point = 0; point <= 1000; point += 50) {
  console.log(mapRange(point, 0, 1000, 0 - 100, 0));
}`,
  // Interpolate with weights proportional to the distance from
  // each opposite endpoint.
  python: `left = 0 - 100
right = 0
point = 0
while point <= 1000:
    distance = 1000 - point
    first = distance * left
    second = point * right
    total = first + second
    mapped = total // 1000
    print(mapped)
    point = point + 50`,
};

const arcs = [
  [10, 10, 120],
  [10, 120, 10],
  [4, 350, 10],
  [2, 0, 180],
  [3, 40, 40],
];
export const arcLength = {
  pageid: 12786,
  revision: 420716,
  expected: [2500, 2500, 1360, 360, 1080],
  // Return length in units of π/180, with inputs in degrees.
  js: `function majorArc(radius, start, end) {
  let angle = (end - start + 360) % 360;
  if (angle < 180) {
    angle = 360 - angle;
  }
  return radius * angle;
}
${arcs.map((row) => `console.log(majorArc(${row.join(', ')}));`).join('\n')}`,
  // Pass each triple through the same calculation. Unrolling the body
  // makes the sign checks constant conditions in strict Ada builds.
  python: `sample = 0
while sample < ${arcs.length}:
${arcs
    .map(
      ([r, a, b], index) => `    if sample == ${index}:
        radius = ${r}
        first = ${a}
        second = ${b}`
    )
    .join('\n')}
    delta = first - second
    if delta < 0:
        delta = second - first
    direct = radius * delta
    full = radius * 360
    other = full - direct
    if other > direct:
        direct = other
    print(direct)
    sample = sample + 1`,
};

export const agm = {
  pageid: 8486,
  revision: 420215,
  expected: [847],
  // Use scale 40,000 so even the product of two ones fits. Obtain
  // 1/√2 as √(1/2), then alternate arithmetic and geometric means.
  js: `function agm(first, second) {
  let a = first;
  let b = second;
  while (a - b > 1) {
    const product = a * b;
    let root = a;
    let estimate = Math.trunc((root + Math.trunc(product / root)) / 2);
    while (estimate < root) {
      root = estimate;
      estimate = Math.trunc((root + Math.trunc(product / root)) / 2);
    }
    a = Math.trunc((a + b) / 2);
    b = root;
  }
  return Math.trunc((a + 20) / 40);
}
let scale = 40000;
let lower = 0;
let upper = scale;
while (upper - lower > 1) {
  const middle = Math.trunc((upper + lower) / 2);
  if (middle * middle <= 800000000) {
    lower = middle;
  } else {
    upper = middle;
  }
}
console.log(agm(scale, lower));`,
  // Use scale 20,000 and round the independently computed roots
  // to nearest after binary digit extraction.
  python: `a = 20000
product = 200000000
remaining = 5
while remaining > 0:
    root = 0
    bit = 16384
    while bit > 0:
        trial = root + bit
        square = trial * trial
        if square <= product:
            root = trial
        bit = bit // 2
    square = root * root
    residual = product - square
    if residual > root:
        root = root + 1
    product = a * root
    total = a + root
    total = total + 1
    a = total // 2
    remaining = remaining - 1
answer = a + 10
answer = answer // 20
print(answer)`,
};
