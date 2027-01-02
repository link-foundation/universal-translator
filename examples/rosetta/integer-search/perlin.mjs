import { rows, endrow } from './text-rows.mjs';

// The point (3 + 7/50, 42, 7) lies on a cube edge. The other six corners
// have zero weight. These are the only six permutation entries read by
// p[p[p[X] + Y] + Z] for X in {3,4}, from the task's Java implementation.
const entries = [
  [3, 91],
  [4, 90],
  [130, 226],
  [131, 250],
  [132, 124],
  [133, 123],
];

export const perlin = {
  pageid: 9983,
  revision: 419355,
  expected: rows('0.136919958784'),
  js: `function permutation(index) {
  let value = 0;
${entries.map(([i, n]) => `  if (index === ${i}) { value = ${n}; }`).join('\n')}
  return value;
}
function gradient(x, y, z, displacement) {
  let hash = permutation(permutation(permutation(x) + y) + z) % 16;
  let value = 0;
  if (hash < 8) {
    value = displacement;
    if (hash % 2 === 1) {
      value = 0 - value;
    }
  }
  if (hash === 12) {
    value = displacement;
  }
  if (hash === 14) {
    value = 0 - displacement;
  }
  return value;
}
let numerator = 7;
let denominator = 50;
let left = gradient(3, 42, 7, numerator);
let right = gradient(4, 42, 7, numerator - denominator);
let cube = numerator * numerator * numerator;
let square = denominator * denominator;
let fade = cube * (numerator * (6 * numerator - 15 * denominator) + 10 * square);
let scale = square * square * denominator;
let result = left * (scale - fade) + right * fade;
let lower = result % 1000000 * 64;
let upper = Math.trunc(result / 1000000) * 64 + Math.trunc(lower / 1000000);
console.log(48);
console.log(46);
for (let half = 0; half < 2; half++) {
  let digits = upper;
  if (half === 1) {
    digits = lower % 1000000;
  }
  let place = 100000;
  while (place > 0) {
    console.log(48 + Math.trunc(digits / place) % 10);
    place = Math.trunc(place / 10);
  }
}
console.log(${endrow});`,
  // Sum gradient * fade(1 - distance) at the two contributing corners.
  // 50^6 * 64 = 10^12. Split before multiplying to stay in 32 bits.
  python: `total = 0
corner = 3
while corner <= 4:
    key = corner
    axis = 0
    while axis < 3:
        hashed = 0
${entries.map(([i, n]) => `        if key == ${i}:\n            hashed = ${n}`).join('\n')}
        key = hashed
        if axis == 0:
            key = key + 42
        if axis == 1:
            key = key + 7
        axis = axis + 1
    code = key % 16
    distance = 7
    if corner == 4:
        distance = 43
    delta = distance
    if corner == 4:
        delta = 0 - distance
    slope = 0
    if code < 8:
        parity = code % 2
        slope = 1
        if parity == 1:
            slope = 0 - 1
    if code == 12:
        slope = 1
    if code == 14:
        slope = 0 - 1
    t = 50 - distance
    factor = t * 6
    factor = factor - 750
    factor = factor * t
    factor = factor + 25000
    power = t * t
    power = power * t
    weight = power * factor
    gradient = slope * delta
    term = gradient * weight
    total = total + term
    corner = corner + 1
zero = 48
point = 46
print(zero)
print(point)
digits = 0
top = 0
bottom = 0
shift = 1
count = 0
while count < 12:
    unit = total % 10
    total = total // 10
    digit = unit * 64
    digit = digit + digits
    carry = digit // 10
    unit = digit % 10
    digits = carry
    term = shift * unit
    if count < 6:
        bottom = bottom + term
    if count > 5:
        top = top + term
    shift = shift * 10
    if count == 5:
        shift = 1
    count = count + 1
part = 0
while part < 2:
    value = top
    if part == 1:
        value = bottom
    scale = 100000
    while scale > 0:
        digit = value // scale
        value = value % scale
        code = digit + 48
        print(code)
        scale = scale // 10
    part = part + 1
marker = ${endrow}
print(marker)`,
};
