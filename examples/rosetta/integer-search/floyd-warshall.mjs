import { pack } from './packed.mjs';
import { indent } from './primes.mjs';

const inf = Infinity;
const graph = [
  [0, inf, -2, inf],
  [4, 0, 3, inf],
  [inf, inf, 0, 2],
  [inf, -1, inf, 0],
];
const distances = [
  [0, -1, -2, 0],
  [4, 0, 2, 4],
  [5, 1, 0, 2],
  [3, -1, 1, 0],
];
const names = ['first', 'second', 'third', 'fourth'];
const word = (line) =>
  pack(
    line.map((n) => (n === inf ? 31 : n + 8)),
    32
  );
const read = (index, variable) =>
  names
    .map(
      (name, i) => `if ${index} == ${i}:
    ${variable} = ${name}`
    )
    .join('\n');

export const floyd = {
  pageid: 10831,
  revision: 418337,
  expected: distances.flatMap((row, i) =>
    row.flatMap((d, j) => (i === j ? [] : [i + 1, j + 1, d]))
  ),
  // Relax one row at a time via the pivot row. Encoded finite
  // distances are offset by eight and 31 is reserved for infinity.
  js: `${names.map((name, i) => `let ${name} = ${word(graph[i])};`).join('\n')}
let scale = 1;
for (let k = 0; k < 4; k++) {
  let pivot = first;
${names
  .slice(1)
  .map(
    (name, i) => `  if (k === ${i + 1}) {
    pivot = ${name};
  }`
  )
  .join('\n')}
  for (let i = 0; i < 4; i++) {
    let row = first;
${names
  .slice(1)
  .map(
    (name, i) => `    if (i === ${i + 1}) {
      row = ${name};
    }`
  )
  .join('\n')}
    const left = Math.trunc(row / scale) % 32;
    if (left < 31) {
      let place = 1;
      for (let j = 0; j < 4; j++) {
        const right = Math.trunc(pivot / place) % 32;
        const old = Math.trunc(row / place) % 32;
        const candidate = left + right - 8;
        if (right < 31 && candidate < old) {
          row += (candidate - old) * place;
        }
        place *= 32;
      }
    }
${names
  .map(
    (name, i) => `    if (i === ${i}) {
      ${name} = row;
    }`
  )
  .join('\n')}
  }
  scale *= 32;
}
for (let source = 1; source <= 4; source++) {
  let rest = first;
${names
  .slice(1)
  .map(
    (name, i) => `  if (source === ${i + 2}) {
    rest = ${name};
  }`
  )
  .join('\n')}
  for (let target = 1; target <= 4; target++) {
    if (source !== target) {
      console.log(source);
      console.log(target);
      console.log(rest % 32 - 8);
    }
    rest = Math.trunc(rest / 32);
  }
}`,
  // Traverse columns instead, rebuilding each column high digit first.
  python: `${names.map((name, i) => `${name} = ${word(graph.map((row) => row[i]))}`).join('\n')}
k = 3
scale = 32768
while scale > 0:
${indent(read('k', 'pivot'))}
    j = 0
    while j < 4:
${indent(read('j', 'column'), 2)}
        end = column // scale
        end = end % 32
        place = 32768
        result = 0
        while place > 0:
            start = pivot // place
            start = start % 32
            value = column // place
            value = value % 32
            if end < 31:
                if start < 31:
                    cost = start + end
                    cost = cost - 8
                    if cost < value:
                        value = cost
            result = result * 32
            result = result + value
            place = place // 32
${indent(
  names
    .map(
      (name, i) => `if j == ${i}:
    ${name} = result`
    )
    .join('\n'),
  2
)}
        j = j + 1
    k = k - 1
    scale = scale // 32
source = 1
while source <= 4:
    j = 0
    while j < 4:
        target = j + 1
        if source != target:
${indent(read('j', 'column'), 3)}
            value = column % 32
            value = value - 8
            print(source)
            print(target)
            print(value)
        j = j + 1
${indent(names.map((name) => `${name} = ${name} // 32`).join('\n'))}
    source = source + 1`,
};
