// Reconstruct the fixed large answers without adding a million-element
// sieve to every registry import. Each composite is visited exactly once.
import assert from 'node:assert/strict';
const limit = 2_000_000;
const primes = [];
const least = new Uint32Array(limit);
const radical = new Uint32Array(limit);
const factors = new Uint8Array(limit);
const frequency = new Uint32Array(8);
let sum = 0;
let primeCount = 0;
radical[1] = 1;
frequency[0] = 1;
for (let n = 2; n < limit; n++) {
  if (!least[n]) {
    primes.push(n);
    least[n] = n;
    sum += n;
    primeCount += Number(n <= 1_000_000);
  }
  const p = least[n];
  const q = n / p;
  const repeated = least[q] === p;
  radical[n] = radical[q] * (repeated ? 1 : p);
  factors[n] = factors[q] + Number(!repeated);
  if (n <= 1_000_000) {
    assert.ok(factors[n] < frequency.length);
    frequency[factors[n]]++;
  }
  for (const d of primes) {
    if (d > p || d * n >= limit) {
      break;
    }
    least[n * d] = d;
  }
}
assert.equal(radical[504], 42);
assert.equal(sum, 142913828922);
console.log(sum);
console.log(
  [
    ...radical.slice(1, 51),
    radical[99999],
    radical[499999],
    radical[999999],
  ].join(' ')
);
console.log([...frequency, primeCount, frequency[1] - primeCount].join(' '));
