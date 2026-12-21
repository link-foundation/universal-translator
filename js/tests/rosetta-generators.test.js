import assert from 'node:assert/strict';
import { it } from 'test-anywhere';
import { mrg } from '../../examples/rosetta/priority/mrg32k3a.mjs';
import {
  pcg32,
  xorshift,
} from '../../examples/rosetta/priority/word-streams.mjs';
import { splitmix } from '../../examples/rosetta/priority/splitmix64.mjs';

const u64 = (value) => BigInt.asUintN(64, value);
const u32 = (value) => BigInt.asUintN(32, value);
const decode = (digits) =>
  digits.reduceRight((n, d) => n * 65536n + BigInt(d), 0n);

// Compare every observation with independent full-width arithmetic.
// Integer division checks all five buckets without floating-point rounding.
function check(task, denominator, generator) {
  it(`reproduces page ${task.pageid} streams using BigInt`, () => {
    const actual = task.inputs.map((input) => {
      const [count, histogram] = input.slice(-2);
      const next = generator(...input.slice(0, -2));
      const counts = [0, 0, 0, 0, 0];
      const values = [];
      for (let i = 0; i < count; i++) {
        const word = next();
        if (histogram) {
          counts[Number((word * 5n) / denominator)]++;
        } else {
          values.push(word);
        }
      }
      return (histogram ? counts : values).join(' ');
    });
    assert.deepEqual(actual, task.expected);
  });
}

check(xorshift, 1n << 32n, (seed) => {
  let state = decode(seed);
  return () => {
    state ^= state >> 12n;
    state ^= u64(state << 25n);
    state ^= state >> 27n;
    return u64(state * 0x2545f4914f6cdd1dn) >> 32n;
  };
});

check(pcg32, 1n << 32n, (seed, stream) => {
  const inc = u64((decode(stream) << 1n) | 1n);
  const step = (x) => u64(x * 6364136223846793005n + inc);
  let state = step(step(0n) + decode(seed));
  return () => {
    const rot = state >> 59n;
    const value = u32(((state >> 18n) ^ state) >> 27n);
    state = step(state);
    return u32((value >> rot) | (value << (32n - rot)));
  };
});

check(splitmix, 1n << 64n, (seed) => {
  let state = decode(seed);
  return () => {
    state = u64(state + 0x9e3779b97f4a7c15n);
    const x = u64((state ^ (state >> 30n)) * 0xbf58476d1ce4e5b9n);
    const y = u64((x ^ (x >> 27n)) * 0x94d049bb133111ebn);
    return y ^ (y >> 31n);
  };
});

check(mrg, 4294967088n, (seed) => {
  const a = (1n << 32n) - 209n;
  const b = (1n << 32n) - 22853n;
  const x = [0n, 0n, BigInt(seed)];
  const y = [0n, 0n, BigInt(seed)];
  return () => {
    const u = (1403580n * x[1] - 810728n * x.shift()) % a;
    const v = (527612n * y[2] - 1370589n * y.shift()) % b;
    x.push(u < 0n ? u + a : u);
    y.push(v < 0n ? v + b : v);
    return ((x[2] - y[2] + a) % a) + 1n;
  };
});
