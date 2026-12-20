import { pack } from './packed.mjs';
import { indent } from './primes.mjs';
const matrix = [
  [1, 2, -1, -4],
  [2, 3, -1, -11],
  [-2, 0, -3, 22],
];
const names = ['first', 'second', 'third'];
const word = (row) =>
  pack(
    row.map((n) => n + 32),
    64
  );
const bias = word([0, 0, 0, 0]);
export const rref = {
  pageid: 1645,
  revision: 418336,
  expected: [1, 0, 0, -8, 0, 1, 0, 1, 0, 0, 1, -2],
  // Normalize each unit pivot and eliminate its column in both
  // directions. Base 64 accommodates every intermediate entry.
  js: `${names.map((name, i) => `let ${name} = ${word(matrix[i])};`).join('\n')}
let scale = 1;
for (let index = 0; index < 3; index++) {
  let selected = first;
  if (index === 1) {
    selected = second;
  }
  if (index === 2) {
    selected = third;
  }
  const pivot = Math.trunc(selected / scale) % 64 - 32;
  const row = Math.trunc((selected - ${bias}) / pivot);
${names
  .map(
    (name, i) => `  if (index === ${i}) {
    ${name} = row + ${bias};
  } else {
    ${name} -= row * (Math.trunc(${name} / scale) % 64 - 32);
  }`
  )
  .join('\n')}
  scale *= 64;
}
${names
  .map(
    (name, i) => `for (let col${i} = 0; col${i} < 4; col${i}++) {
  console.log(${name} % 64 - 32);
  ${name} = Math.trunc(${name} / 64);
}`
  )
  .join('\n')}`,
  // Forward elimination followed by back substitution, representing
  // rows by their signed values between reads of individual cells.
  python: `${names.map((name, i) => `${name} = ${word(matrix[i])} - ${bias}`).join('\n')}
a = second + ${bias}
a = a % 64
a = a - 32
term = first * a
second = second - term
b = third + ${bias}
b = b % 64
b = b - 32
term = first * b
third = third - term
second = 0 - second
c = third + ${bias}
c = c // 64
c = c % 64
c = c - 32
term = second * c
third = third - term
third = 0 - third
${[
  ['second', 'third', 4096],
  ['first', 'third', 4096],
  ['first', 'second', 64],
]
  .map(
    ([target, source, place]) => `value = ${target} + ${bias}
value = value // ${place}
value = value % 64
value = value - 32
term = value * ${source}
${target} = ${target} - term`
  )
  .join('\n')}
index = 0
while index < 3:
${indent(
  names
    .map(
      (name, i) => `if index == ${i}:
    row = ${name} + ${bias}`
    )
    .join('\n')
)}
    remaining = 4
    while remaining > 0:
        entry = row % 64
        entry = entry - 32
        print(entry)
        row = row // 64
        remaining = remaining - 1
    index = index + 1`,
};
