import assert from 'node:assert/strict';
import { brilliant } from '../../examples/rosetta/integer-search/brilliant.mjs';
import { table } from '../../examples/rosetta/priority/odd-sieve.mjs';

// Enumerate unordered pairs independently. Only the first prime of
// the five-digit group is needed for the final power of ten.
function references() {
  const { primes } = table(10010);
  const rows = [];
  for (const [i, p] of primes.entries()) {
    for (let j = i; j < primes.length; j++) {
      const q = primes[j];
      if (String(p).length !== String(q).length) {
        break;
      }
      rows.push(p * q);
    }
  }
  rows.sort((a, b) => a - b);
  const output = rows.slice(0, 100);
  for (let n = 10; n <= 100000000; n *= 10) {
    const pos = rows.findIndex((value) => value >= n);
    output.push(n, rows[pos], pos + 1);
  }
  return output;
}

assert.deepEqual(brilliant.expected, references());
console.log(
  brilliant.expected.length,
  'values match the independent prime-pair enumeration'
);
