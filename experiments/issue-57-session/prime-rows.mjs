// Recompute the large example rows outside the test registry. The examples
// sieve odd candidates only. Here a linear sieve lists all rational primes.
import { table } from '../../examples/rosetta/priority/odd-sieve.mjs';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const { primes } = table(10_000_000);
function pairs() {
  let prev = '';
  let last = 0;
  let count = 0;
  const samples = [];
  const counts = [];
  let stop = 1_000;
  for (const n of primes) {
    if (n > stop) {
      counts.push([...samples, count].join(' '));
      stop *= 10;
    }
    const key = [...String(n)].sort().join('');
    if (key === prev && ++count <= 30) {
      samples.push(last, n);
    }
    prev = key;
    last = n;
  }
  return [...counts, [...samples, count].join(' ')];
}

// Read the repeating decimal for 1/p, one digit per step.
function longPrimes() {
  const values = [];
  let count = 0;
  let stop = 500;
  const rows = [];
  for (const p of primes) {
    if (p > stop) {
      rows.push([...values, count].join(' '));
      if (stop === 64000) {
        break;
      }
      stop *= 2;
    }
    if (p !== 2 && p !== 5) {
      let r = 1;
      let digits = 0;
      do {
        r = (r * 10) % p;
        digits++;
      } while (r !== 1);
      if (digits === p - 1) {
        count++;
        if (p <= 500) {
          values.push(p);
        }
      }
    }
  }
  return rows;
}

// Take the factorial residue for every index in ascending order, then
// check the pinned expression directly. Zero factorial is one.
function wilson(limit) {
  const values = [];
  for (const p of primes) {
    if (p >= limit) {
      break;
    }
    const square = p * p;
    const fact = [1];
    for (let n = 1; n < p; n++) {
      fact.push((n * fact[n - 1]) % square);
    }
    for (let n = Math.min(11, p); n >= 1; n--) {
      if ((fact[n - 1] * fact[p - n] - (-1) ** n) % square === 0) {
        values.push(n, p);
      }
    }
  }
  return [...values, values.length / 2].join(' ');
}

for (const [page, rows] of [
  [18397, pairs()],
  [12038, longPrimes()],
  [13749, [wilson(18), wilson(11000)]],
]) {
  if (process.argv.includes('--check')) {
    const file = new URL(
      `../../examples/rosetta/${page}.json`,
      import.meta.url
    );
    const { runs } = JSON.parse(readFileSync(file, 'utf8'));
    assert.equal(runs[0].stdout, [...rows, ''].join('\n'));
  }
  console.log(page, JSON.stringify(rows));
}
