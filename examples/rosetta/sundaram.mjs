// Run node --max-old-space-size=64 examples/rosetta/sundaram.mjs.
// Check the published outputs independently with the sieve of Eratosthenes.
import assert from 'node:assert/strict';
import { sundaram } from './priority/sundaram.mjs';

const composite = new Uint8Array(16000000);
for (let p = 2; p * p < composite.length; p++) {
  if (!composite[p]) {
    for (let n = p * p; n < composite.length; n += p) {
      composite[n] = 1;
    }
  }
}
for (const [index, [rank, prefix]] of sundaram.inputs.entries()) {
  const result = [];
  let count = 0;
  for (let n = 3; n < composite.length && count < rank; n += 2) {
    if (!composite[n]) {
      count++;
      if (count <= prefix || count === rank) {
        result.push(n);
      }
    }
  }
  assert.equal(count, rank);
  assert.equal(result.join(' '), sundaram.expected[index]);
  console.log(
    `Checked first ${prefix} odd primes and rank ${count} (${result.at(-1)})`
  );
}
