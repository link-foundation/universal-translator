// Bound a direct divisor sieve independently of the factor-pair search.
const limit = 3000000;
const sums = new Uint32Array(limit + 1);
const counts = new Uint16Array(limit + 1);
const matches = new Map();
for (let d = 1; d <= limit / 2; d++) {
  for (let n = 2 * d; n <= limit; n += d) {
    sums[n] += d;
    counts[n]++;
    if (sums[n] === n) {
      matches.set(n, counts[n]);
    }
  }
}
for (const n of [...matches.keys()].sort((a, b) => a - b)) {
  if (sums[n] > n) {
    console.log(n, matches.get(n));
  }
}
