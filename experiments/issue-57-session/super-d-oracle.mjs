// Independent big-integer check of the first ten hits for each required digit.
import assert from 'node:assert/strict';
import { superDigits } from '../../examples/rosetta/priority/super-digits.mjs';

for (let d = 2; d <= 6; d++) {
  const pattern = String(d).repeat(d);
  const hits = [];
  for (let n = 1n; n <= 2000000n && hits.length < 10; n++) {
    if (String(BigInt(d) * n ** BigInt(d)).includes(pattern)) {
      hits.push(n);
    }
  }
  assert.equal(hits.length, 10);
  assert.ok(hits[9] < 700000n);
  assert.deepEqual(superDigits.inputs[d - 2], [d]);
  assert.equal(hits.join(' '), superDigits.expected[d - 2]);
  console.log(d, hits.join(' '));
}
