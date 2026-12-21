// Check page 18669 by classifying each candidate from its smallest
// prime factor. The four programs enumerate pairs of primes instead.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const limit = 9000000;
const factor = new Uint16Array(limit);
for (let p = 2; p * p < limit; p++) {
  if (factor[p]) {
    continue;
  }
  for (let n = p * p; n < limit; n += p) {
    if (!factor[n]) {
      factor[n] = p;
    }
  }
}
const values = [];
const digits = new Array(10).fill(0);
let count = 0;
for (let n = 2; n < limit && count < 400000; n++) {
  const p = factor[n];
  if (p % 4 !== 3) {
    continue;
  }
  const q = n / p;
  if (q === p || factor[q] || q % 4 !== 3) {
    continue;
  }
  digits[n % 10]++;
  count++;
  if (count <= 50 || count === 26828 || count % 100000 === 0) {
    values.push(n);
  }
}
assert.equal(count, 400000);
const percentages = [1, 3, 7, 9].map((d) =>
  ((100 * digits[d]) / count).toFixed(3)
);
const row = [...values, ...percentages].join(' ');
console.log(digits, row);
if (process.argv.includes('--check')) {
  const fixture = JSON.parse(
    readFileSync(
      new URL('../../examples/rosetta/18669.json', import.meta.url),
      'utf8'
    )
  );
  assert.equal(fixture.runs[0].stdout, `${row}\n`);
}
