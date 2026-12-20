// Count each prime once for every power that divides n.
import assert from 'node:assert/strict';
import { rhonda } from '../../examples/rosetta/priority/rhonda.mjs';

const limit = 250_000;
const rows = [];
const sums = new Uint32Array(limit + 1);
for (let p = 2; p <= limit; p++) {
  if (!sums[p]) {
    for (let power = p; power <= limit; power *= p) {
      for (let n = power; n <= limit; n += power) {
        sums[n] += p;
      }
    }
  }
}

for (let b = 4; b <= 36; b++) {
  if (
    !Array.from({ length: b - 2 }, (_, k) => k + 2).some((d) => b % d === 0)
  ) {
    continue;
  }
  const matches = [];
  for (let n = b; matches.length < 10 && n <= limit; n++) {
    let product = 1;
    for (const ch of n.toString(b)) {
      product *= Number.parseInt(ch, b);
    }
    if (product === b * sums[n]) {
      matches.push(n);
    }
  }
  assert.equal(matches.length, 10);
  rows.push([b, ...matches].join(' '));
}
assert.deepEqual(rows, rhonda.expected);
console.log(rows.join('\n'));
