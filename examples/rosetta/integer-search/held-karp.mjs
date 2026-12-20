// Distances are directed. A path's low three digits record its
// interior cities in order, breaking ties lexicographically.
const costs = [
  [0, 10, 15, 20],
  [5, 0, 9, 10],
  [6, 13, 0, 12],
  [8, 8, 9, 0],
];
const cities = [1, 2, 3];
const label = (i) => 'oabc'[i];
const others = (i) => cities.filter((j) => j !== i);
const edge = (i, j, rank) => costs[i][j] * 1000 + rank;
const cost = (path) =>
  path.slice(1).reduce((sum, j, i) => sum + costs[path[i]][j], 0);
const tours = cities.flatMap((i) =>
  others(i).map((j) => [0, i, j, 6 - i - j, 0])
);
const best = tours.sort((a, b) => cost(a) - cost(b))[0];

// For this four-city instance each DP state up to size three
// has just one predecessor. At size four, minimize over both choices.
const pairs = cities.flatMap((i) => others(i).map((j) => [i, j]));
export const heldKarp = {
  pageid: 21137,
  revision: 420963,
  expected: [cost(best), ...best],
  // Forward subset costs, indexed by final city.
  js: `${cities.map((i) => `const ${label(i)} = ${edge(0, i, i * 100)};`).join('\n')}
${pairs.map(([i, j]) => `const ${label(i)}${label(j)} = ${label(i)} + ${edge(i, j, j * 10)};`).join('\n')}
let best = 1000000;
${cities
  .map((k) => {
    const [i, j] = others(k);
    const name = `end${label(k)}`;
    return `let ${name} = ${label(i)}${label(j)} + ${edge(j, k, k)};
const via${label(k)} = ${label(j)}${label(i)} + ${edge(i, k, k)};
if (via${label(k)} < ${name}) {
  ${name} = via${label(k)};
}
${name} += ${edge(k, 0, 0)};
if (${name} < best) {
  best = ${name};
}`;
  })
  .join('\n')}
console.log(Math.trunc(best / 1000));
console.log(0);
console.log(Math.trunc(best / 100) % 10);
console.log(Math.trunc(best / 10) % 10);
console.log(best % 10);
console.log(0);`,
  // Work back from the origin. States store the minimum cost of
  // returning there given the first city and the remaining subset.
  python: `${cities.map((i) => `${label(i)} = ${edge(i, 0, i)}`).join('\n')}
${pairs.map(([i, j]) => `${label(i)}${label(j)} = ${label(j)} + ${edge(i, j, i * 10)}`).join('\n')}
best = 1000000
${cities
  .map((k) => {
    const [i, j] = others(k);
    return `first = ${label(i)}${label(j)} + ${edge(k, i, k * 100)}
second = ${label(j)}${label(i)} + ${edge(k, j, k * 100)}
if second < first:
    first = second
total = first + ${edge(0, k, 0)}
if total < best:
    best = total`;
  })
  .join('\n')}
result = best // 1000
print(result)
city = 0
print(city)
divisor = 100
while divisor > 0:
    digit = best // divisor
    digit = digit % 10
    print(digit)
    divisor = divisor // 10
print(city)`,
};
