import { pack } from './packed.mjs';
import { indent } from './primes.mjs';

const matrix = [
  [1, 2, 1],
  [1, 3, 2],
  [0, 1, 2],
];
const augment = (rows) =>
  rows.map((row, i) => [...row, ...[0, 1, 2].map((j) => Number(i === j))]);
const words = augment(matrix).map((row) =>
  pack(
    row.map((n) => n + 10),
    20
  )
);
const transposed = augment(matrix.map((_, i) => matrix.map((row) => row[i])));
const names = ['first', 'second', 'third'];
const bias = pack(Array(6).fill(10), 20);

export const inverse = {
  pageid: 11886,
  revision: 418458,
  expected: [4, -3, 1, -2, 2, -1, 1, -1, 1],
  // Each pivot is one. Six base-20 digits store a complete augmented
  // row, with bias 10 allowing signed entries throughout elimination.
  js: `${names.map((name, i) => `let ${name} = ${words[i]};`).join('\n')}
let scale = 1;
for (let index = 0; index < 3; index++) {
  let pivot = first;
  if (index === 1) {
    pivot = second;
  }
  if (index === 2) {
    pivot = third;
  }
  const centered = pivot - ${bias};
${names
  .map(
    (name, i) => `  if (index !== ${i}) {
    const factor${i} = Math.trunc(${name} / scale) % 20 - 10;
    ${name} -= centered * factor${i};
  }`
  )
  .join('\n')}
  scale *= 20;
}
for (let row = 0; row < 3; row++) {
  let packed = first;
  if (row === 1) {
    packed = second;
  }
  if (row === 2) {
    packed = third;
  }
  let rest = Math.trunc(packed / scale);
  for (let col = 0; col < 3; col++) {
    console.log(rest % 20 - 10);
    rest = Math.trunc(rest / 20);
  }
}`,
  // Reduce the transpose cell by cell. Read the resulting inverse
  // column by column to recover the inverse of the original matrix.
  python: `${names
    .map(
      (name, i) =>
        `${name} = ${pack(
          transposed[i].map((n) => n + 10),
          20
        )}`
    )
    .join('\n')}
index = 0
scale = 1
while index < 3:
${indent(
  names
    .map(
      (name, i) => `if index == ${i}:
    pivot = ${name}`
    )
    .join('\n')
)}
    row = 0
    while row < 3:
        if row != index:
${indent(
  names
    .map(
      (name, i) => `if row == ${i}:
    current = ${name}`
    )
    .join('\n'),
  3
)}
            shifted = current // scale
            factor = shifted % 20
            factor = factor - 10
            rest = pivot
            column = 0
            place = 1
            result = 0
            while column < 6:
                digit = rest % 20
                digit = digit - 10
                change = factor * digit
                cell = current % 20
                cell = cell - change
                value = place * cell
                result = result + value
                rest = rest // 20
                current = current // 20
                place = place * 20
                column = column + 1
${indent(
  names
    .map(
      (name, i) => `if row == ${i}:
    ${name} = result`
    )
    .join('\n'),
  3
)}
        row = row + 1
    scale = scale * 20
    index = index + 1
column = 0
while column < 3:
${indent(
  names
    .map(
      (name) => `shifted = ${name} // scale
value = shifted % 20
value = value - 10
print(value)`
    )
    .join('\n')
)}
    scale = scale * 20
    column = column + 1`,
};
