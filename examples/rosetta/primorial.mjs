// Run node --max-old-space-size=96 examples/rosetta/primorial.mjs.
// Use balanced products so even the optional million-prime case can be
// checked against powers of ten using the entire integer.
import assert from 'node:assert/strict';
import { primorial } from './priority/primorial.mjs';

const composite = new Uint8Array(16_000_000);
const factors = new Uint32Array(1_000_000);
let count = 0;
for (let p = 2; p < composite.length && count < factors.length; p++) {
  if (composite[p]) {
    continue;
  }
  factors[count++] = p;
  for (let k = p * p; k < composite.length; k += p) {
    composite[k] = 1;
  }
}
assert.equal(count, factors.length);

function multiply(start, end) {
  if (end === start) {
    return 1n;
  }
  if (end - start === 1) {
    return BigInt(factors[start]);
  }
  const mid = Math.floor((start + end) / 2);
  return multiply(start, mid) * multiply(mid, end);
}

const rows = [];
let low = 1;
let high = 1;
let zeros = 0;
for (let i = 0; i <= count; i++) {
  if (i > 0) {
    low *= factors[i - 1];
    high *= factors[i - 1];
    assert(Number.isSafeInteger(high + 9));
    while (high >= 500_000_000) {
      low = Math.floor(low / 10);
      high = Math.floor((high + 9) / 10);
      zeros++;
    }
  }
  if (i < 10) {
    rows.push([i, multiply(0, i)].join(' '));
  } else if ([10, 100, 1000, 10000, 100000, 1000000].includes(i)) {
    const digits = low.toString().length + zeros;
    assert.equal(digits, high.toString().length + zeros);
    const number = multiply(0, i);
    const next = 10n ** BigInt(digits);
    assert(number < next && 10n * number >= next);
    rows.push([i, digits].join(' '));
  }
}
assert.equal(rows.join('\n'), primorial.expected[0]);
console.log(rows.join('\n'));
