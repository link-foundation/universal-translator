// Timed stretch for page 21122. Sieve blocks of candidates, including the
// overlap needed to test every sum made with the preceding terms. Each
// word holds 32 candidates. Clear a bit if any shifted sum is prime.
import { performance } from 'node:perf_hooks';
import assert from 'node:assert/strict';
import { noPrimeSums } from './priority/no-prime-sums.mjs';

const width = 1 << 22;
const limit = 2 ** 31;
const primes = [];
for (let i = 2; i * i < limit; i++) {
  if (primes.every((p) => i % p !== 0)) {
    primes.push(i);
  }
}

function firstAllowed(start, step, sums) {
  const overlap = sums.at(-1);
  const low = start - (start % 32);
  const bits = new Uint32Array(width / 32 + Math.ceil(overlap / 32) + 1);
  for (let base = low; base + width + overlap <= limit; base += width) {
    bits.fill(0);
    const end = base + width + overlap;
    for (const p of primes) {
      if (p * p >= end) {
        break;
      }
      const from = Math.max(p * p, Math.ceil(base / p) * p);
      for (let j = from - base; j < end - base; j += p) {
        bits[j >>> 5] |= 1 << (j & 31);
      }
    }
    for (let pos = 0; pos < width; pos += 32) {
      let mask = step === 1 ? -1 : start % 2 ? 0xaaaaaaaa : 0x55555555;
      if (base + pos < start) {
        mask &= -1 << (start - base - pos);
      }
      for (let i = 0; mask && i < sums.length; i++) {
        const shift = pos + sums[i];
        const k = shift >>> 5;
        const b = shift & 31;
        mask &= b ? (bits[k] >>> b) | (bits[k + 1] << (32 - b)) : bits[k];
      }
      if (mask) {
        return base + pos + 31 - Math.clz32(mask & -mask);
      }
    }
  }
  throw new RangeError(`No further term found before block limit for ${start}`);
}

for (const [first, step] of [
  [2, 1],
  [3, 2],
  [2, 2],
]) {
  const start = performance.now();
  const values = [1];
  let sums = [0, 1];
  let next = first;
  while (values.length < 10) {
    const n = firstAllowed(next, step, sums);
    values.push(n);
    sums = sums.concat(sums.map((s) => n + s));
    next = n + step;
  }
  console.log(first, step, values.join(' '), performance.now() - start, 'ms');
  for (const [i, [initial, stride, count]] of noPrimeSums.inputs.entries()) {
    if (initial === first && stride === step) {
      assert.equal(values.slice(0, count).join(' '), noPrimeSums.expected[i]);
    }
  }
  // Independently verify all nonempty subset sums by trial division.
  for (const sum of sums.slice(1)) {
    assert.ok(sum === 1 || primes.some((p) => p * p <= sum && sum % p === 0));
  }
}
