// An independent sieve propagates each prime's category to the primes
// whose successors it divides. This checks the segmented factorization.
import assert from 'node:assert/strict';
const limit = 15500000;
const divisors = new Int8Array(limit);
const groups = [];
const sample = [];
let found = 0;
for (let prime = 2; prime < limit && found < 1000000; prime++) {
  if (divisors[prime] < 0) {
    continue;
  }
  const category = divisors[prime] + 1;
  if (found < 200) {
    sample.push(prime, category);
  }
  const group = (groups[category] ??= { min: prime, count: 0 });
  group.count++;
  group.max = prime;
  found++;
  for (let m = prime * prime; m < limit; m += prime) {
    divisors[m] = -1;
  }
  if (prime > 3) {
    for (let n = 2 * prime - 1; n < limit; n += 2 * prime) {
      if (divisors[n] >= 0 && divisors[n] < category) {
        divisors[n] = category;
      }
    }
  }
}
assert.equal(found, 1000000);
const rows = groups
  .slice(1)
  .map(({ min, max, count }, i) => [i + 1, min, max, count].join(' '));
console.log([sample.join(' '), ...rows].join(' | '));
