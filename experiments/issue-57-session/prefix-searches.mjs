// Independent sieve for page 21122.
import { performance } from 'node:perf_hooks';

const limit = 10000000;
const nonprime = new Uint8Array(limit + 1);
nonprime[0] = 1;
nonprime[1] = 1;
for (let i = 2; i * i <= limit; i++) {
  if (nonprime[i] === 0) {
    for (let j = i * i; j <= limit; j += i) {
      nonprime[j] = 1;
    }
  }
}
for (const [first, step] of [
  [2, 1],
  [3, 2],
  [2, 2],
]) {
  const started = performance.now();
  const values = [1];
  let sums = [0, 1];
  for (
    let n = first;
    values.length < 10 && n + sums.at(-1) <= limit;
    n += step
  ) {
    if (sums.every((s) => nonprime[n + s])) {
      sums = sums.concat(sums.map((s) => s + n));
      values.push(n);
    }
  }
  console.log(
    first,
    step,
    values.join(' '),
    sums.at(-1),
    performance.now() - started
  );
}
