// Check the simulation fixtures independently, using BigInt arithmetic,
// the last accepted replacement, and an explicit table of dice pairs.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const prime = 2147483647n;
const step = (x) => (48271n * x) % prime;
const trials = 1_000_000;

function sample(size, repeats, initial) {
  let state = BigInt(initial);
  const hits = Array(size).fill(0);
  for (let t = 0; t < repeats; t++) {
    state = (state * 16807n) % prime;
    let draw = state;
    const replacements = [0];
    for (let j = 1; j < size; j++) {
      draw = step(draw);
      if (Number(draw) / Number(prime) < 1 / (j + 1)) {
        replacements.push(j);
      }
    }
    hits[replacements.at(-1)]++;
  }
  return hits;
}

const pairs = [
  [1, 2, 3, 4, 5],
  [6, 7, 1, 2, 3],
  [4, 5, 6, 7, 1],
  [2, 3, 4, 5, 6],
  [7, 0, 0, 0, 0],
];
assert.deepEqual(
  Array.from(
    { length: 8 },
    (_, i) => pairs.flat().filter((x) => x === i).length
  ),
  [4, 3, 3, 3, 3, 3, 3, 3]
);

function distribution(faces, initial, draws, delta) {
  let state = BigInt(initial);
  const roll = () => {
    do {
      state = step(state);
    } while (state === prime - 1n);
    return Number(state % 5n);
  };
  const hits = Array(faces).fill(0);
  while (draws > 0) {
    const face = faces === 5 ? roll() + 1 : pairs[roll()][roll()];
    if (face !== 0) {
      hits[face - 1]++;
      draws--;
    }
  }
  const spread = Math.max(...hits) - Math.min(...hits);
  return [...hits, spread <= delta ? 'ok' : 'error'];
}

const tasks = {
  2501: [distribution(7, 42, trials, 3000)],
  2502: [
    distribution(7, 1, 10000, 160),
    distribution(7, 1, 10000, 0),
    distribution(5, 42, 10000, 200),
    distribution(5, 247665088, 2, 1),
  ],
  7760: [sample(1, 9, 1), sample(3, 50, 73), sample(10, trials, 42)],
};
for (const [page, rows] of Object.entries(tasks)) {
  const values = rows.map((row) => row.join(' '));
  console.log(page, values);
  if (!process.argv.includes('--print')) {
    const file = new URL(
      `../../examples/rosetta/${page}.json`,
      import.meta.url
    );
    const { runs } = JSON.parse(readFileSync(file, 'utf8'));
    assert.equal(runs[0].stdout, `${values.join('\n')}\n`);
  }
}
