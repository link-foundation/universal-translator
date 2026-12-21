// Use a single linear sieve for the reference, separate from the
// odd-candidate marking loops in the four programs.
import { table } from '../../examples/rosetta/priority/odd-sieve.mjs';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const { primes, isPrime } = table(16_000_000);
assert.equal(primes[999999], 15485863);

function partitions(strong) {
  const groups = [[], []];
  for (const [i, n] of primes.entries()) {
    if (n >= 10000000) {
      break;
    }
    if (strong) {
      if (!i) {
        continue;
      }
      const mean = (primes[i - 1] + primes[i + 1]) / 2;
      if (n !== mean) {
        groups[Number(n < mean)].push(n);
      }
    } else {
      groups[Number(!isPrime((n - 1) / 2))].push(n);
    }
  }
  return groups
    .flatMap((values, i) => [
      values.slice(0, (strong ? [36, 37] : [35, 40])[i]).join(' '),
      values.filter((n) => n < 1000000).length,
      values.length,
    ])
    .join('\n');
}

function transitions(count) {
  const counts = new Map();
  for (let i = 1; i < count; i++) {
    const pair = [primes[i - 1], primes[i]]
      .map((n) => String(n).at(-1))
      .join(' ');
    counts.set(pair, (counts.get(pair) ?? 0) + 1);
  }
  // Exact relative frequencies use all adjacent pairs as the denominator.
  return [...counts.keys()]
    .sort()
    .map((key) => `${key} ${counts.get(key)} ${counts.get(key)}/${count - 1}`)
    .join('\n');
}

function gaps() {
  const first = new Map();
  for (let i = 2; i < primes.length; i++) {
    const width = primes[i] - primes[i - 1];
    if (!first.has(width)) {
      first.set(width, primes[i - 1]);
    }
  }
  const lines = [];
  for (let power = 10; power <= 1000000; power *= 10) {
    let n = 0;
    for (let d = 2; n < 2; d += 2) {
      const a = first.get(d);
      const b = first.get(d + 2);
      assert.ok(a && b, `missing gap ${d + 2} at ${power}`);
      if (Math.abs(b - a) > power) {
        n++;
        lines.push([power, d, a, d + 2, b, Math.abs(b - a)].join(' '));
      }
    }
  }
  return lines.join('\n');
}
for (const [page, rows] of [
  [12088, [partitions(false)]],
  [12161, [partitions(true)]],
  [11037, [10000, 1000000].map(transitions)],
  [14009, [gaps()]],
]) {
  if (process.argv.includes('--check')) {
    const fixture = new URL(
      `../../examples/rosetta/${page}.json`,
      import.meta.url
    );
    const { runs } = JSON.parse(readFileSync(fixture, 'utf8'));
    assert.equal(runs[0].stdout, [...rows, ''].join('\n'));
  }
  console.log(page, JSON.stringify(rows));
}
